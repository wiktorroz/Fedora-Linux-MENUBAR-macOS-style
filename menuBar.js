// Pasek menu aktywnej aplikacji (lewa strona górnego paska), w stylu macOS:
//
//   [kropki obszarów]  Brave  Plik  Edycja  Widok  Historia  …  Okno  Pomoc
//
// Źródła menu, w kolejności:
//   1. org.gtk.Menus  - menubar wyeksportowany przez aplikację GTK,
//   2. com.canonical.dbusmenu przez nasz AppMenu.Registrar
//      (Brave/Chromium na X11, Electron, JetBrains, Qt, ...),
//   3. profil z profiles.js (skróty klawiszowe wysyłane do okna),
//   4. menu ogólne (Plik/Edycja).
// Menu aplikacji (pogrubiona nazwa) i "Okno" są zawsze budowane natywnie.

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
import {_} from './i18n.js';

/** Sygnatura zawartości menu - przebudowujemy tylko, gdy coś się zmieniło. */
function signature(children) {
    return JSON.stringify(children ?? [], (k, v) => (typeof v === 'function' ? undefined : v));
}

// Names of the "Window" / "Help" menus that apps may export themselves
// (in any language), so that we do not add a second "Window" menu.
const WINDOW_MENU_LABELS = ['window', 'okno', 'okna', _('Window').toLowerCase()];
const HELP_MENU_LABELS = ['help', 'pomoc', _('Help').toLowerCase()];

// ---------------------------------------------------------------------------
// Pozycje menu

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
            log(`fedora-menubar: ładowanie menu "${this._node.label}": ${e.message}`);
        }
    }
});

