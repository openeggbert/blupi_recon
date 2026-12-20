// Speedy Blupi 1 / Speedy Eggbert 1 session (the SDL3 port's blupi-sdl3 and its edition programs).

import { G } from './globals.js';
import { presentView, viewScreen, MAX_VIEW_WIDTH } from '../../render/wide.js';
import { WideEditor } from '../../app/wide_editor.js';
import { LanguageService } from '../../platform/language.js';
import { catalog } from './catalog.js';
import { BlupiGame } from './blupi.js';
import { StateHash, StateDump } from './state_hash.js';
import { setRandState } from '../../core/rand.js';
import { table_char } from './generated/tables.js';
import { createEdition } from './editions/index.js';
import { loadProbes, applyProbes } from './probe.js';
import { ProviderList, OfflineBackend } from '../../net/backend.js';
import { RelayBackend } from '../../net/relay_backend.js';
import { SB1 as NET_RULES } from '../../net/game_protocol.js';
import { WM_PHASE_DP_REFRESH, WM_PHASE_DP_JOIN, WM_PHASE_DP_DOCREATE } from './generated/constants.js';

export async function createSb1(opts) {
    const { vfs, target } = opts;
    setRandState(1);
    G.vfs = vfs;
    G.edition = target.edition;
    G.editionKey = opts.editionKey;
    G.log = opts.log || (() => {});
    G.info = opts.info || (() => {});
    G.host = opts.host || null;
    G.audio = opts.audio || null;
    G.music = opts.music || null;
    Object.assign(G, {
        g_pEvent: null, g_pPixmap: null, g_pSound: null, g_pNetwork: null, g_pMovie: null, g_pDecor: null,
        g_bFullScreen: 0, g_bTrueColorBack: 0, g_benchmark: 0, g_timer: 0, g_bActive: 0, g_bTermInit: 0,
        g_speedRate: 1, g_timerInterval: 50, g_mouseType: 1, g_lastPhase: 999, g_CDPath: '', g_bQuit: false, g_lastSprite: 0,
    });

    // The language service: the edition's built-in packs and the player's own (languages\*.txt).
    const language = new LanguageService(catalog, table_char);
    language.log = G.info;
    const builtins = [];
    for (const file of catalog.packs[target.edition] || []) builtins.push({ file, text: await opts.readPack('languages/' + file) });
    const userPacks = [];
    for (const name of vfs.list('languages\\*.txt')) {
        const bytes = vfs.read('languages\\' + name);
        if (bytes) userPacks.push({ file: name, text: new TextDecoder().decode(bytes) });
    }
    language.init({ edition: target.edition, installedCode: opts.packCode, builtins, userPacks, wanted: opts.language || '' });
    G.language = language;

    const edition = createEdition(G.editionKey);
    // The network: the Free Direct server through relay_backend.js (the browser always; headless runs
    // only with --net-server), else a backend that lists the providers and connects nowhere.
    const providers = new ProviderList(opts.headless ? 'desktop' : 'browser', (id, en) => language.portText(id, en));
    const netBackend = opts.netBackend || (opts.net || !opts.headless
        ? new RelayBackend(providers, {
            rules: NET_RULES,
            edition: () => G.edition,
            readFile: (name) => G.vfs.read(name),
            phases: { refresh: WM_PHASE_DP_REFRESH, join: WM_PHASE_DP_JOIN, create: WM_PHASE_DP_DOCREATE },
            event: () => G.g_pEvent,
            decor: () => G.g_pDecor,
            log: (t) => G.info(t),
        }, opts.net || {})
        : new OfflineBackend(providers));
    const game = new BlupiGame({
        colorDepth: opts.colorDepth || 0,
        imageDir: G.editionKey === 3 ? 'image\\' : 'image08\\',
        netBackend,
        makeDecor: edition.makeDecor,
        makeEvent: edition.makeEvent,
    });
    if (!game.initialize()) throw new Error(game.failure || 'the game could not start');
    if (netBackend.intercept) game.intercept = (msg) => netBackend.intercept(msg);
    if (netBackend.tick) game.netTick = (frame) => netBackend.tick(frame, G.g_pNetwork);

    const presentMode = { wide: false };
    const wideEditor = new WideEditor(G, game, { tools: 7, phaseBuild: 1526 });
    return {
        target,
        identification: opts.identification,
        game,
        language,
        quit: () => G.g_bQuit,
        phase: () => (G.g_pEvent ? G.g_pEvent.GetPhase() : 0),
        stateHash: () => StateHash(),
        stateDump: () => StateDump(),
        screenHash: () => (G.g_pPixmap ? G.g_pPixmap.ScreenHash() : '0000000000000000'),
        screen: () => (G.g_pPixmap ? G.g_pPixmap.screen() : null),
        // Widescreen (render/wide.js): the page sets the view's width; 640 is the faithful frame.
        supportsWide: true,
        setViewWidth: (width) => { game.viewWidth = width > 640 ? Math.min(width, MAX_VIEW_WIDTH) & ~1 : 0; },
        frameX: () => (game.viewWidth > 640 ? ((game.viewWidth - 640) / 2) | 0 : 0),
        render: (presenter) => presentView(G.g_pPixmap, presenter, presentMode),
        viewScreen: () => viewScreen(G.g_pPixmap, game.viewWidth | 0),
        portInput: wideEditor.input(),
        timerInterval: () => G.g_timerInterval,
        touchMode: () => {
            const phase = G.g_pEvent ? G.g_pEvent.GetPhase() : 0;
            return phase === 1525 || phase === 1530 ? 'play' : phase === 1526 ? 'editor' : 'off';   // PLAY, PLAYTEST, BUILD
        },
        afterIteration: () => {},
        setProbes: (text) => {
            const probes = loadProbes(text);
            game.prepareTick = (frame) => applyProbes(probes, frame, false);
            game.beforeDraw = (frame) => applyProbes(probes, frame, true);
        },
        close: () => { if (!G.g_bQuit) game.WindowProc(0x0010 /* WM_CLOSE */, 0, 0); },
        G,
        net: netBackend,
    };
}
