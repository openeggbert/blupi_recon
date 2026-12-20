#!/usr/bin/env node
// Runs one scenario on every target's data in the SDL3 port (build/port-linux: blupi-sdl3 and its
// edition programs, blupi2-sdl3; never an original executable) and in the JS port, and compares the
// two traces checkpoint by checkpoint (frame, phase, state hash, screen hash). This covers the
// targets without a golden trace of their own (the language builds) with the same evidence.
//
//   node js_port/tools/compare_port.mjs [--frames 3000] [--every 10] [--color 16] [--input FILE]
//                                       [--wide W] [--shots F1,F2,...] [target...]
//
// --wide W runs both with a view W pixels wide; --shots also compares the screenshots taken after
// those frames (the wide view when there is one), pixel by pixel.
//
// Output: build/js-port/compare/<target>.{port,js}.trace. The port's user folder is a fresh
// build/js-port/compare/user-<target>/ each run.

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const out = join(repo, 'build', 'js-port', 'compare');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const frames = opt('frames', '3000');
const every = opt('every', '10');
const color = opt('color', '16');
const input = opt('input', null);
const wide = opt('wide', null);
const shots = (opt('shots', '') || '').split(',').filter(Boolean);

/** The pixels of a 24-bit BMP (header skipped), with its size. */
function bmpPixels(file) {
    const b = readFileSync(file);
    return { width: b.readInt32LE(18), height: b.readInt32LE(22), pixels: b.subarray(b.readUInt32LE(10)) };
}
const names = [];
for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) i++;
    else names.push(argv[i]);
}

// target -> [data folder, SDL3 port program]
const TARGETS = {
    'sb1/blupi/us': ['sb1-blupi-us', 'blupi-sdl3'], 'sb1/blupi/de': ['sb1-blupi-de', 'blupi-sdl3'],
    'sb1/blupi/fr': ['sb1-blupi-fr', 'blupi-sdl3'], 'sb1/blupi/demo': ['sb1-blupi-demo', 'blupi-demo-sdl3'],
    'sb1/eggbert/en': ['sb1-eggbert-en', 'blupi-sdl3'], 'sb1/eggbert/de': ['sb1-eggbert-de', 'blupi-sdl3'],
    'sb1/eggbert/es': ['sb1-eggbert-es', 'blupi-sdl3'], 'sb1/eggbert/fr': ['sb1-eggbert-fr', 'blupi-sdl3'],
    'sb1/eggbert/it': ['sb1-eggbert-it', 'blupi-sdl3'], 'sb1/eggbert/pt': ['sb1-eggbert-pt', 'blupi-sdl3'],
    'sb1/eggbert/demo': ['sb1-eggbert-demo', 'eggbert-demo-sdl3'], 'sb1/eggbert/value': ['sb1-eggbert-value', 'eggbert-value-sdl3'],
    'sb2/blupi/en': ['sb2-blupi-en', 'blupi2-sdl3'], 'sb2/blupi/de': ['sb2-blupi-de', 'blupi2-sdl3'],
    'sb2/blupi/fr': ['sb2-blupi-fr', 'blupi2-sdl3'], 'sb2/eggbert/en': ['sb2-eggbert-en', 'blupi2-sdl3'],
};

mkdirSync(out, { recursive: true });
let failed = 0;
for (const target of names.length ? names : Object.keys(TARGETS)) {
    const t = TARGETS[target];
    if (!t) { console.log(`${target}: unknown target`); failed++; continue; }
    const [folder, program] = t;
    const data = join(repo, 'build', 'cna-data', folder);
    if (!existsSync(data)) { console.log(`${target}: no test data (${data})`); continue; }
    const tag = folder;
    const portTrace = join(out, `${tag}.port.trace`);
    const jsTrace = join(out, `${tag}.js.trace`);
    const user = join(out, `user-${tag}`);
    rmSync(user, { recursive: true, force: true });
    mkdirSync(user, { recursive: true });
    const common = ['--color', color, '--frames', frames, '--trace-every', every];
    if (input) common.push('--input', input);
    if (wide) common.push('--wide', wide);
    const shotArgs = (side) => shots.flatMap((f) => ['--screenshot', `${f}:${join(out, `${tag}.${side}.${f}.bmp`)}`]);
    for (const f of shots) for (const side of ['port', 'js']) rmSync(join(out, `${tag}.${side}.${f}.bmp`), { force: true });
    const p = spawnSync(join(repo, 'build', 'port-linux', program),
        ['--headless', '--data', data, '--user', user, '--trace', portTrace, ...common, ...shotArgs('port')], { encoding: 'utf8', timeout: 600000 });
    if (p.status !== 0) { console.log(`${target}: SDL3 port exit ${p.status} ${(p.stderr || '').slice(0, 200)}`); failed++; continue; }
    const started = Date.now();
    const j = spawnSync(process.execPath, [join(here, 'headless.mjs'), '--data', data, '--trace', jsTrace, '--quiet', ...common, ...shotArgs('js')],
        { encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 26 });
    if (j.status !== 0) { console.log(`${target}: JS exit ${j.status} ${(j.stderr || '').split('\n').slice(0, 3).join(' | ')}`); failed++; continue; }
    const a = readFileSync(portTrace, 'utf8').trim().split('\n');
    const b = readFileSync(jsTrace, 'utf8').trim().split('\n');
    let mismatch = -1;
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { mismatch = i; break; }
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    const badShots = [];
    for (const f of shots) {
        const pf = join(out, `${tag}.port.${f}.bmp`), jf = join(out, `${tag}.js.${f}.bmp`);
        if (!existsSync(pf) || !existsSync(jf)) { badShots.push(`${f}:missing`); continue; }
        const x = bmpPixels(pf), y = bmpPixels(jf);
        if (x.width !== y.width || x.height !== y.height || !x.pixels.equals(y.pixels)) badShots.push(`${f}:${y.width}x${y.height}`);
    }
    if (badShots.length && mismatch < 0) {
        failed++;
        console.log(`${target}: FAIL screenshots ${badShots.join(' ')} (traces equal, ${a.length} checkpoints)`);
        continue;
    }
    const shotNote = shots.length ? `, ${shots.length} screenshots identical${wide ? ' at ' + wide + ' wide' : ''}` : '';
    if (mismatch < 0) console.log(`${target}: PASS (${a.length} checkpoints${shotNote}, JS ${secs} s)`);
    else {
        failed++;
        console.log(`${target}: FAIL at checkpoint ${mismatch}: port "${a[mismatch]}" js "${b[mismatch]}"`);
    }
}
process.exit(failed ? 1 : 0);
