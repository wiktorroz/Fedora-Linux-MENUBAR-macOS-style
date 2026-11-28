// Fedora Menu Bar - a macOS-style global menu bar for GNOME Shell.
//
//  ┌──────────────────────────────────────────────────────────────────────────┐
//  │ [f] ●∙ Brave File Edit View … Window Help     Oct 20 16:07     品 ᛒ 🔊 ⏻ │
//  └──────────────────────────────────────────────────────────────────────────┘
//   │   │  └ MenuBar (menuBar.js)
//   │   └ workspace dots (the original Activities button)
//   └ FedoraButton (fedoraMenu.js) - like the Apple menu, always at the far left,
//     so that app menus never collide with the system indicators on the right.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {AppMenuRegistrar} from './registrar.js';
import {MenuBar} from './menuBar.js';
import {FedoraButton} from './fedoraMenu.js';
import {FullscreenReveal} from './fullscreenReveal.js';

const PANEL_CLASS = 'fmb-panel';

export default class FedoraMenuBarExtension extends Extension {
    enable() {
        const panel = Main.panel;
        panel.add_style_class_name(PANEL_CLASS);

        this._registrar = new AppMenuRegistrar();

        // App menus: right after the workspace dots.
        this._menuBar = new MenuBar(this._registrar);
        panel._leftBox.insert_child_at_index(this._menuBar, 0);

        // Fedora logo at the far left, before the workspace dots.
        this._fedora = new FedoraButton(this.path);
        panel.addToStatusArea(`${this.uuid}-fedora`, this._fedora, 0, 'left');
        this._placeMenuBar();

        // The extension stays enabled on the lock screen (session-modes) so the
        // registrar does not lose menus registered by apps. The menus
        // themselves are hidden while the session is locked.
        Main.sessionMode.connectObject('updated', () => this._syncLocked(), this);
        this._syncLocked();

        // Full screen: holding the pointer at the top edge reveals the bar.
        this._reveal = new FullscreenReveal();
    }

    _placeMenuBar() {
        // Order in the left box: [Fedora] [workspace dots] [app menus].
        // The panel re-adds the Activities button at the end of the left box
        // on every session mode change, so restore the order each time.
        const left = Main.panel._leftBox;
        const fedora = this._fedora?.container;
        const activities = Main.panel.statusArea.activities?.container;

        // Put each actor right after the previous one (or first in the box).
        let anchor = null;
        for (const actor of [fedora, activities, this._menuBar]) {
            if (actor?.get_parent() !== left)
                continue;
            if (anchor)
                left.set_child_above_sibling(actor, anchor);
            else
                left.set_child_below_sibling(actor, null);
            anchor = actor;
        }
    }

    _syncLocked() {
        this._placeMenuBar();
        const visible = !Main.sessionMode.isLocked;
        this._menuBar.visible = visible;
        this._fedora.container.visible = visible;
        if (!visible)
            this._fedora.menu.close();
    }

    disable() {
        Main.sessionMode.disconnectObject(this);

        this._reveal?.destroy();
        this._reveal = null;

        this._fedora?.destroy();
        this._fedora = null;

        this._menuBar?.destroy();
        this._menuBar = null;

        this._registrar?.destroy();
        this._registrar = null;

        Main.panel.remove_style_class_name(PANEL_CLASS);
    }
}
