// CPixmap for Speedy Blupi 1 / Speedy Eggbert 1, after the SDL3 port's replacement of
// src/pixmap.cpp (port/games/sb1/game/pixmap.cpp and port/common/pixmap/pixmap_port.h).
//
// The historical method bodies are kept: clipping arithmetic, icon tables, colour-key juggling and
// the software mouse cursor. DirectDraw is the software renderer of src/render/surface.js: what
// DirectDraw decided (blit validity, the colour key in force) is decided here from the registry
// of surfaces, as in the port. The screen is 640x480 in 8 bpp with a palette or RGB565.

import { pt, rc, RGB, GetRValue, GetGValue, GetBValue, IntersectRect, UnionRect, sprintf } from '../../core/c.js';
import { Surface, blit, blitValid, stretchBlit, nativeOf, fromNative, rgbTo565 } from '../../render/surface.js';
import { trackCursorOps } from '../../render/wide.js';
import { decodeBmp } from '../../render/bmp.js';
import { Fnv64, FNV_PORT } from '../../core/fnv.js';
import { G } from './globals.js';
import { OutputDebug } from './misc.js';
// @imports-begin
import {
    CHBACK, CHDECOR, CHPIXMAP_CURSOR, DIMBLUPIX, DIMBLUPIY, LXIMAGE, LYIMAGE, MAXIMAGE,
    MOUSETYPEGRA, SPRITE_ARROW, SPRITE_DISABLE, SPRITE_EMPTY, SPRITE_POINTER, SPRITE_WAIT,
} from './generated/constants.js';
import {
    table_icon_blupi, table_icon_element, table_icon_explo, table_icon_object,
} from './generated/tables.js';
// @imports-end

const DD_OK = 0;
const DDERR_GENERIC = 0x80004005 | 0;

// Port: reads of the icon tables go through IconValue. The original reads a little outside them
// (rank -1, and the last explosion icon, whose entry lacks its sixth value); the values around
// each table are those of the 1998 binary (BLUPI.EXE .data), as the SDL3 port models them.
const ICON_TABLES = [
    // SB2 atlas bounds and neighbouring values (Eggbert2.exe .data; port/games/sb2/game/pixmap.cpp).
    { table: table_icon_blupi, size: 2017, before: [17742, 18770, 67, 0, 0, 0], after: [0, 0, 0, 441, 504, 687] },
    { table: table_icon_object, size: 2647, before: [32, 49, 27, 0, 0, 0], after: [0, 289, 308, 153, 9, 20] },
    { table: table_icon_element, size: 1735, before: [559, 18, 0, 28, 64, 0], after: [0, 100, 157, 0, 48, 51] },
    { table: table_icon_explo, size: 601, before: [153, 7, 14, 44, 41, 0], after: [0, 0, 0, 30, 0, 30] },
];

export function IconValue(table, index) {
    for (const t of ICON_TABLES) {
        if (t.table !== table) continue;
        if (index >= 0 && index < t.size) return t.table[index];
        if (index < 0 && index >= -6) {
            // The only edition difference: Blupi 2's preceding string starts four bytes earlier.
            if (table === table_icon_blupi && G.edition === 'blupi') return [24402, 17735, 17742, 18770, 67, 0][index + 6];
            return t.before[index + 6];
        }
        if (index >= t.size && index < t.size + 6) return t.after[index - t.size];
        G.log('icon table read beyond the modelled neighbourhood');
        return 0;
    }
    return 0;
}

function iconTableOf(channel) {
    if (channel === 1) return table_icon_object;
    if (channel === 10) return table_icon_element;
    if (channel === 2 || channel === 11 || channel === 12 || channel === 13) return table_icon_blupi;
    if (channel === 9) return table_icon_explo;
    return null;
}

/** A DirectDraw surface of the registry: size, format, source colour key, pixels. */
class DDSurface {
    constructor(width, height, bpp) {
        this.width = width;
        this.height = height;
        this.bpp = bpp;
        this.key = null;               // {low, high}: DDCKEY_SRCBLT in force
        this.surface = new Surface(width, height, bpp);
    }
}

const ZERO_PALETTE = new Uint8Array(768);

/** DDLoadPalette: the colour table of an 8 bpp .blp file, entries 0 and 255 black and white. */
function loadPalette(bytes) {
    if (!bytes) return null;
    const bmp = decodeBmp(bytes);
    if (!bmp || bmp.bpp !== 8) return null;
    const pal = new Uint8Array(bmp.palette);
    // CreatePalette(DDPCAPS_8BIT) without DDPCAPS_ALLOW256 keeps entries 0 and 255.
    pal[0] = 0; pal[1] = 0; pal[2] = 0;
    pal[765] = 255; pal[766] = 255; pal[767] = 255;
    return pal;
}

/** The image converted to the display format the way GDI did. */
function convertBitmap(bmp, bpp, pal) {
    const image = new Surface(bmp.width, bmp.height, bpp);
    const n = bmp.width * bmp.height;
    if (bmp.bpp === 8) {
        const lut = new Uint32Array(256);
        for (let i = 0; i < 256; i++) lut[i] = nativeOf(bpp, pal, bmp.palette[i * 3], bmp.palette[i * 3 + 1], bmp.palette[i * 3 + 2]);
        for (let i = 0; i < n; i++) image.pixels[i] = lut[bmp.indices[i]];
    } else {
        const cache = new Map();
        for (let i = 0; i < n; i++) {
            const r = bmp.rgb[i * 3], g = bmp.rgb[i * 3 + 1], b = bmp.rgb[i * 3 + 2];
            if (bpp === 16) { image.pixels[i] = rgbTo565(r, g, b); continue; }
            const k = (r << 16) | (g << 8) | b;
            let v = cache.get(k);
            if (v === undefined) { v = nativeOf(bpp, pal, r, g, b); cache.set(k, v); }
            image.pixels[i] = v;
        }
    }
    return image;
}

