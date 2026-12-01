// Menus of the focused app (left side of the top bar), macOS style:
//
//   [Fedora] [workspace dots]  Brave  File  Edit  View  History  …  Window  Help
//
// Menu sources, in order:
//   1. org.gtk.Menus  - the menubar exported by a GTK app,
//   2. com.canonical.dbusmenu via our AppMenu.Registrar
//      (Brave/Chromium on X11, Electron, JetBrains, Qt, ...),
//   3. a profile from profiles.js (keyboard shortcuts sent to the window),
//   4. a generic menu (File/Edit).
// The app menu (bold name) and "Window" are always built natively.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';

import {DBusMenuClient} from './dbusMenu.js';
import {GtkMenuClient} from './gtkMenu.js';
import {KeySender} from './keySender.js';
import {findProfile, GENERIC_MENUS} from './profiles.js';
import {AppAboutDialog} from './dialogs.js';
import {appLanguage} from './appLanguage.js';
import {allTranslations, translator} from './i18n.js';

/** Signature of the menu contents - we only rebuild when something changed. */
function signature(children) {
    return JSON.stringify(children ?? [], (k, v) => (typeof v === 'function' ? undefined : v));
}

// Names of the "Window" / "Help" menus that apps may export themselves
// (in any language), so that we do not add a second "Window" menu.
const WINDOW_MENU_LABELS = [...allTranslations('Window'), 'okna'];
const HELP_MENU_LABELS = allTranslations('Help');

// The clock is treated like a notch: menus keep this distance from it.
const NOTCH_GAP = 16;

/** App name without the version: "Android Studio Rabbit 2 2026.2.2 Patch 3" → "Android Studio". */
export function shortAppName(name) {
    const short = name
        .replace(/^(Android Studio)\b.*$/, '$1')
        .replace(/\s+v?\d+(\.\d+)+.*$/, '')
        .trim();
    return short || name;
}

// ---------------------------------------------------------------------------
// Menu items

