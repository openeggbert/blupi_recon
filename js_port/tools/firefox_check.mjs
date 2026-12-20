#!/usr/bin/env node
// The page in Firefox (headless, WebDriver BiDi over the browser's own WebSocket; no npm packages,
// the approach of port/tools/web_check.mjs): golden traces computed inside the page, and a game
// imported from a test-data folder, started, running, and started again from IndexedDB.
//
//   node js_port/tools/firefox_check.mjs [--firefox PATH] [golden NAME]... [play TARGET]...
//
// Uses this machine's test data (build/cna-data/<target>, read only); writes screenshots and a
// report to build/js-port/firefox/. Never runs an original executable.

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:net';

if (typeof WebSocket === 'undefined') throw new Error('run with node --experimental-websocket (Node 20) or Node 22+');
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const out = join(repo, 'build', 'js-port', 'firefox');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const firefoxPath = opt('firefox', 'firefox');

const GOLDEN = {
    tour8: ['sb1-blupi-us', 800, 5, 8, 'tour.input'],
    tour16: ['sb1-blupi-us', 800, 5, 16, 'tour.input'],
    sb2_blupi_tour16: ['sb2-blupi-en', 260, 5, 16, 'sb2_tour.input'],
};
const tasks = [];
for (let i = 0; i < argv.length; i++) {
    if (argv[i] === 'golden' || argv[i] === 'play') tasks.push([argv[i], argv[++i]]);
    else if (argv[i].startsWith('--')) i++;
}
if (!tasks.length) tasks.push(['golden', 'tour8'], ['play', 'sb1/blupi/us']);

mkdirSync(out, { recursive: true });
const children = [];
const stopAll = () => { for (const c of children) { try { c.kill('SIGKILL'); } catch (e) { /* gone */ } } };
process.on('exit', stopAll);

// The local server (tools/serve.mjs) with the test data the tasks need.
const free = await new Promise((resolve) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const dataNames = new Set(tasks.map(([k, n]) => (k === 'golden' ? GOLDEN[n][0] : n.replace(/\//g, '-'))));
const serverArgs = [join(here, 'serve.mjs'), '--port', String(free)];
for (const d of dataNames) serverArgs.push('--test-data', `${d}=${join(repo, 'build', 'cna-data', d)}`);
const server = spawn(process.execPath, serverArgs, { stdio: ['ignore', 'pipe', 'inherit'] });
children.push(server);
await new Promise((resolve) => server.stdout.on('data', (c) => { if (String(c).includes('http://')) resolve(); }));
const origin = `http://127.0.0.1:${free}`;

// Firefox with a fresh profile, driven through WebDriver BiDi.
const profile = join(out, 'profile');
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
writeFileSync(join(profile, 'user.js'), [
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    'user_pref("browser.aboutwelcome.enabled", false);',
    'user_pref("media.autoplay.default", 0);',
].join('\n') + '\n');
const firefox = spawn(firefoxPath, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port=0', '--width=1100', '--height=900'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
children.push(firefox);
const endpoint = await new Promise((resolve, reject) => {
    let text = '';
    const look = (c) => { text += c; const m = text.match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/); if (m) resolve(m[1]); };
    firefox.stdout.on('data', look);
    firefox.stderr.on('data', look);
    firefox.once('exit', () => reject(new Error('Firefox exited before BiDi started: ' + text.slice(-400))));
});
const socket = new WebSocket(endpoint.replace(/\/$/, '') + '/session');
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let id = 0;
const pending = new Map(), errors = [];
socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id !== undefined && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.type === 'error') p.reject(new Error(m.error + ': ' + m.message));
        else p.resolve(m.result);
    } else if (m.method === 'log.entryAdded' && m.params.type === 'javascript') {
        errors.push(m.params.text);
    }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
    const callId = ++id;
    const timer = setTimeout(() => { pending.delete(callId); reject(new Error(method + ' timed out')); }, 60000);
    pending.set(callId, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
    socket.send(JSON.stringify({ id: callId, method, params }));
});
const version = await send('session.new', { capabilities: {} });
await send('session.subscribe', { events: ['log.entryAdded'] });
const { contexts } = await send('browsingContext.getTree', {});
const context = contexts[0].context;
const browserName = `${version.capabilities.browserName} ${version.capabilities.browserVersion}`;
console.log(`browser: ${browserName}`);

const evaluate = async (expression) => {
    const r = await send('script.evaluate', {
        expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context }, awaitPromise: true, resultOwnership: 'none',
    });
    if (r.type === 'exception') throw new Error(r.exceptionDetails.text || 'exception');
    const text = r.result.value;
    return text === undefined ? undefined : JSON.parse(text);
};
const navigate = (url) => send('browsingContext.navigate', { context, url, wait: 'complete' });
const shot = async (file) => writeFileSync(file, Buffer.from((await send('browsingContext.captureScreenshot', { context })).data, 'base64'));
const waitFor = async (expr, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        const v = await evaluate(expr).catch(() => null);
        if (v) return v;
        await sleep(250);
    }
    return null;
};

