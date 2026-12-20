// The program's global variables (src/blupi.cpp and the port's main.cpp), shared by the modules
// as the C++ shares its globals. One game runs per page or test process.

export const G = {
    vfs: null,              // platform/vfs.js Vfs: data root + user root
    language: null,         // platform/language.js LanguageService
    edition: 'blupi',       // 'blupi' | 'eggbert' (from the data)
    editionKey: 0,          // 0 full game, 1 Eggbert Demo, 2 Eggbert Valueware, 3 June 1998 Blupi demo
    log: (text) => {},      // debug log
    info: (text) => {},     // informational log

    g_pEvent: null,
    g_pPixmap: null,
    g_pSound: null,
    g_pNetwork: null,
    g_pMovie: null,
    g_pDecor: null,

    g_bFullScreen: 0,
    g_bTrueColorBack: 0,
    g_benchmark: 0,
    g_timer: 0,
    g_bActive: 0,
    g_bTermInit: 0,
    g_speedRate: 1,
    g_timerInterval: 50,
    g_mouseType: 1,         // MOUSETYPEGRA
    g_lastPhase: 999,
    g_CDPath: '',
    g_bQuit: false,
    g_lastSprite: 0,

    host: null,             // presentation/host hooks (cursor, title); null when headless
};

/** LANGUAGE_DE (port_switches.h): the pack's variant is "de". */
export function LANGUAGE_DE() { return G.language ? G.language.languageDe() : 0; }

/** VERSION_TEXT (port_switches.h): the edition's title-screen version. */
export function VERSION_TEXT() { return G.language ? G.language.versionText() : 'Version 1.0'; }
