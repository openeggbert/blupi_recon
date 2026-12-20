// The page: imported games, folder import, target choice, settings, and the running game (the
// session, its presentation, input, audio and loop). The game itself is in src/games/.

import { Storage } from './platform/storage.js';
import { filesFromInput, filesFromHandle, filesFromDrop, examine } from './platform/import.js';
import { TARGETS } from './platform/targets.js';
import { Presenter } from './render/present.js';
import { Input } from './platform/input.js';
import { AudioMixer } from './platform/audio.js';
import { MusicPlayer } from './platform/music.js';
import { TickClock } from './core/timing.js';
import { translateHostEvent } from './app/host_adapter.js';
import { createSession } from './app/session.js';
import { TouchControls } from './platform/touch.js';
import { decodeCp1252 } from './platform/language.js';
import { readScript, postScriptedInput } from './app/headless_run.js';
import { invite } from './net/relay.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const TITLES = {
    'sb1/blupi/us': 'Speedy Blupi (English)', 'sb1/blupi/de': 'Speedy Blupi (Deutsch)', 'sb1/blupi/fr': 'Speedy Blupi (Français)',
    'sb1/blupi/demo': 'Speedy Blupi Demo (June 1998)',
    'sb1/eggbert/en': 'Speedy Eggbert (English)', 'sb1/eggbert/de': 'Speedy Eggbert (Deutsch)',
    'sb1/eggbert/es': 'Speedy Eggbert (Español)', 'sb1/eggbert/fr': 'Speedy Eggbert (Français)',
    'sb1/eggbert/it': 'Speedy Eggbert (Italiano)', 'sb1/eggbert/pt': 'Speedy Eggbert (Português)',
    'sb1/eggbert/demo': 'Speedy Eggbert Demo', 'sb1/eggbert/value': 'Speedy Eggbert SE Valueware',
    'sb2/blupi/en': 'Speedy Blupi 2 (English)', 'sb2/blupi/de': 'Speedy Blupi 2 (Deutsch)', 'sb2/blupi/fr': 'Speedy Blupi 2 (Français)',
    'sb2/eggbert/en': 'Speedy Eggbert 2 (English)',
};
export const titleOf = (id) => TITLES[id] || id;

const DEFAULTS = {
    color: 0,            // 0: as config.def says (TrueColor / Benchmark), 8 or 16
    language: '',        // '' : the installed language
    scaling: 'fit',      // fit | integer
    view: 'standard',    // standard (4:3) | auto | ratio
    ratio: '16:9',
    volume: 100,
    music: true,
    server: '',          // Free Direct server address ('' : the default)
};

const state = {
    storage: null,
    settings: { ...DEFAULTS },
    running: null,       // {session, runner}
    pending: null,       // an examined import awaiting a target choice
};

function status(text) { $('status').textContent = text; }

function log(text) {
    const l = $('log');
    l.textContent += text + '\n';
    l.scrollTop = l.scrollHeight;
}

// ---------------------------------------------------------------------------------------------
// Settings

async function loadSettings() {
    const saved = await state.storage.get('settings', 'page');
    state.settings = { ...DEFAULTS, ...(saved || {}) };
    for (const [k, v] of Object.entries(state.settings)) {
        const el = $('set-' + k);
        if (!el) continue;
        if (el.type === 'checkbox') el.checked = !!v;
        else el.value = String(v);
    }
    $('ratio-row').hidden = state.settings.view !== 'ratio';
}

function readSettings() {
    const s = state.settings;
    s.color = parseInt($('set-color').value, 10) || 0;
    s.language = $('set-language').value;
    s.scaling = $('set-scaling').value;
    s.view = $('set-view').value;
    s.ratio = $('set-ratio').value;
    s.volume = parseInt($('set-volume').value, 10);
    s.music = $('set-music').checked;
    s.server = $('set-server').value.trim();
    $('ratio-row').hidden = s.view !== 'ratio';
    state.storage.put('settings', 'page', { ...s });
    applyLiveSettings();
}

