// Presentation on one Canvas 2D surface: the game's screen surface (8 bpp with its palette or
// RGB565) converted to RGBA into an ImageData of the logical view (640x480, or wider), put on a
// canvas of exactly that size, and scaled by CSS with nearest-neighbour sampling (image-rendering:
// pixelated). The CSS size never changes the logical view: fit keeps the aspect ratio, integer
// scaling uses the largest whole factor that fits. Pointer coordinates map back to logical pixels.

import { toRGBA } from './surface.js';

export class Presenter {
    constructor(canvas, container) {
        this.canvas = canvas;
        this.container = container;
        this.ctx = canvas.getContext('2d', { alpha: false });
        this.width = 0;
        this.height = 0;
        this.frameX = 0;          // the game's 640-wide frame inside a wider view
        this.integer = false;     // integer scaling
        this.image = null;
        this.pixels = null;
        this.scale = 1;
        this.resize(640, 480);
        if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.layout()).observe(container);
        window.addEventListener('resize', () => this.layout());
    }

    /** Sets the logical view (the canvas's own pixels). */
    resize(width, height, frameX = 0) {
        this.frameX = frameX;
        if (width === this.width && height === this.height) return;
        this.width = width;
        this.height = height;
        this.canvas.width = width;
        this.canvas.height = height;
        this.image = this.ctx.createImageData(width, height);
        this.pixels = new Uint32Array(this.image.data.buffer);
        this.pixels.fill(0xff000000);
        this.layout();
    }

    /** CSS size of the canvas inside its container. */
    layout() {
        const cw = this.container.clientWidth;
        const ch = this.container.clientHeight;
        if (!cw || !ch) return;
        let s = Math.min(cw / this.width, ch / this.height);
        if (this.integer && s >= 1) s = Math.floor(s);
        // Device pixels: a whole number of device pixels per logical pixel when integer scaling.
        const dpr = window.devicePixelRatio || 1;
        if (this.integer) s = Math.max(1, Math.floor(s * dpr)) / dpr;
        this.scale = s;
        this.canvas.style.width = Math.round(this.width * s) + 'px';
        this.canvas.style.height = Math.round(this.height * s) + 'px';
    }

    /** Draws a screen ({surface, palette}) at x in the view; other columns keep what they had. */
    present(screen, x = this.frameX) {
        if (!screen) return;
        toRGBA(screen.surface, screen.palette, this.pixels, this.width, x, 0);
        this.ctx.putImageData(this.image, 0, 0);
    }

    /** Clears the view to black. */
    clear() {
        this.pixels.fill(0xff000000);
        this.ctx.putImageData(this.image, 0, 0);
    }

    /** Client coordinates -> logical pixels of the game's frame: {x, y, inside, viewX}. */
    toLogical(clientX, clientY) {
        const r = this.canvas.getBoundingClientRect();
        const vx = Math.floor((clientX - r.left) * this.width / Math.max(1, r.width));
        const vy = Math.floor((clientY - r.top) * this.height / Math.max(1, r.height));
        const x = vx - this.frameX;
        const inside = x >= 0 && x < 640 && vy >= 0 && vy < 480;
        return { x, y: vy, inside, viewX: vx };
    }

    /** The current picture as a PNG data URL (screenshots). */
    snapshot() { return this.canvas.toDataURL('image/png'); }
}
