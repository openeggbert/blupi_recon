// Browser input as host events (the SDL3 port's blupi::host::Event, port/common/platform/host.cpp):
// keyboard as Windows virtual keys, pointer (mouse, pen, touch) in logical view pixels, the
// Gamepad API as winmm joysticks, focus and visibility. Game neutral: the game's adapter turns the
// events into its window messages (src/app/host_adapter.js). Events queue between ticks.

import { cp1252 } from './language.js';

const CODE_VK = {
    Backspace: 0x08, Tab: 0x09, Enter: 0x0d, NumpadEnter: 0x0d, ShiftLeft: 0x10, ShiftRight: 0x10,
    ControlLeft: 0x11, ControlRight: 0x11, AltLeft: 0x12, AltRight: 0x12, Pause: 0x13, CapsLock: 0x14,
    Escape: 0x1b, Space: 0x20, PageUp: 0x21, PageDown: 0x22, End: 0x23, Home: 0x24,
    ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28, Insert: 0x2d, Delete: 0x2e,
    NumpadMultiply: 0x6a, NumpadAdd: 0x6b, NumpadSubtract: 0x6d, NumpadDecimal: 0x6e, NumpadDivide: 0x6f,
    Semicolon: 0xba, Equal: 0xbb, Comma: 0xbc, Minus: 0xbd, Period: 0xbe, Slash: 0xbf, Backquote: 0xc0,
    BracketLeft: 0xdb, Backslash: 0xdc, BracketRight: 0xdd, Quote: 0xde,
};
for (let i = 0; i < 26; i++) CODE_VK['Key' + String.fromCharCode(65 + i)] = 0x41 + i;
for (let i = 0; i < 10; i++) {
    CODE_VK['Digit' + i] = 0x30 + i;
    CODE_VK['Numpad' + i] = 0x60 + i;
}
for (let i = 1; i <= 12; i++) CODE_VK['F' + i] = 0x6f + i;

export function vkOf(event) {
    if (CODE_VK[event.code] !== undefined) return CODE_VK[event.code];
    if (event.key && event.key.length === 1) {
        const c = event.key.toUpperCase().charCodeAt(0);
        if ((c >= 0x41 && c <= 0x5a) || (c >= 0x30 && c <= 0x39)) return c;
    }
    return 0;
}

// Keys the browser must not act on while the game has the keyboard.
const GAME_KEYS = new Set([0x08, 0x09, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2e, 0x11, 0x12, 0x70, 0x71, 0x72, 0x73]);

/**
 * Input: attach(target element, presenter) to listen. take() returns queued events:
 *   {type:'keydown', vk, repeat} {type:'keyup', vk} {type:'text', ch (cp1252 byte)}
 *   {type:'mouse', kind:'move'|'down'|'up', button (1 left, 3 right), x, y, inside, left, right}
 *   {type:'focus', on} {type:'paste', text}
 * Joystick state: pads() names, pad(i) -> {x, y (-32768..32767), buttons} or null.
 */
export class Input {
    constructor() {
        this.queue = [];
        this.mouse = { x: 320, y: 240, inside: false, left: false, right: false };
        this.held = new Set();
        this.enabled = true;
        this.padStart = new Map();   // gamepad index -> Start held (sent as Escape)
        this.touchKeys = new Map();  // virtual key -> count of touch controls holding it
    }