function applyLiveSettings() {
    const r = state.running;
    if (!r) return;
    r.presenter.integer = state.settings.scaling === 'integer';
    r.presenter.layout();
    r.audio.setMasterLevel(state.settings.volume / 100);
    if (r.music) r.music.setMasterLevel(state.settings.music ? state.settings.volume / 100 : 0);
    r.updateView && r.updateView();
}

// ---------------------------------------------------------------------------------------------
// Games

async function refreshGames() {
    const games = (await state.storage.games()).sort((a, b) => a.id.localeCompare(b.id));
    const list = $('games');
    list.textContent = '';
    if (!games.length) {
        const p = document.createElement('p');
        p.className = 'hint';
        p.textContent = 'No game imported yet. Choose your installed game folder or CD below.';
        list.append(p);
    }
    for (const g of games) {
        const row = document.createElement('div');
        row.className = 'game';
        const name = document.createElement('span');
        name.textContent = titleOf(g.id);
        const size = document.createElement('small');
        size.textContent = `${g.files.length} files, ${(g.files.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(1)} MB`;
        const play = document.createElement('button');
        play.textContent = 'Play';
        play.className = 'primary';
        play.onclick = () => startGame(g.id);
        const remove = document.createElement('button');
        remove.textContent = 'Remove';
        remove.onclick = async () => {
            if (!confirm(`Remove ${titleOf(g.id)} and its saved games from this browser?`)) return;
            await state.storage.removeGame(g.id, true);
            refreshGames();
        };
        row.append(name, size, play, remove);
        list.append(row);
    }
    return games;
}

async function importPicked(files) {
    if (!files.length) return;
    status(`Examining ${files.length} files…`);
    const result = await examine(files);
    const id = result.identification;
    for (const e of id.evidence || []) log(e);
    if (!id.game) {
        status(`Not a Speedy Blupi or Speedy Eggbert folder: ${id.reason}.`);
        return;
    }
    if (id.ok && id.target) return saveImport(result, id.target.id);
    // Ask which target these files are.
    state.pending = result;
    const select = $('choose-target');
    select.textContent = '';
    const options = (id.candidates && id.candidates.length) ? id.candidates : TARGETS.filter((t) => t.game === id.game);
    for (const t of options) {
        const o = document.createElement('option');
        o.value = t.id;
        o.textContent = titleOf(t.id);
        if (id.guess && id.guess.id === t.id) o.selected = true;
        select.append(o);
    }
    $('chooser').hidden = false;
    status(`Which game is this? (${id.reason})`);
}

async function saveImport(result, targetId) {
    $('chooser').hidden = true;
    state.pending = null;
    const meta = {
        id: targetId,
        files: result.files.map((f) => ({ path: f.path, size: f.size })),
        evidence: result.identification.evidence || [],
        importedAt: Date.now(),
    };
    await state.storage.saveGame(meta, result.files, (done, total) =>
        status(`Copying the game's files into this browser: ${Math.round(100 * done / Math.max(1, total))} %`));
    status(`${titleOf(targetId)}: ${meta.files.length} files kept in this browser.`);
    await refreshGames();
}

// ---------------------------------------------------------------------------------------------
// The Free Direct server dialog (the SDL3 port's server screen, as an HTML dialog)

const DEFAULT_SERVER = 'fds.openeggbert.com';

/**
 * Asks for a server and a room; connect(server, room) enters it and returns an error or null.
 * Resolves with {server, room} once connected (after showing a created room's ID), null on cancel.
 */
