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
// Labels are US English marked with N_() - they are translated later,
// into the language of the app (locale/*.json).

import {N_} from './i18n.js';

const EDIT_BASIC = [
    {label: N_('Undo'), keys: 'Ctrl+Z'},
    {label: N_('Redo'), keys: 'Ctrl+Shift+Z'},
    '-',
    {label: N_('Cut'), keys: 'Ctrl+X'},
    {label: N_('Copy'), keys: 'Ctrl+C'},
    {label: N_('Paste'), keys: 'Ctrl+V'},
    {label: N_('Select All'), keys: 'Ctrl+A'},
];

// ---------------------------------------------------------------------------
// Chromium-based browsers

const chromiumMenus = (name, scheme) => [
    {label: N_('File'), children: [
        {label: N_('New Tab'), keys: 'Ctrl+T'},
        {label: N_('New Window'), keys: 'Ctrl+N'},
        {label: N_('New Private Window'), keys: 'Ctrl+Shift+N'},
        '-',
        {label: N_('Open File…'), keys: 'Ctrl+O'},
        {label: N_('Open Location…'), keys: 'Ctrl+L'},
        {label: N_('Reopen Closed Tab'), keys: 'Ctrl+Shift+T'},
        '-',
        {label: N_('Close Tab'), keys: 'Ctrl+W'},
        {label: N_('Close Window'), keys: 'Ctrl+Shift+W'},
        '-',
        {label: N_('Save Page As…'), keys: 'Ctrl+S'},
        {label: N_('Print…'), keys: 'Ctrl+P'},
    ]},
    {label: N_('Edit'), children: [
        ...EDIT_BASIC.slice(0, 6),
        {label: N_('Paste and Match Style'), keys: 'Ctrl+Shift+V'},
        {label: N_('Select All'), keys: 'Ctrl+A'},
        '-',
        {label: N_('Find…'), keys: 'Ctrl+F'},
        {label: N_('Find Next'), keys: 'Ctrl+G'},
        {label: N_('Find Previous'), keys: 'Ctrl+Shift+G'},
    ]},
    {label: N_('View'), children: [
        {label: N_('Always Show Bookmarks Bar'), keys: 'Ctrl+Shift+B'},
        '-',
        {label: N_('Reload This Page'), keys: 'Ctrl+R'},
        {label: N_('Force Reload This Page'), keys: 'Ctrl+Shift+R'},
        '-',
        {label: N_('Full Screen'), keys: 'F11'},
        {label: N_('Actual Size'), keys: 'Ctrl+0'},
        {label: N_('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
        {label: N_('Zoom Out'), keys: 'Ctrl+-'},
        '-',
        {label: N_('Developer'), children: [
            {label: N_('View Source'), keys: 'Ctrl+U'},
            {label: N_('Developer Tools'), keys: 'Ctrl+Shift+I'},
            {label: N_('JavaScript Console'), keys: 'Ctrl+Shift+J'},
            {label: N_('Inspect Element'), keys: 'Ctrl+Shift+C'},
        ]},
    ]},
    {label: N_('History'), children: [
        {label: N_('Back'), keys: 'Alt+Left'},
        {label: N_('Forward'), keys: 'Alt+Right'},
        {label: N_('Home'), keys: 'Alt+Home'},
        '-',
        {label: N_('Show Full History'), keys: 'Ctrl+H'},
        {label: N_('Clear Browsing Data…'), keys: 'Ctrl+Shift+Delete'},
    ]},
    {label: N_('Bookmarks'), children: [
        {label: N_('Bookmark This Page…'), keys: 'Ctrl+D'},
        {label: N_('Bookmark All Tabs…'), keys: 'Ctrl+Shift+D'},
        '-',
        {label: N_('Bookmark Manager'), keys: 'Ctrl+Shift+O'},
    ]},
    {label: N_('Tab'), children: [
        {label: N_('Next Tab'), keys: 'Ctrl+Tab'},
        {label: N_('Previous Tab'), keys: 'Ctrl+Shift+Tab'},
        '-',
        ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => ({label: N_('Tab %s', i), keys: `Ctrl+${i}`})),
        {label: N_('Last Tab'), keys: 'Ctrl+9'},
    ]},
    {label: N_('Tools'), children: [
        {label: N_('Show Downloads'), keys: 'Ctrl+J'},
        {label: N_('Extensions'), launch: `${scheme}://extensions`},
        {label: N_('Task Manager'), keys: 'Shift+Esc'},
    ]},
    {label: N_('Help'), children: [
        {label: N_('%s Help', name), keys: 'F1'},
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
            {label: N_('File'), children: [
                {label: N_('New Tab'), keys: 'Ctrl+T'},
                {label: N_('New Window'), keys: 'Ctrl+N'},
                {label: N_('New Private Window'), keys: 'Ctrl+Shift+P'},
                '-',
                {label: N_('Open File…'), keys: 'Ctrl+O'},
                {label: N_('Open Location…'), keys: 'Ctrl+L'},
                '-',
                {label: N_('Close Tab'), keys: 'Ctrl+W'},
                {label: N_('Close Window'), keys: 'Ctrl+Shift+W'},
                '-',
                {label: N_('Save Page As…'), keys: 'Ctrl+S'},
                {label: N_('Print…'), keys: 'Ctrl+P'},
            ]},
            {label: N_('Edit'), children: [
                ...EDIT_BASIC,
                '-',
                {label: N_('Find in Page…'), keys: 'Ctrl+F'},
                {label: N_('Find Next'), keys: 'F3'},
                {label: N_('Find Previous'), keys: 'Shift+F3'},
            ]},
            {label: N_('View'), children: [
                {label: N_('Sidebar'), keys: 'Ctrl+Alt+Z'},
                {label: N_('Bookmarks Toolbar'), keys: 'Ctrl+Shift+B'},
                {label: N_('Reader View'), keys: 'F9'},
                '-',
                {label: N_('Reload'), keys: 'Ctrl+R'},
                {label: N_('Reload (Override Cache)'), keys: 'Ctrl+Shift+R'},
                '-',
                {label: N_('Full Screen'), keys: 'F11'},
                {label: N_('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: N_('Zoom Out'), keys: 'Ctrl+-'},
                {label: N_('Actual Size'), keys: 'Ctrl+0'},
                '-',
                {label: N_('Page Source'), keys: 'Ctrl+U'},
            ]},
            {label: N_('History'), children: [
                {label: N_('Back'), keys: 'Alt+Left'},
                {label: N_('Forward'), keys: 'Alt+Right'},
                {label: N_('Home Page'), keys: 'Alt+Home'},
                '-',
                {label: N_('Show All History'), keys: 'Ctrl+Shift+H'},
                {label: N_('History Sidebar'), keys: 'Ctrl+H'},
                {label: N_('Clear Recent History…'), keys: 'Ctrl+Shift+Delete'},
                {label: N_('Restore Closed Tab'), keys: 'Ctrl+Shift+T'},
                {label: N_('Restore Closed Window'), keys: 'Ctrl+Shift+N'},
            ]},
            {label: N_('Bookmarks'), children: [
                {label: N_('Bookmark Current Tab…'), keys: 'Ctrl+D'},
                {label: N_('Bookmarks Sidebar'), keys: 'Ctrl+B'},
                {label: N_('Manage Bookmarks'), keys: 'Ctrl+Shift+O'},
            ]},
            {label: N_('Tools'), children: [
                {label: N_('Show Downloads'), keys: 'Ctrl+Shift+Y'},
                {label: N_('Add-ons and Themes'), keys: 'Ctrl+Shift+A'},
                '-',
                {label: N_('Browser Tools'), keys: 'Ctrl+Shift+I'},
                {label: N_('Web Console'), keys: 'Ctrl+Shift+K'},
                {label: N_('Responsive Design Mode'), keys: 'Ctrl+Shift+M'},
            ]},
            {label: N_('Help'), children: [
                {label: N_('Firefox Help'), uri: 'https://support.mozilla.org/'},
                {label: N_('Keyboard Shortcuts'), uri: 'https://support.mozilla.org/kb/keyboard-shortcuts-perform-firefox-tasks-quickly'},
                {label: N_('Troubleshooting Information'), launch: 'about:support'},
            ]},
        ],
    },
    {
        name: 'Files',
        match: /nautilus/i,
        about: {action: 'app.about'},
        settings: {keys: 'Ctrl+,'},
        menus: [
            {label: N_('File'), children: [
                {label: N_('New Window'), keys: 'Ctrl+N'},
                {label: N_('New Tab'), keys: 'Ctrl+T'},
                {label: N_('New Folder…'), keys: 'Ctrl+Shift+N'},
                '-',
                {label: N_('Open in Terminal'), run: ctx => ctx.spawn(['ptyxis', '--new-window'])},
                '-',
                {label: N_('Properties'), keys: 'Ctrl+I'},
                '-',
                {label: N_('Close Tab'), keys: 'Ctrl+W'},
            ]},
            {label: N_('Edit'), children: [
                ...EDIT_BASIC,
                {label: N_('Invert Selection'), keys: 'Ctrl+Shift+I'},
                '-',
                {label: N_('Rename…'), keys: 'F2'},
                {label: N_('Move to Trash'), keys: 'Delete'},
                '-',
                {label: N_('Search…'), keys: 'Ctrl+F'},
            ]},
            {label: N_('View'), children: [
                {label: N_('List View'), keys: 'Ctrl+1'},
                {label: N_('Grid View'), keys: 'Ctrl+2'},
                '-',
                {label: N_('Show Hidden Files'), keys: 'Ctrl+H'},
                {label: N_('Show Sidebar'), keys: 'F9'},
                '-',
                {label: N_('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: N_('Zoom Out'), keys: 'Ctrl+-'},
                {label: N_('Normal Size'), keys: 'Ctrl+0'},
                '-',
                {label: N_('Reload'), keys: 'F5'},
            ]},
            {label: N_('Go'), children: [
                {label: N_('Back'), keys: 'Alt+Left'},
                {label: N_('Forward'), keys: 'Alt+Right'},
                {label: N_('Enclosing Folder'), keys: 'Alt+Up'},
                '-',
                {label: N_('Home Folder'), keys: 'Alt+Home'},
                {label: N_('Downloads'), run: ctx => ctx.openFolder('DOWNLOAD')},
                {label: N_('Documents'), run: ctx => ctx.openFolder('DOCUMENTS')},
                {label: N_('Pictures'), run: ctx => ctx.openFolder('PICTURES')},
                {label: N_('Trash'), uri: 'trash:///'},
                '-',
                {label: N_('Enter Location…'), keys: 'Ctrl+L'},
            ]},
            {label: N_('Help'), children: [
                {label: N_('Files Help'), keys: 'F1'},
                {label: N_('Keyboard Shortcuts'), keys: 'Ctrl+?', shortcut: 'Ctrl+?'},
            ]},
        ],
    },
    {
        name: 'Steam',
        match: /^steam/i,
        settings: {uri: 'steam://open/settings'},
        menus: [
            {label: 'Steam', children: [
                {label: N_('Store'), uri: 'steam://store'},
                {label: N_('Library'), uri: 'steam://open/games'},
                {label: N_('Community'), uri: 'steam://url/CommunityHome'},
                '-',
                {label: N_('Downloads'), uri: 'steam://open/downloads'},
                {label: N_('Screenshots'), uri: 'steam://open/screenshots'},
                '-',
                {label: N_('Big Picture Mode'), uri: 'steam://open/bigpicture'},
                {label: N_('Check for Steam Client Updates'), uri: 'steam://checkforupdates'},
            ]},
            {label: N_('View'), children: [
                {label: N_('Store'), uri: 'steam://store'},
                {label: N_('Library'), uri: 'steam://open/games'},
                {label: N_('Downloads'), uri: 'steam://open/downloads'},
                '-',
                {label: N_('Reload'), keys: 'F5'},
                {label: N_('Back'), keys: 'Alt+Left'},
                {label: N_('Forward'), keys: 'Alt+Right'},
            ]},
            {label: N_('Friends'), children: [
                {label: N_('Friends List'), uri: 'steam://open/friends'},
                {label: N_('Add a Friend…'), uri: 'steam://open/friends/add'},
            ]},
            {label: N_('Games'), children: [
                {label: N_('View Games Library'), uri: 'steam://open/games'},
                {label: N_('Activate a Product on Steam…'), uri: 'steam://open/activateproduct'},
                {label: N_('Add a Non-Steam Game…'), uri: 'steam://open/addnonsteamgame'},
            ]},
            {label: N_('Help'), children: [
                {label: N_('Steam Support'), uri: 'https://help.steampowered.com/'},
                {label: N_('System Information'), uri: 'steam://open/systeminfo'},
            ]},
        ],
    },
    {
        name: 'Discord',
        match: /discord/i,
        settings: {keys: 'Ctrl+,'},
        menus: [
            {label: N_('File'), children: [
                {label: N_('Upload a File…'), keys: 'Ctrl+Shift+U'},
                '-',
                {label: N_('Create or Join a Server'), keys: 'Ctrl+Shift+N'},
                {label: N_('Create a Private Group'), keys: 'Ctrl+Shift+T'},
            ]},
            {label: N_('Edit'), children: [
                ...EDIT_BASIC,
                '-',
                {label: N_('Search'), keys: 'Ctrl+F'},
            ]},
            {label: N_('View'), children: [
                {label: N_('Quick Switcher'), keys: 'Ctrl+K'},
                {label: N_('Inbox'), keys: 'Ctrl+I'},
                {label: N_('Pinned Messages'), keys: 'Ctrl+P'},
                {label: N_('Member List'), keys: 'Ctrl+U'},
                '-',
                {label: N_('Zoom In'), keys: 'Ctrl+=', shortcut: 'Ctrl++'},
                {label: N_('Zoom Out'), keys: 'Ctrl+-'},
                {label: N_('Actual Size'), keys: 'Ctrl+0'},
                '-',
                {label: N_('Reload App'), keys: 'Ctrl+R'},
            ]},
            {label: N_('Navigate'), children: [
                {label: N_('Previous Channel'), keys: 'Alt+Up'},
                {label: N_('Next Channel'), keys: 'Alt+Down'},
                {label: N_('Previous Server'), keys: 'Ctrl+Alt+Up'},
                {label: N_('Next Server'), keys: 'Ctrl+Alt+Down'},
                {label: N_('Unread Channel'), keys: 'Alt+Shift+Up'},
                '-',
                {label: N_('Direct Messages'), keys: 'Ctrl+Alt+Right'},
            ]},
            {label: N_('Voice'), children: [
                {label: N_('Toggle Mute'), keys: 'Ctrl+Shift+M'},
                {label: N_('Toggle Deafen'), keys: 'Ctrl+Shift+D'},
                {label: N_('Answer Call'), keys: 'Ctrl+Enter'},
                {label: N_('Decline Call'), keys: 'Esc'},
            ]},
            {label: N_('Help'), children: [
                {label: N_('Keyboard Shortcuts'), keys: 'Ctrl+/'},
                {label: N_('Help Center'), uri: 'https://support.discord.com/hc'},
            ]},
        ],
    },
];

// ---------------------------------------------------------------------------
// JetBrains IDEs (when the IDE does not export its native menu via the registrar)

const jetbrainsMenus = ({cpp}) => [
    {label: N_('File'), children: [
        {label: N_('New…'), keys: 'Alt+Insert'},
        {label: N_('Find File…'), keys: 'Ctrl+Shift+N'},
        {label: N_('Recent Files…'), keys: 'Ctrl+E'},
        '-',
        {label: N_('Settings…'), keys: 'Ctrl+Alt+S'},
        {label: N_('Project Structure…'), keys: 'Ctrl+Alt+Shift+S'},
        '-',
        {label: N_('Save All'), keys: 'Ctrl+S'},
        {label: N_('Reload All from Disk'), keys: 'Ctrl+Alt+Y'},
        '-',
        {label: N_('Close Editor'), keys: 'Ctrl+F4'},
    ]},
    {label: N_('Edit'), children: [
        ...EDIT_BASIC,
        {label: N_('Duplicate Line'), keys: 'Ctrl+D'},
        {label: N_('Delete Line'), keys: 'Ctrl+Y'},
        '-',
        {label: N_('Find…'), keys: 'Ctrl+F'},
        {label: N_('Replace…'), keys: 'Ctrl+R'},
        {label: N_('Find in Files…'), keys: 'Ctrl+Shift+F'},
        {label: N_('Replace in Files…'), keys: 'Ctrl+Shift+R'},
        '-',
        {label: N_('Extend Selection'), keys: 'Ctrl+W'},
        {label: N_('Add Next Occurrence'), keys: 'Alt+J'},
    ]},
    {label: N_('View'), children: [
        {label: N_('Project'), keys: 'Alt+1'},
        {label: N_('Structure'), keys: 'Alt+7'},
        {label: N_('Terminal'), keys: 'Alt+F12'},
        {label: N_('Version Control'), keys: 'Alt+9'},
        '-',
        {label: N_('Hide All Tool Windows'), keys: 'Ctrl+Shift+F12'},
        {label: N_('Quick Documentation'), keys: 'Ctrl+Q'},
        {label: N_('Parameter Info'), keys: 'Ctrl+P'},
    ]},
    {label: N_('Navigate'), children: [
        {label: N_('Search Everywhere'), keys: 'Shift Shift', shortcut: '⇧⇧'},
        {label: cpp ? N_('Symbol…') : N_('Class…'), keys: 'Ctrl+N'},
        {label: N_('File…'), keys: 'Ctrl+Shift+N'},
        {label: N_('Go to Line…'), keys: 'Ctrl+G'},
        '-',
        {label: N_('Declaration'), keys: 'Ctrl+B'},
        {label: N_('Implementations'), keys: 'Ctrl+Alt+B'},
        {label: N_('Find Usages'), keys: 'Alt+F7'},
        '-',
        {label: N_('Back'), keys: 'Ctrl+Alt+Left'},
        {label: N_('Forward'), keys: 'Ctrl+Alt+Right'},
    ]},
    {label: N_('Code'), children: [
        {label: N_('Generate…'), keys: 'Alt+Insert'},
        {label: N_('Code Completion'), keys: 'Ctrl+Space'},
        {label: N_('Show Context Actions'), keys: 'Alt+Enter'},
        '-',
        {label: N_('Comment with Line Comment'), keys: 'Ctrl+/'},
        {label: N_('Comment with Block Comment'), keys: 'Ctrl+Shift+/'},
        '-',
        {label: N_('Reformat Code'), keys: 'Ctrl+Alt+L'},
        {label: N_('Optimize Imports'), keys: 'Ctrl+Alt+O'},
    ]},
    {label: N_('Refactor'), children: [
        {label: N_('Refactor This…'), keys: 'Ctrl+Alt+Shift+T'},
        {label: N_('Rename…'), keys: 'Shift+F6'},
        {label: N_('Change Signature…'), keys: 'Ctrl+F6'},
        '-',
        {label: N_('Extract Method…'), keys: 'Ctrl+Alt+M'},
        {label: N_('Extract Variable…'), keys: 'Ctrl+Alt+V'},
        {label: N_('Extract Constant…'), keys: 'Ctrl+Alt+C'},
        {label: N_('Inline…'), keys: 'Ctrl+Alt+N'},
    ]},
    {label: N_('Build'), children: [
        {label: N_('Build Project'), keys: 'Ctrl+F9'},
        ...(cpp ? [] : [{label: N_('Rebuild Project'), keys: 'Ctrl+Shift+F9'}]),
    ]},
    {label: N_('Run'), children: [
        {label: N_('Run'), keys: 'Shift+F10'},
        {label: N_('Debug'), keys: 'Shift+F9'},
        {label: N_('Run…'), keys: 'Alt+Shift+F10'},
        {label: N_('Stop'), keys: 'Ctrl+F2'},
        '-',
        {label: N_('Toggle Breakpoint'), keys: 'Ctrl+F8'},
        {label: N_('View Breakpoints'), keys: 'Ctrl+Shift+F8'},
    ]},
    {label: N_('Git'), children: [
        {label: N_('Commit…'), keys: 'Ctrl+K'},
        {label: N_('Push…'), keys: 'Ctrl+Shift+K'},
        {label: N_('Update Project…'), keys: 'Ctrl+T'},
        {label: N_('VCS Operations…'), keys: 'Alt+`'},
    ]},
    {label: N_('Tools'), children: [
        {label: N_('Find Action…'), keys: 'Ctrl+Shift+A'},
    ]},
    {label: N_('Help'), children: [
        {label: N_('Find Action…'), keys: 'Ctrl+Shift+A'},
        {label: N_('Keymap Reference'), uri: 'https://www.jetbrains.com/help/idea/reference-keymap-win-default.html'},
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
        // Other JetBrains IDEs (PyCharm, WebStorm, Android Studio, ...)
        name: 'JetBrains',
        match: /^jetbrains-(?!toolbox)|android-?studio/i,
        settings: {keys: 'Ctrl+Alt+S'},
        menus: jetbrainsMenus({cpp: false}),
    },
);

// Menus for every other app: basic editing works almost everywhere.
export const GENERIC_MENUS = [
    {label: N_('File'), children: [
        {label: N_('New'), keys: 'Ctrl+N'},
        {label: N_('Open…'), keys: 'Ctrl+O'},
        {label: N_('Save'), keys: 'Ctrl+S'},
        {label: N_('Save As…'), keys: 'Ctrl+Shift+S'},
        '-',
        {label: N_('Print…'), keys: 'Ctrl+P'},
    ]},
    {label: N_('Edit'), children: [
        ...EDIT_BASIC,
        '-',
        {label: N_('Find…'), keys: 'Ctrl+F'},
    ]},
];

/**
 * @param {...string} ids  app id, WM_CLASS, sandboxed app id
 */
export function findProfile(...ids) {
    const keys = ids.filter(Boolean);
    return PROFILES.find(p => keys.some(k => p.match.test(k))) ?? null;
}
