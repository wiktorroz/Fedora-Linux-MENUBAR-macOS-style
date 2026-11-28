// Translations.
//
// Source strings in the code are US English. Every other language lives in
// `locale/<code>.json` as a flat map {"English text": "Translated text"}.
// The language is picked from the system locale (LANGUAGE / LC_ALL /
// LC_MESSAGES / LANG, via GLib.get_language_names()), e.g. pl_PL.UTF-8 →
// locale/pl_PL.json, then locale/pl.json. Missing files or missing entries
// fall back to English.
//
// Placeholders: `%s` is replaced by the following arguments, in order:
//   _('Quit %s', name)

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const LOCALE_DIR = GLib.build_filenamev([
    GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), 'locale',
]);

function loadCatalog() {
    for (const name of GLib.get_language_names()) {
        // pl_PL.UTF-8@euro → pl_PL
        const code = name.replace(/[.@].*$/, '');
        if (!code || code === 'C' || code === 'POSIX')
            continue;
        if (code === 'en' || code.startsWith('en_'))
            return {code: 'en', strings: {}};
        const file = Gio.File.new_for_path(GLib.build_filenamev([LOCALE_DIR, `${code}.json`]));
        try {
            const [, bytes] = file.load_contents(null);
            const strings = JSON.parse(new TextDecoder().decode(bytes));
            delete strings[''];   // optional metadata entry
            return {code, strings};
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                log(`fedora-menubar: locale/${code}.json: ${e.message}`);
        }
    }
    return {code: 'en', strings: {}};
}

let catalog = null;

/** Language code that is actually in use ('en', 'pl', …). */
export function language() {
    catalog ??= loadCatalog();
    return catalog.code;
}

/** Translate `text`, then substitute `%s` placeholders with `args`. */
export function _(text, ...args) {
    catalog ??= loadCatalog();
    let out = catalog.strings[text] || text;
    for (const arg of args)
        out = out.replace('%s', () => String(arg));
    return out;
}
