// Fedora logo at the far left of the bar (the counterpart of the macOS Apple menu).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';

import {AboutSystemDialog, ForceQuitDialog} from './dialogs.js';
import {_} from './i18n.js';

function launchDesktop(id, fallbackArgv) {
    const app = Shell.AppSystem.get_default().lookup_app(id);
    if (app)
        app.activate();
    else if (fallbackArgv)
        Util.spawn(fallbackArgv);
}

export const FedoraButton = GObject.registerClass(
class FmbFedoraButton extends PanelMenu.Button {
    _init(extensionPath) {
        super._init(0.0, _('Fedora Menu'), false);
        this._path = extensionPath;
        this.add_style_class_name('fmb-fedora-button');

        this.add_child(new St.Icon({
            gicon: Gio.FileIcon.new(Gio.File.new_for_path(`${extensionPath}/icons/fedora-logo-symbolic.svg`)),
            style_class: 'system-status-icon fmb-fedora-icon',
        }));

        this.menu.actor.add_style_class_name('fmb-menu');
        this._actions = SystemActions.getDefault();
        this._build();
    }

    _add(label, callback, shortcut = null) {
        const item = new PopupMenu.PopupBaseMenuItem({style_class: 'fmb-menu-item'});
        item.add_child(new St.Label({text: label, x_expand: true}));
        if (shortcut)
            item.add_child(new St.Label({text: shortcut, style_class: 'fmb-shortcut'}));
        item.connect('activate', () => {
            Main.overview.hide();
            callback();
        });
        this.menu.addMenuItem(item);
        return item;
    }

    _sep() {
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    }

    _build() {
        const a = this._actions;

        this._add(_('About This Computer'), () => new AboutSystemDialog(this._path).open());
        this._sep();
        this._add(_('System Settings…'), () =>
            launchDesktop('org.gnome.Settings.desktop', ['gnome-control-center']));
        this._add(_('Software…'), () =>
            launchDesktop('org.gnome.Software.desktop', ['gnome-software']));
        this._add(_('System Monitor'), () =>
            launchDesktop('org.gnome.SystemMonitor.desktop', ['gnome-system-monitor']));
        this._add(_('Terminal'), () =>
            launchDesktop('org.gnome.Ptyxis.desktop', ['ptyxis', '--new-window']));
        this._sep();

        this._recentSub = new PopupMenu.PopupSubMenuMenuItem(_('Recent Items'));
        this.menu.addMenuItem(this._recentSub);
        this.menu.connect('open-state-changed', (_m, open) => {
            if (open)
                this._fillRecent();
        });
        this._sep();

        this._add(_('Force Quit…'), () => new ForceQuitDialog().open());
        this._sep();

        this._suspend = this._add(_('Sleep'), () => a.activateSuspend());
        this._restart = this._add(_('Restart…'), () => a.activateRestart());
        this._power = this._add(_('Shut Down…'), () => a.activatePowerOff());
        this._sep();

        this._lock = this._add(_('Lock Screen'), () => a.activateLockScreen(), 'Super+L');
        const user = GLib.get_real_name() || GLib.get_user_name();
        this._logout = this._add(_('Log Out %s…', user), () => a.activateLogout(), 'Ctrl+Alt+Del');

        const bind = (item, prop) => {
            a.bind_property(prop, item, 'visible', GObject.BindingFlags.SYNC_CREATE);
        };
        bind(this._suspend, 'can-suspend');
        bind(this._restart, 'can-restart');
        bind(this._power, 'can-power-off');
        bind(this._lock, 'can-lock-screen');
        bind(this._logout, 'can-logout');
    }

    _fillRecent() {
        const menu = this._recentSub.menu;
        menu.removeAll();

        // Recently used apps (from GNOME usage statistics)
        const usage = Shell.AppUsage.get_default();
        const apps = usage.get_most_used().slice(0, 5);
        if (apps.length) {
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Applications')));
            for (const app of apps) {
                const item = new PopupMenu.PopupImageMenuItem(app.get_name(), app.get_icon());
                item.connect('activate', () => app.activate());
                menu.addMenuItem(item);
            }
        }

        // Recent documents (~/.local/share/recently-used.xbel)
        const docs = this._recentFiles(6);
        if (docs.length) {
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Documents')));
            for (const {uri, name, icon} of docs) {
                const item = new PopupMenu.PopupImageMenuItem(name, icon);
                item.connect('activate', () => {
                    try {
                        Gio.AppInfo.launch_default_for_uri(uri, global.create_app_launch_context(0, -1));
                    } catch (e) {
                        Main.notifyError(_('Could not open the file'), e.message);
                    }
                });
                menu.addMenuItem(item);
            }
        }

        if (menu.isEmpty())
            menu.addMenuItem(new PopupMenu.PopupMenuItem(_('None'), {reactive: false}));
    }

    _recentFiles(limit) {
        const path = GLib.build_filenamev([GLib.get_user_data_dir(), 'recently-used.xbel']);
        const bookmarks = new GLib.BookmarkFile();
        try {
            bookmarks.load_from_file(path);
        } catch {
            return [];
        }
        return bookmarks.get_uris()
            .map(uri => {
                let modified = 0;
                try {
                    modified = bookmarks.get_modified_date_time(uri).to_unix();
                } catch {}
                return {uri, modified};
            })
            .filter(({uri}) => {
                const file = Gio.File.new_for_uri(uri);
                return !file.is_native() || file.query_exists(null);
            })
            .sort((x, y) => y.modified - x.modified)
            .slice(0, limit)
            .map(({uri}) => {
                const file = Gio.File.new_for_uri(uri);
                let mime = 'application/octet-stream';
                try {
                    mime = bookmarks.get_mime_type(uri) ?? mime;
                } catch {}
                return {
                    uri,
                    name: file.get_basename() ?? uri,
                    icon: Gio.content_type_get_symbolic_icon(mime),
                };
            });
    }
});