export class CPixmap {
    constructor() {
        this.m_bFullScreen = 0;
        this.m_bTrueColorBack = 0;
        this.m_bTrueColorDecor = 0;
        this.m_bBenchmarkSuccess = 0;
        this.m_mouseType = MOUSETYPEGRA;
        this.m_bDebug = 1;
        this.m_bPalette = 1;
        this.m_dim = { x: 0, y: 0 };
        this.m_clipRect = { left: 0, top: 0, right: 0, bottom: 0 };
        this.m_mouseSprite = SPRITE_WAIT;
        this.m_mouseHotSpot = { x: 0, y: 0 };
        this.MouseHotSpot();
        this.m_mousePos = { x: (LXIMAGE / 2) | 0, y: (LYIMAGE / 2) | 0 };
        this.m_mouseBackPos = pt(this.m_mousePos);
        this.m_bMouseBack = 0;
        this.m_bMouseShow = 1;
        this.m_bBackDisplayed = 0;

        this.m_lpDDSPrimary = null;
        this.m_lpDDSBack = null;
        this.m_originX = 0;            // port: the wide view's screen layer offset (render/wide.js)
        this.m_record = null;          // port: blits to the back buffer being recorded (the UI layer)
        this.m_wide = null;            // port: the wide view's surface
        this.m_wideSaved = null;
        this.m_backWrites = 0;         // port: drawing into the back buffer (wideCurrent)
        this.m_cursorOp = false;
        this.m_wideWrites = -1;
        this.m_wideHudX = 0;
        this.m_wideWorld = false;
        this.m_lpDDSMouse = null;
        this.m_lpDDPal = null;            // Uint8Array(768) or null
        this.m_lpDDSurface = new Array(MAXIMAGE).fill(null);
        this.m_pal = new Uint8Array(768);
        this.m_sysPal = new Uint8Array(768);
        this.m_colorSurface = new Uint32Array(2 * MAXIMAGE);
        this.m_filename = new Array(MAXIMAGE).fill('');
        this.m_totalDim = Array.from({ length: MAXIMAGE }, () => ({ x: 0, y: 0 }));
        this.m_iconDim = Array.from({ length: MAXIMAGE }, () => ({ x: 0, y: 0 }));

        // The rendering device's state: the screen palette last submitted (presentation and the
        // screen hash), and whether the screen changed since it was last presented.
        this.devicePalette = new Uint8Array(768);
        this.dirty = false;
        this.cursorHidden = false;      // port: touch screens show no cursor
        this.trueColorParameter = true; // false for the June 1998 demo (no true-colour parameter)
    }

    SetDebug(bDebug) { this.m_bDebug = bDebug; }

    // Crée l'objet DirectDraw principal. The screen is the port's 640x480 logical frame, in the
    // original exclusive-mode format: 16 bpp when bTrueColor, else 8 bpp with palette.
    /** SB2: two colour settings, the backgrounds' and the decor's; the screen is 16 bpp when either is. */
    Create(hwnd, dim, bFullScreen, bTrueColor, bTrueColorDecor, mouseType) {
        this.m_bFullScreen = bFullScreen;
        this.m_bTrueColorBack = bTrueColor;
        this.m_bTrueColorDecor = bTrueColorDecor;
        this.m_mouseType = mouseType;
        this.m_dim = pt(dim);

        this.m_clipRect = { left: 0, top: 0, right: dim.x, bottom: dim.y };

        const depth = bTrueColor || bTrueColorDecor ? 16 : 8;
        this.m_lpDDSPrimary = new DDSurface(dim.x, dim.y, depth);
        this.m_lpDDSBack = new DDSurface(dim.x, dim.y, depth);
        this.m_lpDDSMouse = new DDSurface(64, 64, depth);
        return 1;
    }

    Flush(channel) {
        if (channel === undefined) return 1;   // Flush(): libère les bitmaps
        if (channel < 0 || channel >= MAXIMAGE) return;
        if (this.m_lpDDSurface[channel] === null) return;
        this.m_lpDDSurface[channel] = null;
    }

    GetTrueColorBack() { return this.m_bTrueColorBack; }
    GetTrueColorDecor() { return this.m_bTrueColorDecor; }
    SetTrueColorBack(b) { this.m_bTrueColorBack = b; }
    SetTrueColorDecor(b) { this.m_bTrueColorDecor = b; }
    GetBenchmarkSuccess() { return this.m_bBenchmarkSuccess; }
    SetBenchmarkSuccess(b) { this.m_bBenchmarkSuccess = b; }

    /** ~CPixmap's release (split out in SB2): every surface. */
    ReleaseAll() {
        this.m_lpDDSPrimary = null;
        this.m_lpDDSBack = null;
        this.m_lpDDSMouse = null;
        this.m_lpDDPal = null;
        for (let i = 0; i < MAXIMAGE; i++) this.m_lpDDSurface[i] = null;
    }

    /** SB2: an image from image16\ (high colour wanted for its kind) or image08\. */
    BackgroundCache(channel, pFilename, totalDim, iconDim, bUsePalette) {
        const decor = pFilename.indexOf('blupi') !== 0 && pFilename.indexOf('element') !== 0 &&
            pFilename.indexOf('explo') !== 0 && pFilename.indexOf('object') !== 0;
        if (!bUsePalette && ((decor && this.m_bTrueColorBack) || (!decor && this.m_bTrueColorDecor))) {
            if (this.Cache(channel, 'image16\\' + pFilename, totalDim, iconDim, 0)) return 1;
        }
        return this.Cache(channel, 'image08\\' + pFilename, totalDim, iconDim, bUsePalette);
    }

