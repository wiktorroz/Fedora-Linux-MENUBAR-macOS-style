// Dialogs: "About This Computer", "About <app>", "Force Quit".

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';

import {_} from './i18n.js';

const VERTICAL = Clutter.Orientation.VERTICAL;

function readFile(path) {
    try {
        const [ok, bytes] = GLib.file_get_contents(path);
        return ok ? new TextDecoder().decode(bytes).trim() : '';
    } catch {
        return '';
    }
}

function formatBytes(bytes) {
    const gib = bytes / 1024 ** 3;
    if (gib >= 1000)
        return `${(gib / 1024).toFixed(1)} TB`;
    return `${gib >= 10 ? Math.round(gib) : gib.toFixed(1)} GB`;
}

function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor(seconds % 86400 / 3600);
    const m = Math.floor(seconds % 3600 / 60);
    const parts = [];
    if (d)
        parts.push(_('%s d', d));
    if (h)
        parts.push(_('%s h', h));
    parts.push(_('%s min', m));
    return parts.join(' ');
}

function runCommand(argv) {
    return new Promise(resolve => {
        try {
            const proc = Gio.Subprocess.new(argv,
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            proc.communicate_utf8_async(null, null, (p, res) => {
                try {
                    const [, out] = p.communicate_utf8_finish(res);
                    resolve(out ?? '');
                } catch {
                    resolve('');
                }
            });
        } catch {
            resolve('');
        }
    });
}

export function systemInfo() {
    const cpuinfo = readFile('/proc/cpuinfo');
    const cpuModel = (cpuinfo.match(/^model name\s*:\s*(.+)$/m)?.[1] ?? _('unknown'))
        .replace(/\((R|TM)\)/g, '').replace(/ CPU/, '').replace(/\s+/g, ' ')
        .replace(/ \d+-Core Processor$/, '');
    const threads = (cpuinfo.match(/^processor\s*:/gm) ?? []).length;

    const memKb = parseInt(readFile('/proc/meminfo').match(/^MemTotal:\s*(\d+)/m)?.[1] ?? '0');

    let disk = '';
    try {
        const fsInfo = Gio.File.new_for_path('/').query_filesystem_info('filesystem::size,filesystem::free', null);
        const size = fsInfo.get_attribute_uint64('filesystem::size');
        const free = fsInfo.get_attribute_uint64('filesystem::free');
        disk = _('%s (%s free)', formatBytes(size), formatBytes(free));
    } catch {}

    const vendor = readFile('/sys/class/dmi/id/sys_vendor');
    const product = readFile('/sys/class/dmi/id/product_name');
    const model = [vendor, product].filter(s => s && !/to be filled|default string|system product/i.test(s)).join(' ');

    const displays = [];
    const n = global.display.get_n_monitors();
    for (let i = 0; i < n; i++) {
        const geo = global.display.get_monitor_geometry(i);
        const scale = global.display.get_monitor_scale(i);
        displays.push(`${Math.round(geo.width * scale)}×${Math.round(geo.height * scale)}` +
            (scale !== 1 ? ` ${_('(scale %s%)', Math.round(scale * 100))}` : ''));
    }

    return {
        os: GLib.get_os_info('PRETTY_NAME') ?? 'Fedora Linux',
        osName: GLib.get_os_info('NAME') ?? 'Fedora Linux',
        osVersion: GLib.get_os_info('VERSION') ?? '',
        hostname: GLib.get_host_name(),
        model,
        cpu: threads ? `${cpuModel}\u00a0×\u00a0${threads}` : cpuModel,
        memory: memKb ? formatBytes(memKb * 1024) : '',
        disk,
        displays: displays.join(', '),
        kernel: readFile('/proc/sys/kernel/osrelease'),
        gnome: Config.PACKAGE_VERSION,
        session: GLib.getenv('XDG_SESSION_TYPE') === 'x11' ? 'X11' : 'Wayland',
        uptime: formatUptime(parseFloat(readFile('/proc/uptime').split(' ')[0] || '0')),
    };
}

async function gpuNames() {
    const out = await runCommand(['lspci', '-mm']);
    return out.split('\n')
        .filter(l => /"(VGA compatible controller|3D controller|Display controller)"/.test(l))
        .map(l => {
            const f = [...l.matchAll(/"([^"]*)"/g)].map(m => m[1]);
            const vendor = (f[1] ?? '')
                .replace(/Advanced Micro Devices, Inc\. \[AMD\/ATI\]/, 'AMD')
                .replace(/ Corporation| Corp\.|, Inc\./g, '');
            const dev = (f[2] ?? '').replace(/^.*\[(.+)\]$/, '$1');
            return `${vendor} ${dev}`.trim();
        });
}

function infoGrid(rows) {
    const grid = new St.Widget({
        layout_manager: new Clutter.GridLayout({column_spacing: 18, row_spacing: 6}),
        style_class: 'fmb-info-grid',
        x_align: Clutter.ActorAlign.CENTER,
    });
    const layout = grid.layout_manager;
    const labels = {};
    rows.forEach(([key, title, value], i) => {
        layout.attach(new St.Label({text: title, style_class: 'fmb-info-key',
            x_align: Clutter.ActorAlign.END}), 0, i, 1, 1);
        const v = new St.Label({text: value || '—', style_class: 'fmb-info-value'});
        v.clutter_text.line_wrap = true;
        v.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        layout.attach(v, 1, i, 1, 1);
        labels[key] = v;
    });
    return [grid, labels];
}

// ---------------------------------------------------------------------------

export const AboutSystemDialog = GObject.registerClass(
class FmbAboutSystemDialog extends ModalDialog.ModalDialog {
    _init(extensionPath) {
        super._init({styleClass: 'fmb-about-dialog'});

        const info = systemInfo();
        const box = new St.BoxLayout({orientation: VERTICAL, style_class: 'fmb-about-box',
            x_expand: true});

        box.add_child(new St.Icon({
            gicon: Gio.FileIcon.new(Gio.File.new_for_path(`${extensionPath}/icons/fedora-logo-color.svg`)),
            icon_size: 96,
            style_class: 'fmb-about-logo',
            x_align: Clutter.ActorAlign.CENTER,
        }));
        box.add_child(new St.Label({text: info.osName, style_class: 'fmb-about-title',
            x_align: Clutter.ActorAlign.CENTER}));
        box.add_child(new St.Label({text: _('Version %s', info.osVersion), style_class: 'fmb-about-subtitle',
            x_align: Clutter.ActorAlign.CENTER}));

        const [grid, labels] = infoGrid([
            ['host', _('Computer Name'), info.hostname],
            ['model', _('Model'), info.model],
            ['cpu', _('Processor'), info.cpu],
            ['gpu', _('Graphics'), _('checking…')],
            ['mem', _('Memory'), info.memory],
            ['disk', _('Disk'), info.disk],
            ['displays', _('Display'), info.displays],
            ['kernel', _('Kernel'), `Linux ${info.kernel}`],
            ['gnome', _('Desktop'), `GNOME ${info.gnome} (${info.session})`],
            ['uptime', _('Uptime'), info.uptime],
        ]);
        box.add_child(grid);
        this.contentLayout.add_child(box);

        gpuNames().then(names => {
            if (labels.gpu.get_stage())
                labels.gpu.text = names.length ? names.join('\n') : '—';
        });

        this.setButtons([
            {
                label: _('System Settings…'),
                action: () => {
                    this.close();
                    Util.spawn(['gnome-control-center', 'system']);
                },
            },
            {
                label: _('Close'),
                action: () => this.close(),
                key: Clutter.KEY_Escape,
                default: true,
            },
        ]);
    }
});

// ---------------------------------------------------------------------------

export const AppAboutDialog = GObject.registerClass(
class FmbAppAboutDialog extends ModalDialog.ModalDialog {
    _init(app, _) {
        super._init({styleClass: 'fmb-about-dialog'});

        const box = new St.BoxLayout({orientation: VERTICAL, style_class: 'fmb-about-box',
            x_expand: true});
        const icon = app.create_icon_texture(96);
        icon.x_align = Clutter.ActorAlign.CENTER;
        box.add_child(icon);
        box.add_child(new St.Label({text: app.get_name(), style_class: 'fmb-about-title',
            x_align: Clutter.ActorAlign.CENTER}));

        const desc = app.get_description();
        if (desc) {
            const l = new St.Label({text: desc, style_class: 'fmb-about-subtitle',
                x_align: Clutter.ActorAlign.CENTER});
            l.clutter_text.line_wrap = true;
            box.add_child(l);
        }

        const appInfo = app.get_app_info();
        const id = (app.get_id() ?? '').replace(/\.desktop$/, '');
        const [grid] = infoGrid([
            ['id', _('Identifier'), id],
            ['exec', _('Command'), appInfo?.get_commandline() ?? ''],
            ['pid', _('Processes (PID)'), app.get_pids().join(', ')],
            ['windows', _('Windows'), String(app.get_n_windows())],
        ]);
        box.add_child(grid);
        this.contentLayout.add_child(box);

        const buttons = [];
        if (appInfo && GLib.find_program_in_path('gnome-software')) {
            buttons.push({
                label: _('Show in Software'),
                action: () => {
                    this.close();
                    Util.spawn(['gnome-software', `--details=${id}`]);
                },
            });
        }
        buttons.push({label: _('Close'), action: () => this.close(),
            key: Clutter.KEY_Escape, default: true});
        this.setButtons(buttons);
    }
});

// ---------------------------------------------------------------------------

export const ForceQuitDialog = GObject.registerClass(
class FmbForceQuitDialog extends ModalDialog.ModalDialog {
    _init() {
        super._init({styleClass: 'fmb-forcequit-dialog'});

        const box = new St.BoxLayout({orientation: VERTICAL, style_class: 'fmb-forcequit-box',
            x_expand: true});
        box.add_child(new St.Label({text: _('Force Quit Applications'),
            style_class: 'fmb-about-title'}));
        const hint = new St.Label({
            text: _('If an app is not responding, select it in the list and click “Force Quit”. Any unsaved changes will be lost.'),
            style_class: 'fmb-about-subtitle',
        });
        hint.clutter_text.line_wrap = true;
        box.add_child(hint);

        const list = new St.BoxLayout({orientation: VERTICAL, style_class: 'fmb-forcequit-list'});
        const scroll = new St.ScrollView({
            style_class: 'fmb-forcequit-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            child: list,
        });
        box.add_child(scroll);
        this.contentLayout.add_child(box);

        this._selected = null;
        this._rows = [];
        const apps = Shell.AppSystem.get_default().get_running();
        for (const app of apps) {
            const row = new St.Button({style_class: 'fmb-forcequit-row', x_expand: true,
                x_align: Clutter.ActorAlign.FILL, can_focus: true, toggle_mode: true});
            const rowBox = new St.BoxLayout({style_class: 'fmb-forcequit-row-box',
                x_expand: true, x_align: Clutter.ActorAlign.START});
            rowBox.add_child(app.create_icon_texture(24));
            rowBox.add_child(new St.Label({text: app.get_name(), y_align: Clutter.ActorAlign.CENTER}));
            row.child = rowBox;
            row.connect('clicked', () => this._select(app, row));
            list.add_child(row);
            this._rows.push(row);
        }
        if (!apps.length)
            list.add_child(new St.Label({text: _('No running applications.')}));

        this.addButton({label: _('Cancel'), action: () => this.close(), key: Clutter.KEY_Escape});
        this._killButton = this.addButton({label: _('Force Quit'), action: () => this._kill(), default: true});
        this._killButton.reactive = false;
    }

    _select(app, row) {
        for (const r of this._rows)
            r.checked = r === row;
        this._selected = app;
        this._killButton.reactive = true;
    }

    _kill() {
        const app = this._selected;
        if (!app)
            return;
        const pids = app.get_pids();
        if (pids.length)
            Util.spawn(['kill', '-KILL', ...pids.map(String)]);
        else
            app.get_windows().forEach(w => w.kill());
        this.close();
    }
});
