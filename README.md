# Fedora Linux MENUBAR macOS-style

**English** · [Polski](#polski)

A macOS-style global menu bar for GNOME Shell 48–51 (Fedora, Wayland and X11).

```
[f] ●∙  Brave  File  Edit  View  History  Bookmarks  Tab  Tools  Window  Help     Oct 20 16:07     品 ᛒ 🔊 ⏻
```

* **Left side:** the Fedora logo (like the Apple menu), the workspace dots, the bold name of the
  focused app and its menus. Putting the logo on the left keeps the app menus from ever colliding
  with the system indicators on the right.
* **Fedora menu:** About This Computer, System Settings, Software, System Monitor, Terminal,
  Recent Items, Force Quit, Sleep, Restart, Shut Down, Lock Screen, Log Out.
* The bar is always black with white text (also in the Overview).
* **Full screen:** when a window is full screen on the primary display, hold the pointer at the
  very top of the screen for about 0.5 s and the bar slides down. You can then use, for example,
  Window → Full Screen to leave full screen mode. The bar hides again when the pointer moves
  away, but never while a menu is open. The delay is `REVEAL_DELAY_MS` in `fullscreenReveal.js`.
* **Language:** the menus follow the language of the focused **app**, not of the system: an English
  IDE on a Polish system gets an English bar (see [Language](#language)). US English and Polish are
  included; any other language falls back to English until someone adds a translation.
* **Short app names:** the bar shows `Android Studio` instead of
  `Android Studio Rabbit 2 2026.2.2 Patch 3`. The full name is in the app's About item.
* **Notch:** the clock in the middle is treated like a MacBook notch. Menus that do not fit before
  it continue right after it, with a gap on both sides.

## Where the menus come from

The sources are tried in this order, and the first one that returns something wins:

| # | Source | Used by |
|---|--------|---------|
| 1 | `org.gtk.Menus` (GApplication menubar) | GTK apps with a menu bar |
| 2 | `com.canonical.dbusmenu` via the built-in `com.canonical.AppMenu.Registrar` | Brave/Chromium (X11), Electron, JetBrains IDEs, Qt |
| 3 | a profile in `profiles.js`: every item sends a keyboard shortcut to the window | Brave, Firefox, Files, Steam, Discord, IntelliJ, CLion, PyCharm, WebStorm |
| 4 | a generic menu (File/Edit) | everything else |

The app-name menu (About, Settings, Hide, Quit) and the **Window** menu (minimize, maximize,
full screen, always on top, workspaces, the app's window list) are built natively for every app.

An app registers its menu only if the registrar is already running when the app starts, so
apps started before the extension was enabled have to be restarted. Brave and Chromium export
their native menu only on X11 (`--ozone-platform=x11`). On Wayland they get the profile menu.

Menus exported by apps themselves (sources 1 and 2) are already in the app's own language.

## Language

The language of an app is found in this order (`appLanguage.js`):

1. the labels of the menu exported by the app,
2. the app's own setting: Brave, Firefox, Steam, VS Code. JetBrains IDEs and Android Studio
   are treated as English,
3. the locale the app's process was started with (`LANGUAGE`, `LC_ALL`, `LC_MESSAGES`, `LANG`),
4. the system language.

An app that keeps its language elsewhere (e.g. Discord) or has no translation for the locale it
was started with cannot be recognized and gets the language from step 3. To support such an app,
add it to `SETTINGS` in `appLanguage.js`. Changing an app's language takes effect after the app
is restarted. The Fedora menu and its dialogs belong to no app, so they use the system language.

## Installation

```bash
git clone https://github.com/wiktorroz/Fedora-Linux-MENUBAR-macOS-style.git ~/fedora-menubar
ln -s ~/fedora-menubar ~/.local/share/gnome-shell/extensions/fedora-menubar@kaskader
gsettings set org.gnome.shell disable-user-extensions false
gnome-extensions enable fedora-menubar@kaskader   # after logging in again
```

On Wayland, GNOME loads new extensions, and new versions of them, only after you log out
and back in.

## Translations

All text in the code is US English, wrapped in `_()` (or `N_()` in `profiles.js`). Translations are plain JSON files in
`locale/`, named after the language code: `pl.json`, `de.json`, `pt_BR.json`, …

For `pt_BR.UTF-8` the extension looks for `locale/pt_BR.json` first, then `locale/pt.json`.
If neither exists, or a string is missing, English is used.

**To add a language:**

1. Copy `locale/pl.json` to `locale/<code>.json` (e.g. `locale/de.json`).
2. Translate the values on the right and leave the keys on the left in English. Keep every `%s`
   (it is replaced by a name or a number) and the `…` characters.
3. Log out and back in with that language selected, start an app in it, and check the bar, the Fedora menu and the
   About This Computer / Force Quit dialogs.
4. Open a pull request.

To add new text to the code, wrap it in `_('Text')` (with `%s` for values: `_('Quit %s', name)`)
and add the key to every file in `locale/`.

## Custom profiles

Add an object to `PROFILES` in `profiles.js`:

```js
{
    name: 'My App',
    match: /org\.example\.App/i,          // .desktop id / WM_CLASS
    settings: {keys: 'Ctrl+,'},
    menus: [
        {label: N_('File'), children: [
            {label: N_('New'), keys: 'Ctrl+N'},
            '-',
            {label: N_('Project Website'), uri: 'https://example.org'},
        ]},
    ],
}
```

Logs: `journalctl -f -o cat /usr/bin/gnome-shell | grep fedora-menubar`

## License

[GNU General Public License v2.0 or later](LICENSE). You are free to use, copy, modify and
share this extension, including modified versions, as long as they stay under the same license.
Contributions are very welcome.

---

<a id="polski"></a>

# Fedora Linux MENUBAR w stylu macOS

[English](#fedora-linux-menubar-macos-style) · **Polski**

Globalny pasek menu w stylu macOS dla GNOME Shell 48–51 (Fedora, Wayland i X11).

```
[f] ●∙  Brave  Plik  Edycja  Widok  Historia  Zakładki  Karta  Narzędzia  Okno  Pomoc     20 paź 16:07     品 ᛒ 🔊 ⏻
```

* **Lewa strona:** logo Fedory (odpowiednik jabłka z macOS), kropki obszarów roboczych,
  pogrubiona nazwa aktywnej aplikacji i jej menu. Dzięki logo po lewej menu aplikacji nigdy nie
  nachodzą na ikony systemowe po prawej.
* **Menu Fedory:** O tym komputerze, Ustawienia systemowe, Oprogramowanie, Monitor systemu,
  Terminal, Ostatnie elementy, Wymuś zakończenie, Uśpij, Uruchom ponownie, Wyłącz,
  Zablokuj ekran, Wyloguj.
* Pasek jest zawsze czarny, a tekst biały (także w widoku przeglądu).
* **Pełny ekran:** gdy na ekranie głównym jakieś okno jest w trybie pełnoekranowym, wystarczy
  przytrzymać kursor przy samej górze ekranu przez ok. 0,5 s, a pasek się wysunie, np. żeby
  wybrać Okno → Pełny ekran i wrócić do zwykłego okna. Pasek chowa się, gdy kursor zjedzie niżej,
  ale nigdy przy otwartym menu. Opóźnienie ustawia `REVEAL_DELAY_MS` w `fullscreenReveal.js`.
* **Język:** menu są w języku aktywnej **aplikacji**, a nie systemu: angielskie IDE na polskim
  systemie ma angielski pasek (patrz [Język](#język)). Dostępne są angielski (USA) i polski;
  pozostałe języki dostają wersję angielską, dopóki ktoś nie doda tłumaczenia.
* **Krótkie nazwy aplikacji:** pasek pokazuje `Android Studio` zamiast
  `Android Studio Rabbit 2 2026.2.2 Patch 3`. Pełna nazwa jest w pozycji „O programie”.
* **Notch:** zegar na środku jest traktowany jak notch w MacBooku. Menu, które się przed nim nie
  mieszczą, są kontynuowane tuż za nim, z odstępem po obu stronach.

## Skąd się biorą menu

Źródła są sprawdzane po kolei, wygrywa pierwsze, które coś zwróci:

| # | Źródło | Kto z niego korzysta |
|---|--------|----------------------|
| 1 | `org.gtk.Menus` (menubar GApplication) | aplikacje GTK z paskiem menu |
| 2 | `com.canonical.dbusmenu` przez wbudowany `com.canonical.AppMenu.Registrar` | Brave/Chromium (X11), Electron, IDE JetBrains, Qt |
| 3 | profil w `profiles.js`: każda pozycja wysyła skrót klawiszowy do okna | Brave, Firefox, Pliki, Steam, Discord, IntelliJ, CLion, PyCharm, WebStorm |
| 4 | menu ogólne (Plik/Edycja) | wszystko inne |

Menu z nazwą aplikacji (O programie, Ustawienia, Ukryj, Zakończ) i menu **Okno**
(minimalizuj, maksymalizuj, pełny ekran, zawsze na wierzchu, obszary robocze,
lista okien aplikacji) są budowane natywnie dla każdej aplikacji.

Aplikacja rejestruje swoje menu tylko wtedy, gdy rejestrator już działa w chwili jej
startu. Aplikacje uruchomione przed włączeniem rozszerzenia trzeba więc uruchomić ponownie.
Brave i Chromium eksportują natywne menu tylko na X11 (`--ozone-platform=x11`).
Na Waylandzie dostają menu z profilu.

Menu eksportowane przez same aplikacje (źródła 1 i 2) są już w języku danej aplikacji.

## Język

Język aplikacji jest ustalany w tej kolejności (`appLanguage.js`):

1. etykiety menu wyeksportowanego przez aplikację,
2. jej własne ustawienie: Brave, Firefox, Steam, VS Code. IDE JetBrains i Android Studio
   są traktowane jako angielskie,
3. język, z jakim uruchomiono jej proces (`LANGUAGE`, `LC_ALL`, `LC_MESSAGES`, `LANG`),
4. język systemu.

Aplikacji, która trzyma język gdzie indziej (np. Discord) albo nie ma tłumaczenia na język,
z jakim ją uruchomiono, nie da się rozpoznać i dostaje język z punktu 3. Obsługę takiej aplikacji
można dopisać do `SETTINGS` w `appLanguage.js`. Zmiana języka aplikacji działa po jej ponownym
uruchomieniu. Menu Fedory i jego okna nie należą do żadnej aplikacji, więc są w języku systemu.

## Instalacja

```bash
git clone https://github.com/wiktorroz/Fedora-Linux-MENUBAR-macOS-style.git ~/fedora-menubar
ln -s ~/fedora-menubar ~/.local/share/gnome-shell/extensions/fedora-menubar@kaskader
gsettings set org.gnome.shell disable-user-extensions false
gnome-extensions enable fedora-menubar@kaskader   # po ponownym zalogowaniu
```

Na Waylandzie GNOME wczytuje nowe rozszerzenia (i ich nowe wersje) dopiero po wylogowaniu
i ponownym zalogowaniu.

## Tłumaczenia

Teksty w kodzie są po angielsku (USA) i opakowane w `_()` (w `profiles.js` w `N_()`). Tłumaczenia to zwykłe pliki JSON
w katalogu `locale/`, nazwane kodem języka: `pl.json`, `de.json`, `pt_BR.json`, …

Aby dodać język, skopiuj `locale/pl.json` jako `locale/<kod>.json`, przetłumacz wartości
po prawej stronie (klucze po lewej zostają po angielsku, `%s` i `…` trzeba zachować)
i otwórz pull request. Szczegóły w angielskiej części powyżej.

## Własne profile

Dopisz obiekt do `PROFILES` w `profiles.js` (etykiety po angielsku w `N_()`, a ich
tłumaczenia w `locale/*.json`):

```js
{
    name: 'Moja aplikacja',
    match: /org\.example\.App/i,          // id .desktop / WM_CLASS
    settings: {keys: 'Ctrl+,'},
    menus: [
        {label: N_('File'), children: [
            {label: N_('New'), keys: 'Ctrl+N'},
            '-',
            {label: N_('Project Website'), uri: 'https://example.org'},
        ]},
    ],
}
```

Logi: `journalctl -f -o cat /usr/bin/gnome-shell | grep fedora-menubar`

## Licencja

[GNU General Public License v2.0 lub nowsza](LICENSE). Każdy może używać, kopiować, zmieniać
i udostępniać to rozszerzenie (także zmienione wersje), o ile pozostają na tej samej licencji.
Wkład w rozwój jest mile widziany.
