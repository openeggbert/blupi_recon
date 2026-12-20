// Determinism: the same data and input give the same trace twice, equal to the SDL3 port's golden
// trace (frame, phase, state hash, screen hash), with and without a wide view drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, runHeadless } from '../src/app/headless_run.js';
import { dataDir, hasData, folderFiles, readPack, golden } from './helpers.mjs';

async function trace(folder, color, frames, wide = 0) {
    const session = await loadGame({ files: folderFiles(dataDir(folder)), userFiles: [], colorDepth: color, readPack, log: () => {}, info: () => {} });
    if (wide) session.setViewWidth(wide);
    return runHeadless(session, { frames, traceEvery: 10 }).trace;
}

const want = (name, n) => readFileSync(join(golden, name + '.trace'), 'utf8').trim().split('\n').slice(0, n);

for (const [folder, name] of [['sb1-blupi-us', 'attract16'], ['sb2-eggbert-en', 'sb2_eggbert_attract16']]) {
    test(`${name}: twice the same, equal to the golden trace, a wide view changes nothing`,
        { skip: !hasData(folder) && 'no test data' }, async () => {
            const a = await trace(folder, 16, 1500);
            const b = await trace(folder, 16, 1500);
            const c = await trace(folder, 16, 1500, 1120);
            assert.deepEqual(a, b);
            assert.deepEqual(a, want(name, a.length));
            assert.deepEqual(c, a);
        });
}
