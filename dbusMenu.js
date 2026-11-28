// Client for the com.canonical.dbusmenu protocol (menus exported by
// Chromium/Brave, Electron, JetBrains, Qt, appmenu-gtk-module, ...).
// Converts the menu tree into the common node format used by MenuBar.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

const IFACE = 'com.canonical.dbusmenu';

const KEY_NAMES = {
    Control: 'Ctrl',
    Shift: 'Shift',
    Alt: 'Alt',
    Super: 'Super',
    minus: '-',
    plus: '+',
    equal: '=',
    comma: ',',
    period: '.',
    slash: '/',
    backslash: '\\',
    Return: 'Enter',
    Escape: 'Esc',
    Delete: 'Del',
    Page_Up: 'PgUp',
    Page_Down: 'PgDn',
};

export function stripMnemonic(label) {
    return (label ?? '').replace(/__/g, '\u0000').replace(/_/g, '').replace(/\u0000/g, '_');
}

function formatShortcut(shortcut) {
    // aas, e.g. [["Control", "Shift", "t"]]
    if (!Array.isArray(shortcut) || shortcut.length === 0)
        return null;
    return shortcut.map(chord => chord.map(k => {
        if (KEY_NAMES[k])
            return KEY_NAMES[k];
        return k.length === 1 ? k.toUpperCase() : k;
    }).join('+')).join(' ');
}

export class DBusMenuClient extends Signals.EventEmitter {
    constructor(service, path) {
        super();
        this._service = service;
        this._path = path;
        this._conn = Gio.DBus.session;
        this._cancellable = new Gio.Cancellable();
        this._signalId = this._conn.signal_subscribe(service, IFACE, null, path,
            null, Gio.DBusSignalFlags.NONE, (c, sender, p, i, signal, params) => {
                if (signal === 'LayoutUpdated') {
                    const [, parent] = params.deepUnpack();
                    this.emit('layout-updated', parent);
                } else if (signal === 'ItemsPropertiesUpdated') {
                    this.emit('layout-updated', -1);
                }
            });
    }

    _call(method, params, replyType) {
        return new Promise((resolve, reject) => {
            this._conn.call(this._service, this._path, IFACE, method, params,
                replyType ? new GLib.VariantType(replyType) : null,
                Gio.DBusCallFlags.NONE, 2000, this._cancellable, (conn, res) => {
                    try {
                        resolve(conn.call_finish(res));
                    } catch (e) {
                        reject(e);
                    }
                });
        });
    }

    async getLayout(parentId = 0, depth = -1) {
        const reply = await this._call('GetLayout',
            new GLib.Variant('(iias)', [parentId, depth, []]), '(u(ia{sv}av))');
        const [, layout] = reply.recursiveUnpack();
        return this._toNode(layout);
    }

    async aboutToShow(id) {
        try {
            await this._call('Event', new GLib.Variant('(isvu)',
                [id, 'opened', new GLib.Variant('i', 0), global.get_current_time()]), null);
            const reply = await this._call('AboutToShow', new GLib.Variant('(i)', [id]), '(b)');
            return reply.deepUnpack()[0];
        } catch {
            return false;
        }
    }

    closed(id) {
        this._call('Event', new GLib.Variant('(isvu)',
            [id, 'closed', new GLib.Variant('i', 0), global.get_current_time()]), null)
            .catch(() => {});
    }

    click(id) {
        this._call('Event', new GLib.Variant('(isvu)',
            [id, 'clicked', new GLib.Variant('i', 0), global.get_current_time()]), null)
            .catch(e => log(`fedora-menubar: dbusmenu click: ${e.message}`));
    }

    async loadChildren(id) {
        await this.aboutToShow(id);
        const node = await this.getLayout(id, -1);
        return node.children ?? [];
    }

    _toNode([id, props, children]) {
        const isSubmenu = props['children-display'] === 'submenu' || children.length > 0;
        const toggleType = props['toggle-type'];
        const node = {
            id,
            label: stripMnemonic(props.label),
            enabled: props.enabled ?? true,
            visible: props.visible ?? true,
            separator: props.type === 'separator',
            toggle: toggleType === 'checkmark' ? 'check' : toggleType === 'radio' ? 'radio' : null,
            toggled: props['toggle-state'] === 1,
            shortcut: formatShortcut(props.shortcut),
            iconName: props['icon-name'] || null,
            children: isSubmenu ? children.map(c => this._toNode(c)) : null,
        };
        if (isSubmenu) {
            node.load = () => this.loadChildren(id);
            node.onClose = () => this.closed(id);
        } else {
            node.activate = () => this.click(id);
        }
        return node;
    }

    destroy() {
        this._cancellable.cancel();
        if (this._signalId) {
            this._conn.signal_unsubscribe(this._signalId);
            this._signalId = 0;
        }
    }
}
