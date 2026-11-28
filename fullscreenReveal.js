// Wysuwanie paska w trybie pełnoekranowym (jak w macOS).
//
// GNOME chowa panel (Main.layoutManager.panelBox, trackFullscreen), gdy na
// głównym monitorze jest okno pełnoekranowe. Wtedy nie da się np. kliknąć
// Okno → Pełny ekran, żeby wrócić (Rhythmbox nie ma własnego wyjścia z tego
// trybu). Tutaj obserwujemy kursor: gdy przytrzyma się przy samej górze ekranu
// ok. 0,5 s, pasek wysuwa się nad oknem; chowa się, gdy kursor zjedzie niżej
// i żadne menu paska nie jest otwarte.

import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const REVEAL_DELAY_MS = 500;   // tyle kursor musi stać przy krawędzi
const POLL_MS = 50;            // częstotliwość sprawdzania kursora
const EDGE_PX = 2;             // jak blisko góry liczy się „sama góra”
const HIDE_MARGIN_PX = 8;      // zapas pod paskiem, zanim zacznie się chować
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
        Main.overview.connectObject('showing', () => this._conceal(false), this);
        Main.sessionMode.connectObject('updated', () => this._sync(), this);
        this._sync();
        console.log('fedora-menubar: wysuwanie paska w pełnym ekranie aktywne');
    }

    get _monitor() {
        return Main.layoutManager.primaryMonitor;
    }

    _inFullscreen() {
        const m = this._monitor;
        return !!m && m.inFullscreen && !Main.overview.visible &&
            !Main.sessionMode.isLocked;
    }

    // Obserwuj kursor tylko wtedy, gdy główny monitor jest w trybie pełnoekranowym.
    _sync() {
        if (this._inFullscreen()) {
            if (!this._watch) {
                console.log('fedora-menubar: pełny ekran – obserwuję górną krawędź');
                this._watch = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
                    const [x, y] = global.get_pointer();
                    this._onPointer(x, y);
                    return GLib.SOURCE_CONTINUE;
                });
            }
        } else {
            if (this._watch)
                console.log('fedora-menubar: koniec pełnego ekranu');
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

        // GNOME mógł w międzyczasie sam przeliczyć widoczność i schować panel.
        if (!Main.layoutManager.panelBox.visible)
            Main.layoutManager.panelBox.visible = true;

        // Pasek wysunięty: trzymaj go, póki kursor jest na nim albo menu jest otwarte.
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
        console.log('fedora-menubar: wysuwam pasek');

        if (!this._unredirectDisabled) {
            // Bez tego okno pełnoekranowe może być wyświetlane bezpośrednio
            // (unredirect / direct scanout) i pasek nie byłby widoczny.
            global.compositor.disable_unredirect();
            this._unredirectDisabled = true;
        }

        const box = Main.layoutManager.panelBox;
        const panel = Main.panel;
        // Przerwanie trwającego chowania wywoła jego onStopped – musi to
        // nastąpić zanim pokażemy panelBox (finish() sprawdza _revealed).
        panel.remove_all_transitions();
        box.visible = true;
        // Animujemy sam panel, a nie panelBox, bo z pozycji panelBox
        // liczone są struty (obszar roboczy) – nie chcemy ich ruszać.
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
                return; // w międzyczasie pasek znów się wysunął
            panel.translation_y = 0;
            // Przywróć to, co ustaliłby sam GNOME (schowany przy pełnym ekranie).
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
