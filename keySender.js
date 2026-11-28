// Wysyłanie skrótów klawiszowych do aktywnego okna przez wirtualną klawiaturę
// Mutter-a. Dzięki temu aplikacje, które nie eksportują swojego menu przez
// DBus (Firefox, Pliki, Steam, Discord, ...), też dostają działające menu.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

const MODIFIERS = {
    ctrl: Clutter.KEY_Control_L,
    control: Clutter.KEY_Control_L,
    primary: Clutter.KEY_Control_L,
    shift: Clutter.KEY_Shift_L,
    alt: Clutter.KEY_Alt_L,
    super: Clutter.KEY_Super_L,
    meta: Clutter.KEY_Super_L,
};

const KEY_ALIASES = {
    '+': 'plus',
    '?': 'question',
    '=': 'equal',
    '-': 'minus',
    ',': 'comma',
    '.': 'period',
    '/': 'slash',
    '\\': 'backslash',
    ';': 'semicolon',
    '\'': 'apostrophe',
    '[': 'bracketleft',
    ']': 'bracketright',
    '`': 'grave',
    'enter': 'Return',
    'return': 'Return',
    'esc': 'Escape',
    'escape': 'Escape',
    'del': 'Delete',
    'delete': 'Delete',
    'ins': 'Insert',
    'insert': 'Insert',
    'space': 'space',
    'tab': 'Tab',
    'backspace': 'BackSpace',
    'up': 'Up',
    'down': 'Down',
    'left': 'Left',
    'right': 'Right',
    'home': 'Home',
    'end': 'End',
    'pgup': 'Page_Up',
    'pgdn': 'Page_Down',
    'plus': 'plus',
    'minus': 'minus',
    'equal': 'equal',
    'comma': 'comma',
    'slash': 'slash',
};

function keyvalFor(name) {
    const alias = KEY_ALIASES[name.toLowerCase()];
    let sym = alias ?? name;
    if (!alias && sym.length === 1)
        sym = sym.toLowerCase();
    const keyval = Clutter[`KEY_${sym}`];
    if (keyval === undefined)
        throw new Error(`fedora-menubar: nieznany klawisz "${name}"`);
    return keyval;
}

/**
 * "Ctrl+Shift+T" -> {mods: [...], key}
 * "Shift Shift"  -> sekwencja dwóch kombinacji (JetBrains "Search Everywhere")
 *
 * @param {string} shortcut
 * @returns {Array<{mods: number[], key: number}>}
 */
export function parseShortcut(shortcut) {
    return shortcut.trim().split(/\s+/).map(chord => {
        // "Ctrl++" -> ["Ctrl", "+"]
        const parts = chord.split(/\+(?!$)/);
        const keyName = parts.pop();
        const mods = parts.map(p => {
            const m = MODIFIERS[p.toLowerCase()];
            if (m === undefined)
                throw new Error(`fedora-menubar: nieznany modyfikator "${p}"`);
            return m;
        });
        const lone = MODIFIERS[keyName.toLowerCase()];
        return {mods, key: lone ?? keyvalFor(keyName)};
    });
}

export class KeySender {
    constructor() {
        const seat = global.stage.context.get_backend().get_default_seat();
        this._device = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    }

    send(shortcut) {
        const chords = parseShortcut(shortcut);
        let time = GLib.get_monotonic_time();
        const emit = (keyval, state) => this._device.notify_keyval(time++, keyval, state);

        for (const {mods, key} of chords) {
            for (const m of mods)
                emit(m, Clutter.KeyState.PRESSED);
            emit(key, Clutter.KeyState.PRESSED);
            emit(key, Clutter.KeyState.RELEASED);
            for (const m of [...mods].reverse())
                emit(m, Clutter.KeyState.RELEASED);
        }
    }

    destroy() {
        this._device = null;
    }
}
