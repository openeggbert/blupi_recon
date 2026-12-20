// Software reference renderer: what the original's DirectDraw calls did to pixels, as the SDL3
// port reproduces them (port/common/render/surface.cpp):
//   - 8 bpp palettized surfaces hold palette indices (TrueColor=8),
//   - 16 bpp surfaces hold RGB565 (TrueColor=16),
//   - a blit whose source or destination rectangle leaves its surface fails and draws nothing,
//   - source colour keys are an inclusive range of raw pixel values,
//   - stretching is nearest-neighbour.

export class Surface {
    constructor(width, height, bpp) {
        this.width = width;
        this.height = height;
        this.bpp = bpp;
        this.pixels = bpp === 8 ? new Uint8Array(width * height) : new Uint16Array(width * height);
    }

    valid() { return this.width > 0 && this.height > 0; }
    pixel(x, y) { return this.pixels[y * this.width + x]; }
    setPixel(x, y, v) { this.pixels[y * this.width + x] = v; }
    fill(v) { this.pixels.fill(v); }

    clone() {
        const s = new Surface(this.width, this.height, this.bpp);
        s.pixels.set(this.pixels);
        return s;
    }
}

function inside(r, w, h) {
    return r.left >= 0 && r.top >= 0 && r.right <= w && r.bottom <= h && r.left < r.right && r.top < r.bottom;
}

export function blitValid(dstW, dstH, dstBpp, dstX, dstY, srcW, srcH, srcBpp, sr) {
    if (dstW <= 0 || dstH <= 0 || srcW <= 0 || srcH <= 0 || dstBpp !== srcBpp) return false;
    if (!inside(sr, srcW, srcH)) return false;
    const dr = { left: dstX, top: dstY, right: dstX + (sr.right - sr.left), bottom: dstY + (sr.bottom - sr.top) };
    return inside(dr, dstW, dstH);
}

export function stretchValid(dstW, dstH, dstBpp, dr, srcW, srcH, srcBpp, sr) {
    if (dstW <= 0 || dstH <= 0 || srcW <= 0 || srcH <= 0 || dstBpp !== srcBpp) return false;
    return inside(sr, srcW, srcH) && inside(dr, dstW, dstH);
}

/** IDirectDrawSurface::BltFast. key: null or {low, high}. Returns false when nothing was drawn. */
export function blit(dst, dstX, dstY, src, sr, key) {
    if (!blitValid(dst.width, dst.height, dst.bpp, dstX, dstY, src.width, src.height, src.bpp, sr)) return false;
    const w = sr.right - sr.left, h = sr.bottom - sr.top;
    const sp = src.pixels, dp = dst.pixels, sw = src.width, dw = dst.width;
    if (!key) {
        if (sp === dp) {
            // A copy inside one surface: memmove row by row, top to bottom, as the port does.
            for (let y = 0; y < h; y++) {
                const s = (sr.top + y) * sw + sr.left;
                dp.copyWithin((dstY + y) * dw + dstX, s, s + w);
            }
            return true;
        }
        for (let y = 0; y < h; y++) {
            const s = (sr.top + y) * sw + sr.left;
            dp.set(sp.subarray(s, s + w), (dstY + y) * dw + dstX);
        }
        return true;
    }
    const low = key.low, high = key.high;
    for (let y = 0; y < h; y++) {
        let s = (sr.top + y) * sw + sr.left;
        let d = (dstY + y) * dw + dstX;
        for (let x = 0; x < w; x++, s++, d++) {
            const v = sp[s];
            if (v < low || v > high) dp[d] = v;
        }
    }
    return true;
}

/** IDirectDrawSurface::Blt with scaling (no key), nearest-neighbour. */
export function stretchBlit(dst, dr, src, sr) {
    if (!stretchValid(dst.width, dst.height, dst.bpp, dr, src.width, src.height, src.bpp, sr)) return false;
    const dw = dr.right - dr.left, dh = dr.bottom - dr.top;
    const sw = sr.right - sr.left, sh = sr.bottom - sr.top;
    for (let y = 0; y < dh; y++) {
        const sy = sr.top + Math.floor((y * sh) / dh);
        for (let x = 0; x < dw; x++) {
            const sx = sr.left + Math.floor((x * sw) / dw);
            dst.pixels[(dr.top + y) * dst.width + dr.left + x] = src.pixels[sy * src.width + sx];
        }
    }
    return true;
}

/** Truncation to RGB565, as GDI stored 16 bpp DIB colours. */
export function rgbTo565(r, g, b) { return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); }

/** RGB565 -> [r, g, b] by bit replication. */
export function rgbFrom565(v) {
    const r = (v >> 11) & 0x1f, g = (v >> 5) & 0x3f, b = v & 0x1f;
    return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

/** Palette: Uint8Array(768) of r,g,b triples. Exact match first, then smallest |dr|+|dg|+|db|. */
export function nearestIndex(pal, r, g, b) {
    for (let i = 0; i < 256; i++) if (pal[i * 3] === r && pal[i * 3 + 1] === g && pal[i * 3 + 2] === b) return i;
    let best = 0, bestDelta = 1 << 30;
    for (let i = 0; i < 256; i++) {
        const d = Math.abs(r - pal[i * 3]) + Math.abs(g - pal[i * 3 + 1]) + Math.abs(b - pal[i * 3 + 2]);
        if (d < bestDelta) { bestDelta = d; best = i; }
    }
    return best;
}

/** Pixel value of a colour in a surface format (DDColorMatch through GDI). */
export function nativeOf(bpp, pal, r, g, b) { return bpp === 8 ? nearestIndex(pal, r, g, b) : rgbTo565(r, g, b); }

/** [r, g, b] of a pixel value. */
export function fromNative(bpp, pal, v) {
    if (bpp === 8) { const i = (v & 0xff) * 3; return [pal[i], pal[i + 1], pal[i + 2]]; }
    return rgbFrom565(v);
}

let lut565 = null;
function rgba565() {
    if (lut565 === null) {
        lut565 = new Uint32Array(65536);
        for (let v = 0; v < 65536; v++) {
            const [r, g, b] = rgbFrom565(v);
            lut565[v] = 0xff000000 | (b << 16) | (g << 8) | r;   // little-endian RGBA bytes
        }
    }
    return lut565;
}

/**
 * Converts a surface region to RGBA bytes (a Uint32Array over ImageData's buffer, little-endian:
 * 0xAABBGGRR). out has outWidth pixels per row; the region lands at (ox, oy).
 */
export function toRGBA(s, pal, out, outWidth, ox = 0, oy = 0) {
    if (s.bpp === 8) {
        const lut = new Uint32Array(256);
        for (let i = 0; i < 256; i++) lut[i] = 0xff000000 | (pal[i * 3 + 2] << 16) | (pal[i * 3 + 1] << 8) | pal[i * 3];
        for (let y = 0; y < s.height; y++) {
            let si = y * s.width, di = (oy + y) * outWidth + ox;
            for (let x = 0; x < s.width; x++) out[di++] = lut[s.pixels[si++]];
        }
    } else {
        const lut = rgba565();
        for (let y = 0; y < s.height; y++) {
            let si = y * s.width, di = (oy + y) * outWidth + ox;
            for (let x = 0; x < s.width; x++) out[di++] = lut[s.pixels[si++]];
        }
    }
}