const ActionItem = GObject.registerClass(
class FmbActionItem extends PopupMenu.PopupBaseMenuItem {
    _init(node, reserveOrnament) {
        super._init({style_class: 'fmb-menu-item'});

        this.label = new St.Label({
            text: node.label,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this.label);
        this.label_actor = this.label;

        if (node.shortcut) {
            this.add_child(new St.Label({
                text: node.shortcut,
                style_class: 'fmb-shortcut',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        }

        if (node.toggle === 'radio')
            this.setOrnament(node.toggled ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NO_DOT);
        else if (node.toggle === 'check')
            this.setOrnament(node.toggled ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
        else if (reserveOrnament)
            this.setOrnament(PopupMenu.Ornament.NONE);

        this.setSensitive(node.enabled !== false);
    }
});

const TopMenuButton = GObject.registerClass(
class FmbTopMenuButton extends PanelMenu.Button {
    _init(node, bar) {
        super._init(0.0, node.label, false);
        this._node = node;
        this._bar = bar;
        this._loadSerial = 0;

        this.add_style_class_name('fmb-item');
        if (node.bold)
            this.add_style_class_name('fmb-app');

        this.add_child(new St.Label({
            text: node.label,
            style_class: 'fmb-item-label',
            y_align: Clutter.ActorAlign.CENTER,
        }));

        this.menu.actor.add_style_class_name('fmb-menu');
        bar.fillMenu(this.menu, node.children ?? []);

        this.menu.connect('open-state-changed', (_m, open) => {
            if (open)
                this.reload();
            else
                node.onClose?.();
        });
    }

    get node() {
        return this._node;
    }

    async reload() {
        if (!this._node.load)
            return;
        const serial = ++this._loadSerial;
        try {
            const children = await this._node.load();
            if (serial !== this._loadSerial || !this.menu?.isOpen)
                return;
            if (signature(children) === signature(this._node.children))
                return;
            this._node.children = children;
            this._bar.fillMenu(this.menu, children);
        } catch (e) {
            log(`fedora-menubar: loading menu "${this._node.label}": ${e.message}`);
        }
    }
});

// ---------------------------------------------------------------------------

const MenuOverflow = GObject.registerClass(
class FmbMenuOverflow extends St.BoxLayout {
    _init() {
        super._init({
            style_class: 'fmb-menubar fmb-menubar-overflow',
            style: `padding-left: ${NOTCH_GAP}px;`,
            y_expand: true,
            clip_to_allocation: true,
            visible: false,
        });
    }

    vfunc_get_preferred_width(_forHeight) {
        return [0, 10000];
    }
});

export const MenuBar = GObject.registerClass(
class FmbMenuBar extends St.BoxLayout {
    _init(registrar) {
        super._init({
            name: 'fmbMenuBar',
            style_class: 'fmb-menubar',
            y_expand: true,
            clip_to_allocation: true,
        });

        this._registrar = registrar;
        this._tracker = Shell.WindowTracker.get_default();
        this._keys = new KeySender();
        this._buttons = [];
        this._window = null;
        this._app = null;
        this._serial = 0;
        this._tr = translator('en');
        this._reflowId = 0;
        this._rebuildId = 0;
        this._dbusClient = null;
        this._gtkClient = null;

        global.display.connectObject('notify::focus-window',
            () => this._queueRebuild(), this);
        this._tracker.connectObject('tracked-windows-changed',
            () => this._queueRebuild(), this);
        registrar.connectObject('changed', () => this._queueRebuild(), this);
        Main.overview.connectObject(
            'showing', () => this.hide(),
            'hiding', () => {
                if (!Main.sessionMode.isLocked)
                    this.show();
            },
            this);

        // Second part of the menus, after the clock. The right box is as wide as
        // it wants to be, up to the clock, so asking for a huge width makes the
        // row start there; the other indicators still get their full width.
        this.overflow = new MenuOverflow();
        Main.panel._rightBox.insert_child_at_index(this.overflow, 0);
        this.connect('notify::visible', () => this._syncOverflow());
        this.connect('notify::mapped', () => this._queueReflow());
        for (const actor of [Main.panel, Main.panel._centerBox, Main.panel._leftBox])
            actor.connectObject('notify::allocation', () => this._queueReflow(), this);
        Main.panel._rightBox.connectObject('child-added', () => this._queueReflow(), this);

        this.connect('destroy', this._onDestroy.bind(this));
        this._queueRebuild();
    }

    // ---- rebuilding ----------------------------------------------------------

    _queueRebuild(delay = 30) {
        if (this._rebuildId)
            GLib.source_remove(this._rebuildId);
        this._rebuildId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            this._rebuildId = 0;
            this._rebuild().catch(e => logError(e, 'fedora-menubar'));
            return GLib.SOURCE_REMOVE;
        });
    }

    _targetWindow() {
        let win = global.display.focus_window;
        if (!win)
            return null;
        win = win.find_root_ancestor() ?? win;
        const type = win.get_window_type();
        if (type === Meta.WindowType.DESKTOP || type === Meta.WindowType.DOCK)
            return null;
        return win;
    }

    _isMenuOpen() {
        return this._buttons.some(b => b.menu?.isOpen);
    }

    async _rebuild() {
        const win = this._targetWindow();

        // Do not rebuild while a menu is in use (e.g. focus briefly moves to
        // a dialog); we try again once it closes.
        if (this._isMenuOpen()) {
            this._pendingRebuild = true;
            return;
        }

        const serial = ++this._serial;
        const app = win ? this._tracker.get_window_app(win) : null;

        const nodes = win && app ? await this._collectMenus(win, app, serial) : [];
        if (serial !== this._serial)
            return;

        this._window = win;
        this._app = app;
        this._setMenus(nodes);
    }

    _setMenus(nodes) {
        for (const b of this._buttons)
            b.destroy();
        this._buttons = [];

        for (const node of nodes) {
            const button = new TopMenuButton(node, this);
            button.x_expand = false;
            this.add_child(button.container);
            Main.panel.menuManager.addMenu(button.menu);
            button.menu.connect('open-state-changed', (_m, open) => {
                if (!open && this._pendingRebuild && !this._isMenuOpen()) {
                    this._pendingRebuild = false;
                    this._queueRebuild(200);
                }
            });
            this._buttons.push(button);
        }
        this._queueReflow();
    }

    // ---- notch -----------------------------------------------------------------

    _queueReflow() {
        if (this._reflowId)
            return;
        this._reflowId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._reflowId = 0;
            this._reflow();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Menus that do not fit before the clock continue right after it. */
    _reflow() {
        const panel = Main.panel;
        const left = this.get_parent();
        if (!left || !this.mapped || panel.width <= 0)
            return;

        // Stay right next to the clock, before any other indicator.
        if (panel._rightBox.get_first_child() !== this.overflow)
            panel._rightBox.set_child_below_sibling(this.overflow, null);

        const natural = actor => actor.get_preferred_width(-1)[1];
        // Where Panel.vfunc_allocate() puts the clock.
        let centerOffset = 0;
        const monitor = Main.layoutManager.findMonitorForActor(panel);
        if (monitor) {
            const area = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
            centerOffset = 2 * (area.x - monitor.x) + area.width - monitor.width;
        }
        let space = Math.floor((panel.width - natural(panel._centerBox) + centerOffset) / 2) - NOTCH_GAP;
        for (const child of left.get_children()) {
            if (child !== this && child.visible)
                space -= natural(child);
        }

        let before = true;
        for (const {container} of this._buttons) {
            space -= natural(container);
            before &&= space >= 0;   // the first one that does not fit ends the row
            const box = before ? this : this.overflow;
            if (container.get_parent() !== box) {
                container.get_parent().remove_child(container);
                box.add_child(container);
            }
        }
        // Buttons moved back to the left are always appended in order, but the
        // ones that stayed in the overflow may now follow newly added ones.
        for (const box of [this, this.overflow]) {
            this._buttons.map(b => b.container).filter(c => c.get_parent() === box)
                .forEach((c, i) => {
                    if (box.get_child_at_index(i) !== c)
                        box.set_child_at_index(c, i);
                });
        }
        this._syncOverflow();
    }

    _syncOverflow() {
        this.overflow.visible = this.visible && this.overflow.get_n_children() > 0;
    }

    _dropClients() {
        this._dbusClient?.disconnectObject(this);
        this._dbusClient?.destroy();
        this._dbusClient = null;
        this._gtkClient?.destroy();
        this._gtkClient = null;
    }

    async _collectMenus(win, app, serial) {
        this._dropClients();

        const profile = findProfile(app.get_id(), win.get_wm_class(),
            win.get_sandboxed_app_id(), win.get_gtk_application_id());

        let exported = null;

        // 1. GTK (org.gtk.Menus)
        const gtk = GtkMenuClient.forWindow(win);
        if (gtk) {
            this._gtkClient = gtk;
            try {
                const top = await gtk.getTopLevel();
                if (top.some(n => n.children))
                    exported = top.filter(n => n.children);
            } catch (e) {
                log(`fedora-menubar: org.gtk.Menus: ${e.message}`);
            }
        }

        // 2. dbusmenu via the registrar
        if (!exported) {
            const entry = this._registrar.lookup(win);
            if (entry) {
                const client = new DBusMenuClient(entry.service, entry.path);
                try {
                    const root = await client.getLayout(0, -1);
                    const top = (root.children ?? []).filter(n => n.visible && !n.separator && n.label);
                    if (top.length && serial === this._serial) {
                        exported = top;
                        this._dbusClient = client;
                        client.connectObject('layout-updated',
                            () => this._onExportedLayoutUpdated(), this);
                    } else {
                        client.destroy();
                    }
                } catch (e) {
                    log(`fedora-menubar: dbusmenu ${entry.service}${entry.path}: ${e.message}`);
                    client.destroy();
                }
            }
        }

        // The bar speaks the language of the app, not of the system.
        const lang = await appLanguage([app.get_id(), win.get_wm_class(),
            win.get_sandboxed_app_id()], win.get_pid(), exported);
        if (serial !== this._serial)
            return [];
        this._tr = translator(lang);

        const menus = exported ?? this._expand(profile?.menus ?? GENERIC_MENUS);

        const labels = menus.map(m => m.label.toLowerCase());
        if (!labels.some(l => WINDOW_MENU_LABELS.includes(l))) {
            const helpIdx = labels.findIndex(l => HELP_MENU_LABELS.includes(l));
            const windowMenu = {label: this._tr('Window'), children: [], load: async () => this._windowMenu()};
            windowMenu.children = this._windowMenu(win, app);
            menus.splice(helpIdx >= 0 ? helpIdx : menus.length, 0, windowMenu);
        }

        return [this._appMenu(win, app, profile), ...menus];
    }

    _onExportedLayoutUpdated() {
        // Refresh an open menu in place (JetBrains fills its menus only
        // after AboutToShow); if none is open, rebuild the whole bar.
        const open = this._buttons.find(b => b.menu?.isOpen);
        if (open)
            open.reload();
        else
            this._queueRebuild(150);
    }

    // ---- app and window menus ----------------------------------------------

    _appMenu(win, app, profile) {
        const name = shortAppName(app.get_name());
        const children = [
            {label: this._tr('About %s', name), activate: () => this._about(app, profile)},
        ];

        const settings = profile?.settings ??
            (this._gtkClient?.hasAction('app.preferences') ? {action: 'app.preferences'} : null);
        if (settings) {
            children.push({separator: true}, {
                label: this._tr('Settings…'),
                shortcut: settings.keys ?? null,
                activate: () => this._runSpec(settings),
            });
        }

        children.push(
            {separator: true},
            {label: this._tr('Hide %s', name), shortcut: 'Super+H', activate: () => {
                for (const w of app.get_windows())
                    w.minimize();
            }},
            {label: this._tr('Hide Others'), activate: () => {
                const ws = global.workspace_manager.get_active_workspace();
                for (const w of ws.list_windows()) {
                    if (this._tracker.get_window_app(w) !== app && w.can_minimize())
                        w.minimize();
                }
            }},
            {label: this._tr('Show All'), activate: () => {
                const ws = global.workspace_manager.get_active_workspace();
                for (const w of ws.list_windows())
                    w.unminimize();
            }},
            {separator: true},
            {label: this._tr('Quit %s', name), shortcut: 'Ctrl+Q', activate: () => app.request_quit()},
        );

        return {label: name, bold: true, children};
    }

    _windowMenu(win = this._window, app = this._app) {
        if (!win || !app)
            return [];
        const time = () => global.get_current_time();
        const items = [];

        items.push({label: this._tr('Minimize'), enabled: win.can_minimize(),
            activate: () => win.minimize()});
        if (win.is_maximized()) {
            items.push({label: this._tr('Restore Size'), activate: () => win.unmaximize()});
        } else {
            items.push({label: this._tr('Maximize'), enabled: win.can_maximize(),
                activate: () => win.maximize()});
        }
        items.push({label: this._tr('Full Screen'), toggle: 'check', toggled: win.is_fullscreen(),
            activate: () => (win.is_fullscreen() ? win.unmake_fullscreen() : win.make_fullscreen())});
        items.push({label: this._tr('Center'), enabled: win.allows_move() && !win.is_maximized(),
            activate: () => this._centerWindow(win)});

        items.push({separator: true});
        items.push({label: this._tr('Always on Top'), toggle: 'check', toggled: win.is_above(),
            activate: () => (win.is_above() ? win.unmake_above() : win.make_above())});

        if (Main.sessionMode.hasWorkspaces) {
            items.push({label: this._tr('On All Workspaces'), toggle: 'check',
                toggled: win.is_on_all_workspaces(),
                enabled: !win.is_always_on_all_workspaces(),
                activate: () => (win.is_on_all_workspaces() ? win.unstick() : win.stick())});

            const ws = win.get_workspace();
            if (ws && !win.is_on_all_workspaces()) {
                const left = ws.get_neighbor(Meta.MotionDirection.LEFT);
                const right = ws.get_neighbor(Meta.MotionDirection.RIGHT);
                if (left !== ws) {
                    items.push({label: this._tr('Move to Workspace on the Left'), shortcut: 'Super+Shift+PgUp',
                        activate: () => win.change_workspace(left)});
                }
                if (right !== ws) {
                    items.push({label: this._tr('Move to Workspace on the Right'), shortcut: 'Super+Shift+PgDn',
                        activate: () => win.change_workspace(right)});
                }
            }
        }

        const display = global.display;
        const nMonitors = display.get_n_monitors();
        if (nMonitors > 1) {
            const current = win.get_monitor();
            items.push({separator: true});
            for (let i = 0; i < nMonitors; i++) {
                if (i === current)
                    continue;
                items.push({label: this._tr('Move to Display %s', i + 1),
                    activate: () => win.move_to_monitor(i)});
            }
        }

        if (app.can_open_new_window()) {
            items.push({separator: true});
            items.push({label: this._tr('New Window'), activate: () => app.open_new_window(-1)});
        }

        const windows = app.get_windows().filter(w => !w.skip_taskbar);
        if (windows.length) {
            items.push({separator: true});
            for (const w of windows) {
                items.push({
                    label: w.get_title() || app.get_name(),
                    toggle: 'check',
                    toggled: w === win,
                    activate: () => Main.activateWindow(w, time()),
                });
            }
        }

        items.push({separator: true});
        items.push({label: this._tr('Close Window'), enabled: win.can_close(),
            activate: () => win.delete(time())});
        return items;
    }

    _centerWindow(win) {
        if (win.is_maximized())
            return;
        const area = win.get_work_area_current_monitor();
        const frame = win.get_frame_rect();
        win.move_frame(true,
            area.x + Math.round((area.width - frame.width) / 2),
            area.y + Math.round((area.height - frame.height) / 2));
    }

    _about(app, profile) {
        if (profile?.about) {
            this._runSpec(profile.about);
            return;
        }
        if (this._gtkClient?.hasAction('app.about')) {
            this._gtkClient.activateAction('app.about');
            return;
        }
        new AppAboutDialog(app, this._tr).open();
    }

    // ---- actions -----------------------------------------------------------

    /** Turn the short notation from profiles.js into menu nodes. */
    _expand(specs) {
        return specs.map(spec => {
            if (spec === '-')
                return {separator: true};
            if (spec.children)
                return {label: this._tr(spec.label), children: this._expand(spec.children)};
            return {
                label: this._tr(spec.label),
                shortcut: spec.shortcut ?? spec.keys ?? null,
                enabled: spec.enabled ?? true,
                activate: () => this._runSpec(spec),
            };
        });
    }

    _launchContext() {
        return global.create_app_launch_context(0, -1);
    }

    _runSpec(spec) {
        const app = this._app;
        try {
            if (spec.keys) {
                this._sendKeys(spec.keys);
            } else if (spec.uri) {
                Gio.AppInfo.launch_default_for_uri(spec.uri, this._launchContext());
            } else if (spec.launch) {
                app?.get_app_info()?.launch_uris([spec.launch], this._launchContext());
            } else if (spec.action) {
                this._gtkClient?.activateAction(spec.action);
            } else if (spec.run) {
                spec.run(this._context());
            }
        } catch (e) {
            Main.notifyError(this._tr('Menu Bar'), this._tr('Could not run “%s”: %s', this._tr(spec.label ?? ''), e.message));
        }
    }

    _context() {
        return {
            window: this._window,
            app: this._app,
            keys: k => this._sendKeys(k),
            spawn: argv => Util.spawn(argv),
            openFolder: dir => {
                const path = GLib.get_user_special_dir(GLib.UserDirectory[`DIRECTORY_${dir}`]);
                if (path)
                    Gio.AppInfo.launch_default_for_uri(Gio.File.new_for_path(path).get_uri(), this._launchContext());
            },
        };
    }

    /**
     * Send a shortcut to the window that was focused when the menu opened.
     * Wait until the menu releases its keyboard grab and the window gets
     * focus back.
     */
    _sendKeys(keys) {
        const win = this._window;
        let tries = 0;
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 30, () => {
            tries++;
            if (Main.modalCount > 0 && tries < 30)
                return GLib.SOURCE_CONTINUE;
            if (win && global.display.focus_window?.find_root_ancestor() !== win) {
                if (tries === 1 || tries % 5 === 0)
                    Main.activateWindow(win, global.get_current_time());
                if (tries < 30)
                    return GLib.SOURCE_CONTINUE;
            }
            try {
                this._keys?.send(keys);
            } catch (e) {
                log(e.message);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _activate(node) {
        if (!node.activate)
            return;
        try {
            node.activate();
        } catch (e) {
            logError(e, 'fedora-menubar');
        }
    }

    // ---- filling the PopupMenu ----------------------------------------------

    fillMenu(menu, children, depth = 0) {
        menu.removeAll();
        this._fillInto(menu, children, depth);
        if (menu.isEmpty()) {
            const empty = new PopupMenu.PopupMenuItem('…', {reactive: false});
            menu.addMenuItem(empty);
        }
    }

    _fillInto(menu, children, depth) {
        const visible = children.filter(c => c.visible !== false);
        const reserveOrnament = visible.some(c => c.toggle);

        for (const c of visible) {
            if (c.separator) {
                menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            } else if (Array.isArray(c.children)) {
                if (depth === 0) {
                    const sub = new PopupMenu.PopupSubMenuMenuItem(c.label);
                    sub.add_style_class_name('fmb-submenu-item');
                    this.fillMenu(sub.menu, c.children, depth + 1);
                    sub.setSensitive(c.enabled !== false);
                    sub.menu.connect('open-state-changed', (_m, open) => {
                        if (!open) {
                            c.onClose?.();
                            return;
                        }
                        c.load?.().then(ch => {
                            if (sub.menu?.isOpen && signature(ch) !== signature(c.children)) {
                                c.children = ch;
                                this.fillMenu(sub.menu, ch, depth + 1);
                            }
                        }).catch(() => {});
                    });
                    menu.addMenuItem(sub);
                } else {
                    // GNOME does not handle nested submenus well, so deeper
                    // levels are shown as a section with a heading.
                    menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(c.label));
                    this._fillInto(menu, c.children, depth + 1);
                }
            } else {
                const item = new ActionItem(c, reserveOrnament);
                item.connect('activate', () => this._activate(c));
                menu.addMenuItem(item);
            }
        }
    }

    _onDestroy() {
        if (this._rebuildId)
            GLib.source_remove(this._rebuildId);
        this._rebuildId = 0;
        this._serial++;
        if (this._reflowId)
            global.compositor.get_laters().remove(this._reflowId);
        this._reflowId = 0;
        for (const actor of [Main.panel, Main.panel._centerBox, Main.panel._leftBox, Main.panel._rightBox])
            actor.disconnectObject(this);
        for (const b of this._buttons)
            b.destroy();
        this._buttons = [];
        this.overflow.destroy();
        this._dropClients();
        this._keys?.destroy();
        this._keys = null;
        this._registrar = null;
    }
});
