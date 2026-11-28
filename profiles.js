// Fallback menus for apps that do not export their own menu over D-Bus.
// Every item sends a keyboard shortcut to the focused window (keys), opens an
// address (uri), launches the app with an argument (launch) or runs code (run).
//
//   '-'                                    separator
//   {label, keys: 'Ctrl+T'}                keyboard shortcut
//   {label, uri: 'https://...'}            open an address in the default app
//   {label, launch: 'brave://settings'}    launch this app with a URI
//   {label, children: [...]}               submenu
//
// Profile fields:
//   match:    regex matched against the app id (.desktop) and WM_CLASS
//   about:    how to show "About" (optional)
//   settings: how to open settings (item in the app menu)
//   menus:    top-level menus (without the app menu and "Window",
//             which are always built automatically)
//
// Labels are US English wrapped in _() - translations live in locale/*.json.

import {_} from './i18n.js';

const EDIT_BASIC = [
    {label: _('Undo'), keys: 'Ctrl+Z'},
    {label: _('Redo'), keys: 'Ctrl+Shift+Z'},
    '-',
    {label: _('Cut'), keys: 'Ctrl+X'},
    {label: _('Copy'), keys: 'Ctrl+C'},
    {label: _('Paste'), keys: 'Ctrl+V'},
    {label: _('Select All'), keys: 'Ctrl+A'},
];

// ---------------------------------------------------------------------------
// Przeglądarki oparte na Chromium