function requestServer(defaults, connect) {
    const dialog = $('server-dialog');
    const server = $('server-address'), room = $('server-room'), error = $('server-error');
    server.value = defaults.server || state.settings.server || DEFAULT_SERVER;
    room.value = defaults.room || '';
    error.textContent = '';
    $('server-created').hidden = true;
    $('server-ok').textContent = 'Connect';
    state.running && (state.running.input.enabled = false);
    return new Promise((resolve) => {
        let connected = false;
        const finish = (value) => {
            dialog.close();
            state.running && (state.running.input.enabled = true);
            $('screen').focus();
            resolve(value);
        };
        $('server-cancel').onclick = () => finish(null);
        $('server-paste').onclick = async () => {
            try {
                const got = invite(await navigator.clipboard.readText());
                if (!got) { error.textContent = 'The clipboard holds no room ID.'; return; }
                if (got.server) server.value = got.server;
                if (got.room) room.value = got.room;
            } catch (e) {
                error.textContent = 'The browser did not allow reading the clipboard; paste with Ctrl+V.';
            }
        };
        room.onpaste = (e) => {
            const got = invite(e.clipboardData.getData('text'));
            if (!got) return;
            e.preventDefault();
            if (got.server) server.value = got.server;
            if (got.room) room.value = got.room;
        };
        $('server-form').onsubmit = async (e) => {
            e.preventDefault();
            if (connected) { finish({ server: server.value, room: room.value }); return; }
            error.textContent = 'Connecting…';
            const problem = await connect(server.value.trim(), room.value.trim());
            if (problem) { error.textContent = problem; return; }
            error.textContent = '';
            connected = true;
            state.settings.server = server.value.trim();
            state.storage.put('settings', 'page', { ...state.settings });
            if (!room.value.trim() && state.createdRoom) {
                // Show the new room's ID and the link; "Continue" closes.
                $('server-created').hidden = false;
                $('room-id').textContent = state.createdRoom.id;
                const link = new URL(location.href);
                link.search = '';
                link.searchParams.set('server', server.value.trim());
                link.searchParams.set('room', state.createdRoom.id);
                $('room-link').href = link.href;
                $('room-id').onclick = () => navigator.clipboard && navigator.clipboard.writeText(state.createdRoom.id).catch(() => {});
                $('room-share').hidden = !navigator.share;
                $('room-share').onclick = () => navigator.share({ title: 'Speedy Blupi', text: 'Join my game', url: link.href }).catch(() => {});
                $('server-ok').textContent = 'Continue';
                room.value = state.createdRoom.id;
            } else {
                finish({ server: server.value, room: room.value });
            }
        };
        dialog.showModal();
    });
}

// ---------------------------------------------------------------------------------------------
// Running a game

// Where the page finds the SDL3 port's files it shares (language packs, GeneralUser GS): next to
// it (tools/serve.mjs mounts them, tools/build_site.mjs copies them), or one level up when a plain
// static server serves the whole repository and the page is /js_port/.
const SHARED_BASES = ['', '../'];
const SOUNDFONT_URLS = ['soundfont/GeneralUser-GS.sf2', '../port/third_party/generaluser-gs/GeneralUser-GS.sf2'];

async function soundFont() {
    const own = await state.storage.get('assets', 'soundfont');
    if (own) return own;
    for (const url of SOUNDFONT_URLS) {
        try {
            const r = await fetch(url);
            if (r.ok) return await r.arrayBuffer();
        } catch (e) { /* none on this server */ }
    }
    return null;
}

/** A built-in language pack of the SDL3 port (port/languages/, port/games/sb2/languages/). */
async function readPack(name) {
    for (const base of SHARED_BASES) {
        try {
            const r = await fetch(base + 'port/' + name);
            if (r.ok) return await r.text();
        } catch (e) { /* try the next place */ }
    }
    throw new Error(`language pack port/${name} not found on this server. Serve the page with ` +
        '"node js_port/tools/serve.mjs" (it adds the SDL3 port\'s language packs and SoundFont), or build a ' +
        'self-contained site with "node js_port/tools/build_site.mjs" and serve build/js-port/site/.');
}

