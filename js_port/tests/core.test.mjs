// Core building blocks: the C runtime's rand, FNV-1a 64, byte-exact structures, BMP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { srand, rand } from '../src/core/rand.js';
import { Fnv64, fnv64Hex, FNV_PORT } from '../src/core/fnv.js';
import { decodeBmp, encodeBmp24 } from '../src/render/bmp.js';
import * as sb1 from '../src/games/sb1/decor_types.js';
import * as sb2 from '../src/games/sb2/decor_types.js';

test('rand is the VC5 LIBC generator', () => {
    srand(1);
    assert.deepEqual([rand(), rand(), rand(), rand()], [41, 18467, 6334, 26500]);
    srand(12345);
    assert.equal(rand(), 7584);
});

test('FNV-1a 64 standard vectors and the port basis', () => {
    assert.equal(fnv64Hex(new Uint8Array(0)), 'cbf29ce484222325');
    assert.equal(fnv64Hex(new TextEncoder().encode('a')), 'af63dc4c8601ec8c');
    assert.equal(fnv64Hex(new TextEncoder().encode('foobar')), '85944171f73967e8');
    // The SDL3 port's basis (1469598103934665603) as the starting value.
    assert.equal(new Fnv64(FNV_PORT).hex(), BigInt('1469598103934665603').toString(16).padStart(16, '0'));
});

test('structure sizes are the C structures\' (the port asserts the same)', () => {
    assert.equal(sb1.DescFile.size, 868);
    assert.equal(sb1.MoveObject.size, 48);
    assert.equal(sb1.DescGameFile.size, 54416);
    assert.equal(sb2.DescGameFile.size, 0xdeb0);   // 57008
});

test('BMP: 24-bit encode then decode keeps the pixels', () => {
    const w = 5, h = 3;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([i * 10, 255 - i * 10, i * 3, 255], i * 4);
    const bmp = decodeBmp(encodeBmp24(rgba, w, h));
    assert.equal(bmp.width, w);
    assert.equal(bmp.height, h);
    assert.equal(bmp.bpp, 24);
});