    /** SB2: creates the screen and loads every image (cache: at start, else after a colour change). */
    CacheAll(cache, hwnd, bFullScreen, bTrueColor, bTrueColorDecor, mouseType, pFilename, region) {
        if (!cache) {
            this.ReleaseAll();
            bFullScreen = this.m_bFullScreen;
            bTrueColor = this.m_bTrueColorBack;
            bTrueColorDecor = this.m_bTrueColorDecor;
            mouseType = this.m_mouseType;
        }
        const dim = { x: LXIMAGE, y: LYIMAGE };
        if (!this.Create(hwnd, dim, bFullScreen, bTrueColor, bTrueColorDecor, mouseType)) return 0;
        OutputDebug('Image: init\n');
        if (!this.BackgroundCache(0, 'init.blp', { x: LXIMAGE, y: LYIMAGE }, { x: 0, y: 0 }, 1)) return 0;
        OutputDebug('SavePalette\n');
        this.SavePalette();
        OutputDebug('InitSysPalette\n');
        this.InitSysPalette();
        this.SetDebug(0);
        if (cache) {
            this.DrawImage(-1, 0, { left: 0, top: 0, right: LXIMAGE, bottom: LYIMAGE }, 1);
            this.Display();
        } else if (!this.BackgroundCache(0, pFilename, { x: LXIMAGE, y: LYIMAGE }, { x: 0, y: 0 }, 0)) {
            return 0;
        }
        const RGB_BLUE = 0x00ff0000;
        const load = (channel, name, tw, th, iw, ih, transparent = true) => {
            if (!this.BackgroundCache(channel, name, { x: tw, y: th }, { x: iw, y: ih }, 0)) return false;
            if (transparent) this.SetTransparent(channel, RGB_BLUE);
            return true;
        };
        if (!load(1, 'object.blp', 0x400, 0x500, 0x40, 0x40)) return 0;
        if (!load(2, 'blupi000.blp', 0x3c0, 0x4b0, 0x3c, 0x3c)) return 0;
        if (!load(11, 'blupi001.blp', 0x3c0, 0x4b0, 0x3c, 0x3c)) return 0;
        if (!load(12, 'blupi002.blp', 0x3c0, 0x4b0, 0x3c, 0x3c)) return 0;
        if (!load(13, 'blupi003.blp', 0x3c0, 0x4b0, 0x3c, 0x3c)) return 0;
        if (!load(14, 'temp.blp', 0x40, 0x40, 0x40, 0x40)) return 0;
        if (!load(8, 'map.blp', 0xd0, 0xa0, 0xd0, 0xa0)) return 0;
        if (!load(10, 'element.blp', 0x3c0, 0x4b0, 0x3c, 0x3c)) return 0;
        if (!load(9, 'explo.blp', 0x800, 0x280, 0x80, 0x80)) return 0;
        if (!load(3, sprintf('decor%.3d.blp', region), LXIMAGE, LYIMAGE, 0, 0, false)) return 0;
        if (!load(4, 'button00.blp', 0xf0, 0x410, 0x28, 0x28)) return 0;
        if (!load(5, 'jauge.blp', 0x7c, 0x58, 0x7c, 0x16)) return 0;
        if (!load(6, 'text.blp', 0x100, 0x180, 0x10, 0x10)) return 0;
        if (!load(7, 'little.blp', 0x100, 0x60, 0x10, 0x0c)) return 0;
        this.Benchmark();
        return 1;
    }

    /** SB2's benchmark: times ten decor draws and writes data\bench.blp (the time is not used). */
    Benchmark() {
        const t1 = Math.floor(performance.now());
        for (let j = 0; j < 10; j++) {
            this.DrawPart(-1, CHDECOR, { x: 0, y: 0 }, { left: 29, right: 29 + LXIMAGE, top: 29, bottom: 29 + LYIMAGE }, 1);
            const dest = { x: 13, y: 13 };
            for (let i = 0; i < 120; i++) this.QuickIcon(1, 1, dest);
        }
        let t2 = Math.floor(performance.now());
        if (t1 > t2) t2 += 1000;
        const time = t2 - t1;
        const file = G.vfs ? G.vfs.fopen('data\\bench.blp', 'wb') : null;
        if (file === null) return time;
        const text = sprintf('Benchmark = %d\r\n', time);
        const bytes = new Uint8Array(text.length);
        for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        file.fwrite(bytes, bytes.length, 1);
        file.fclose();
        return time;
    }

    Restore() { this.RestoreAll(); return 1; }

    paletteOf(pal) { return pal || ZERO_PALETTE; }

    submitPalette(pal) {
        this.devicePalette.set(this.paletteOf(pal));
    }

    // Initialise la palette système. Port: in 8 bpp the screen palette is the system palette, in
    // 16 bpp there is none (as on a true-colour desktop).
    InitSysPalette() {
        if (!this.m_bFullScreen) this.m_bPalette = this.m_bTrueColorBack ? 0 : 1;
        this.m_sysPal.set(this.paletteOf(this.m_lpDDPal));
        return 1;
    }

    IsPalette() { return this.m_bPalette; }

    Fill(rect, color) {}   // à faire si nécessaire ...

    RestoreAll() { return DD_OK; }   // software surfaces are never lost

    /** IDirectDrawSurface::BltFast: invalid rectangles draw nothing and fail. */
    bltFast(dst, x, y, src, r, bColorKey) {
        if (dst === null || src === null || dst === undefined || src === undefined) return DDERR_GENERIC;
        if (dst === this.m_lpDDSBack) {   // port: wide view (render/wide.js)
            x += this.m_originX;
            if (!this.m_cursorOp) this.m_backWrites++;
        }
        if (!blitValid(dst.width, dst.height, dst.bpp, x, y, src.width, src.height, src.bpp, r)) return DDERR_GENERIC;
        blit(dst.surface, x, y, src.surface, r, bColorKey ? src.key : null);
        if (this.m_record && dst === this.m_lpDDSBack) this.m_record.push({ x, y, src, r: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, key: bColorKey ? src.key : null });
        return DD_OK;
    }

    // Effectue un appel BltFast. Les modes sont 0=transparent, 1=opaque.
    BltFast(chDst, channel, dst, rcRect, mode) {
        dst = pt(dst);
        rcRect = rc(rcRect);
        const clip = this.m_clipRect;
        let limit;

        // Effectue un peu de clipping.
        if (dst.x < clip.left) {
            rcRect.left = (rcRect.left + (clip.left - dst.x)) | 0;
            dst.x = clip.left;
        }
        limit = ((clip.right - dst.x) + rcRect.left) | 0;
        if (rcRect.right > limit) rcRect.right = limit;
        if (dst.y < clip.top) {
            rcRect.top = (rcRect.top + (clip.top - dst.y)) | 0;
            dst.y = clip.top;
        }
        limit = ((clip.bottom - dst.y) + rcRect.top) | 0;
        if (rcRect.bottom > limit) rcRect.bottom = limit;

        if (rcRect.left >= rcRect.right || rcRect.top >= rcRect.bottom) return DD_OK;

        if (chDst < 0) return this.bltFast(this.m_lpDDSBack, dst.x, dst.y, this.m_lpDDSurface[channel], rcRect, mode === 0);
        return this.bltFast(this.m_lpDDSurface[chDst], dst.x, dst.y, this.m_lpDDSurface[channel], rcRect, mode === 0);
    }