    attach(element, presenter, keyTarget = window) {
        this.element = element;
        this.presenter = presenter;
        const opts = { passive: false };
        keyTarget.addEventListener('keydown', (e) => this.onKey(e, true), opts);
        keyTarget.addEventListener('keyup', (e) => this.onKey(e, false), opts);
        element.addEventListener('pointermove', (e) => this.onPointer(e, 'move'), opts);
        element.addEventListener('pointerdown', (e) => this.onPointer(e, 'down'), opts);
        element.addEventListener('pointerup', (e) => this.onPointer(e, 'up'), opts);
        element.addEventListener('pointercancel', (e) => this.onPointer(e, 'up'), opts);
        element.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.onPointer(e, 'move'); }, opts);
        element.addEventListener('contextmenu', (e) => e.preventDefault());
        window.addEventListener('blur', () => this.focus(false));
        window.addEventListener('focus', () => this.focus(true));
        document.addEventListener('paste', (e) => {
            const text = e.clipboardData && e.clipboardData.getData('text');
            if (text && this.enabled) this.queue.push({ type: 'paste', text });
        });
    }

    focus(on) {
        if (!on) this.releaseAll();
        this.queue.push({ type: 'focus', on });
    }

    /** Releases every held key and button (focus lost, page hidden, input disabled). */
    releaseAll() {
        for (const vk of this.held) this.queue.push({ type: 'keyup', vk });
        this.held.clear();
        this.touchKeys.clear();
        if (this.mouse.left || this.mouse.right) {
            const b = this.mouse.left ? 1 : 3;
            this.mouse.left = this.mouse.right = false;
            this.queue.push({ type: 'mouse', kind: 'up', button: b, ...this.where() });
        }
    }

    where() {
        const m = this.mouse;
        return { x: m.x, y: m.y, inside: m.inside, left: m.left, right: m.right };
    }

    onKey(e, down) {
        if (!this.enabled) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
        const vk = vkOf(e);
        if (vk === 0x7a && down) return;   // F11: the browser's fullscreen
        if (e.ctrlKey && (e.key === 'v' || e.key === 'V')) return;   // paste arrives as a paste event
        if (vk === 0) return;
        if (GAME_KEYS.has(vk) || (e.key && e.key.length === 1)) e.preventDefault();
        if (down) {
            this.held.add(vk);
            this.queue.push({ type: 'keydown', vk, repeat: e.repeat });
            // The text the key types (TranslateMessage's WM_CHAR for printable keys).
            if (e.key && [...e.key].length === 1 && !e.ctrlKey && !e.metaKey && !(e.altKey && !e.getModifierState('AltGraph'))) {
                const ch = cp1252(e.key.codePointAt(0));
                if (ch > 0) this.queue.push({ type: 'text', ch });
            }
        } else {
            this.held.delete(vk);
            this.queue.push({ type: 'keyup', vk });
        }
    }

    onPointer(e, kind) {
        if (!this.enabled) return;
        if (e.pointerType === 'touch' && this.onTouchControl && this.onTouchControl(e, kind)) return;
        const p = this.presenter.toLogical(e.clientX, e.clientY);
        this.mouse.x = p.x;
        this.mouse.y = p.y;
        this.mouse.inside = p.inside;
        let button = 0;
        if (kind !== 'move') {
            button = e.button === 2 ? 3 : 1;
            if (kind === 'down') {
                if (e.button === 2) this.mouse.right = true; else this.mouse.left = true;
                this.element.setPointerCapture && this.element.setPointerCapture(e.pointerId);
            } else if (e.button === 2) this.mouse.right = false;
            else this.mouse.left = false;
            e.preventDefault();
        }
        // A touch first moves the pointer there, as a mouse would have.
        if (kind === 'down' && e.pointerType !== 'mouse') this.queue.push({ type: 'mouse', kind: 'move', button: 0, ...this.where() });
        this.queue.push({ type: 'mouse', kind, button, ...this.where() });
    }

    /** A key pressed or released by an on-screen control (several controls may hold one key). */
    touchKey(vk, down) {
        const n = this.touchKeys.get(vk) || 0;
        if (down) {
            this.touchKeys.set(vk, n + 1);
            if (n === 0) {
                this.held.add(vk);
                this.queue.push({ type: 'keydown', vk, repeat: false });
            }
        } else if (n > 0) {
            this.touchKeys.set(vk, n - 1);
            if (n === 1) {
                this.held.delete(vk);
                this.queue.push({ type: 'keyup', vk });
            }
        }
    }

    /** Gamepads: their Start button is Escape (as in the SDL3 port); the rest is read as a joystick. */
    pollPads() {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (let i = 0; i < pads.length; i++) {
            const p = pads[i];
            const start = !!(p && p.connected && p.buttons[9] && p.buttons[9].pressed);
            const was = !!this.padStart.get(i);
            if (start !== was) {
                this.padStart.set(i, start);
                this.queue.push({ type: start ? 'keydown' : 'keyup', vk: 0x1b, repeat: false });
            }
        }
    }

    padList() {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const out = [];
        for (const p of pads) if (p && p.connected) out.push(p);
        return out;
    }

    padCount() { return this.padList().length; }

    padName(i) {
        const p = this.padList()[i];
        return p ? p.id.slice(0, 31) : null;
    }

    /** The SDL3 port's gamepad_state: left stick, d-pad as the stick, south/east/west/north = buttons 1-4. */
    pad(i) {
        const p = this.padList()[i];
        if (!p) return null;
        const axis = (v) => Math.max(-32768, Math.min(32767, Math.round((v || 0) * 32767)));
        let x = axis(p.axes[0]);
        let y = axis(p.axes[1]);
        const b = (k) => !!(p.buttons[k] && p.buttons[k].pressed);
        if (b(14)) x = -32768;
        if (b(15)) x = 32767;
        if (b(12)) y = -32768;
        if (b(13)) y = 32767;
        let buttons = 0;
        if (b(0)) buttons |= 1;
        if (b(1)) buttons |= 2;
        if (b(2)) buttons |= 4;
        if (b(3)) buttons |= 8;
        return { x, y, buttons };
    }

    take() {
        const q = this.queue;
        this.queue = [];
        return q;
    }
}
