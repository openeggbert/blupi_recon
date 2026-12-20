#!/usr/bin/env node
// Compares the JS port's headless traces with the SDL3 port's golden traces
// (port/tests/golden/*.trace), scenario by scenario, as port/tests/CMakeLists.txt defines them.
//
//   node js_port/tools/golden.mjs [scenario...]        (default: every SB1 and SB2 scenario)
//
// Data: build/cna-data/<edition>/ (the test data folders of this machine; override with
// BLUPI_DATA_<EDITION> environment variables). Output: build/js-port/golden/.

import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const golden = join(repo, 'port', 'tests', 'golden');
const out = join(repo, 'build', 'js-port', 'golden');
const data = (edition) => process.env['BLUPI_DATA_' + edition.toUpperCase().replace(/-/g, '_')] || join(repo, 'build', 'cna-data', edition);

// name: [edition data, every, args]
const SCENARIOS = {
    attract16: ['sb1-blupi-us', 10, ['--color', '16', '--frames', '7500']],
    attract8: ['sb1-blupi-us', 10, ['--color', '8', '--frames', '7500']],
    tour16: ['sb1-blupi-us', 5, ['--color', '16', '--frames', '800', '--input', join(golden, 'tour.input')]],
    tour8: ['sb1-blupi-us', 5, ['--color', '8', '--frames', '800', '--input', join(golden, 'tour.input')]],
    editor16: ['sb1-blupi-us', 5, ['--color', '16', '--frames', '360', '--input', join(golden, 'editor.input')]],
    editor8: ['sb1-blupi-us', 5, ['--color', '8', '--frames', '360', '--input', join(golden, 'editor.input')]],
    tour16_de: ['sb1-blupi-us', 5, ['--color', '16', '--frames', '800', '--input', join(golden, 'tour.input'), '--language', 'de']],
    effects16: ['sb1-blupi-us', 5, ['--color', '16', '--frames', '520', '--input', join(golden, 'effects.input'), '--probe', join(golden, 'effects.probe')]],
    effects8: ['sb1-blupi-us', 5, ['--color', '8', '--frames', '520', '--input', join(golden, 'effects.input'), '--probe', join(golden, 'effects.probe')]],
    options16: ['sb1-blupi-us', 5, ['--color', '16', '--frames', '400', '--input', join(golden, 'options.input')]],
    eggbert_attract16: ['sb1-eggbert-en', 10, ['--color', '16', '--frames', '7500']],
    'eggbert-demo_attract8': ['sb1-eggbert-demo', 10, ['--color', '8', '--frames', '7500']],
    'eggbert-value_attract16': ['sb1-eggbert-value', 10, ['--color', '16', '--frames', '7500']],
    'eggbert-value_attract8': ['sb1-eggbert-value', 10, ['--color', '8', '--frames', '7500']],
    'blupi-demo_attract8': ['sb1-blupi-demo', 10, ['--color', '8', '--frames', '7500']],
    sb2_eggbert_attract16: ['sb2-eggbert-en', 10, ['--color', '16', '--frames', '8000']],
    sb2_eggbert_attract8: ['sb2-eggbert-en', 10, ['--color', '8', '--frames', '8000']],
    sb2_blupi_attract16: ['sb2-blupi-en', 10, ['--color', '16', '--frames', '8000']],
    sb2_blupi_attract8: ['sb2-blupi-en', 10, ['--color', '8', '--frames', '8000']],
    sb2_eggbert_tour16: ['sb2-eggbert-en', 5, ['--color', '16', '--frames', '260', '--input', join(golden, 'sb2_tour.input')]],
    sb2_eggbert_tour8: ['sb2-eggbert-en', 5, ['--color', '8', '--frames', '260', '--input', join(golden, 'sb2_tour.input')]],
    sb2_blupi_tour16: ['sb2-blupi-en', 5, ['--color', '16', '--frames', '260', '--input', join(golden, 'sb2_tour.input')]],
    sb2_blupi_tour8: ['sb2-blupi-en', 5, ['--color', '8', '--frames', '260', '--input', join(golden, 'sb2_tour.input')]],
    sb2_eggbert_editor16: ['sb2-eggbert-en', 5, ['--color', '16', '--frames', '260', '--input', join(golden, 'sb2_editor.input')]],
    sb2_eggbert_editor8: ['sb2-eggbert-en', 5, ['--color', '8', '--frames', '260', '--input', join(golden, 'sb2_editor.input')]],
    sb2_blupi_editor16: ['sb2-blupi-en', 5, ['--color', '16', '--frames', '260', '--input', join(golden, 'sb2_editor.input')]],
    sb2_blupi_editor8: ['sb2-blupi-en', 5, ['--color', '8', '--frames', '260', '--input', join(golden, 'sb2_editor.input')]],
};

// --wide W: the same scenarios with a wide view drawn every frame; the traces (the simulation and
// the 640x480 frame) must not change.
const argv = process.argv.slice(2);
const wideAt = argv.indexOf('--wide');
const wide = wideAt >= 0 ? argv.splice(wideAt, 2)[1] : null;
// Scenarios of the SDL3 port's own screens, which the page replaces with HTML: reported, not run,
// unless named explicitly.
const NOT_APPLICABLE = {
    options16: "the SDL3 port's Display options screen (the page has HTML settings instead)",
};
const names = argv.length ? argv : Object.keys(SCENARIOS);
mkdirSync(out, { recursive: true });
let failed = 0;
for (const name of names) {
    const s = SCENARIOS[name];
    if (!s) { console.log(`${name}: unknown scenario`); failed++; continue; }
    if (!argv.length && NOT_APPLICABLE[name]) { console.log(`${name}: NOT APPLICABLE (${NOT_APPLICABLE[name]})`); continue; }
    const [edition, every, args] = s;
    const goldenFile = join(golden, name + '.trace');
    if (!existsSync(goldenFile)) { console.log(`${name}: no golden trace`); continue; }
    if (!existsSync(data(edition))) { console.log(`${name}: NOT RUN (no data for ${edition})`); continue; }
    const trace = join(out, name + '.trace');
    const user = join(out, name + '.user');
    rmSync(user, { recursive: true, force: true });
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [join(here, 'headless.mjs'), '--data', data(edition), '--user', user, ...args,
        '--trace', trace, '--trace-every', String(every), '--quiet', ...(wide ? ['--wide', wide] : [])], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const seconds = ((Date.now() - t0) / 1000).toFixed(1);
    if (r.status !== 0) { console.log(`${name}: FAIL (exit ${r.status}) ${r.stderr.split('\n').slice(-6).join(' | ')}`); failed++; continue; }
    const got = readFileSync(trace, 'utf8').trim().split('\n');
    const want = readFileSync(goldenFile, 'utf8').trim().split('\n');
    let first = -1;
    for (let i = 0; i < Math.max(got.length, want.length); i++) if (got[i] !== want[i]) { first = i; break; }
    if (first < 0) console.log(`${name}: PASS (${want.length} checkpoints, ${seconds} s)`);
    else {
        failed++;
        console.log(`${name}: FAIL at checkpoint ${first}: got "${got[first]}" want "${want[first]}" (${seconds} s)`);
    }
}
process.exit(failed ? 1 : 0);