/** The view's width for the settings and the stage's shape (the SDL3 port's --wide auto|W|A:B). */
function viewWidth(stage) {
    const s = state.settings;
    if (params.get('test-view')) return Math.max(640, Math.min(1120, parseInt(params.get('test-view'), 10) || 640)) & ~1;   // local tests
    if (s.view === 'standard') return 640;
    let aspect;
    if (s.view === 'auto') aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
    else {
        const [a, b] = s.ratio.split(':').map(Number);
        aspect = a > 0 && b > 0 ? a / b : 4 / 3;
    }
    // As the SDL3 port's update_auto_width: the frame's height times the shape, truncated, between
    // 4:3 and 21:9 (1120), even so that the frame stays on whole pixels.
    const width = Math.floor(480 * aspect);
    return Math.max(640, Math.min(1120, width)) & ~1;
}

async function startGame(gameId) {
    if (state.running) return;
    const meta = await state.storage.get('games', gameId);
    if (!meta) return;
    status(`Loading ${titleOf(gameId)}…`);
    const [entries, userEntries] = await Promise.all([state.storage.entries('files', gameId), state.storage.entries('user', gameId)]);
    const files = entries.map((e) => {
        const bytes = new Uint8Array(e.value);
        return { path: e.path, size: bytes.length, bytes: () => bytes };
    });
    const userFiles = userEntries.map((e) => ({ path: e.path, bytes: () => new Uint8Array(e.value) }));

    const stage = $('stage');
    $('menu').hidden = true;
    stage.hidden = false;
    const canvas = $('screen');
    const presenter = new Presenter(canvas, stage);
    presenter.integer = state.settings.scaling === 'integer';
    const input = new Input();
    input.attach(canvas, presenter);
    const audio = new AudioMixer();
    audio.setMasterLevel(state.settings.volume / 100);
    audio.ensure();
    let music = null;
    const sf2 = state.settings.music ? await soundFont() : null;
    if (sf2 && audio.ctx) {
        music = new MusicPlayer(audio);
        try {
            await music.init(sf2);
            music.setMasterLevel(state.settings.volume / 100);
        } catch (e) {
            log('Music unavailable: ' + e.message);
            music = null;
        }
    }

    // Writes go to IndexedDB in order.
    let writes = Promise.resolve();
    const onUserWrite = (path, bytes) => { writes = writes.then(() => state.storage.writeUser(gameId, path, bytes.slice())).catch((e) => log(e.message)); };
    const onUserRemove = (path) => { writes = writes.then(() => state.storage.removeUser(gameId, path)).catch((e) => log(e.message)); };

    const host = {
        getMouse: () => ({ x: input.mouse.x, y: input.mouse.y }),
        showCursor: () => {},
        setCursor: (sprite) => { canvas.dataset.sprite = String(sprite); },
        joyGetNumDevs: () => input.padCount(),
        joyGetDevName: (i) => input.padName(i),
        joyGetPosEx: (i) => {
            const p = input.pad(i);
            return p ? { x: p.x + 32768, y: p.y + 32768, buttons: p.buttons } : null;
        },
    };

    let session;
    try {
        session = await createSession({
            files,
            userFiles,
            targetId: gameId,
            colorDepth: state.settings.color,
            language: state.settings.language,
            readPack,
            log: () => {},
            info: (t) => log(t),
            onUserWrite,
            onUserRemove,
            host,
            audio,
            music,
            net: {
                server: params.get('server') || state.settings.server || DEFAULT_SERVER,
                room: params.get('room') || '',
                auto: params.get('test-autoserver') === '1',
                debug: params.get('test-netdebug') === '1',
                securePage: location.protocol === 'https:',
                requestServer,
                roomCreated: (id, url) => {
                    state.createdRoom = { id, url };
                    log(`network: room ${id} on ${url}`);
                },
            },
        });
    } catch (e) {
        log(e.stack || String(e));
        status(`${titleOf(gameId)} did not start: ${e.message}`);
        stage.hidden = true;
        $('menu').hidden = false;
        if (music) music.close();
        return;
    }
    status('');
    document.title = titleOf(gameId);
    const touch = new TouchControls($('touch'), input, () => (session.touchMode ? session.touchMode() : 'off'));
    input.onTouchControl = (e, kind) => touch.pointer(e, kind);

    const clock = new TickClock(session.timerInterval());
    // Local tests only: frame-indexed input as the headless runs read it (?test-script=URL).
    let script = [];
    if (params.get('test-script')) {
        try { script = readScript(await (await fetch(params.get('test-script'))).text()); } catch (e) { log('test script: ' + e.message); }
    }
    const postInput = script.length ? (frame) => postScriptedInput(script, frame, session) : null;
    const game = session.game;
    let ended = false;
    let raf = 0;
    let timer = 0;
    const port = session.portInput || null;
    const windowProc = (m, w, l) => game.WindowProc(m, w, l);

    const updateView = () => {
        const width = session.supportsWide ? viewWidth(stage) : 640;
        if (session.setViewWidth) session.setViewWidth(width);
        presenter.resize(width, 480, session.frameX ? session.frameX() : 0);
        presenter.clear();
    };

    const finish = async () => {
        if (ended) return;
        ended = true;
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisibility);
        touch.hide();
        if (music) music.close();
        audio.suspend();
        await writes;
        state.running = null;
        stage.hidden = true;
        $('menu').hidden = false;
        document.title = 'Speedy Blupi · JavaScript';
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        status(`${titleOf(gameId)} closed; saved games stay in this browser.`);
    };

    const step = () => {
        timer = 0;
        if (ended) return;
        const now = performance.now();
        for (const e of input.take()) {
            translateHostEvent(e, windowProc, port);
            if (session.quit()) break;
        }
        if (port && port.poll) port.poll();
        input.pollPads();
        if (!session.quit()) game.pump(clock.due(now), postInput);
        if (session.afterIteration) session.afterIteration();
        if (session.quit()) {
            finish();
            return;
        }
        touch.update();
        timer = setTimeout(step, Math.max(1, Math.min(clock.wait(performance.now()), 8)));
    };

    // Multiplayer connection notices: browsers suspend hidden tabs, so the page says what happened
    // (README "Multiplayer"): paused while hidden, the server connection lost, connected again.
    const relay = session.net && session.net.relay ? session.net.relay : null;
    const net = { was: false, lost: false, hiddenAt: 0, note: '', until: 0 };
    const netNotice = () => {
        if (!relay) return;
        const el = $('net-status');
        const now = performance.now();
        let text = '', lost = false;
        if (relay.connected) {
            if (net.lost) {
                net.note = 'Connected again to the Free Direct server.';
                net.until = now + 6000;
            }
            net.was = true;
            net.lost = false;
            if (net.note && now < net.until) text = net.note;
        } else if (net.was) {
            net.lost = lost = true;
            text = 'Disconnected from the Free Direct server' + (relay.error ? ` (${relay.error})` : '') +
                '. The browser may have suspended this tab, or the network failed; this player\'s multiplayer game has ended. ' +
                'To play again, choose the Internet service again: the server and the room are filled in.';
        }
        el.classList.toggle('lost', lost);
        if (el.textContent !== text) el.textContent = text;
        el.hidden = !text;
    };

    const draw = () => {
        if (ended) return;
        raf = requestAnimationFrame(draw);
        netNotice();
        if (session.render) session.render(presenter);
        else presenter.present(session.screen());
    };

    const onVisibility = () => {
        if (relay && relay.connected) {
            if (document.hidden) net.hiddenAt = performance.now();
            else if (net.hiddenAt) {
                const s = Math.round((performance.now() - net.hiddenAt) / 1000);
                net.note = `The tab was hidden for ${s} s: the game was paused; the connection to the server held.`;
                net.until = performance.now() + 6000;
                net.hiddenAt = 0;
            }
        }
        if (document.hidden) {
            input.focus(false);
            audio.suspend();
            if (music) music.suspend();
        } else {
            audio.resume();
            if (music) music.resume();
            clock.reset(performance.now());
            input.focus(true);
        }
    };
    document.addEventListener('visibilitychange', onVisibility);

    state.running = { session, presenter, audio, music, input, updateView, finish };
    updateView();
    canvas.focus();
    step();
    draw();
}

