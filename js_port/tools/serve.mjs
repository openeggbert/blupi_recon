#!/usr/bin/env node
// Local static server for the JavaScript port (no dependencies):
//   /                         js_port/ (index.html, style.css, src/)
//   /port/languages/          port/languages/            (the SDL3 port's SB1 language packs, read only)
//   /port/games/sb2/languages port/games/sb2/languages/  (SB2 packs, read only)
//   /soundfont/GeneralUser-GS.sf2   the GeneralUser GS submodule (never copied into js_port/)
// With --site DIR it serves a packaged site (tools/package.mjs) instead.
//
//   node js_port/tools/serve.mjs [--port 8642] [--host 127.0.0.1] [--site build/js-port/site]

import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const jsPort = resolve(here, '..');
const repo = resolve(jsPort, '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const port = parseInt(opt('port', '8642'), 10);
const host = opt('host', '127.0.0.1');
const site = opt('site', null);
// Local tests only: --test-data NAME=DIR serves DIR (symlinks followed) at /test-data/NAME/ with
// an index.json listing, for the page's ?test-import= (tools/browser_check.mjs).
const testData = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--test-data') testData.push(args[i + 1].split('='));
const testInput = opt('test-input', null);   // a folder served at /test-input/ (scripted input files)

const MOUNTS = [...testData.map(([name, dir]) => ['/test-data/' + name + '/', resolve(dir)])];
if (testInput) MOUNTS.push(['/test-input/', resolve(testInput)]);
MOUNTS.push(...(site ? [['/', resolve(site)]] : [
    ['/port/languages/', join(repo, 'port', 'languages')],
    ['/port/games/sb2/languages/', join(repo, 'port', 'games', 'sb2', 'languages')],
    ['/port/tests/golden/', join(repo, 'port', 'tests', 'golden')],
    ['/soundfont/GeneralUser-GS.sf2', join(repo, 'port', 'third_party', 'generaluser-gs', 'GeneralUser-GS.sf2')],
    ['/', jsPort],
]));

async function listing(dir, prefix = '', out = []) {
    const { readdir } = await import('node:fs/promises');
    for (const e of await readdir(dir)) {
        const full = join(dir, e);
        const st = await stat(full);
        if (st.isDirectory()) await listing(full, prefix + e + '/', out);
        else out.push({ path: prefix + e, size: st.size });
    }
    return out;
}

const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
    '.sf2': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8',
};

function locate(urlPath) {
    for (const [prefix, dir] of MOUNTS) {
        if (prefix.endsWith('/') ? urlPath.startsWith(prefix) : urlPath === prefix) {
            const rest = prefix.endsWith('/') ? urlPath.slice(prefix.length) : '';
            const file = resolve(dir, rest || (prefix.endsWith('/') ? 'index.html' : ''));
            if (file !== dir && !file.startsWith(dir + sep) && file !== resolve(dir)) return null;
            return file;
        }
    }
    return null;
}

const server = createServer(async (req, res) => {
    try {
        let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (urlPath.includes('\0')) throw new Error('bad path');
        const td = testData.find(([name]) => urlPath === '/test-data/' + name + '/index.json');
        if (td) {
            const body = JSON.stringify(await listing(resolve(td[1])));
            res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
            return;
        }
        let file = locate(urlPath);
        if (!file) { res.writeHead(404).end('not found'); return; }
        let st = await stat(file).catch(() => null);
        if (st && st.isDirectory()) {
            file = join(file, 'index.html');
            st = await stat(file).catch(() => null);
        }
        if (!st) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, {
            'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
            'Content-Length': st.size,
            'Cache-Control': 'no-cache',
            'Cross-Origin-Opener-Policy': 'same-origin',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        createReadStream(file).pipe(res);
    } catch (e) {
        res.writeHead(400).end(String(e.message));
    }
});
server.listen(port, host, () => console.log(`JavaScript port: http://${host}:${port}/`));
