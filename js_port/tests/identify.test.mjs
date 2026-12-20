// Target identification on the test data (build/cna-data/<target>: copies of installed games,
// read only; a folder that is not there is skipped). Only files are read and hashed: no
// executable is ever run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { identify } from '../src/platform/identify.js';
import { TARGETS } from '../src/platform/targets.js';
import { dataDir, hasData, folderFiles } from './helpers.mjs';

const FOLDERS = {
    'sb1/blupi/us': 'sb1-blupi-us', 'sb1/blupi/de': 'sb1-blupi-de', 'sb1/blupi/fr': 'sb1-blupi-fr',
    'sb1/blupi/demo': 'sb1-blupi-demo', 'sb1/eggbert/en': 'sb1-eggbert-en', 'sb1/eggbert/de': 'sb1-eggbert-de',
    'sb1/eggbert/es': 'sb1-eggbert-es', 'sb1/eggbert/fr': 'sb1-eggbert-fr', 'sb1/eggbert/it': 'sb1-eggbert-it',
    'sb1/eggbert/pt': 'sb1-eggbert-pt', 'sb1/eggbert/demo': 'sb1-eggbert-demo', 'sb1/eggbert/value': 'sb1-eggbert-value',
    'sb2/blupi/en': 'sb2-blupi-en', 'sb2/blupi/de': 'sb2-blupi-de', 'sb2/blupi/fr': 'sb2-blupi-fr', 'sb2/eggbert/en': 'sb2-eggbert-en',
};

test('the sixteen registered targets', () => {
    assert.deepEqual(TARGETS.map((t) => t.id).sort(), Object.keys(FOLDERS).sort());
});

for (const [id, folder] of Object.entries(FOLDERS)) {
    test(`identifies ${id}`, { skip: !hasData(folder) && `no test data ${dataDir(folder)}` }, () => {
        const r = identify(folderFiles(dataDir(folder)));
        if (r.ok) {
            assert.equal(r.target.id, id, r.evidence.join('; '));
        } else {
            // Ambiguous data: the page then asks; the right target must be among the choices.
            const ids = (r.candidates || []).map((c) => (c.id || (c.target && c.target.id) || c));
            assert.ok(ids.includes(id) || (r.guess && r.guess.id === id), `${r.reason}; candidates ${JSON.stringify(ids)}`);
        }
    });
}

test('a folder that is not a game is refused with a reason', () => {
    const r = identify([{ path: 'readme.txt', size: 3, bytes: () => new Uint8Array(3) }]);
    assert.equal(r.ok, false);
    assert.match(r.reason, /config\.def/);
});

test('without executables: the edition from the title image, then the player chooses',
    { skip: !(hasData('sb2-blupi-en') && hasData('sb2-eggbert-en')) && 'no test data' }, () => {
        const noExe = (folder) => folderFiles(dataDir(folder)).filter((f) => !/\.(exe|dll)$/i.test(f.path));
        const blupi = identify(noExe('sb2-blupi-en'));
        assert.equal(blupi.ok, false);
        assert.deepEqual(blupi.candidates.map((t) => t.id), ['sb2/blupi/en', 'sb2/blupi/de', 'sb2/blupi/fr']);
        const eggbert = identify(noExe('sb2-eggbert-en'));   // one Eggbert 2 target only
        assert.equal(eggbert.ok, true);
        assert.equal(eggbert.target.id, 'sb2/eggbert/en');
    });