// ---------------------------------------------------------------------------------------------
// Page wiring

function toggleFullscreen() {
    const el = $('stage');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

async function main() {
    if (!window.indexedDB) {
        status('This browser has no IndexedDB: the game cannot be stored.');
        return;
    }
    state.storage = await Storage.open();
    await loadSettings();
    await refreshGames();

    $('pick-input').addEventListener('change', async (e) => {
        await importPicked(filesFromInput(e.target.files));
        e.target.value = '';
    });
    if (window.showDirectoryPicker) {
        $('pick-dir').hidden = false;
        $('pick-dir').onclick = async () => {
            try {
                const dir = await window.showDirectoryPicker({ mode: 'read' });
                status('Reading the folder…');
                await importPicked(await filesFromHandle(dir));
            } catch (e) {
                if (e.name !== 'AbortError') status(e.message);
            }
        };
    }
    const drop = $('drop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async (e) => {
        e.preventDefault();
        drop.classList.remove('over');
        status('Reading the dropped folder…');
        await importPicked(await filesFromDrop(e.dataTransfer.items));
    });
    $('choose-ok').onclick = () => state.pending && saveImport(state.pending, $('choose-target').value);
    $('choose-cancel').onclick = () => { $('chooser').hidden = true; state.pending = null; status(''); };

    for (const id of ['set-color', 'set-language', 'set-scaling', 'set-view', 'set-ratio', 'set-volume', 'set-music', 'set-server']) {
        $(id).addEventListener('change', readSettings);
    }
    $('set-volume').addEventListener('input', readSettings);
    $('sf2-input').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        await state.storage.put('assets', 'soundfont', await f.arrayBuffer());
        $('sf2-state').textContent = `Your SoundFont: ${f.name}`;
    });
    $('sf2-clear').onclick = async () => {
        await state.storage.delete('assets', 'soundfont');
        $('sf2-state').textContent = 'GeneralUser GS (served with the page)';
    };
    if (await state.storage.get('assets', 'soundfont')) $('sf2-state').textContent = 'Your SoundFont (stored in this browser)';

    $('btn-fullscreen').onclick = toggleFullscreen;
    $('btn-menu').onclick = () => {
        if (state.running) state.running.session.close();
    };
    document.addEventListener('keydown', (e) => {
        if (e.key === 'F11' && state.running) {
            e.preventDefault();
            toggleFullscreen();
        }
    });
    window.addEventListener('resize', () => state.running && state.running.updateView());
    document.addEventListener('fullscreenchange', () => state.running && setTimeout(() => state.running && state.running.updateView(), 50));

    // Local tests only (tools/browser_check.mjs): import from a server listing instead of a folder.
    const testImport = params.get('test-import');
    if (testImport) {
        const base = testImport.replace(/\/?$/, '/');
        const listing = await (await fetch(base + 'index.json')).json();
        const files = listing.map((f) => ({
            path: f.path,
            size: f.size,
            read: async () => (await fetch(base + f.path.split('/').map(encodeURIComponent).join('/'))).arrayBuffer(),
        }));
        await importPicked(files);
        const choice = params.get('test-target');
        if (state.pending && choice) await saveImport(state.pending, choice);
    }
    const games2 = await refreshGames();
    document.body.dataset.games = games2.map((g) => g.id).join(' ');

    const auto = params.get('play');
    if (auto && games2.some((g) => g.id === auto)) startGame(auto);
}

window.blupiDebug = { state, decodeCp1252 };
main().catch((e) => { status(e.message); log(e.stack || String(e)); });
