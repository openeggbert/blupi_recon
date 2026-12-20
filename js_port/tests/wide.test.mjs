// The wide view's placement (the SDL3 port's scene::PlaceView and ParallaxParts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeView, parallaxParts, frameOffset, wideView } from '../src/render/wide.js';

const WORLD = 6400;

test('a view centred on the frame inside the world', () => {
    const p = placeView({ x: 2000, y: 300 }, 1120, WORLD);
    assert.deepEqual(p.camera, { x: 1760, y: 300 });
    assert.equal(p.frameX, 240);
    assert.equal(p.left, 0);
    assert.equal(p.right, 1120);
});

test('a view clamped at the world\'s left and right edges', () => {
    let p = placeView({ x: 100, y: 0 }, 1120, WORLD);
    assert.equal(p.camera.x, 0);
    assert.equal(p.frameX, 100);
    p = placeView({ x: WORLD - 640, y: 0 }, 1120, WORLD);
    assert.equal(p.camera.x, WORLD - 1120);
    assert.equal(p.frameX, 480);
});

test('a world narrower than the view is centred, the rest unpainted', () => {
    const p = placeView({ x: 0, y: 0 }, 854, 640);
    assert.equal(p.camera.x, -107);
    assert.equal(p.frameX, 107);
    assert.equal(p.left, 107);
    assert.equal(p.right, 747);
});

test('the screen layer: centred in play, at the left edge in the editor', () => {
    assert.equal(frameOffset(1120, false), 240);
    assert.equal(frameOffset(1120, true), 0);
    assert.equal(frameOffset(854, false), 107);
    assert.equal(wideView({ x: 2000, y: 0 }, 1120, WORLD, true).hudX, 0);
});

test('parallax: Build\'s four parts at 640, more columns for a wider view', () => {
    const four = parallaxParts({ x: 100, y: 50 }, 640, 640, 480);
    assert.equal(four.length, 4);
    assert.deepEqual(four[0], { dest: { x: 0, y: 0 }, src: { left: 100, top: 50, right: 640, bottom: 480 } });
    assert.deepEqual(four[2].dest, { x: 540, y: 0 });
    // Two columns cover 1120 from x 100 (0..540, 540..1180); from x 600 a third is needed.
    assert.equal(parallaxParts({ x: 100, y: 50 }, 1120, 640, 480).length, 4);
    const wide = parallaxParts({ x: 600, y: 50 }, 1120, 640, 480);
    assert.equal(wide.length, 6);
    assert.deepEqual(wide.map((p) => p.dest.x), [0, 0, 40, 40, 680, 680]);
    // Negative positions wrap like Build's for a centred frame.
    assert.equal(parallaxParts({ x: -10, y: 0 }, 640, 640, 480)[0].src.left, 630);
});
