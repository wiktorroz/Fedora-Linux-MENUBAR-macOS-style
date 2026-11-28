// An implementation of com.canonical.AppMenu.Registrar inside GNOME Shell.
//
// Apps with "global menu" support (Chromium/Brave, Electron, JetBrains,
// Qt, GTK3 with appmenu-gtk-module, ...) look for this name on the session
// bus and register the com.canonical.dbusmenu object path for each of their
// windows (by XID). GNOME does not ship a registrar, so we provide one.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

const BUS_NAME = 'com.canonical.AppMenu.Registrar';
const OBJECT_PATH = '/com/canonical/AppMenu/Registrar';

const IFACE = `
<node>
  <interface name="com.canonical.AppMenu.Registrar">
    <method name="RegisterWindow">
      <arg type="u" name="windowId" direction="in"/>
      <arg type="o" name="menuObjectPath" direction="in"/>
    </method>
    <method name="UnregisterWindow">
      <arg type="u" name="windowId" direction="in"/>
    </method>
    <method name="GetMenuForWindow">
      <arg type="u" name="windowId" direction="in"/>
      <arg type="s" name="service" direction="out"/>
      <arg type="o" name="menuObjectPath" direction="out"/>
    </method>
    <method name="GetMenus">
      <arg type="a(uso)" name="menus" direction="out"/>
    </method>
    <signal name="WindowRegistered">
      <arg type="u" name="windowId"/>
      <arg type="s" name="service"/>
      <arg type="o" name="menuObjectPath"/>
    </signal>
    <signal name="WindowUnregistered">
      <arg type="u" name="windowId"/>
    </signal>
  </interface>
</node>`;

export class AppMenuRegistrar extends Signals.EventEmitter {
    constructor() {
        super();
        /** @type {Map<number, {service: string, path: string, pid: number, serial: number}>} */
        this._windows = new Map();
        /** @type {Map<string, number>} bus name -> watcher id */
        this._watches = new Map();
        this._serial = 0;

        this._dbus = Gio.DBusExportedObject.wrapJSObject(IFACE, this);
        this._dbus.export(Gio.DBus.session, OBJECT_PATH);
        this._ownerId = Gio.bus_own_name_on_connection(Gio.DBus.session,
            BUS_NAME, Gio.BusNameOwnerFlags.REPLACE, null,
            () => log(`fedora-menubar: could not acquire ${BUS_NAME} (another registrar running?)`));
    }

    // ---- DBus ------------------------------------------------------------

    RegisterWindowAsync([windowId, path], invocation) {
        const service = invocation.get_sender();
        invocation.return_value(null);
        this._register(windowId, service, path);
    }

    UnregisterWindowAsync([windowId], invocation) {
        const entry = this._windows.get(windowId);
        if (entry && entry.service === invocation.get_sender())
            this._unregister(windowId);
        invocation.return_value(null);
    }

    GetMenuForWindow(windowId) {
        const entry = this._windows.get(windowId);
        if (!entry)
            return ['', '/'];
        return [entry.service, entry.path];
    }

    GetMenus() {
        return [...this._windows].map(([id, e]) => [id, e.service, e.path]);
    }

    // ---- logic -------------------------------------------------------------

    _register(windowId, service, path) {
        const entry = {service, path, pid: 0, serial: ++this._serial};
        this._windows.set(windowId, entry);
        this._watchService(service);
        this._dbus.emit_signal('WindowRegistered',
            new GLib.Variant('(uso)', [windowId, service, path]));

        Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus',
            'org.freedesktop.DBus', 'GetConnectionUnixProcessID',
            new GLib.Variant('(s)', [service]), new GLib.VariantType('(u)'),
            Gio.DBusCallFlags.NONE, -1, null, (conn, res) => {
                try {
                    [entry.pid] = conn.call_finish(res).deepUnpack();
                } catch {}
                this.emit('changed');
            });
    }

    _unregister(windowId) {
        if (!this._windows.delete(windowId))
            return;
        this._dbus.emit_signal('WindowUnregistered', new GLib.Variant('(u)', [windowId]));
        this.emit('changed');
    }

    _watchService(service) {
        if (this._watches.has(service))
            return;
        const id = Gio.bus_watch_name_on_connection(Gio.DBus.session, service,
            Gio.BusNameWatcherFlags.NONE, null, () => {
                Gio.bus_unwatch_name(id);
                this._watches.delete(service);
                for (const [wid, e] of [...this._windows]) {
                    if (e.service === service)
                        this._unregister(wid);
                }
            });
        this._watches.set(service, id);
    }

    /**
     * Find the menu for a Mutter window: first by XID (X11/XWayland windows),
     * then by process PID (native Wayland windows, which have no XID).
     *
     * @param {Meta.Window} window
     * @returns {{service: string, path: string}|null}
     */
    lookup(window) {
        const desc = window.get_description() ?? '';
        if (desc.startsWith('0x')) {
            const entry = this._windows.get(parseInt(desc, 16));
            if (entry)
                return entry;
        }

        const pid = window.get_pid();
        if (pid <= 0)
            return null;
        let best = null;
        for (const e of this._windows.values()) {
            if (e.pid === pid && (!best || e.serial > best.serial))
                best = e;
        }
        return best;
    }

    destroy() {
        for (const id of this._watches.values())
            Gio.bus_unwatch_name(id);
        this._watches.clear();
        this._windows.clear();
        if (this._ownerId) {
            Gio.bus_unown_name(this._ownerId);
            this._ownerId = 0;
        }
        this._dbus.unexport();
        this._dbus = null;
    }
}
