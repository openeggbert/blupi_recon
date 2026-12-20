// The headless golden run inside the browser (tools/browser_check.mjs): the same session code as
// node's tools/headless.mjs, on the browser's JS engine, compared with the SDL3 port's trace.
//   golden.html?data=/test-data/NAME/&name=attract8&frames=7500&every=10&color=8[&input=tour.input][&language=de]

import { createSession } from '../../src/app/session.js';
import { readScript, runHeadless } from '../../src/app/headless_run.js';

const q = new URLSearchParams(location.search);
const out = document.getElementById('out');

async function main() {
    const base = q.get('data').replace(/\/?$/, '/');
    const listing = await (await fetch(base + 'index.json')).json();
    const files = await Promise.all(listing.map(async (f) => {
        const bytes = new Uint8Array(await (await fetch(base + f.path.split('/').map(encodeURIComponent).join('/'))).arrayBuffer());
        return { path: f.path, size: bytes.length, bytes: () => bytes };
    }));
    const session = await createSession({
        files,
        userFiles: [],
        colorDepth: parseInt(q.get('color') || '0', 10),
        language: q.get('language') || '',
        readPack: async (name) => (await fetch('/port/' + name)).text(),
        headless: true,
        log: () => {},
        info: () => {},
    });
    const inputs = q.get('input') ? readScript(await (await fetch('/port/tests/golden/' + q.get('input'))).text()) : [];
    const frames = parseInt(q.get('frames'), 10);
    const every = parseInt(q.get('every') || '1', 10);
    const t0 = performance.now();
    const run = runHeadless(session, { frames, inputs, traceEvery: every });
    const ms = performance.now() - t0;
    const want = (await (await fetch('/port/tests/golden/' + q.get('name') + '.trace')).text()).split('\n').filter((l) => l.trim());
    let mismatch = null;
    for (let i = 0; i < want.length; i++) {
        if (run.trace[i] !== want[i]) { mismatch = { index: i, got: run.trace[i], want: want[i] }; break; }
    }
    if (!mismatch && run.trace.length !== want.length) mismatch = { index: want.length, got: run.trace.length + ' lines', want: want.length + ' lines' };
    window.result = { ok: !mismatch, checkpoints: want.length, ms: Math.round(ms), mismatch, userAgent: navigator.userAgent };
    out.textContent = JSON.stringify(window.result, null, 2);
}

main().catch((e) => { window.result = { ok: false, error: String(e.stack || e) }; out.textContent = window.result.error; });
