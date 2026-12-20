#!/usr/bin/env -S node --experimental-websocket
// Checks the JavaScript port in headless Chrome (DevTools protocol, no npm packages):
//   golden  NAME      the golden scenario run inside the page (tests/browser/golden.html) against
//                     the SDL3 port's trace: the same code on the browser's engine
//   play    TARGET    the real page: imports the target's test data folder into IndexedDB (test-only
//                     ?test-import=), starts it, lets it run, takes screenshots; then reloads the page
//                     and starts it again from IndexedDB
// Output (screenshots, a JSON report) goes to build/js-port/browser/. The Chrome profile lives in
// build/js-port/chrome-profile and is removed afterwards. Never runs an original executable.
//
//   node --experimental-websocket js_port/tools/browser_check.mjs golden attract8 play sb1/blupi/us ...
//   options: --seconds N (play time, default 20)  --chrome PATH  --keep (keep the profile)

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

if (typeof WebSocket === 'undefined') throw new Error('run with node --experimental-websocket (Node 20) or Node 22+');
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const out = join(repo, 'build', 'js-port', 'browser');
const profile = join(repo, 'build', 'js-port', 'chrome-profile');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const seconds = parseFloat(opt('seconds', '20'));
const chromePath = opt('chrome', 'google-chrome');
const keep = argv.includes('--keep');