const report = [];
let failures = 0;
for (const [kind, name] of tasks) {
    errors.length = 0;
    if (kind === 'golden') {
        const [data, frames, every, color, input] = GOLDEN[name];
        await navigate(`${origin}/tests/browser/golden.html?data=/test-data/${data}/&name=${name}&frames=${frames}&every=${every}&color=${color}${input ? '&input=' + input : ''}`);
        const r = await waitFor('window.result', 600000);
        const ok = !!(r && r.ok);
        if (!ok) failures++;
        console.log(`golden ${name}: ${ok ? 'PASS' : 'FAIL'} ${r ? JSON.stringify(r.mismatch || r.error || { checkpoints: r.checkpoints, ms: r.ms }) : 'timeout'}`);
        report.push({ kind, name, result: r, errors: [...errors] });
        continue;
    }
    // play: import the test-data folder, run, then start again from IndexedDB.
    const data = name.replace(/\//g, '-');
    await navigate(`${origin}/?test-import=/test-data/${data}/&test-target=${encodeURIComponent(name)}&play=${encodeURIComponent(name)}`);
    const started = await waitFor(`(() => { const r = window.blupiDebug && window.blupiDebug.state.running; return r ? r.session.target.id : null; })()`, 180000);
    const probe = `(() => { const r = window.blupiDebug.state.running; if (!r) return null; const s = r.session; return { frame: s.game.frame, phase: s.phase(), active: s.G.g_bActive, music: r.music ? { ready: r.music.ready, ctx: r.audio.ctx && r.audio.ctx.state } : null }; })()`;
    let first = null, later = null, again = null;
    if (started) {
        first = await evaluate(probe);
        await sleep(8000);
        later = await evaluate(probe);
        await shot(join(out, `play-${data}.png`));
        await navigate(`${origin}/?play=${encodeURIComponent(name)}`);
        again = await waitFor(`(() => { const r = window.blupiDebug && window.blupiDebug.state.running; return r && r.session.game.frame > 20 ? r.session.target.id : null; })()`, 60000);
    }
    const ok = started === name && first && later && later.frame > first.frame + 40 && again === name && !errors.length;
    if (!ok) failures++;
    console.log(`play ${name}: ${ok ? 'PASS' : 'FAIL'} started=${started} first=${JSON.stringify(first)} later=${JSON.stringify(later)} reloaded=${again}${errors.length ? ' errors=' + JSON.stringify(errors.slice(0, 3)) : ''}`);
    report.push({ kind, name, started, first, later, again, errors: [...errors] });
}

writeFileSync(join(out, 'report.json'), JSON.stringify({ browser: browserName, report }, null, 2));
try { await send('session.end', {}); } catch (e) { /* closing */ }
socket.close();
stopAll();
process.exit(failures ? 1 : 0);
