// The language of an app (as opposed to the language of the system).
//
//   1. the labels of the menu the app exports itself,
//   2. the app's own language setting,
//   3. the locale the app's process was started with,
//   4. the system language.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {detectLanguage, resolveLanguage} from './i18n.js';

const HOME = GLib.get_home_dir();

function read(path) {
    return new Promise(resolve => {
        Gio.File.new_for_path(path).load_contents_async(null, (file, res) => {
            try {
                const [, bytes] = file.load_contents_finish(res);
                resolve(new TextDecoder().decode(bytes));
            } catch {
                resolve('');
            }
        });
    });
}

async function readFirst(...paths) {
    for (const path of paths) {
        // eslint-disable-next-line no-await-in-loop
        const text = await read(`${HOME}/${path}`);
        if (text)
            return text;
    }
    return '';
}

async function braveLanguage() {
    const dir = 'config/BraveSoftware/Brave-Browser/Local State';
    const state = await readFirst(`.${dir}`, `.var/app/com.brave.Browser/${dir}`);
    return state ? JSON.parse(state).intl?.app_locale : null;
}

async function firefoxLanguage() {
    for (const dir of ['.mozilla/firefox', '.config/mozilla/firefox',
        '.var/app/org.mozilla.firefox/.mozilla/firefox']) {
        // eslint-disable-next-line no-await-in-loop
        const ini = await readFirst(`${dir}/profiles.ini`);
        const profile = ini.match(/^\[Install[^\]]*\][^[]*?^Default=(.+)$/m)?.[1];
        if (!profile)
            continue;
        // eslint-disable-next-line no-await-in-loop
        const prefs = await readFirst(`${dir}/${profile}/prefs.js`);
        return prefs.match(/"intl\.locale\.requested",\s*"([^",]+)/)?.[1];
    }
    return null;
}

async function steamLanguage() {
    const registry = await readFirst('.steam/registry.vdf');
    const name = registry.match(/"language"\s+"(\w+)"/i)?.[1];
    return {
        english: 'en', polish: 'pl', german: 'de', french: 'fr', spanish: 'es',
        latam: 'es_419', italian: 'it', portuguese: 'pt', brazilian: 'pt_BR',
        czech: 'cs', ukrainian: 'uk', russian: 'ru', dutch: 'nl', japanese: 'ja',
        koreana: 'ko', schinese: 'zh_CN', tchinese: 'zh_TW', turkish: 'tr',
        hungarian: 'hu', swedish: 'sv', danish: 'da', finnish: 'fi',
        norwegian: 'nb', romanian: 'ro', greek: 'el', bulgarian: 'bg',
        thai: 'th', vietnamese: 'vi',
    }[name];
}

async function vscodeLanguage() {
    const argv = await readFirst('.vscode/argv.json');
    // JSON with comments; the app is English unless a language is set here.
    return argv.match(/^\s*"locale"\s*:\s*"([^"]+)"/m)?.[1] ?? 'en';
}

// `get` returns a language code, or nothing to fall through to the process locale.
const SETTINGS = [
    // JetBrains IDEs do not follow the system locale; they are English by default.
    {match: /^jetbrains-(?!toolbox)|android-?studio|intellij|clion|pycharm|webstorm/i, get: () => 'en'},
    {match: /brave/i, get: braveLanguage},
    {match: /firefox/i, get: firefoxLanguage},
    {match: /^steam/i, get: steamLanguage},
    {match: /^code(\.desktop)?$|^com\.(microsoft\.VSCode|visualstudio\.code)/i, get: vscodeLanguage},
];

async function processLanguages(pid) {
    const env = new Map((await read(`/proc/${pid}/environ`)).split('\0')
        .map(entry => entry.split(/=(.*)/s).slice(0, 2)));
    const locale = env.get('LC_ALL') || env.get('LC_MESSAGES') || env.get('LANG');
    if (!locale)
        return null;
    // Like gettext: LANGUAGE is ignored in the C locale.
    if (/^(C|POSIX)(\.|$)/.test(locale))
        return ['en'];
    return [...(env.get('LANGUAGE') ?? '').split(':').filter(Boolean), locale];
}

async function configuredLanguage(ids, pid) {
    try {
        const setting = SETTINGS.find(s => ids.some(id => s.match.test(id)));
        const code = await setting?.get();
        if (code)
            return resolveLanguage([code]);
    } catch (e) {
        log(`fedora-menubar: app language: ${e.message}`);
    }
    return resolveLanguage(
        (pid > 0 ? await processLanguages(pid) : null) ?? GLib.get_language_names());
}

// An app picks its language at startup, so one lookup per process is enough.
const cache = new Map();

/**
 * @param {Array<string|null>} ids  app id, WM_CLASS, ...
 * @param {number} pid
 * @param {object[]|null} exported  top-level menus exported by the app
 * @returns {Promise<string>} language code
 */
export async function appLanguage(ids, pid, exported) {
    const detected = exported ? detectLanguage(exported.map(m => m.label)) : null;
    if (detected)
        return detected;

    const known = ids.filter(Boolean);
    const key = `${known[0]}:${pid}`;
    if (!cache.has(key)) {
        if (cache.size > 200)
            cache.clear();
        cache.set(key, configuredLanguage(known, pid));
    }
    return cache.get(key);
}