const chromiumMenus = (name, scheme) => [
    {label: _('File'), children: [
        {label: _('New Tab'), keys: 'Ctrl+T'},
        {label: _('New Window'), keys: 'Ctrl+N'},
        {label: _('New Private Window'), keys: 'Ctrl+Shift+N'},
        '-',
        {label: _('Open File…'), keys: 'Ctrl+O'},
        {label: _('Open Location…'), keys: 'Ctrl+L'},
        {label: _('Reopen Closed Tab'), keys: 'Ctrl+Shift+T'},
        '-',
        {label: _('Close Tab'), keys: 'Ctrl+W'},
        {label: _('Close Window'), keys: 'Ctrl+Shift+W'},
        '-',
        {label: _('Save Page As…'), keys: 'Ctrl+S'},
        {label: _('Print…'), keys: 'Ctrl+P'},
    ]},
    {label: _('Edit'), children: [
        ...EDIT_BASIC.slice(0, 6),
        {label: _('Paste and Match Style'), keys: 'Ctrl+Shift+V'},
        {label: _('Select All'), keys: 'Ctrl+A'},
        '-',
        {label: _('Find…'), keys: 'Ctrl+F'},
        {label: _('Find Next'), keys: 'Ctrl+G'},
        {label: _('Find Previous'), keys: 'Ctrl+Shift+G'},
    ]},
    {label: _('View'), children: [
        {label: _('Always Show Bookmarks Bar'), keys: 'Ctrl+Shift+B'},
        '-',
        {label: _('Reload This Page'), keys: 'Ctrl+R'},
        {label: _('Force Reload This Page'), keys: 'Ctrl+Shift+R'},
        '-',
        {label: _('Full Screen'), keys: 'F11'},
        {label: _('Actual Size'), keys: 'Ctrl+0'},
        {label: _('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
        {label: _('Zoom Out'), keys: 'Ctrl+-'},
        '-',
        {label: _('Developer'), children: [
            {label: _('View Source'), keys: 'Ctrl+U'},
            {label: _('Developer Tools'), keys: 'Ctrl+Shift+I'},
            {label: _('JavaScript Console'), keys: 'Ctrl+Shift+J'},
            {label: _('Inspect Element'), keys: 'Ctrl+Shift+C'},
        ]},
    ]},
    {label: _('History'), children: [
        {label: _('Back'), keys: 'Alt+Left'},
        {label: _('Forward'), keys: 'Alt+Right'},
        {label: _('Home'), keys: 'Alt+Home'},
        '-',
        {label: _('Show Full History'), keys: 'Ctrl+H'},
        {label: _('Clear Browsing Data…'), keys: 'Ctrl+Shift+Delete'},
    ]},
    {label: _('Bookmarks'), children: [
        {label: _('Bookmark This Page…'), keys: 'Ctrl+D'},
        {label: _('Bookmark All Tabs…'), keys: 'Ctrl+Shift+D'},
        '-',
        {label: _('Bookmark Manager'), keys: 'Ctrl+Shift+O'},
    ]},
    {label: _('Tab'), children: [
        {label: _('Next Tab'), keys: 'Ctrl+Tab'},
        {label: _('Previous Tab'), keys: 'Ctrl+Shift+Tab'},
        '-',
        ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => ({label: _('Tab %s', i), keys: `Ctrl+${i}`})),
        {label: _('Last Tab'), keys: 'Ctrl+9'},
    ]},
    {label: _('Tools'), children: [
        {label: _('Show Downloads'), keys: 'Ctrl+J'},
        {label: _('Extensions'), launch: `${scheme}://extensions`},
        {label: _('Task Manager'), keys: 'Shift+Esc'},
    ]},
    {label: _('Help'), children: [
        {label: _('%s Help', name), keys: 'F1'},
    ]},
];

// ---------------------------------------------------------------------------

export const PROFILES = [
    {
        name: 'Brave',
        match: /brave/i,
        about: {launch: 'brave://settings/help'},
        settings: {launch: 'brave://settings'},
        menus: chromiumMenus('Brave', 'brave'),
    },
    {
        name: 'Firefox',
        match: /firefox/i,
        about: {launch: 'about:'},
        settings: {launch: 'about:preferences'},
        menus: [
            {label: _('File'), children: [
                {label: _('New Tab'), keys: 'Ctrl+T'},
                {label: _('New Window'), keys: 'Ctrl+N'},
                {label: _('New Private Window'), keys: 'Ctrl+Shift+P'},
                '-',
                {label: _('Open File…'), keys: 'Ctrl+O'},
                {label: _('Open Location…'), keys: 'Ctrl+L'},
                '-',
                {label: _('Close Tab'), keys: 'Ctrl+W'},
                {label: _('Close Window'), keys: 'Ctrl+Shift+W'},
                '-',
                {label: _('Save Page As…'), keys: 'Ctrl+S'},
                {label: _('Print…'), keys: 'Ctrl+P'},
            ]},
            {label: _('Edit'), children: [
                ...EDIT_BASIC,
                '-',
                {label: _('Find in Page…'), keys: 'Ctrl+F'},
                {label: _('Find Next'), keys: 'F3'},
                {label: _('Find Previous'), keys: 'Shift+F3'},
            ]},
            {label: _('View'), children: [
                {label: _('Sidebar'), keys: 'Ctrl+Alt+Z'},
                {label: _('Bookmarks Toolbar'), keys: 'Ctrl+Shift+B'},
                {label: _('Reader View'), keys: 'F9'},
                '-',
                {label: _('Reload'), keys: 'Ctrl+R'},
                {label: _('Reload (Override Cache)'), keys: 'Ctrl+Shift+R'},
                '-',
                {label: _('Full Screen'), keys: 'F11'},
                {label: _('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: _('Zoom Out'), keys: 'Ctrl+-'},
                {label: _('Actual Size'), keys: 'Ctrl+0'},
                '-',
                {label: _('Page Source'), keys: 'Ctrl+U'},
            ]},
            {label: _('History'), children: [
                {label: _('Back'), keys: 'Alt+Left'},
                {label: _('Forward'), keys: 'Alt+Right'},
                {label: _('Home Page'), keys: 'Alt+Home'},
                '-',
                {label: _('Show All History'), keys: 'Ctrl+Shift+H'},
                {label: _('History Sidebar'), keys: 'Ctrl+H'},
                {label: _('Clear Recent History…'), keys: 'Ctrl+Shift+Delete'},
                {label: _('Restore Closed Tab'), keys: 'Ctrl+Shift+T'},
                {label: _('Restore Closed Window'), keys: 'Ctrl+Shift+N'},
            ]},
            {label: _('Bookmarks'), children: [
                {label: _('Bookmark Current Tab…'), keys: 'Ctrl+D'},
                {label: _('Bookmarks Sidebar'), keys: 'Ctrl+B'},
                {label: _('Manage Bookmarks'), keys: 'Ctrl+Shift+O'},
            ]},
            {label: _('Tools'), children: [
                {label: _('Show Downloads'), keys: 'Ctrl+Shift+Y'},
                {label: _('Add-ons and Themes'), keys: 'Ctrl+Shift+A'},
                '-',
                {label: _('Browser Tools'), keys: 'Ctrl+Shift+I'},
                {label: _('Web Console'), keys: 'Ctrl+Shift+K'},
                {label: _('Responsive Design Mode'), keys: 'Ctrl+Shift+M'},
            ]},
            {label: _('Help'), children: [
                {label: _('Firefox Help'), uri: 'https://support.mozilla.org/'},
                {label: _('Keyboard Shortcuts'), uri: 'https://support.mozilla.org/kb/keyboard-shortcuts-perform-firefox-tasks-quickly'},
                {label: _('Troubleshooting Information'), launch: 'about:support'},
            ]},
        ],
    },
    {
        name: 'Files',
        match: /nautilus/i,
        about: {action: 'app.about'},
        settings: {keys: 'Ctrl+,'},
        menus: [
            {label: _('File'), children: [
                {label: _('New Window'), keys: 'Ctrl+N'},
                {label: _('New Tab'), keys: 'Ctrl+T'},
                {label: _('New Folder…'), keys: 'Ctrl+Shift+N'},
                '-',
                {label: _('Open in Terminal'), run: ctx => ctx.spawn(['ptyxis', '--new-window'])},
                '-',
                {label: _('Properties'), keys: 'Ctrl+I'},
                '-',
                {label: _('Close Tab'), keys: 'Ctrl+W'},
            ]},
            {label: _('Edit'), children: [
                ...EDIT_BASIC,
                {label: _('Invert Selection'), keys: 'Ctrl+Shift+I'},
                '-',
                {label: _('Rename…'), keys: 'F2'},
                {label: _('Move to Trash'), keys: 'Delete'},
                '-',
                {label: _('Search…'), keys: 'Ctrl+F'},
            ]},
            {label: _('View'), children: [
                {label: _('List View'), keys: 'Ctrl+1'},
                {label: _('Grid View'), keys: 'Ctrl+2'},
                '-',
                {label: _('Show Hidden Files'), keys: 'Ctrl+H'},
                {label: _('Show Sidebar'), keys: 'F9'},
                '-',
                {label: _('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: _('Zoom Out'), keys: 'Ctrl+-'},
                {label: _('Normal Size'), keys: 'Ctrl+0'},
                '-',
                {label: _('Reload'), keys: 'F5'},
            ]},
            {label: _('Go'), children: [
                {label: _('Back'), keys: 'Alt+Left'},
                {label: _('Forward'), keys: 'Alt+Right'},
                {label: _('Enclosing Folder'), keys: 'Alt+Up'},
                '-',
                {label: _('Home Folder'), keys: 'Alt+Home'},
                {label: _('Downloads'), run: ctx => ctx.openFolder('DOWNLOAD')},
                {label: _('Documents'), run: ctx => ctx.openFolder('DOCUMENTS')},
                {label: _('Pictures'), run: ctx => ctx.openFolder('PICTURES')},
                {label: _('Trash'), uri: 'trash:///'},
                '-',
                {label: _('Enter Location…'), keys: 'Ctrl+L'},
            ]},
            {label: _('Help'), children: [
                {label: _('Files Help'), keys: 'F1'},
                {label: _('Keyboard Shortcuts'), keys: 'Ctrl+?', shortcut: 'Ctrl+?'},
            ]},
        ],
    },
    {
        name: 'Steam',
        match: /^steam/i,
        settings: {uri: 'steam://open/settings'},
        menus: [
            {label: 'Steam', children: [
                {label: _('Store'), uri: 'steam://store'},
                {label: _('Library'), uri: 'steam://open/games'},
                {label: _('Community'), uri: 'steam://url/CommunityHome'},
                '-',
                {label: _('Downloads'), uri: 'steam://open/downloads'},
                {label: _('Screenshots'), uri: 'steam://open/screenshots'},
                '-',
                {label: _('Big Picture Mode'), uri: 'steam://open/bigpicture'},
                {label: _('Check for Steam Client Updates'), uri: 'steam://checkforupdates'},
            ]},
            {label: _('View'), children: [
                {label: _('Store'), uri: 'steam://store'},
                {label: _('Library'), uri: 'steam://open/games'},
                {label: _('Downloads'), uri: 'steam://open/downloads'},
                '-',
                {label: _('Reload'), keys: 'F5'},
                {label: _('Back'), keys: 'Alt+Left'},
                {label: _('Forward'), keys: 'Alt+Right'},
            ]},
            {label: _('Friends'), children: [
                {label: _('Friends List'), uri: 'steam://open/friends'},
                {label: _('Add a Friend…'), uri: 'steam://open/friends/add'},
            ]},
            {label: _('Games'), children: [
                {label: _('View Games Library'), uri: 'steam://open/games'},
                {label: _('Activate a Product on Steam…'), uri: 'steam://open/activateproduct'},
                {label: _('Add a Non-Steam Game…'), uri: 'steam://open/addnonsteamgame'},
            ]},
            {label: _('Help'), children: [
                {label: _('Steam Support'), uri: 'https://help.steampowered.com/'},
                {label: _('System Information'), uri: 'steam://open/systeminfo'},
            ]},
        ],
    },
    {
        name: 'Discord',
        match: /discord/i,
        settings: {keys: 'Ctrl+,'},
        menus: [
            {label: _('File'), children: [
                {label: _('Upload a File…'), keys: 'Ctrl+Shift+U'},
                '-',
                {label: _('Create or Join a Server'), keys: 'Ctrl+Shift+N'},
                {label: _('Create a Private Group'), keys: 'Ctrl+Shift+T'},
            ]},
            {label: _('Edit'), children: [
                ...EDIT_BASIC,
                '-',
                {label: _('Search'), keys: 'Ctrl+F'},
            ]},
            {label: _('View'), children: [
                {label: _('Quick Switcher'), keys: 'Ctrl+K'},
                {label: _('Inbox'), keys: 'Ctrl+I'},
                {label: _('Pinned Messages'), keys: 'Ctrl+P'},
                {label: _('Member List'), keys: 'Ctrl+U'},
                '-',
                {label: _('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: _('Zoom Out'), keys: 'Ctrl+-'},
                {label: _('Actual Size'), keys: 'Ctrl+0'},
                '-',
                {label: _('Reload App'), keys: 'Ctrl+R'},
            ]},
            {label: _('Navigate'), children: [
                {label: _('Previous Channel'), keys: 'Alt+Up'},
                {label: _('Next Channel'), keys: 'Alt+Down'},
                {label: _('Previous Server'), keys: 'Ctrl+Alt+Up'},
                {label: _('Next Server'), keys: 'Ctrl+Alt+Down'},
                {label: _('Unread Channel'), keys: 'Alt+Shift+Up'},
                '-',
                {label: _('Direct Messages'), keys: 'Ctrl+Alt+Right'},
            ]},
            {label: _('Voice'), children: [
                {label: _('Toggle Mute'), keys: 'Ctrl+Shift+M'},
                {label: _('Toggle Deafen'), keys: 'Ctrl+Shift+D'},
                {label: _('Answer Call'), keys: 'Ctrl+Enter'},
                {label: _('Decline Call'), keys: 'Esc'},
            ]},
            {label: _('Help'), children: [
                {label: _('Keyboard Shortcuts'), keys: 'Ctrl+/'},
                {label: _('Help Center'), uri: 'https://support.discord.com/hc'},
            ]},
        ],
    },
];

// ---------------------------------------------------------------------------
// IDE JetBrains (gdy IDE nie wystawi natywnego menu przez rejestrator)

const jetbrainsMenus = ({cpp}) => [
    {label: _('File'), children: [
        {label: _('New…'), keys: 'Alt+Insert'},
        {label: _('Find File…'), keys: 'Ctrl+Shift+N'},
        {label: _('Recent Files…'), keys: 'Ctrl+E'},
        '-',
        {label: _('Settings…'), keys: 'Ctrl+Alt+S'},
        {label: _('Project Structure…'), keys: 'Ctrl+Alt+Shift+S'},
        '-',
        {label: _('Save All'), keys: 'Ctrl+S'},
        {label: _('Reload All from Disk'), keys: 'Ctrl+Alt+Y'},
        '-',
        {label: _('Close Editor'), keys: 'Ctrl+F4'},
    ]},
    {label: _('Edit'), children: [
        ...EDIT_BASIC,
        {label: _('Duplicate Line'), keys: 'Ctrl+D'},
        {label: _('Delete Line'), keys: 'Ctrl+Y'},
        '-',
        {label: _('Find…'), keys: 'Ctrl+F'},
        {label: _('Replace…'), keys: 'Ctrl+R'},
        {label: _('Find in Files…'), keys: 'Ctrl+Shift+F'},
        {label: _('Replace in Files…'), keys: 'Ctrl+Shift+R'},
        '-',
        {label: _('Extend Selection'), keys: 'Ctrl+W'},
        {label: _('Add Next Occurrence'), keys: 'Alt+J'},
    ]},
    {label: _('View'), children: [
        {label: _('Project'), keys: 'Alt+1'},
        {label: _('Structure'), keys: 'Alt+7'},
        {label: _('Terminal'), keys: 'Alt+F12'},
        {label: _('Version Control'), keys: 'Alt+9'},
        '-',
        {label: _('Hide All Tool Windows'), keys: 'Ctrl+Shift+F12'},
        {label: _('Quick Documentation'), keys: 'Ctrl+Q'},
        {label: _('Parameter Info'), keys: 'Ctrl+P'},
    ]},
    {label: _('Navigate'), children: [
        {label: _('Search Everywhere'), keys: 'Shift Shift', shortcut: '⇧⇧'},
        {label: cpp ? _('Symbol…') : _('Class…'), keys: 'Ctrl+N'},
        {label: _('File…'), keys: 'Ctrl+Shift+N'},
        {label: _('Go to Line…'), keys: 'Ctrl+G'},
        '-',
        {label: _('Declaration'), keys: 'Ctrl+B'},
        {label: _('Implementations'), keys: 'Ctrl+Alt+B'},
        {label: _('Find Usages'), keys: 'Alt+F7'},
        '-',
        {label: _('Back'), keys: 'Ctrl+Alt+Left'},
        {label: _('Forward'), keys: 'Ctrl+Alt+Right'},
    ]},
    {label: _('Code'), children: [
        {label: _('Generate…'), keys: 'Alt+Insert'},
        {label: _('Code Completion'), keys: 'Ctrl+Space'},
        {label: _('Show Context Actions'), keys: 'Alt+Enter'},
        '-',
        {label: _('Comment with Line Comment'), keys: 'Ctrl+/'},
        {label: _('Comment with Block Comment'), keys: 'Ctrl+Shift+/'},
        '-',
        {label: _('Reformat Code'), keys: 'Ctrl+Alt+L'},
        {label: _('Optimize Imports'), keys: 'Ctrl+Alt+O'},
    ]},
    {label: _('Refactor'), children: [
        {label: _('Refactor This…'), keys: 'Ctrl+Alt+Shift+T'},
        {label: _('Rename…'), keys: 'Shift+F6'},
        {label: _('Change Signature…'), keys: 'Ctrl+F6'},
        '-',
        {label: _('Extract Method…'), keys: 'Ctrl+Alt+M'},
        {label: _('Extract Variable…'), keys: 'Ctrl+Alt+V'},
        {label: _('Extract Constant…'), keys: 'Ctrl+Alt+C'},
        {label: _('Inline…'), keys: 'Ctrl+Alt+N'},
    ]},
    {label: _('Build'), children: [
        {label: _('Build Project'), keys: 'Ctrl+F9'},
        ...(cpp ? [] : [{label: _('Rebuild Project'), keys: 'Ctrl+Shift+F9'}]),
    ]},
    {label: _('Run'), children: [
        {label: _('Run'), keys: 'Shift+F10'},
        {label: _('Debug'), keys: 'Shift+F9'},
        {label: _('Run…'), keys: 'Alt+Shift+F10'},
        {label: _('Stop'), keys: 'Ctrl+F2'},
        '-',
        {label: _('Toggle Breakpoint'), keys: 'Ctrl+F8'},
        {label: _('View Breakpoints'), keys: 'Ctrl+Shift+F8'},
    ]},
    {label: _('Git'), children: [
        {label: _('Commit…'), keys: 'Ctrl+K'},
        {label: _('Push…'), keys: 'Ctrl+Shift+K'},
        {label: _('Update Project…'), keys: 'Ctrl+T'},
        {label: _('VCS Operations…'), keys: 'Alt+`'},
    ]},
    {label: _('Tools'), children: [
        {label: _('Find Action…'), keys: 'Ctrl+Shift+A'},
    ]},
    {label: _('Help'), children: [
        {label: _('Find Action…'), keys: 'Ctrl+Shift+A'},
        {label: _('Keymap Reference'), uri: 'https://www.jetbrains.com/help/idea/reference-keymap-win-default.html'},
    ]},
];

PROFILES.push(
    {
        name: 'IntelliJ IDEA',
        match: /jetbrains-idea|intellij/i,
        settings: {keys: 'Ctrl+Alt+S'},
        menus: jetbrainsMenus({cpp: false}),
    },
    {
        name: 'CLion',
        match: /jetbrains-clion|clion/i,
        settings: {keys: 'Ctrl+Alt+S'},
        menus: jetbrainsMenus({cpp: true}),
    },
    {
        // Pozostałe IDE JetBrains (PyCharm, WebStorm, ...)
        name: 'JetBrains',
        match: /^jetbrains-(?!toolbox)/i,
        settings: {keys: 'Ctrl+Alt+S'},
        menus: jetbrainsMenus({cpp: false}),
    },
);

// Menu dla każdej innej aplikacji: podstawowa edycja działa prawie wszędzie.
export const GENERIC_MENUS = [
    {label: _('File'), children: [
        {label: _('New'), keys: 'Ctrl+N'},
        {label: _('Open…'), keys: 'Ctrl+O'},
        {label: _('Save'), keys: 'Ctrl+S'},
        {label: _('Save As…'), keys: 'Ctrl+Shift+S'},
        '-',
        {label: _('Print…'), keys: 'Ctrl+P'},
    ]},
    {label: _('Edit'), children: [
        ...EDIT_BASIC,
        '-',
        {label: _('Find…'), keys: 'Ctrl+F'},
    ]},
];

/**
 * @param {...string} ids  id aplikacji, WM_CLASS, sandboxed app id
 */
export function findProfile(...ids) {
    const keys = ids.filter(Boolean);
    return PROFILES.find(p => keys.some(k => p.match.test(k))) ?? null;
}
