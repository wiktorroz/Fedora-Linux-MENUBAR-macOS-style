// Menus exported by GTK/GApplication apps (org.gtk.Menus +
// org.gtk.Actions). Mutter knows the object paths from the gtk-shell
// protocol (Wayland) or from the window's _GTK_* properties (X11).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {stripMnemonic} from './dbusMenu.js';

const LOAD_TIMEOUT_MS = 400;

function formatAccel(accel) {
    if (!accel)
        return null;
    const mods = [];
    const key = accel.replace(/<([^>]+)>/g, (_m, mod) => {
        const m = mod.toLowerCase();
        if (m === 'primary' || m === 'control' || m === 'ctrl')
            mods.push('Ctrl');
        else if (m === 'shift')
            mods.push('Shift');
        else if (m === 'alt' || m === 'mod1')
            mods.push('Alt');
        else if (m === 'super' || m === 'meta')
            mods.push('Super');
        return '';
    });
    return [...mods, key.length === 1 ? key.toUpperCase() : key].join('+');
}

/** Wait until the DBusMenuModel has received its contents from the other side. */
function waitForItems(model) {
    if (model.get_n_items() > 0)
        return Promise.resolve();
    return new Promise(resolve => {
        let timeoutId = 0;
        const id = model.connect('items-changed', () => done());
        const done = () => {
            model.disconnect(id);
            if (timeoutId)
                GLib.source_remove(timeoutId);
            timeoutId = 0;
            resolve();
        };
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LOAD_TIMEOUT_MS, () => {
            timeoutId = 0;
            done();
            return GLib.SOURCE_REMOVE;
        });
    });
}

export class GtkMenuClient {
    /**
     * @param {Meta.Window} window
     */
    static forWindow(window) {
        const bus = window.get_gtk_unique_bus_name();
        const menubar = window.get_gtk_menubar_object_path();
        if (!bus || !menubar)
            return null;
        return new GtkMenuClient(bus, menubar,
            window.get_gtk_application_object_path(),
            window.get_gtk_window_object_path());
    }

    constructor(bus, menubarPath, appPath, winPath) {
        const conn = Gio.DBus.session;
        this._model = Gio.DBusMenuModel.get(conn, bus, menubarPath);
        this._groups = {};
        if (appPath)
            this._groups.app = Gio.DBusActionGroup.get(conn, bus, appPath);
        if (winPath)
            this._groups.win = Gio.DBusActionGroup.get(conn, bus, winPath);
        // Force a subscription to the action groups so they know action state/enabled.
        for (const g of Object.values(this._groups))
            g.list_actions();
    }

    _resolve(action) {
        const dot = action.indexOf('.');
        if (dot < 0)
            return null;
        const group = this._groups[action.slice(0, dot)];
        return group ? {group, name: action.slice(dot + 1)} : null;
    }

    async getTopLevel() {
        await waitForItems(this._model);
        return this._readModel(this._model);
    }

    async _readModel(model) {
        await waitForItems(model);
        const nodes = [];
        const n = model.get_n_items();
        for (let i = 0; i < n; i++) {
            const section = model.get_item_link(i, Gio.MENU_LINK_SECTION);
            if (section) {
                if (nodes.length && !nodes.at(-1).separator)
                    nodes.push({separator: true});
                // eslint-disable-next-line no-await-in-loop
                nodes.push(...await this._readModel(section));
                nodes.push({separator: true});
                continue;
            }
            nodes.push(this._readItem(model, i));
        }
        while (nodes.length && nodes.at(-1).separator)
            nodes.pop();
        return nodes;
    }

    _readItem(model, i) {
        const str = attr => model.get_item_attribute_value(i, attr, null)?.unpack() ?? null;
        const label = stripMnemonic(str(Gio.MENU_ATTRIBUTE_LABEL));
        const submenu = model.get_item_link(i, Gio.MENU_LINK_SUBMENU);
        if (submenu) {
            return {
                label,
                enabled: true,
                visible: true,
                children: [],
                load: () => this._readModel(submenu),
            };
        }

        const actionName = str(Gio.MENU_ATTRIBUTE_ACTION);
        const target = model.get_item_attribute_value(i, Gio.MENU_ATTRIBUTE_TARGET, null);
        const resolved = actionName ? this._resolve(actionName) : null;
        let enabled = !!resolved;
        let toggle = null, toggled = false;
        if (resolved && resolved.group.has_action(resolved.name)) {
            enabled = resolved.group.get_action_enabled(resolved.name);
            const state = resolved.group.get_action_state(resolved.name);
            if (state && state.is_of_type(new GLib.VariantType('b'))) {
                toggle = 'check';
                toggled = state.get_boolean();
            } else if (state && target) {
                toggle = 'radio';
                toggled = state.equal(target);
            }
        }
        return {
            label,
            enabled,
            visible: true,
            toggle,
            toggled,
            shortcut: formatAccel(str('accel')),
            children: null,
            activate: () => resolved?.group.activate_action(resolved.name, target),
        };
    }

    hasAction(action) {
        const r = this._resolve(action);
        return !!r && r.group.has_action(r.name);
    }

    activateAction(action) {
        const r = this._resolve(action);
        r?.group.activate_action(r.name, null);
    }

    destroy() {
        this._model = null;
        this._groups = {};
    }
}
