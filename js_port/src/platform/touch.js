// On-screen controls for touch screens (the SDL3 port's platform/touch.cpp): in play a joystick
// (left) holding the arrow keys its knob points to (two for diagonals) and jump (Ctrl), fire
// (Space) and pause (Escape) buttons (right); in the editor four arrow buttons that scroll the view.
// They press the keyboard's virtual keys, so the game sees a keyboard. Shown only after a touch,
// only in those phases. HTML controls over the canvas: page UI, not game rendering.

const VK_LEFT = 0x25, VK_UP = 0x26, VK_RIGHT = 0x27, VK_DOWN = 0x28;
const VK_CONTROL = 0x11, VK_SPACE = 0x20, VK_ESCAPE = 0x1b;

export class TouchControls {
    /** mode(): 'play' | 'editor' | 'off' (the game's phase). */
    constructor(root, input, mode) {
        this.root = root;
        this.input = input;
        this.modeOf = mode;
        this.used = false;
        this.mode = 'off';
        this.fingers = new Map();   // pointerId -> {control, keys: Set}
        root.textContent = '';
        this.stick = this.el('div', 'stick');
        this.knob = this.el('div', 'knob');
        this.stick.append(this.knob);
        this.buttons = [
            this.button('jump', 'Jump', VK_CONTROL),
            this.button('fire', 'Fire', VK_SPACE),
            this.button('pause', 'II', VK_ESCAPE),
        ];
        this.pad = [VK_LEFT, VK_UP, VK_RIGHT, VK_DOWN].map((vk, i) => this.button('pad pad' + i, ['◀', '▲', '▶', '▼'][i], vk));
        root.append(this.stick, ...this.buttons, ...this.pad);
        for (const el of [this.stick, ...this.buttons, ...this.pad]) {
            for (const kind of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
                el.addEventListener(kind, (e) => this.onControl(e, el, kind), { passive: false });
            }
        }
        this.hide();
    }

    el(tag, cls) {
        const e = document.createElement(tag);
        e.className = cls;
        return e;
    }

    button(cls, label, vk) {
        const b = this.el('div', 'tbutton ' + cls);
        b.textContent = label;
        b.dataset.vk = String(vk);
        return b;
    }

    /** A touch on the canvas: marks touch as in use; the canvas then treats it as the mouse. */
    pointer(e) {
        this.used = true;
        this.update();
        return false;
    }

    onControl(e, el, kind) {
        e.preventDefault();
        e.stopPropagation();
        let f = this.fingers.get(e.pointerId);
        if (kind === 'pointerdown') {
            el.setPointerCapture(e.pointerId);
            f = { control: el, keys: new Set() };
            this.fingers.set(e.pointerId, f);
        }
        if (!f) return;
        let want = new Set();
        if (kind === 'pointerdown' || kind === 'pointermove') {
            if (el === this.stick) want = this.stickKeys(e);
            else want.add(parseInt(el.dataset.vk, 10));
        }
        for (const vk of f.keys) if (!want.has(vk)) this.input.touchKey(vk, false);
        for (const vk of want) if (!f.keys.has(vk)) this.input.touchKey(vk, true);
        f.keys = want;
        el.classList.toggle('held', want.size > 0);
        if (kind === 'pointerup' || kind === 'pointercancel') {
            this.fingers.delete(e.pointerId);
            if (el === this.stick) this.knob.style.transform = '';
        }
    }

    stickKeys(e) {
        const r = this.stick.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const radius = r.width / 2;
        const d = Math.hypot(dx, dy);
        const k = d > radius ? radius / d : 1;
        this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        const keys = new Set();
        if (d < radius * 0.25) return keys;
        const a = Math.atan2(dy, dx) * 180 / Math.PI;   // 0 right, 90 down
        if (a > -67.5 && a < 67.5) keys.add(VK_RIGHT);
        if (a > 112.5 || a < -112.5) keys.add(VK_LEFT);
        if (a > 22.5 && a < 157.5) keys.add(VK_DOWN);
        if (a < -22.5 && a > -157.5) keys.add(VK_UP);
        return keys;
    }

    update() {
        const mode = this.used ? this.modeOf() : 'off';
        if (mode === this.mode) return;
        this.release();
        this.mode = mode;
        this.root.hidden = mode === 'off';
        this.root.dataset.mode = mode;
    }

    release() {
        for (const f of this.fingers.values()) for (const vk of f.keys) this.input.touchKey(vk, false);
        this.fingers.clear();
        this.knob.style.transform = '';
        for (const b of [...this.buttons, ...this.pad, this.stick]) b.classList.remove('held');
    }

    hide() {
        this.release();
        this.mode = 'off';
        this.root.hidden = true;
    }
}