    /** BltFast(LPDIRECTDRAWSURFACE lpDD, channel, dst, rcRect, mode). */
    BltFastSurface(lpDD, channel, dst, rcRect, mode) {
        return this.bltFast(lpDD, dst.x, dst.y, this.m_lpDDSurface[channel], rcRect, mode === 0);
    }

    DrawMap(channel, src, dest) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        const s = this.m_lpDDSurface[channel];
        if (s === null) return 0;
        const back = this.m_lpDDSBack;
        // blt_stretch(m_lpDDSurface[channel], dest, m_lpDDSBack, src)
        if (!s || !back) return 0;
        this.m_backWrites++;
        return stretchBlit(s.surface, dest, back.surface, src) ? 1 : 0;
    }

    // Sauve toute la palette de couleurs.
    SavePalette() {
        if (this.m_lpDDPal === null) return 0;
        this.m_pal.set(this.m_lpDDPal);
        return 1;
    }

    // Restitue toute la palette de couleurs.
    RestorePalette() {
        if (this.m_lpDDPal === null) return 0;
        this.m_lpDDPal.set(this.m_pal);
        this.submitPalette(this.m_lpDDPal);
        this.dirty = true;
        return 1;
    }

    // Cherche une couleur dans la palette principale.
    SearchColor(red, green, blue) {
        let j = -1;
        const search = (pal) => {
            for (let i = 0; i < 256; i++) {
                if (red === pal[i * 3] && green === pal[i * 3 + 1] && blue === pal[i * 3 + 2]) return i;
            }
            let min = 10000;
            let best = -1;
            for (let i = 0; i < 256; i++) {
                const delta = Math.abs(red - pal[i * 3]) + Math.abs(green - pal[i * 3 + 1]) + Math.abs(blue - pal[i * 3 + 2]);
                if (delta < min) { min = delta; best = i; }
            }
            return best;
        };
        if (this.m_bFullScreen) {
            j = search(this.m_pal);
        } else if (this.m_bPalette) {
            j = search(this.m_sysPal);
        } else {
            j = (blue >> 3) & 0x001f;
            j |= ((green >> 2) << 5) & 0x07e0;
            j |= ((red >> 3) << 11) & 0xf800;   // mode 5-6-5
        }
        return j;
    }

    /** DDColorMatch + SetColorKey(DDCKEY_SRCBLT). */
    setColorKey(pdds, pal, rgb1, rgb2) {
        if (pdds === null) return;
        const p = this.paletteOf(pal);
        pdds.key = {
            low: nativeOf(pdds.bpp, p, GetRValue(rgb1), GetGValue(rgb1), GetBValue(rgb1)),
            high: nativeOf(pdds.bpp, p, GetRValue(rgb2), GetGValue(rgb2), GetBValue(rgb2)),
        };
    }

    readFile(filename) { return G.vfs ? G.vfs.read(filename) : null; }

    // Cache une image contenant des icônes. iconDim may be omitted (Cache of a whole image).
    Cache(channel, pFilename, totalDim, iconDim, bUsePalette) {
        if (bUsePalette === undefined) { bUsePalette = iconDim; iconDim = { x: 0, y: 0 }; }
        if (channel < 0 || channel >= MAXIMAGE) return 0;

        if (this.m_lpDDSurface[channel] !== null) this.Flush(channel);

        const bytes = this.readFile(pFilename);

        // Create and set the palette.
        if (bUsePalette) {
            if (this.m_bDebug) OutputDebug('Use palette\n');
            const pal = loadPalette(bytes);
            if (pal) {
                if (this.m_bDebug) OutputDebug('Set palette\n');
                this.m_lpDDPal = pal;
                this.submitPalette(this.m_lpDDPal);
                this.dirty = true;
            }
        }

        // Create the offscreen surface, by loading our bitmap.
        const bmp = bytes ? decodeBmp(bytes) : null;
        if (!bmp) {
            OutputDebug('Fatal error: DDLoadBitmap\n');
            G.info(`cannot load image ${pFilename}`);
            return 0;
        }
        const pdds = new DDSurface(bmp.width, bmp.height, this.m_lpDDSBack.bpp);
        pdds.surface = convertBitmap(bmp, this.m_lpDDSBack.bpp, this.paletteOf(this.m_lpDDPal));
        this.m_lpDDSurface[channel] = pdds;

        // Set the color key to white
        if (this.m_bDebug) OutputDebug('DDSetColorKey\n');
        this.setColorKey(pdds, this.m_lpDDPal, RGB(255, 255, 255), RGB(255, 255, 255));

        this.m_filename[channel] = pFilename;
        this.m_totalDim[channel] = pt(totalDim);
        this.m_iconDim[channel] = pt(iconDim);
        return 1;
    }

    // Définition de la couleur transparente.
    SetTransparent(channel, color) {
        if (channel < 0 || channel >= MAXIMAGE) return;
        if (this.m_lpDDSurface[channel] === null) return;
        this.setColorKey(this.m_lpDDSurface[channel], this.m_lpDDPal, color, color);
        this.m_colorSurface[2 * channel + 0] = color;
        this.m_colorSurface[2 * channel + 1] = color;
    }

    SetTransparent2(channel, color1, color2) {
        if (channel < 0 || channel >= MAXIMAGE) return;
        if (this.m_lpDDSurface[channel] === null) return;
        this.setColorKey(this.m_lpDDSurface[channel], this.m_lpDDPal, color1, color2);
        this.m_colorSurface[2 * channel + 0] = color1;
        this.m_colorSurface[2 * channel + 1] = color2;
    }

    SetClipping(clip) { this.m_clipRect = rc(clip); }
    GetClipping() { return rc(this.m_clipRect); }

    /** The source rectangle and position of an icon of the tabled channels; null when rank is out. */
    tabledIcon(table, rank, pos) {
        if (rank >= IconValue(table, 0)) return null;
        const left = IconValue(table, rank * 6 + 1);
        const top = IconValue(table, rank * 6 + 2);
        const rect = { left, top, right: left + IconValue(table, rank * 6 + 5), bottom: top + IconValue(table, rank * 6 + 6) };
        pos.x += IconValue(table, rank * 6 + 3);
        pos.y += IconValue(table, rank * 6 + 4);
        return rect;
    }

    QuickIcon(channel, rank, pos) {
        pos = pt(pos);
        let rect;
        const table = iconTableOf(channel);
        if (table !== null) {
            rect = this.tabledIcon(table, rank, pos);
            if (rect === null) return;
        } else {
            const nbx = (this.m_totalDim[channel].x / this.m_iconDim[channel].x) | 0;
            const nby = (this.m_totalDim[channel].y / this.m_iconDim[channel].y) | 0;
            if (rank < 0 || rank >= nbx * nby) return;
            rect = {
                left: (rank % nbx) * this.m_iconDim[channel].x,
                top: ((rank / nbx) | 0) * this.m_iconDim[channel].y,
                right: 0, bottom: 0,
            };
            rect.right = rect.left + this.m_iconDim[channel].x;
            rect.bottom = rect.top + this.m_iconDim[channel].y;
        }

        const clip = this.m_clipRect;
        let limit;
        if (pos.x < clip.left) {
            rect.left += clip.left - pos.x;
            pos.x = clip.left;
        }
        limit = (clip.right - pos.x) + rect.left;
        if (rect.right > limit) rect.right = limit;
        if (pos.y < clip.top) {
            rect.top += clip.top - pos.y;
            pos.y = clip.top;
        }
        limit = (clip.bottom - pos.y) + rect.top;
        if (rect.bottom > limit) rect.bottom = limit;

        if (rect.left >= rect.right || rect.top >= rect.bottom) return;

        this.bltFast(this.m_lpDDSBack, pos.x, pos.y, this.m_lpDDSurface[channel], rect, true);
    }

    // Teste si un point fait partie d'une icône. Port: GDI GetPixel on the surface returned the
    // stored pixel expanded to a COLORREF; the comparison against the key colours is historical.
    IsIconPixel(channel, rank, pos) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        const pdds = this.m_lpDDSurface[channel];
        if (pdds === null) return 0;
        if (this.m_iconDim[channel].x === 0 || this.m_iconDim[channel].y === 0) return 0;

        const nbx = (this.m_totalDim[channel].x / this.m_iconDim[channel].x) | 0;
        const nby = (this.m_totalDim[channel].y / this.m_iconDim[channel].y) | 0;
        if (rank < 0 || rank >= nbx * nby) return 0;

        const x = pos.x + (rank % nbx) * this.m_iconDim[channel].x;
        const y = pos.y + ((rank / nbx) | 0) * this.m_iconDim[channel].y;

        const s = pdds.surface;
        if (x < 0 || y < 0 || x >= s.width || y >= s.height) return 0;
        const [r, g, b] = fromNative(s.bpp, this.paletteOf(this.m_lpDDPal), s.pixels[y * s.width + x]);
        const rgb = RGB(r, g, b);
        if (rgb === this.m_colorSurface[2 * channel + 0] || rgb === this.m_colorSurface[2 * channel + 1]) return 0;
        return 1;
    }

    /** The source rectangle of a grid icon, or null. */
    gridIcon(channel, rank) {
        if (channel < 0 || channel >= MAXIMAGE) return null;
        if (this.m_lpDDSurface[channel] === null) return null;
        if (this.m_iconDim[channel].x === 0 || this.m_iconDim[channel].y === 0) return null;
        const nbx = (this.m_totalDim[channel].x / this.m_iconDim[channel].x) | 0;
        const nby = (this.m_totalDim[channel].y / this.m_iconDim[channel].y) | 0;
        if (rank < 0 || rank >= nbx * nby) return null;
        const left = (rank % nbx) * this.m_iconDim[channel].x;
        const top = ((rank / nbx) | 0) * this.m_iconDim[channel].y;
        return { left, top, right: left + this.m_iconDim[channel].x, bottom: top + this.m_iconDim[channel].y };
    }

    // Dessine une partie d'image rectangulaire. Les modes sont 0=transparent, 1=opaque.
    DrawIcon(chDst, channel, rank, pos, mode = 0, bMask = 0) {
        pos = pt(pos);
        let rect;
        const table = iconTableOf(channel);
        if (table !== null) {
            rect = this.tabledIcon(table, rank, pos);
            if (rect === null) return 0;
        } else {
            rect = this.gridIcon(channel, rank);
            if (rect === null) return 0;
        }

        const oldColor1 = this.m_colorSurface[2 * channel + 0];
        const oldColor2 = this.m_colorSurface[2 * channel + 1];
        if (bMask) this.SetTransparent(channel, 0x000000ff);
        const ddrval = this.BltFast(chDst, channel, pos, rect, mode);
        if (bMask) this.SetTransparent2(channel, oldColor1, oldColor2);
        return ddrval !== DD_OK ? 0 : 1;
    }

    DrawIconDemi(chDst, channel, rank, pos, mode = 0, bMask = 0) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        if (this.m_lpDDSurface[channel] === null) return 0;
        if (this.m_iconDim[channel].x === 0 || this.m_iconDim[channel].y === 0) return 0;

        const nbx = (this.m_totalDim[channel].x / this.m_iconDim[channel].x) | 0;
        const nby = (this.m_totalDim[channel].y / ((this.m_iconDim[channel].y / 2) | 0)) | 0;

        rank = ((rank / 32) | 0) * 32 + (((rank % 32) / 2) | 0) + ((rank % 2) * 16);

        if (rank < 0 || rank >= nbx * nby) return 0;

        const half = (this.m_iconDim[channel].y / 2) | 0;
        const rect = { left: (rank % nbx) * this.m_iconDim[channel].x, top: ((rank / nbx) | 0) * half, right: 0, bottom: 0 };
        rect.right = rect.left + this.m_iconDim[channel].x;
        rect.bottom = rect.top + half;

        const oldColor1 = this.m_colorSurface[2 * channel + 0];
        const oldColor2 = this.m_colorSurface[2 * channel + 1];
        if (bMask) this.SetTransparent(channel, 0x000000ff);   // blanc
        const ddrval = this.BltFast(chDst, channel, pos, rect, mode);
        if (bMask) this.SetTransparent2(channel, oldColor1, oldColor2);
        return ddrval !== DD_OK ? 0 : 1;
    }

    DrawIconPart(chDst, channel, rank, pos, startY, endY, mode = 0, bMask = 0) {
        const rect = this.gridIcon(channel, rank);
        if (rect === null) return 0;
        pos = pt(pos);
        rect.bottom = rect.top + endY;
        pos.y += startY;
        rect.top += startY;

        const oldColor1 = this.m_colorSurface[2 * channel + 0];
        const oldColor2 = this.m_colorSurface[2 * channel + 1];
        if (bMask) this.SetTransparent(channel, 0x000000ff);   // blanc
        const ddrval = this.BltFast(chDst, channel, pos, rect, mode);
        if (bMask) this.SetTransparent2(channel, oldColor1, oldColor2);
        return ddrval !== DD_OK ? 0 : 1;
    }

    // Dessine une partie d'image n'importe où.
    DrawPart(chDst, channel, dest, rect, mode = 0, bMask = 0) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        if (this.m_lpDDSurface[channel] === null) return 0;
        const oldColor1 = this.m_colorSurface[2 * channel + 0];
        const oldColor2 = this.m_colorSurface[2 * channel + 1];
        if (bMask) this.SetTransparent(channel, 0x000000ff);
        const ddrval = this.BltFast(chDst, channel, dest, rect, mode);
        if (bMask) this.SetTransparent2(channel, oldColor1, oldColor2);
        return ddrval !== DD_OK ? 0 : 1;
    }

    DrawImage(chDst, channel, rect, mode = 0) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        if (this.m_lpDDSurface[channel] === null) return 0;

        const dst = { x: rect.left, y: rect.top };
        const ddrval = this.BltFast(chDst, channel, dst, rect, mode);
        if (ddrval !== DD_OK) return 0;

        if (channel === CHBACK) {
            this.MouseBackSave();   // sauve ce qui sera sous la souris
            this.m_bBackDisplayed = 0;
        }
        return 1;
    }

    // Construit une icône en utilisant un masque.
    BuildIconMask(channelMask, rankMask, channel, rankSrc, rankDst) {
        if (channel < 0 || channel >= MAXIMAGE) return 0;
        if (this.m_lpDDSurface[channel] === null) return 0;
        if (this.m_iconDim[channel].x === 0 || this.m_iconDim[channel].y === 0) return 0;

        let nbx = (this.m_totalDim[channel].x / this.m_iconDim[channel].x) | 0;
        let nby = (this.m_totalDim[channel].y / this.m_iconDim[channel].y) | 0;
        if (rankSrc < 0 || rankSrc >= nbx * nby) return 0;
        if (rankDst < 0 || rankDst >= nbx * nby) return 0;

        let rect = {
            left: (rankSrc % nbx) * this.m_iconDim[channel].x,
            top: ((rankSrc / nbx) | 0) * this.m_iconDim[channel].y,
            right: 0, bottom: 0,
        };
        rect.right = rect.left + this.m_iconDim[channel].x;
        rect.bottom = rect.top + this.m_iconDim[channel].y;
        const posDst = { x: (rankDst % nbx) * this.m_iconDim[channel].x, y: ((rankDst / nbx) | 0) * this.m_iconDim[channel].y };
        let ddrval = this.BltFastSurface(this.m_lpDDSurface[channel], channel, posDst, rect, 1);
        if (ddrval !== DD_OK) return 0;

        if (this.m_iconDim[channelMask].x === 0 || this.m_iconDim[channelMask].y === 0) return 0;

        nbx = (this.m_totalDim[channelMask].x / this.m_iconDim[channelMask].x) | 0;
        nby = (this.m_totalDim[channelMask].y / this.m_iconDim[channelMask].y) | 0;
        if (rankMask < 0 || rankMask >= nbx * nby) return 0;

        rect = {
            left: (rankMask % nbx) * this.m_iconDim[channelMask].x,
            top: ((rankMask / nbx) | 0) * this.m_iconDim[channelMask].y,
            right: 0, bottom: 0,
        };
        rect.right = rect.left + this.m_iconDim[channelMask].x;
        rect.bottom = rect.top + this.m_iconDim[channelMask].y;
        ddrval = this.BltFastSurface(this.m_lpDDSurface[channel], channelMask, posDst, rect, 0);
        if (ddrval !== DD_OK) return 0;
        return 1;
    }

    // Affiche le pixmap à l'écran. Port: the "screen" is the primary surface, presented by the
    // host loop.
    Display() {
        this.m_bBackDisplayed = 1;
        const mapRect = { left: 0, top: 0, right: this.m_dim.x, bottom: this.m_dim.y };
        if (this.bltFast(this.m_lpDDSPrimary, 0, 0, this.m_lpDDSBack, mapRect, false) !== DD_OK) return 0;
        this.dirty = true;
        return 1;
    }

    // Positionne la souris et change le lutin.
    SetMousePosSprite(pos, sprite, bDemoPlay) {
        if (this.m_mousePos.x === pos.x && this.m_mousePos.y === pos.y && this.m_mouseSprite === sprite) return;
        this.m_mousePos = pt(pos);
        this.m_mouseSprite = sprite;
        this.MouseHotSpot();
        if (!bDemoPlay) this.MouseUpdate();
    }

    // Positionne la souris.
    SetMousePos(pos, bDemoPlay) {
        if (this.m_mousePos.x === pos.x && this.m_mousePos.y === pos.y) return;
        this.m_mousePos = pt(pos);
        if (!bDemoPlay) this.MouseUpdate();
    }

    // Change le lutin de la souris.
    SetMouseSprite(sprite, bDemoPlay) {
        if (this.m_mouseSprite === sprite) return;
        this.m_mouseSprite = sprite;
        this.MouseHotSpot();
        if (!bDemoPlay) this.MouseUpdate();
    }

    // Montre ou cache la souris.
    MouseShow(bShow) { this.m_bMouseShow = bShow; }

    // Met à jour le dessin de la souris.
    MouseUpdate() {
        if (this.m_lpDDSurface[CHPIXMAP_CURSOR] === null) return;
        if (this.m_mouseType !== MOUSETYPEGRA) return;
        if (this.m_mouseSprite === SPRITE_EMPTY) return;
        if (this.m_mouseSprite === SPRITE_DISABLE) return;
        if (!this.m_bMouseShow) return;

        const oldRect = {
            left: this.m_mouseBackPos.x, top: this.m_mouseBackPos.y,
            right: (this.m_mouseBackPos.x + DIMBLUPIX) | 0, bottom: (this.m_mouseBackPos.y + DIMBLUPIY) | 0,
        };
        const newRect = { left: (this.m_mousePos.x - this.m_mouseHotSpot.x) | 0, top: (this.m_mousePos.y - this.m_mouseHotSpot.y) | 0, right: 0, bottom: 0 };
        newRect.right = (newRect.left + DIMBLUPIX) | 0;
        newRect.bottom = (newRect.top + DIMBLUPIY) | 0;

        this.MouseBackRestore();   // enlève la souris dans m_lpDDSBack
        this.MouseBackDraw();      // dessine la souris dans m_lpDDSBack

        if (this.m_bBackDisplayed) {
            const rcRect = { left: 0, top: 0, right: 0, bottom: 0 };
            if (IntersectRect(rcRect, oldRect, newRect)) {
                UnionRect(rcRect, oldRect, newRect);
                this.MouseQuickDraw(rcRect);
            } else {
                this.MouseQuickDraw(oldRect);
                this.MouseQuickDraw(newRect);
            }
        }
    }

    // Dessine rapidement la souris dans l'écran.
    MouseQuickDraw(rect) {
        rect = rc(rect);
        if (rect.left < 0) rect.left = 0;
        if (rect.right > LXIMAGE) rect.right = LXIMAGE;
        if (rect.top < 0) rect.top = 0;
        if (rect.bottom > LYIMAGE) rect.bottom = LYIMAGE;
        if (this.bltFast(this.m_lpDDSPrimary, rect.left, rect.top, this.m_lpDDSBack, rect, false) !== DD_OK) return 0;
        this.dirty = true;
        return 1;
    }

    // Invalide la copie sous la souris.
    MouseInvalidate() { this.m_bMouseBack = 0; }

    // Enlève la souris dans m_lpDDSBack.
    MouseBackClear() {
        if (this.m_mouseType !== MOUSETYPEGRA) return;
        if (this.m_mouseSprite === SPRITE_DISABLE) return;
        this.MouseBackRestore();
    }

    // Dessine la souris dans m_lpDDSBack.
    MouseBackDraw() {
        if (this.cursorHidden) return;   // port (touch screens)
        if (this.m_lpDDSurface[CHPIXMAP_CURSOR] === null) return;
        if (this.m_mouseType !== MOUSETYPEGRA) return;
        if (this.m_mouseSprite === SPRITE_EMPTY) return;
        if (this.m_mouseSprite === SPRITE_DISABLE) return;
        if (!this.m_bMouseShow) return;

        this.MouseBackSave();   // sauve ce qui sera sous la souris

        const dst = { x: (this.m_mousePos.x - this.m_mouseHotSpot.x) | 0, y: (this.m_mousePos.y - this.m_mouseHotSpot.y) | 0 };
        const rcRect = { left: 0, top: 0, right: 0, bottom: 0 };
        this.MouseRectSprite(rcRect, dst);

        if (dst.x < 0) {
            rcRect.left = (rcRect.left - dst.x) | 0;
            dst.x = 0;
        }
        if (((rcRect.right - rcRect.left + dst.x) | 0) > LXIMAGE) rcRect.right = (rcRect.left - dst.x + LXIMAGE) | 0;
        if (dst.y < 0) {
            rcRect.top = (rcRect.top - dst.y) | 0;
            dst.y = 0;
        }
        if (((rcRect.bottom - rcRect.top + dst.y) | 0) > LYIMAGE) rcRect.bottom = (rcRect.top - dst.y + LYIMAGE) | 0;

        // Dessine le lutin dans m_lpDDSBack.
        this.BltFastSurface(this.m_lpDDSBack, CHPIXMAP_CURSOR, dst, rcRect, 0);
    }

    // Sauve le fond sous la souris. m_lpDDSMouse <- m_lpDDSBack
    MouseBackSave() {
        if (this.m_lpDDSurface[CHPIXMAP_CURSOR] === null) return;
        if (this.m_mouseType !== MOUSETYPEGRA) return;
        if (this.m_mouseSprite === SPRITE_EMPTY) return;
        if (this.m_mouseSprite === SPRITE_DISABLE) return;
        if (!this.m_bMouseShow) return;

        this.m_mouseBackPos.x = (this.m_mousePos.x - this.m_mouseHotSpot.x) | 0;
        this.m_mouseBackPos.y = (this.m_mousePos.y - this.m_mouseHotSpot.y) | 0;
        this.m_bMouseBack = 1;

        const dst = { x: 0, y: 0 };
        const rcRect = {
            left: this.m_mouseBackPos.x, top: this.m_mouseBackPos.y,
            right: (this.m_mouseBackPos.x + DIMBLUPIX) | 0, bottom: (this.m_mouseBackPos.y + DIMBLUPIY) | 0,
        };
        if (rcRect.left < 0) {
            dst.x = (dst.x - rcRect.left) | 0;
            rcRect.left = 0;
        }
        if (rcRect.right > LXIMAGE) rcRect.right = LXIMAGE;
        if (rcRect.top < 0) {
            dst.y = (dst.y - rcRect.top) | 0;
            rcRect.top = 0;
        }
        if (rcRect.bottom > LYIMAGE) rcRect.bottom = LYIMAGE;

        this.bltFast(this.m_lpDDSMouse, dst.x, dst.y, this.m_lpDDSBack, rcRect, false);
    }

    // Restitue le fond sous la souris. m_lpDDSBack <- m_lpDDSMouse
    MouseBackRestore() {
        if (this.m_lpDDSurface[CHPIXMAP_CURSOR] === null) return;
        if (!this.m_bMouseBack) return;

        const dst = { x: this.m_mouseBackPos.x, y: this.m_mouseBackPos.y };
        const rcRect = { left: 0, top: 0, right: DIMBLUPIX, bottom: DIMBLUPIY };

        if (dst.x < 0) {
            rcRect.left = (rcRect.left - dst.x) | 0;
            dst.x = 0;
        }
        if (((dst.x + DIMBLUPIX) | 0) > LXIMAGE) rcRect.right = (rcRect.right - (((dst.x + DIMBLUPIX) | 0) - LXIMAGE)) | 0;
        if (dst.y < 0) {
            rcRect.top = (rcRect.top - dst.y) | 0;
            dst.y = 0;
        }
        if (((dst.y + DIMBLUPIY) | 0) > LYIMAGE) rcRect.bottom = (rcRect.bottom - (((dst.y + DIMBLUPIY) | 0) - LYIMAGE)) | 0;

        this.bltFast(this.m_lpDDSBack, dst.x, dst.y, this.m_lpDDSMouse, rcRect, false);
    }

    // Returns the source rectangle and on-screen origin for the mouse sprite.
    MouseRectSprite(rcRect, pos) {
        let rank = 37;
        if (this.m_mouseSprite === SPRITE_ARROW) rank = 37;
        if (this.m_mouseSprite === SPRITE_POINTER) rank = 38;
        if (this.m_mouseSprite === SPRITE_WAIT) rank = 39;

        rcRect.left = IconValue(table_icon_element, rank * 6 + 1);
        rcRect.right = rcRect.left + IconValue(table_icon_element, rank * 6 + 5);
        rcRect.top = IconValue(table_icon_element, rank * 6 + 2);
        rcRect.bottom = rcRect.top + IconValue(table_icon_element, rank * 6 + 6);
        pos.x = (pos.x + IconValue(table_icon_element, rank * 6 + 3)) | 0;
        pos.y = (pos.y + IconValue(table_icon_element, rank * 6 + 4)) | 0;
    }

    MouseHotSpot() {
        // SB2: the historical eight ints and the sixteen read past them (Eggbert2.exe .data +0x555a8).
        const table_mouse_hotspot = [25, 0, 30, 30, 20, 15, 30, 30,
            1954047348, 1886151214, 0, 1735745898, 1818373733, 112, 1953789282, 808480367,
            1886151214, 0, 1819310181, 1818373743, 112, 1835363429, 779382373, 7367778];

        if (this.m_mouseSprite >= SPRITE_ARROW && this.m_mouseSprite <= SPRITE_WAIT) {
            const rank = this.m_mouseSprite;
            // Port: the table has 4 entries, but the original indexes it up to SPRITE_WAIT (11);
            // in BLUPI.EXE text follows it, so ranks 4..11 read hotspots around 1.7e9 and the
            // sprite is clipped away (never drawn).
            if (rank * 2 + 1 < table_mouse_hotspot.length) {
                this.m_mouseHotSpot.x = table_mouse_hotspot[rank * 2 + 0];
                this.m_mouseHotSpot.y = table_mouse_hotspot[rank * 2 + 1];
            } else {
                this.m_mouseHotSpot.x = 1701867625;
                this.m_mouseHotSpot.y = 1769414770;
            }
        } else {
            this.m_mouseHotSpot.x = 0;
            this.m_mouseHotSpot.y = 0;
        }
    }

    // --- port presentation helpers ------------------------------------------------------------

    /** The presented screen: {surface, palette}. */
    screen() { return this.m_lpDDSPrimary ? { surface: this.m_lpDDSPrimary.surface, palette: this.devicePalette } : null; }

    /** The back buffer: {surface, palette}. */
    back() { return this.m_lpDDSBack ? { surface: this.m_lpDDSBack.surface, palette: this.devicePalette } : null; }

    /** PortPixmapPresentBack: the back buffer to the screen (display-rate presentation). */
    PresentBack() {
        if (!this.m_lpDDSPrimary || !this.m_lpDDSBack) return;
        this.bltFast(this.m_lpDDSPrimary, 0, 0, this.m_lpDDSBack, { left: 0, top: 0, right: this.m_lpDDSBack.width, bottom: this.m_lpDDSBack.height }, false);
        this.dirty = true;
    }

    /** PortPixmapScreenHash: FNV-1a 64 of the screen's B, G, R bytes, pixel by pixel. */
    ScreenHash() {
        const s = this.m_lpDDSPrimary ? this.m_lpDDSPrimary.surface : null;
        if (!s) return '0000000000000000';
        const h = new Fnv64(FNV_PORT);
        const n = s.width * s.height;
        const bytes = new Uint8Array(n * 3);
        if (s.bpp === 8) {
            const pal = this.devicePalette;
            for (let i = 0, o = 0; i < n; i++, o += 3) {
                const p = s.pixels[i] * 3;
                bytes[o] = pal[p + 2]; bytes[o + 1] = pal[p + 1]; bytes[o + 2] = pal[p];
            }
        } else {
            for (let i = 0, o = 0; i < n; i++, o += 3) {
                const v = s.pixels[i];
                const r = (v >> 11) & 0x1f, g = (v >> 5) & 0x3f, b = v & 0x1f;
                bytes[o] = (b << 3) | (b >> 2); bytes[o + 1] = (g << 2) | (g >> 4); bytes[o + 2] = (r << 3) | (r >> 2);
            }
        }
        h.bytes(bytes);
        return h.hex();
    }
}

trackCursorOps(CPixmap.prototype);   // port: wide view (render/wide.js)