const GOLDEN = {
    attract8: ['sb1-blupi-us', 7500, 10, 8], attract16: ['sb1-blupi-us', 7500, 10, 16],
    tour8: ['sb1-blupi-us', 800, 5, 8, 'tour.input'], tour16: ['sb1-blupi-us', 800, 5, 16, 'tour.input'],
    editor16: ['sb1-blupi-us', 360, 5, 16, 'editor.input'],
    eggbert_attract16: ['sb1-eggbert-en', 7500, 10, 16],
    'eggbert-demo_attract8': ['sb1-eggbert-demo', 7500, 10, 8],
    'eggbert-value_attract16': ['sb1-eggbert-value', 7500, 10, 16],
    'blupi-demo_attract8': ['sb1-blupi-demo', 7500, 10, 8],
    sb2_blupi_attract16: ['sb2-blupi-en', 8000, 10, 16], sb2_eggbert_attract16: ['sb2-eggbert-en', 8000, 10, 16],
    sb2_blupi_tour16: ['sb2-blupi-en', 260, 5, 16, 'sb2_tour.input'],
};
const dataDir = (t) => join(repo, 'build', 'cna-data', t.replace(/\//g, '-').replace('sb1-blupi-us', 'sb1-blupi-us'));

const tasks = [];
for (let i = 0; i < argv.length; i++) {
    if (['golden', 'play', 'relay', 'relayclient', 'wide', 'cdaudio'].includes(argv[i])) tasks.push([argv[i], argv[++i]]);
    else if (argv[i].startsWith('--') && !['--keep', '--no-webrtc', '--headful', '--wss'].includes(argv[i])) i++;   // options with a value
}
const dataNames = new Set();
for (const [kind, name] of tasks) dataNames.add(kind === 'golden' ? GOLDEN[name][0] : name.replace(/\//g, '-'));
// Scripted input for the relay check: the SDL3 port's browser-host script without its server-screen
// keys (the JS page's server dialog is submitted by ?test-autoserver=1).
const inputs = join(repo, 'build', 'js-port', 'net-input');
mkdirSync(inputs, { recursive: true });
for (const game of ['sb1']) {
    const lines = readFileSync(join(repo, 'port', 'tests', 'net', `${game}_browser_host.input`), 'utf8').split('\n')
        .filter((l) => !/^\s*(120|125|130)\s/.test(l));
    writeFileSync(join(inputs, `${game}_js_host.input`), lines.join('\n'));
}
// SB2 (its own phase tables; from port/tests/net/sb2_host_relay.input and sb2_client_relay.input, in
// real time as the SB1 browser scripts): the page hosts on the provider list's only row.
writeFileSync(join(inputs, 'sb2_js_host.input'), [
    '40 key 13', '70 click 127 434', '100 click 160 130', '110 click 242 409', '140 click 182 409',
    '150 key 82', '151 key 79', '152 key 79', '153 key 77', '170 click 242 346', '900 click 308 118',
    '1000 click 528 409', '1040 keydown 39', '1100 keyup 39', ''].join('\n'));
// The reverse: a native host in real time (its server screen creates the room, --net-room-file
// passes it on) and the page as a client on its only provider row.
writeFileSync(join(inputs, 'sb1_native_host.input'), [
    '40 click 112 430', '70 click 127 431', '100 click 160 210', '110 click 242 407', '120 key 13', '130 key 13',
    '140 click 182 407', '150 key 82', '151 key 79', '152 key 79', '153 key 77', '170 click 242 346',
    '900 click 308 118', '1000 click 527 407', '1040 keydown 39', '1100 keyup 39', ''].join('\n'));
writeFileSync(join(inputs, 'sb1_js_client.input'), [
    '40 click 112 430', '70 click 127 431', '100 click 160 130', '130 click 242 407', '200 click 140 130',
    '210 click 140 407', '240 click 308 160', '1000 keydown 37', '1100 keyup 37', ''].join('\n'));
writeFileSync(join(inputs, 'sb2_native_host.input'), [
    '40 key 13', '70 click 127 434', '100 click 160 210', '110 click 242 409', '120 key 13', '130 key 13',
    '140 click 182 409', '150 key 82', '151 key 79', '152 key 79', '153 key 77', '170 click 242 346',
    '900 click 308 118', '1000 click 528 409', '1040 keydown 39', '1100 keyup 39', ''].join('\n'));
writeFileSync(join(inputs, 'sb2_js_client.input.page'), [
    '40 key 13', '70 click 127 434', '100 click 160 130', '130 click 242 409', '200 click 140 130',
    '210 click 140 409', '240 click 308 160', '1000 keydown 37', '1100 keyup 37', ''].join('\n'));
// The wide check drives the editor with the golden scripts.
// The cdaudio check: the SB2 editor script up to its test play (a new design plays music 1; the
// hub, mission 1, has none), and it stays there.
writeFileSync(join(inputs, 'sb2_cd.input'), readFileSync(join(repo, 'port', 'tests', 'golden', 'sb2_editor.input'), 'utf8')
    .split('\n').filter((l) => !/^\s*\d/.test(l) || parseInt(l, 10) <= 200).join('\n'));
for (const f of ['editor.input', 'sb2_editor.input']) writeFileSync(join(inputs, f), readFileSync(join(repo, 'port', 'tests', 'golden', f)));
writeFileSync(join(inputs, 'sb2_js_client.input'), [
    '40 key 13', '70 click 127 434', '100 click 160 210', '130 click 242 409', '140 key 13',
    '200 click 140 130', '210 click 140 409', '240 click 308 160', '1000 keydown 37', '1100 keyup 37', ''].join('\n'));

mkdirSync(out, { recursive: true });
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });

// The page server.
const port = 8700 + Math.floor(Math.random() * 200);
// --site DIR: serve DIR as a plain static site (no port/ mounts), the page at --page PATH (e.g. the
// repository root with --page /js_port/, or build/js-port/site), as other static servers would.
const siteIndex = argv.indexOf('--site');
const pageIndex = argv.indexOf('--page');
const pagePath = pageIndex >= 0 ? argv[pageIndex + 1] : '/';
const serverArgs = [join(here, 'serve.mjs'), '--port', String(port), '--test-input', inputs];
if (siteIndex >= 0) serverArgs.push('--site', resolve(argv[siteIndex + 1]));
// --data-root DIR: the page's test data from DIR/<target> instead of build/cna-data (e.g. a copy
// with extra files such as the cdaudio check's synthetic CD tracks).
const dataRoot = resolve(opt('data-root', join(repo, 'build', 'cna-data')));
for (const d of dataNames) serverArgs.push('--test-data', `${d}=${join(dataRoot, d)}`);
const server = spawn(process.execPath, serverArgs, { stdio: ['ignore', 'pipe', 'inherit'] });
// Every program this check starts, stopped when it is stopped (a timeout's SIGTERM included).
const started = [server];
const stopStarted = () => { for (const c of started) { try { c.kill('SIGKILL'); } catch (e) { /* gone */ } } };
process.on('exit', stopStarted);
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { stopStarted(); process.exit(130); });

// --wss: the relay checks' server serves wss:// with a certificate made here for 127.0.0.1
// (build/js-port/tls); Chrome is told to accept it, the native programs trust it through
// SSL_CERT_FILE (port/common/net/tls.cpp).
const wss = argv.includes('--wss');
const tlsDir = join(repo, 'build', 'js-port', 'tls');
if (wss) {
    mkdirSync(tlsDir, { recursive: true });
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(tlsDir, 'key.pem'),
        '-out', join(tlsDir, 'cert.pem'), '-days', '2', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
        '-addext', 'basicConstraints=critical,CA:TRUE'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('openssl: ' + r.stderr);
}
const relayScheme = wss ? 'wss' : 'ws';
const relayServerArgs = wss ? ['--tls-cert', join(tlsDir, 'cert.pem'), '--tls-key', join(tlsDir, 'key.pem')] : [];
const nativeEnv = { ...process.env, SDL_VIDEODRIVER: 'offscreen', SDL_AUDIODRIVER: 'dummy', ...(wss ? { SSL_CERT_FILE: join(tlsDir, 'cert.pem') } : {}) };
await new Promise((r) => server.stdout.once('data', r));
const origin = `http://127.0.0.1:${port}`;

// Chrome.
// --headful: a real window (run under xvfb-run): tabs then have real visibility, so a tab put
// behind another is hidden and can be frozen (the --freeze check).
const chrome = spawn(chromePath, [...(argv.includes('--headful') ? [] : ['--headless=new']), ...(argv.includes('--wss') ? ['--ignore-certificate-errors'] : []),
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    '--window-size=1280,800', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
started.push(chrome);
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
    await sleep(100);
    const f = join(profile, 'DevToolsActivePort');
    if (existsSync(f)) {
        const [p, path] = readFileSync(f, 'utf8').split('\n');
        if (p && path) wsUrl = `ws://127.0.0.1:${p}${path}`;
    }
}
if (!wsUrl) throw new Error('Chrome did not start');

// A minimal DevTools protocol client.
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1;
const pending = new Map();
const listeners = [];
ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
        const { resolve, reject } = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) reject(new Error(m.error.message));
        else resolve(m.result);
    } else for (const l of listeners) l(m);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
});

