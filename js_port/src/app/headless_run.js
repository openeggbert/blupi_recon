// Game sessions without a page: identification, file system, language, the game objects, and the
// SDL3 port's headless loop (one WM_UPDATE per iteration) with scripted input, traces, state dumps
// and screenshots. Used by tools/headless.mjs and the tests; the browser uses the same session
// set-up (src/app/session.js) with its own loop.

import { MAKELPARAM } from '../core/c.js';
import { PostMessage } from '../platform/messages.js';
import { createSession } from './session.js';
import { encodeBmp24 } from '../render/bmp.js';
import { toRGBA } from '../render/surface.js';

export async function loadGame(opts) {
    return createSession({ ...opts, headless: true });
}

/** The port's --input script: "FRAME kind X [Y]" lines; '#' starts a comment. */
export function readScript(text) {
    const out = [];
    for (const raw of text.split('\n')) {
        if (raw.startsWith('#')) continue;
        const m = raw.match(/^\s*(-?\d+)\s+(\S+)\s+(-?\d+)(?:\s+(-?\d+))?/);
        if (!m) continue;
        const kinds = ['key', 'keydown', 'keyup', 'char', 'click', 'move', 'viewclick', 'viewmove', 'viewrightclick'];
        if (!kinds.includes(m[2])) throw new Error('bad input kind ' + m[2]);
        out.push({ tick: parseInt(m[1], 10), kind: m[2], x: parseInt(m[3], 10), y: m[4] !== undefined ? parseInt(m[4], 10) : 0 });
    }
    return out;
}

const WM_KEYDOWN = 0x100, WM_KEYUP = 0x101, WM_CHAR = 0x102, WM_MOUSEMOVE = 0x200, WM_LBUTTONDOWN = 0x201, WM_LBUTTONUP = 0x202;
const MK_LBUTTON = 1;

/** PostScriptedInput: the tick's lines as posted messages. */
export function postScriptedInput(inputs, frame, session) {
    for (const i of inputs) {
        if (i.tick !== frame) continue;
        if (i.kind === 'viewclick' || i.kind === 'viewmove' || i.kind === 'viewrightclick') {
            if (session.hostMouse) session.hostMouse(i.kind, i.x, i.y);
            continue;
        }
        if (i.kind === 'move' || i.kind === 'click') {
            PostMessage(null, WM_MOUSEMOVE, 0, MAKELPARAM(i.x, i.y));
            if (i.kind === 'click') {
                PostMessage(null, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(i.x, i.y));
                PostMessage(null, WM_LBUTTONUP, 0, MAKELPARAM(i.x, i.y));
            }
        } else if (i.kind === 'char') {
            PostMessage(null, WM_CHAR, i.x, 1);
        } else {
            if (i.kind !== 'keyup') PostMessage(null, WM_KEYDOWN, i.x, 1);
            if (i.kind !== 'keydown') PostMessage(null, WM_KEYUP, i.x, (1 | (1 << 30) | (1 << 31)) >>> 0);
        }
    }
}

/** The screen as a 24-bit BMP (the port's --screenshot). */
export function screenBmp(session) {
    const scr = session.viewScreen ? session.viewScreen() : session.screen();   // the wide view when there is one
    const out = new Uint32Array(scr.surface.width * scr.surface.height);
    toRGBA(scr.surface, scr.palette, out, scr.surface.width);
    return encodeBmp24(new Uint8Array(out.buffer), scr.surface.width, scr.surface.height);
}

export function runHeadless(session, { frames, inputs = [], traceEvery = 1, stateDumps = [], screenshots = [] }) {
    const trace = [];
    const dumps = [];
    const shots = [];
    const game = session.game;
    let completed = 0;
    let guard = 0;
    while (!session.quit() && completed < frames) {
        if (++guard > frames * 4 + 100) break;
        const done = game.tick((frame) => postScriptedInput(inputs, frame, session));
        session.afterIteration();
        if (!done) continue;
        completed = game.frame;
        if (completed % traceEvery === 0) {
            trace.push(`${completed} ${session.phase()} ${session.stateHash()} ${session.screenHash()}`);
        }
        for (const [f, file] of stateDumps) if (f === completed) dumps.push([file, session.stateDump()]);
        for (const [f, file] of screenshots) if (f === completed) shots.push([file, screenBmp(session)]);
        if (completed >= frames) {
            session.close();
            break;
        }
    }
    return { trace, dumps, shots, frames: completed };
}
