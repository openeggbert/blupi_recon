#!/usr/bin/env node
// Headless runs of the JS port in Node, for traces and tests (the SDL3 port's --headless options).
//
//   node js_port/tools/headless.mjs --data DIR [--user DIR] [--color 8|16] --frames N
//        [--input FILE] [--trace FILE] [--trace-every N] [--language CODE]
//        [--state-dump FRAME:FILE] [--screenshot FRAME:FILE.bmp] [--game sb1|sb2]
//
// The data folder is read only; the user folder (default: a fresh in-memory one) receives writes.

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGame, runHeadless, readScript } from '../src/app/headless_run.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');

function parse(argv) {
    const o = { frames: 1000, traceEvery: 1, color: 0, stateDumps: [], screenshots: [], language: '', game: '' };
    for (let i = 2; i < argv.length; i++) {
        const a = argv[i];
        const next = () => argv[++i];
        if (a === '--data') o.data = next();
        else if (a === '--user') o.user = next();
        else if (a === '--color') o.color = parseInt(next(), 10);
        else if (a === '--frames') o.frames = parseInt(next(), 10);
        else if (a === '--input') o.input = next();
        else if (a === '--trace') o.trace = next();
        else if (a === '--trace-every') o.traceEvery = Math.max(1, parseInt(next(), 10));
        else if (a === '--language') o.language = next();
        else if (a === '--game') o.game = next();
        else if (a === '--state-dump') { const [f, p] = next().split(/:(.*)/s); o.stateDumps.push([parseInt(f, 10), p]); }
        else if (a === '--screenshot') { const [f, p] = next().split(/:(.*)/s); o.screenshots.push([parseInt(f, 10), p]); }
        else if (a === '--quiet') o.quiet = true;
        else if (a === '--probe') o.probe = next();
        else if (a === '--wide') o.wide = parseInt(next(), 10);   // view width (render/wide.js); traces stay the frame's
        else throw new Error('unknown option ' + a);
    }
    if (!o.data) throw new Error('--data is required');
    return o;
}

/** Every file under a folder (symbolic links followed), as [relative path, absolute path]. */
function walk(root) {
    const out = [];
    const visit = (dir) => {
        for (const name of readdirSync(dir)) {
            const abs = join(dir, name);
            const st = statSync(abs);
            if (st.isDirectory()) visit(abs);
            else out.push([relative(root, abs).split('\\').join('/'), abs]);
        }
    };
    visit(root);
    return out;
}

const o = parse(process.argv);
const files = walk(o.data).map(([rel, abs]) => ({ path: rel, bytes: () => new Uint8Array(readFileSync(abs)) }));
const userFiles = o.user && existsSync(o.user) ? walk(o.user).map(([rel, abs]) => ({ path: rel, bytes: () => new Uint8Array(readFileSync(abs)) })) : [];

const readPack = (name) => readFileSync(join(repo, 'port', name), 'utf8');
const session = await loadGame({
    files, userFiles, colorDepth: o.color, language: o.language, game: o.game, readPack,
    log: o.quiet ? () => {} : (t) => process.stderr.write('debug: ' + t.replace(/\n$/, '') + '\n'),
    info: (t) => process.stderr.write(t + '\n'),
    onUserWrite: o.user ? (path, bytes) => {
        const abs = join(o.user, path);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, bytes);
    } : null,
});
const inputs = o.input ? readScript(readFileSync(o.input, 'utf8')) : [];
if (o.probe) session.setProbes(readFileSync(o.probe, 'utf8'));
if (o.wide && session.setViewWidth) session.setViewWidth(o.wide);
const result = runHeadless(session, {
    frames: o.frames, inputs, traceEvery: o.traceEvery,
    stateDumps: o.stateDumps, screenshots: o.screenshots,
});
if (o.trace) writeFileSync(o.trace, result.trace.join('\n') + (result.trace.length ? '\n' : ''));
for (const [file, text] of result.dumps) writeFileSync(file, text);
for (const [file, bytes] of result.shots) writeFileSync(file, bytes);
if (!o.quiet) process.stderr.write(`${result.frames} frames, target ${session.target.id}\n`);
