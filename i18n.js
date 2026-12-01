// Translations.
//
// Source strings in the code are US English. Every other language lives in
// `locale/<code>.json` as a flat map {"English text": "Translated text"}.
// Missing files or missing entries fall back to English.
//
//   _('Text')             the system language (Fedora menu and its dialogs)
//   translator(code)      a `_` for the language of a given app (app menus)
//   N_('Text')            only marks a string; it is translated later
//
// Placeholders: `%s` is replaced by the following arguments, in order:
//   _('Quit %s', name)

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const LOCALE_DIR = GLib.build_filenamev([
    GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), 'locale',
]);

function loadCatalogs() {
    const result = new Map([['en', {}]]);
    try {
        const dir = Gio.File.new_for_path(LOCALE_DIR);
        for (const info of dir.enumerate_children('standard::name', 0, null)) {
            const name = info.get_name();
            if (!name.endsWith('.json'))
                continue;
            try {
                const [, bytes] = dir.get_child(name).load_contents(null);
                const strings = JSON.parse(new TextDecoder().decode(bytes));
                delete strings[''];   // optional metadata entry
                result.set(name.slice(0, -'.json'.length), strings);
            } catch (e) {
                log(`fedora-menubar: locale/${name}: ${e.message}`);
            }
        }
    } catch (e) {
        log(`fedora-menubar: locale: ${e.message}`);
    }
    return result;
}

const catalogs = loadCatalogs();

/**
 * First usable language from a preference list, e.g. ['pl_PL.UTF-8', 'en'].
 * Like gettext, unavailable languages are skipped; English is the fallback.
 *
 * @param {string[]} names
 */
export function resolveLanguage(names) {
    for (const name of names) {
        // pl-PL, pl_PL.UTF-8, pl_PL@euro → pl_PL
        const code = name.replace(/[.@].*$/, '').replace(/-/g, '_');
        if (catalogs.has(code))
            return code;
        const base = code.split('_')[0];
        if (catalogs.has(base))
            return base;
    }
    return 'en';
}

const normalize = s => s.replace(/(…|\.\.\.)$/, '').trim().toLowerCase();

/**
 * Guess the language from labels of a menu exported by an app.
 *
 * @param {string[]} labels
 * @returns {string|null} null when there is no clear winner
 */
export function detectLanguage(labels) {
    const wanted = new Set(labels.map(normalize));
    const english = new Set([...catalogs.values()].flatMap(c => Object.keys(c)));
    const scores = [];
    for (const [code, strings] of catalogs) {
        const known = new Set((code === 'en' ? [...english] : Object.values(strings)).map(normalize));
        scores.push({code, score: [...wanted].filter(l => known.has(l)).length});
    }
    scores.sort((a, b) => b.score - a.score);
    const [best, second] = scores;
    return best.score > (second?.score ?? 0) ? best.code : null;
}

/** `text` in every available language, lower case. */
export function allTranslations(text) {
    return [...catalogs.values()].map(c => (c[text] || text).toLowerCase());
}

/** Mark a string for translation; a translator() accepts the result. */
export function N_(text, ...args) {
    return {text, args};
}

/** Translation function for one language. */
export function translator(code) {
    const strings = catalogs.get(code) ?? {};
    return (message, ...args) => {
        const {text, args: values} = typeof message === 'string' ? {text: message, args} : message;
        let i = 0;
        return (strings[text] || text).replace(/%s/g, m => (i < values.length ? String(values[i++]) : m));
    };
}

/** Translation function for the system language. */
export const _ = translator(resolveLanguage(GLib.get_language_names()));