async function openPage(url) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const logs = [];
    listeners.push((m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Runtime.consoleAPICalled') logs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
        if (m.method === 'Runtime.exceptionThrown') logs.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    });
    await send('Runtime.enable', {}, sessionId);
    await send('Page.enable', {}, sessionId);
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);   // a focused window: the game pauses when it loses focus
    await send('Page.navigate', { url }, sessionId);
    const page = {
        sessionId, targetId, logs,
        eval: async (expr) => {
            const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId);
            if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
            return r.result.value;
        },
        navigate: (u) => send('Page.navigate', { url: u }, sessionId),
        cdp: (method, params = {}) => send(method, params, sessionId),
        browser: (method, params = {}) => send(method, params),
        targetId,
        shot: async (file) => {
            const r = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
            writeFileSync(file, Buffer.from(r.data, 'base64'));
        },
        close: () => send('Target.closeTarget', { targetId }),
    };
    return page;
}

async function waitFor(page, expr, timeoutMs) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
        const v = await page.eval(expr).catch(() => null);
        if (v) return v;
        await sleep(250);
    }
    return null;
}

const report = [];
let failures = 0;
for (const [kind, name] of tasks) {
    if (kind === 'golden') {
        const [data, frames, every, color, input] = GOLDEN[name];
        const url = `${origin}/tests/browser/golden.html?data=/test-data/${data}/&name=${name}&frames=${frames}&every=${every}&color=${color}${input ? '&input=' + input : ''}`;
        const page = await openPage(url);
        const r = await waitFor(page, 'window.result', 600000);
        const ok = !!(r && r.ok);
        if (!ok) failures++;
        console.log(`golden ${name}: ${ok ? 'PASS' : 'FAIL'} ${r ? JSON.stringify(r.mismatch || r.error || { checkpoints: r.checkpoints, ms: r.ms }) : 'timeout'}`);
        report.push({ kind, name, result: r, logs: page.logs });
        await page.close();
        continue;
    }
    if (kind === 'relay') {
        failures += await relayCheck(name);
        continue;
    }
    if (kind === 'relayclient') {
        failures += await relayClientCheck(name);
        continue;
    }
    if (kind === 'wide') {
        failures += await wideCheck(name);
        continue;
    }
    if (kind === 'cdaudio') {
        failures += await cdAudioCheck(name);
        continue;
    }
    // play: import, run, screenshot; reload and run from IndexedDB.
    const data = name.replace(/\//g, '-');
    const tag = data;
    const page = await openPage(`${origin}${pagePath}?test-import=/test-data/${data}/&test-target=${encodeURIComponent(name)}&play=${encodeURIComponent(name)}`);
    const started = await waitFor(page, `(() => { const r = window.blupiDebug && window.blupiDebug.state.running; return r ? r.session.target.id : null; })()`, 180000);
    const probe = `(() => { const r = window.blupiDebug.state.running; if (!r) return null; const s = r.session; return { frame: s.game.frame, phase: s.phase(), target: s.target.id, view: r.presenter.width, active: s.G.g_bActive, focus: document.hasFocus(), music: r.music ? { ready: r.music.ready, current: r.music.current, ctx: r.audio.ctx && r.audio.ctx.state } : null, voices: r.audio.voices.filter(Boolean).length }; })()`;
    let first = null, later = null, reloaded = null;
    if (started) {
        await sleep(2000);
        first = await page.eval(probe);
        await page.shot(join(out, `${tag}-title.png`));
        await sleep(seconds * 1000);
        later = await page.eval(probe);
        await page.shot(join(out, `${tag}-later.png`));
        // Reload: the game must come from IndexedDB now.
        await page.navigate(`${origin}${pagePath}?play=${encodeURIComponent(name)}`);
        await sleep(500);
        const again = await waitFor(page, `(() => { const r = window.blupiDebug && window.blupiDebug.state.running; return r ? r.session.target.id : null; })()`, 60000);
        if (again) {
            await sleep(3000);
            reloaded = await page.eval(probe);
            await page.shot(join(out, `${tag}-reloaded.png`));
        }
    }
    const errors = page.logs.filter((l) => l.startsWith('exception') || l.startsWith('error'));
    const ok = !!(started && first && later && later.frame > first.frame && reloaded && reloaded.frame > 0 && errors.length === 0);
    if (!ok) failures++;
    console.log(`play ${name}: ${ok ? 'PASS' : 'FAIL'} started=${started} first=${JSON.stringify(first)} later=${JSON.stringify(later)} reloaded=${JSON.stringify(reloaded)}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind, name, first, later, reloaded, logs: page.logs });
    await page.close();
}

/**
 * The native program the relay checks play against: the SDL3 port's (build/port-linux), or with
 * --native cna the CNA port's (build/cna-linux), which speaks the same relay protocol.
 */
function nativeProgram(game) {
    const kind = opt('native', 'sdl3');
    if (kind === 'cna') return join(repo, 'build', 'cna-linux', game === 'sb1' ? 'blupi-cna' : 'blupi2-cna');
    return join(repo, 'build', 'port-linux', game === 'sb1' ? 'blupi-sdl3' : 'blupi2-sdl3');
}

/**
 * Multiplayer between the JS page and the SDL3 port's native program through a local
 * free-direct-server (build/free-direct-server): the page hosts (creates the room and the session),
 * the native client joins with the room's ID; both must reach PLAY.
 */
async function relayCheck(target) {
    const { spawn: spawnChild } = await import('node:child_process');
    const net = await import('node:net');
    const probe = net.createServer();
    await new Promise((r) => probe.listen(0, '127.0.0.1', r));
    const relayPort = probe.address().port;
    probe.close();
    const serverBin = join(repo, 'build', 'free-direct-server', 'free-direct-server');
    // --no-webrtc: the server offers no data channel; the page must fall back to the WebSocket.
    const serverExtra = argv.includes('--no-webrtc') ? ['--no-webrtc'] : [];
    // --server URL: an existing server (e.g. wss://fds.openeggbert.com) instead of a local one.
    const external = opt('server', null);
    let server = null, serverLog = '';
    if (!external) {
        server = spawnChild(serverBin, ['--host', '127.0.0.1', '--port', String(relayPort), ...serverExtra, ...relayServerArgs], { stdio: ['ignore', 'pipe', 'pipe'] });
        started.push(server);
        server.stdout.on('data', (c) => { serverLog += c; });
        server.stderr.on('data', (c) => { serverLog += c; });
        for (let i = 0; i < 100 && !/listening/i.test(serverLog); i++) await sleep(100);
    }
    const ws = external || `${relayScheme}://127.0.0.1:${relayPort}`;
    const data = target.replace(/\//g, '-');
    const game = target.split('/')[0];
    const page = await openPage(`${origin}${pagePath}?test-import=/test-data/${data}/&test-target=${encodeURIComponent(target)}` +
        `&play=${encodeURIComponent(target)}&server=${encodeURIComponent(ws)}&test-autoserver=1&test-netdebug=1&test-script=/test-input/${game}_js_host.input`);
    const room = await waitFor(page, `(() => { const r = window.blupiDebug && window.blupiDebug.state.createdRoom; return r ? r.id : null; })()`, 240000);
    console.log(`relay ${target}: the page created room ${room}`);
    let failed = 0;
    let clientLog = '', exited = 'not started', frozen = null, hidden = null;
    rmSync(join(out, `relay-client-${data}.trace`), { force: true });   // no earlier run's trace
    const user = join(out, `relay-client-user-${data}`);
    rmSync(user, { recursive: true, force: true });
    mkdirSync(user, { recursive: true });
    if (room) {
        const client = spawnChild(nativeProgram(game), ['--data', join(repo, 'build', 'cna-data', data),
            '--user', user, '--windowed', '--net-server', ws, '--net-room', room,
            '--input', game === 'sb1' ? join(repo, 'port', 'tests', 'net', 'sb1_browser_client.input') : join(inputs, 'sb2_js_client.input'),
            '--frames', '2000', '--trace', join(out, `relay-client-${data}.trace`)],
        { stdio: ['ignore', 'pipe', 'pipe'], env: nativeEnv });
        started.push(client);
        client.stdout.on('data', (c) => { clientLog += c; });
        client.stderr.on('data', (c) => { clientLog += c; });
        // --freeze S: in play, the page is frozen for S seconds (Page.setWebLifecycleState, what a
        // browser does to a background tab), then thawed; the session must survive it.
        const freezeSeconds = parseFloat(opt('freeze', '0'));
        const freezer = freezeSeconds > 0 ? (async () => {
            const inPlay = await waitFor(page, `(() => { const r = window.blupiDebug.state.running; return r && r.session.phase() === 1525 ? 1 : null; })()`, 200000);
            if (!inPlay) return;
            // Another tab in front hides this one (visibilitychange, as a background tab), then the
            // browser's freeze; afterwards this tab comes back to the front.
            const other = await page.browser('Target.createTarget', { url: 'about:blank' });
            await page.browser('Target.activateTarget', { targetId: other.targetId });
            await sleep(500);
            const hidden = await page.eval('document.visibilityState');
            const before = await page.eval('window.blupiDebug.state.running.session.game.frame');
            const frozenOk = await page.cdp('Page.setWebLifecycleState', { state: 'frozen' }).then(() => true, (e) => String(e));
            const t0 = Date.now();
            await sleep(freezeSeconds * 1000);
            await page.cdp('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
            await page.browser('Target.activateTarget', { targetId: page.targetId });
            await page.browser('Target.closeTarget', { targetId: other.targetId }).catch(() => {});
            const duringFrames = (await page.eval('window.blupiDebug.state.running.session.game.frame')) - before;
            await sleep(3000);
            const notice = await page.eval("document.querySelector('#net-status').hidden ? '' : document.querySelector('#net-status').textContent").catch(() => '');
            frozen = await page.eval(`(() => { const r = window.blupiDebug.state.running; return { connected: r.session.net.relay.connected, phase: r.session.phase(), frame: r.session.game.frame }; })()`);
            Object.assign(frozen, { before, hidden, frozenOk, duringFrames, seconds: (Date.now() - t0) / 1000, notice });
        })().catch((e) => { frozen = { error: String(e) }; }) : Promise.resolve();
        // --hide S: in play, the page's visibility handling with a simulated hidden tab (document.hidden
        // and visibilitychange are overridden in the page; a real browser's throttling or freezing is
        // not reproduced): the game must pause, the connection hold, the notice appear, play resume.
        const hideSeconds = parseFloat(opt('hide', '0'));
        const hider = hideSeconds > 0 ? (async () => {
            const inPlay = await waitFor(page, `(() => { const r = window.blupiDebug.state.running; return r && r.session.phase() === 1525 ? 1 : null; })()`, 200000);
            if (!inPlay) return;
            const setHidden = (on) => page.eval(`(() => {
                Object.defineProperty(document, 'hidden', { get: () => ${on}, configurable: true });
                Object.defineProperty(document, 'visibilityState', { get: () => '${on ? 'hidden' : 'visible'}', configurable: true });
                document.dispatchEvent(new Event('visibilitychange')); return true; })()`);
            const probe = '(() => { const r = window.blupiDebug.state.running; const s = r.session; return { active: s.G.g_bActive, phase: s.phase(), connected: s.net.relay.connected, decor: s.G.g_pDecor.m_time }; })()';
            await setHidden(true);
            await sleep(1000);
            const a = await page.eval(probe);
            await sleep(hideSeconds * 1000);
            const b = await page.eval(probe);
            await setHidden(false);
            await sleep(1500);
            const c = await page.eval(probe);
            const notice = await page.eval("document.querySelector('#net-status').hidden ? '' : document.querySelector('#net-status').textContent");
            await sleep(2000);
            const d = await page.eval(probe);
            hidden = { pausedWhileHidden: a.active === 0 && b.decor === a.decor, connectedAfter: c.connected, notice,
                resumed: d.active === 1 && d.decor > c.decor - 1 && d.decor > b.decor, during: [a, b], after: [c, d] };
        })().catch((e) => { hidden = { error: String(e) }; }) : Promise.resolve();
        exited = await Promise.race([new Promise((r) => client.on('exit', (code) => r(code))), sleep(240000).then(() => 'timeout')]);
        if (exited === 'timeout') client.kill('SIGKILL');
        await freezer;
        await hider;
    }
    writeFileSync(join(out, `relay-client-${data}.log`), clientLog);
    writeFileSync(join(out, `relay-server-${data}.log`), serverLog);
    const browserLog = await page.eval("document.querySelector('#log').textContent").catch(() => '');
    writeFileSync(join(out, `relay-browser-${data}.log`), browserLog);
    const phase = await page.eval('(() => { const r = window.blupiDebug.state.running; return r ? r.session.phase() : 0; })()').catch(() => 0);
    const rtc = await page.eval('(() => { const r = window.blupiDebug.state.running; const c = r && r.session.net.relay.rtc; return c ? [c.sent, c.received, c.bound] : null; })()').catch(() => null);
    await page.shot(join(out, `relay-${data}-page.png`));
    let trace = '';
    try { trace = readFileSync(join(out, `relay-client-${data}.trace`), 'utf8'); } catch (e) { /* none */ }
    const clientPlayed = trace.split('\n').some((l) => l.split(' ')[1] === '1525');
    // The server goes away: the page must say that it is disconnected (a local server only).
    let notice = '';
    if (server) {
        server.kill('SIGTERM');
        await sleep(2500);
        notice = await page.eval("(() => { const e = document.querySelector('#net-status'); return e && !e.hidden ? e.textContent : ''; })()").catch(() => '');
        await page.shot(join(out, `relay-${data}-disconnected.png`));
    }
    const checks = {
        ...(server ? { disconnectNotice: /Disconnected from the Free Direct server/.test(notice) } : {}),
        ...(parseFloat(opt('hide', '0')) > 0 ? { hiddenHandled: !!hidden && hidden.pausedWhileHidden && hidden.connectedAfter === true &&
            /The tab was hidden for \d+ s/.test(hidden.notice || '') && hidden.resumed } : {}),
        // Only a freeze that happened counts: headless Chrome keeps the page visible and running.
        ...(frozen && frozen.hidden === 'hidden' && frozen.duringFrames < 20 ? { survivedFreeze: frozen.connected === true && frozen.phase === 1525 && frozen.frame > frozen.before } : {}),
        room: !!room,
        clientExit0: exited === 0,
        clientJoined: clientLog.includes('joined session'),
        clientPlayed,
        pageCreated: browserLog.includes('created session'),
        pageStarted: browserLog.includes('START'),
        pagePhasePlay: phase === 1525,
    };
    for (const [k, v] of Object.entries(checks)) if (!v) failed++;
    const errors = page.logs.filter((l) => l.startsWith('exception') || l.startsWith('error'));
    if (errors.length) failed++;
    console.log(`relay ${target}: ${failed ? 'FAIL' : 'PASS'} ${JSON.stringify(checks)}${hidden ? ' hide=' + JSON.stringify(hidden) : ''}${frozen ? (frozen.hidden === 'hidden' && frozen.duringFrames < 20 ? ' freeze=' : ' freeze NOT SIMULATED (the page stayed visible and running)=') + JSON.stringify(frozen) : ''} webrtc=${JSON.stringify(rtc)}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind: 'relay', name: target, checks, rtc, logs: page.logs });
    await page.close();
    if (server) server.kill('SIGTERM');
    return failed ? 1 : 0;
}

/**
 * The wide view in the page: a 1120-wide view while the golden editor script opens the editor;
 * the canvas must be 1120x480, the wide composition current with the toolbar at the left edge,
 * and the world drawn beyond the 640x480 frame.
 */
async function wideCheck(target) {
    const data = target.replace(/\//g, '-');
    const game = target.split('/')[0];
    const script = game === 'sb1' ? 'editor.input' : 'sb2_editor.input';
    const page = await openPage(`${origin}${pagePath}?test-import=/test-data/${data}/&test-target=${encodeURIComponent(target)}` +
        `&play=${encodeURIComponent(target)}&test-view=1120&test-script=/test-input/${script}`);
    const build = await waitFor(page, `(() => { const r = window.blupiDebug && window.blupiDebug.state.running; return r && r.session.phase() === 1526 && r.session.G.g_pPixmap.m_wideWorld ? 1 : null; })()`, 120000);
    await sleep(500);
    const info = await page.eval(`(() => {
        const r = window.blupiDebug.state.running, px = r.session.G.g_pPixmap, c = document.querySelector('#screen');
        const ctx = c.getContext('2d');
        const right = ctx.getImageData(700, 0, 400, 480).data;
        let lit = 0;
        for (let i = 0; i < right.length; i += 4) if (right[i] + right[i + 1] + right[i + 2] > 30) lit++;
        return { canvas: [c.width, c.height], hudX: px.m_wideHudX, world: px.m_wideWorld, frameX: r.presenter.frameX, litRight: lit / (400 * 480) };
    })()`).catch((e) => ({ error: String(e) }));
    await page.shot(join(out, `wide-${data}.png`));
    const checks = {
        build: !!build,
        canvas: !!info.canvas && info.canvas[0] === 1120 && info.canvas[1] === 480,
        toolbarLeft: info.hudX === 0 && info.frameX === 0,
        worldBeyondFrame: info.litRight > 0.5,
    };
    const errors = page.logs.filter((l) => l.startsWith('exception') || l.startsWith('error'));
    const failed = Object.values(checks).filter((v) => !v).length + (errors.length ? 1 : 0);
    console.log(`wide ${target}: ${failed ? 'FAIL' : 'PASS'} ${JSON.stringify(checks)} ${JSON.stringify(info)}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind: 'wide', name: target, checks, info, logs: page.logs });
    await page.close();
    return failed ? 1 : 0;
}

/**
 * SB2's CD audio: with music\trackNN.wav in the imported folder (use --data-root with such a copy),
 * with CDAudio=1 in its Config.def, the editor's test play starts music 1 (the hub,
 * mission 1, has none), CSound::PlayMusic picks CD track 1, and the page decodes and plays it.
 */
async function cdAudioCheck(target) {
    const data = target.replace(/\//g, '-');
    const page = await openPage(`${origin}${pagePath}?test-import=/test-data/${data}/&test-target=${encodeURIComponent(target)}` +
        `&play=${encodeURIComponent(target)}&test-script=/test-input/sb2_cd.input`);
    const got = await waitFor(page, `(() => { const r = window.blupiDebug && window.blupiDebug.state.running; if (!r || !r.music) return null;
        const snd = r.session.G.g_pSound; return r.music.track ? { phase: r.session.phase(), frame: r.session.game.frame, cdAudio: snd.m_bCDAudio,
        track: snd.m_music, playing: !!r.music.track, duration: r.music.track.src.buffer && r.music.track.src.buffer.duration, ctx: r.audio.ctx.state } : null; })()`, 120000);
    if (!got) {
        const diag = await page.eval(`(() => { const r = window.blupiDebug.state.running; if (!r) return { notRunning: true, log: document.querySelector('#log').textContent.slice(-800), status: (document.querySelector('#status') || {}).textContent };
            const G = r.session.G; return { phase: r.session.phase(), frame: r.session.game.frame, cdAudio: G.g_pSound.m_bCDAudio,
            track01: !!(G.vfs && G.vfs.read('music\\\\track01.wav')), music: !!r.music, current: r.music && r.music.current,
            log: document.querySelector('#log').textContent.slice(-600) }; })()`).catch((e) => String(e));
        console.log(`cdaudio ${target}: diagnostics ${JSON.stringify(diag)}`);
    }
    const checks = {
        trackPlaying: !!got && got.playing === true,
        inPlay: !!got && got.phase === 1530,   // the editor's test play
        decoded: !!got && got.duration > 3.9 && got.duration < 4.1,   // the synthetic tracks last 4 s
        audioRunning: !!got && got.ctx === 'running',
    };
    const errors = page.logs.filter((l) => l.startsWith('exception') || l.startsWith('error'));
    const failed = Object.values(checks).filter((v) => !v).length + (errors.length ? 1 : 0);
    console.log(`cdaudio ${target}: ${failed ? 'FAIL' : 'PASS'} ${JSON.stringify(checks)} ${JSON.stringify(got)}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind: 'cdaudio', name: target, checks, got, logs: page.logs });
    await page.close();
    return failed ? 1 : 0;
}

/** The page as a client of a native host's session (the room comes from the host's room file). */
async function relayClientCheck(target) {
    const { spawn: spawnChild } = await import('node:child_process');
    const net = await import('node:net');
    const probe = net.createServer();
    await new Promise((r) => probe.listen(0, '127.0.0.1', r));
    const relayPort = probe.address().port;
    probe.close();
    const server = spawnChild(join(repo, 'build', 'free-direct-server', 'free-direct-server'), ['--host', '127.0.0.1', '--port', String(relayPort), ...relayServerArgs], { stdio: ['ignore', 'pipe', 'pipe'] });
    started.push(server);
    let serverLog = '';
    server.stdout.on('data', (c) => { serverLog += c; });
    server.stderr.on('data', (c) => { serverLog += c; });
    for (let i = 0; i < 100 && !/listening/i.test(serverLog); i++) await sleep(100);
    const ws = `${relayScheme}://127.0.0.1:${relayPort}`;
    const data = target.replace(/\//g, '-');
    const game = target.split('/')[0];
    const user = join(out, `relay-host-user-${data}`);
    rmSync(user, { recursive: true, force: true });
    mkdirSync(user, { recursive: true });
    const roomFile = join(out, `relay-room-${data}.txt`);
    rmSync(roomFile, { force: true });
    const host = spawnChild(nativeProgram(game), ['--data', join(repo, 'build', 'cna-data', data),
        '--user', user, '--windowed', '--net-server', ws, '--net-room-file', roomFile,
        '--input', join(inputs, `${game}_native_host.input`), '--frames', '2000', '--trace', join(out, `relay-host-${data}.trace`)],
    { stdio: ['ignore', 'pipe', 'pipe'], env: nativeEnv });
    started.push(host);
    let hostLog = '';
    host.stdout.on('data', (c) => { hostLog += c; });
    host.stderr.on('data', (c) => { hostLog += c; });
    let room = null;
    for (let i = 0; i < 600 && !room; i++) {
        await sleep(100);
        try { room = readFileSync(roomFile, 'utf8').trim() || null; } catch (e) { /* not yet */ }
    }
    console.log(`relayclient ${target}: the native host created room ${room}`);
    const script = game === 'sb1' ? 'sb1_js_client.input' : 'sb2_js_client.input.page';
    const page = await openPage(`${origin}${pagePath}?test-import=/test-data/${data}/&test-target=${encodeURIComponent(target)}` +
        `&play=${encodeURIComponent(target)}&server=${encodeURIComponent(ws)}&room=${encodeURIComponent(room || '')}` +
        `&test-autoserver=1&test-netdebug=1&test-script=/test-input/${script}`);
    const exited = await Promise.race([new Promise((r) => host.on('exit', (code) => r(code))), sleep(300000).then(() => 'timeout')]);
    if (exited === 'timeout') host.kill('SIGKILL');
    writeFileSync(join(out, `relay-host-${data}.log`), hostLog);
    const browserLog = await page.eval("document.querySelector('#log').textContent").catch(() => '');
    writeFileSync(join(out, `relay-pageclient-${data}.log`), browserLog);
    const rtc = await page.eval('(() => { const r = window.blupiDebug.state.running; const c = r && r.session.net.relay.rtc; return c ? [c.sent, c.received, c.bound] : null; })()').catch(() => null);
    await page.shot(join(out, `relayclient-${data}-page.png`));
    let trace = '';
    try { trace = readFileSync(join(out, `relay-host-${data}.trace`), 'utf8'); } catch (e) { /* none */ }
    const checks = {
        room: !!room,
        hostExit0: exited === 0,
        hostCreated: hostLog.includes('created session'),
        hostPlayed: trace.split('\n').some((l) => l.split(' ')[1] === '1525'),
        pageJoined: browserLog.includes('joined session'),
        pageStarted: /lobby message 7 from 1 to the game/.test(browserLog),
    };
    let failed = 0;
    for (const v of Object.values(checks)) if (!v) failed++;
    const errors = page.logs.filter((l) => l.startsWith('exception') || l.startsWith('error'));
    if (errors.length) failed++;
    console.log(`relayclient ${target}: ${failed ? 'FAIL' : 'PASS'} ${JSON.stringify(checks)} webrtc=${JSON.stringify(rtc)}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind: 'relayclient', name: target, checks, rtc, logs: page.logs });
    await page.close();
    server.kill('SIGTERM');
    return failed ? 1 : 0;
}

writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
ws.close();
chrome.kill('SIGTERM');
server.kill('SIGTERM');
await sleep(500);
if (!keep) rmSync(profile, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