// ---------------------------------------------------------------------------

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

        this.connect('destroy', this._onDestroy.bind(this));
        this._queueRebuild();
    }

    // ---- przebudowa ----------------------------------------------------------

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

        // Nie przebudowuj w trakcie korzystania z menu (np. focus na chwilę
        // przechodzi na okno dialogowe); spróbujemy ponownie po zamknięciu.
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
            this.add_child(button.container ?? button);
            Main.panel.menuManager.addMenu(button.menu);
            button.menu.connect('open-state-changed', (_m, open) => {
                if (!open && this._pendingRebuild && !this._isMenuOpen()) {
                    this._pendingRebuild = false;
                    this._queueRebuild(200);
                }
            });
            this._buttons.push(button);
        }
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

        // 2. dbusmenu przez rejestrator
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

        const menus = exported ?? this._expand(profile?.menus ?? GENERIC_MENUS);

        const labels = menus.map(m => m.label.toLowerCase());
        if (!labels.some(l => WINDOW_MENU_LABELS.includes(l))) {
            const helpIdx = labels.findIndex(l => HELP_MENU_LABELS.includes(l));
            const windowMenu = {label: _('Window'), children: [], load: async () => this._windowMenu()};
            windowMenu.children = this._windowMenu(win, app);
            menus.splice(helpIdx >= 0 ? helpIdx : menus.length, 0, windowMenu);
        }

        return [this._appMenu(win, app, profile), ...menus];
    }

    _onExportedLayoutUpdated() {
        // Otwarte menu odśwież na miejscu (JetBrains wypełnia menu dopiero
        // po AboutToShow), zamknięte - przebuduj cały pasek.
        const open = this._buttons.find(b => b.menu?.isOpen);
        if (open)
            open.reload();
        else
            this._queueRebuild(150);
    }

    // ---- menu aplikacji i okna ---------------------------------------------

    _appMenu(win, app, profile) {
        const name = app.get_name();
        const children = [
            {label: _('About %s', name), activate: () => this._about(app, profile)},
        ];

        const settings = profile?.settings ??
            (this._gtkClient?.hasAction('app.preferences') ? {action: 'app.preferences'} : null);
        if (settings) {
            children.push({separator: true}, {
                label: _('Settings…'),
                shortcut: settings.keys ?? null,
                activate: () => this._runSpec(settings),
            });
        }

        children.push(
            {separator: true},
            {label: _('Hide %s', name), shortcut: 'Super+H', activate: () => {
                for (const w of app.get_windows())
                    w.minimize();
            }},
            {label: _('Hide Others'), activate: () => {
                const ws = global.workspace_manager.get_active_workspace();
                for (const w of ws.list_windows()) {
                    if (this._tracker.get_window_app(w) !== app && w.can_minimize())
                        w.minimize();
                }
            }},
            {label: _('Show All'), activate: () => {
                const ws = global.workspace_manager.get_active_workspace();
                for (const w of ws.list_windows())
                    w.unminimize();
            }},
            {separator: true},
            {label: _('Quit %s', name), shortcut: 'Ctrl+Q', activate: () => app.request_quit()},
        );

        return {label: name, bold: true, children};
    }

    _windowMenu(win = this._window, app = this._app) {
        if (!win || !app)
            return [];
        const time = () => global.get_current_time();
        const items = [];

        items.push({label: _('Minimize'), enabled: win.can_minimize(),
            activate: () => win.minimize()});
        if (win.is_maximized()) {
            items.push({label: _('Restore Size'), activate: () => win.unmaximize()});
        } else {
            items.push({label: _('Maximize'), enabled: win.can_maximize(),
                activate: () => win.maximize()});
        }
        items.push({label: _('Full Screen'), toggle: 'check', toggled: win.is_fullscreen(),
            activate: () => (win.is_fullscreen() ? win.unmake_fullscreen() : win.make_fullscreen())});
        items.push({label: _('Center'), enabled: win.allows_move() && !win.is_maximized(),
            activate: () => this._centerWindow(win)});

        items.push({separator: true});
        items.push({label: _('Always on Top'), toggle: 'check', toggled: win.is_above(),
            activate: () => (win.is_above() ? win.unmake_above() : win.make_above())});

        if (Main.sessionMode.hasWorkspaces) {
            items.push({label: _('On All Workspaces'), toggle: 'check',
                toggled: win.is_on_all_workspaces(),
                enabled: !win.is_always_on_all_workspaces(),
                activate: () => (win.is_on_all_workspaces() ? win.unstick() : win.stick())});

            const ws = win.get_workspace();
            if (ws && !win.is_on_all_workspaces()) {
                const left = ws.get_neighbor(Meta.MotionDirection.LEFT);
                const right = ws.get_neighbor(Meta.MotionDirection.RIGHT);
                if (left !== ws) {
                    items.push({label: _('Move to Workspace on the Left'), shortcut: 'Super+Shift+PgUp',
                        activate: () => win.change_workspace(left)});
                }
                if (right !== ws) {
                    items.push({label: _('Move to Workspace on the Right'), shortcut: 'Super+Shift+PgDn',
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
                items.push({label: _('Move to Display %s', i + 1),
                    activate: () => win.move_to_monitor(i)});
            }
        }

        if (app.can_open_new_window()) {
            items.push({separator: true});
            items.push({label: _('New Window'), activate: () => app.open_new_window(-1)});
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
        items.push({label: _('Close Window'), enabled: win.can_close(),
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
        new AppAboutDialog(app).open();
    }

    // ---- akcje -------------------------------------------------------------

    /** Zamień skrócony zapis z profiles.js na węzły menu. */
    _expand(specs) {
        return specs.map(spec => {
            if (spec === '-')
                return {separator: true};
            if (spec.children)
                return {label: spec.label, children: this._expand(spec.children)};
            return {
                label: spec.label,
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
            Main.notifyError(_('Menu Bar'), _('Could not run “%s”: %s', spec.label ?? '', e.message));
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
     * Wyślij skrót do okna, które było aktywne przy otwieraniu menu. Czekamy,
     * aż menu zwolni przechwycenie klawiatury i okno odzyska fokus.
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

    // ---- wypełnianie PopupMenu ----------------------------------------------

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
                    // GNOME nie obsługuje dobrze zagnieżdżonych podmenu:
                    // głębsze poziomy pokazujemy jako sekcję z nagłówkiem.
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
        for (const b of this._buttons)
            b.destroy();
        this._buttons = [];
        this._dropClients();
        this._keys?.destroy();
        this._keys = null;
        this._registrar = null;
    }
});
