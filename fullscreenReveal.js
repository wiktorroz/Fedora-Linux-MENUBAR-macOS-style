// Slide-down bar in full screen mode (like in macOS).
//
// GNOME hides the panel (Main.layoutManager.panelBox, trackFullscreen) while
// a window is full screen on the primary monitor. Then there is no way to
// click e.g. Window → Full Screen to get back (Rhythmbox has no way of its own
// to leave that mode). So we watch the pointer: when it rests at the very top
// of the screen for about 0.5 s, the bar slides down over the window; it hides
// again when the pointer moves lower and no menu of the bar is open.

import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const REVEAL_DELAY_MS = 500;   // how long the pointer must rest at the edge
const POLL_MS = 50;            // how often the pointer is checked
const EDGE_PX = 2;             // how close to the top counts as "the very top"
const HIDE_MARGIN_PX = 8;      // margin below the bar before it starts hiding
const HIDE_DELAY_MS = 300;
const ANIM_MS = 180;

export class FullscreenReveal {
    constructor() {
        this._watch = 0;
        this._revealTimer = 0;
        this._hideTimer = 0;
        this._revealed = false;
        this._unredirectDisabled = false;

        global.display.connectObject('in-fullscreen-changed',
            () => this._sync(), this);
        Main.layoutManager.connectObject('monitors-changed',
            () => this._sync(), this);
        Main.overview.connectObject(
            'showing', () => this._conceal(false),
            'hidden', () => this._sync(),
            this);
        Main.sessionMode.connectObject('updated', () => this._sync(), this);
        this._sync();
    }

    get _monitor() {
        return Main.layoutManager.primaryMonitor;
    }

    _inFullscreen() {
        const m = this._monitor;
        return !!m && m.inFullscreen && !Main.overview.visible &&
            !Main.sessionMode.isLocked;
    }

    // Watch the pointer only while the primary monitor is in full screen.
    _sync() {
        if (this._inFullscreen()) {
            if (!this._watch) {
                this._watch = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
                    const [x, y] = global.get_pointer();
                    this._onPointer(x, y);
                    return GLib.SOURCE_CONTINUE;
                });
            }
        } else {
            this._stopWatch();
            this._cancelTimers();
            this._conceal(false);
        }
    }

    _stopWatch() {
        if (this._watch)
            GLib.source_remove(this._watch);
        this._watch = 0;
    }

    _cancelTimers() {
        if (this._revealTimer)
            GLib.source_remove(this._revealTimer);
        this._revealTimer = 0;
        if (this._hideTimer)
            GLib.source_remove(this._hideTimer);
        this._hideTimer = 0;
    }

    _onPointer(x, y) {
        const m = this._monitor;
        if (!m || !this._inFullscreen())
            return;
        const onMonitorX = x >= m.x && x < m.x + m.width;

        if (!this._revealed) {
            const atEdge = onMonitorX && y <= m.y + EDGE_PX - 1;
            if (atEdge && !this._revealTimer) {
                this._revealTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT,
                    REVEAL_DELAY_MS, () => {
                        this._revealTimer = 0;
                        const [px, py] = global.get_pointer();
                        const mm = this._monitor;
                        if (mm && this._inFullscreen() &&
                            px >= mm.x && px < mm.x + mm.width &&
                            py <= mm.y + EDGE_PX - 1)
                            this._reveal();
                        return GLib.SOURCE_REMOVE;
                    });
            } else if (!atEdge && this._revealTimer) {
                GLib.source_remove(this._revealTimer);
                this._revealTimer = 0;
            }
            return;
        }

        // GNOME may have recomputed visibility in the meantime and hidden the panel.
        if (!Main.layoutManager.panelBox.visible)
            Main.layoutManager.panelBox.visible = true;

        // Bar revealed: keep it while the pointer is on it or a menu is open.
        const panelBottom = m.y + Main.layoutManager.panelBox.height + HIDE_MARGIN_PX;
        const keep = (onMonitorX && y <= panelBottom) || this._menuOpen();
        if (keep) {
            if (this._hideTimer) {
                GLib.source_remove(this._hideTimer);
                this._hideTimer = 0;
            }
        } else if (!this._hideTimer) {
            this._hideTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT,
                HIDE_DELAY_MS, () => {
                    this._hideTimer = 0;
                    if (!this._menuOpen())
                        this._conceal(true);
                    return GLib.SOURCE_REMOVE;
                });
        }
    }

    _menuOpen() {
        return !!Main.panel.menuManager.activeMenu;
    }

    _reveal() {
        if (this._revealed)
            return;
        this._revealed = true;

        if (!this._unredirectDisabled) {
            // Without this the full screen window may be shown directly
            // (unredirect / direct scanout) and the bar would not be visible.
            global.compositor.disable_unredirect();
            this._unredirectDisabled = true;
        }

        const box = Main.layoutManager.panelBox;
        const panel = Main.panel;
        // Interrupting a running hide animation fires its onStopped - this
        // must happen before we show panelBox (finish() checks _revealed).
        panel.remove_all_transitions();
        box.visible = true;
        // Animate the panel itself, not panelBox: struts (the work area) are
        // computed from panelBox's position and we do not want to touch them.
        panel.translation_y = -box.height;
        panel.ease({
            translation_y: 0,
            duration: ANIM_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    _conceal(animate) {
        if (this._hideTimer) {
            GLib.source_remove(this._hideTimer);
            this._hideTimer = 0;
        }
        if (!this._revealed)
            return;
        this._revealed = false;

        const panel = Main.panel;
        const box = Main.layoutManager.panelBox;
        const finish = () => {
            if (this._revealed)
                return; // the bar was revealed again in the meantime
            panel.translation_y = 0;
            // Restore what GNOME itself would decide (hidden in full screen).
            if (Main.layoutManager._updateVisibility)
                Main.layoutManager._updateVisibility();
            else
                box.visible = !this._inFullscreen();
            if (this._unredirectDisabled) {
                global.compositor.enable_unredirect();
                this._unredirectDisabled = false;
            }
        };

        panel.remove_all_transitions();
        if (animate && this._inFullscreen()) {
            panel.ease({
                translation_y: -box.height,
                duration: ANIM_MS,
                mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onStopped: finish,
            });
        } else {
            finish();
        }
    }

    destroy() {
        global.display.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        this._stopWatch();
        this._cancelTimers();
        this._conceal(false);
    }
}
