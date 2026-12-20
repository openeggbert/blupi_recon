// Widescreen view, shared by both games: the SDL3 port's ROADMAP.md stage 8 (port/games/sb1/game/
// scene.h PlaceView/DrawView, port/common/pixmap/pixmap_present.h PortPixmapWide*,
// port/games/sb1/game/main.cpp PortPresentWide).
//
// A wider view keeps the simulation's 640x480 frame and shows more of the world around it, centred
// on it and clamped to the world; a world narrower than the view is centred, the rest left black.
// The HUD and the game's own UI stay in the centred frame (the editor puts them at the view's left
// edge). Menus show the 640x480 frame centred. Nothing here changes game state: the world of the
// wide view is drawn by the game's own Build in its view mode (no state changes, wider loops), into
// a surface that stands in for the back buffer while it is drawn.

import { blit, blitValid } from './surface.js';

export const LXIMAGE = 640, LYIMAGE = 480;
export const MAX_VIEW_WIDTH = 1120;   // port/common/platform/host.h kMaxViewWidth (21:9 at 480)

export const floorDiv = (a, b) => Math.floor(a / b);

/** FrameOffset: the screen layer's x in a view of that width (centred, or the editor's left edge). */
export function frameOffset(width, uiLeft) {
    return uiLeft ? 0 : ((width - LXIMAGE) / 2) | 0;
}

/**
 * PlaceView: the view camera for a view of that width around the shaken view position, and where
 * the frame and the world lie in it. worldWidth: the world's width in pixels.
 */
export function placeView(view, width, worldWidth) {
    const camera = { x: 0, y: view.y };
    if (worldWidth >= width) {
        camera.x = view.x - frameOffset(width, false);
        if (camera.x > worldWidth - width) camera.x = worldWidth - width;
        if (camera.x < 0) camera.x = 0;
    } else {
        camera.x = ((worldWidth - width) / 2) | 0;
    }
    return {
        camera,
        frameX: view.x - camera.x,
        left: camera.x < 0 ? -camera.x : 0,
        right: worldWidth - camera.x < width ? worldWidth - camera.x : width,
    };
}

/**
 * ParallaxParts: Build's two parallax columns, as many as the view needs, for the image position
 * at the view's left/top corner. Returns [{dest, src}].
 */
export function parallaxParts(pos, width, DIMDECORX, DIMDECORY) {
    const parts = [];
    const rect = { left: 0, top: 0, right: 0, bottom: 0 };
    const x = ((pos.x % DIMDECORX) + DIMDECORX) % DIMDECORX;
    const y = ((pos.y % DIMDECORY) + DIMDECORY) % DIMDECORY;
    const tiny = { x: 0, y: 0 };
    rect.left = x;
    for (let i = 0; (i < 2 || tiny.x < width) && parts.length + 2 <= 16; i++) {
        tiny.y = 0;
        rect.top = y;
        rect.right = DIMDECORX;
        rect.bottom = DIMDECORY;
        for (let j = 0; j < 2; j++) {
            parts.push({ dest: { x: tiny.x, y: tiny.y }, src: { ...rect } });
            rect.bottom -= rect.top;
            tiny.y += rect.bottom;
            rect.top = 0;
            rect.bottom = DIMDECORY;
        }
        tiny.x += DIMDECORX - rect.left;
        rect.left = 0;
    }
    return parts;
}

/**
 * The view parameters Build draws with in its view mode: the view camera (shaken), its width, the
 * frame's place (frameX), the screen layer's x (hudX), the columns that show the world, and the
 * parallax image position (anchored to the centred frame, like the SDL3 port).
 */
export function wideView(shaken, width, worldWidth, uiLeft) {
    const place = placeView(shaken, width, worldWidth);
    const anchorX = frameOffset(width, false);
    return {
        width,
        camera: place.camera,
        frameX: place.frameX,
        hudX: frameOffset(width, uiLeft),
        clip: { left: place.left, top: 0, right: place.right, bottom: LYIMAGE },
        parallax: { x: (((place.camera.x + anchorX) * 2) / 3 | 0) - anchorX, y: ((shaken.y * 2) / 3) | 0 },
    };
}

/** The pixmap's back buffer becomes a fresh black surface of that width while the view is drawn. */
export function wideBegin(px, width) {
    const back = px.m_lpDDSBack;
    if (!back || px.m_wideSaved) return false;
    const S = back.constructor;
    if (!px.m_wide || px.m_wide.width !== width || px.m_wide.bpp !== back.bpp) px.m_wide = new S(width, back.height, back.bpp);
    else px.m_wide.surface.pixels.fill(0);
    px.m_wideSaved = { back, clip: px.GetClipping() };
    px.m_lpDDSBack = px.m_wide;
    px.SetClipping({ left: 0, top: 0, right: width, bottom: back.height });
    return true;
}

export function wideEnd(px) {
    if (!px.m_wideSaved) return;
    px.m_lpDDSBack = px.m_wideSaved.back;
    px.SetClipping(px.m_wideSaved.clip);
    px.m_wideSaved = null;
    px.m_originX = 0;
}

/** Records the blits to the back buffer (the frame's UI layer), as the SDL3 port captures it. */
export function recordBegin(px) { px.m_record = []; }
export function recordEnd(px) {
    const r = px.m_record || [];
    px.m_record = null;
    return r;
}

/** PortPixmapWideSubmit: recorded blits, moved dx to the right, into the wide surface. */
export function replay(px, commands, dx) {
    const dst = px.m_wide;
    if (!dst) return;
    for (const c of commands) {
        if (!blitValid(dst.width, dst.height, dst.bpp, c.x + dx, c.y, c.src.width, c.src.height, c.src.bpp, c.r)) continue;
        blit(dst.surface, c.x + dx, c.y, c.src.surface, c.r, c.key);
    }
}

/** PortPixmapWideBlitBack: the 640x480 frame at dx (menus). */
export function blitFrame(px, frame, dx) {
    const dst = px.m_wide;
    if (!dst || !frame) return;
    const r = { left: 0, top: 0, right: frame.width, bottom: frame.height };
    if (blitValid(dst.width, dst.height, dst.bpp, dx, 0, frame.width, frame.height, frame.bpp, r)) blit(dst.surface, dx, 0, frame.surface, r, null);
}

/**
 * PortPixmapWideCursor: CPixmap::MouseBackDraw into the wide surface at dx, at the game's mouse
 * position or at `at` (frame coordinates, for the side areas).
 */
export function wideCursor(px, dx, at, constants) {
    const { CHPIXMAP_CURSOR, MOUSETYPEGRA, SPRITE_EMPTY, SPRITE_DISABLE } = constants;
    const sprite = px.m_lpDDSurface[CHPIXMAP_CURSOR];
    const wide = px.m_wide;
    if (!wide || !sprite || px.cursorHidden) return;
    if (px.m_mouseType !== MOUSETYPEGRA || px.m_mouseSprite === SPRITE_EMPTY || px.m_mouseSprite === SPRITE_DISABLE) return;
    if (!px.m_bMouseShow) return;
    const mouse = at || px.m_mousePos;
    const dst = { x: mouse.x - px.m_mouseHotSpot.x, y: mouse.y - px.m_mouseHotSpot.y };
    const r = { left: 0, top: 0, right: 0, bottom: 0 };
    px.MouseRectSprite(r, dst);
    dst.x += dx;
    if (dst.x < 0) { r.left -= dst.x; dst.x = 0; }
    if (r.right - r.left + dst.x > wide.width) r.right = r.left - dst.x + wide.width;
    if (dst.y < 0) { r.top -= dst.y; dst.y = 0; }
    if (r.bottom - r.top + dst.y > wide.height) r.bottom = r.top - dst.y + wide.height;
    if (r.left >= r.right || r.top >= r.bottom) return;
    if (blitValid(wide.width, wide.height, wide.bpp, dst.x, dst.y, sprite.width, sprite.height, sprite.bpp, r)) {
        blit(wide.surface, dst.x, dst.y, sprite.surface, r, sprite.key);
    }
}

/**
 * Counts the drawing into the back buffer (CPixmap.bltFast calls countBackWrite), except the
 * cursor's own save/restore/draw: a wide composition stays the picture to show until something
 * else is drawn into the frame (a phase drawn without SetDecor, a movie).
 */
export function trackCursorOps(proto) {
    for (const name of ['MouseBackClear', 'MouseBackDraw', 'MouseBackRestore', 'MouseUpdate', 'MouseBackSave']) {
        const f = proto[name];
        if (typeof f !== 'function') continue;
        proto[name] = function (...a) {
            const was = this.m_cursorOp;
            this.m_cursorOp = true;
            try { return f.apply(this, a); } finally { this.m_cursorOp = was; }
        };
    }
}

/** The world of a wide view, drawn by Build in its view mode before the frame's own Build. */
export function drawWideWorld(px, decor, rect, posMouse, width, uiLeft, worldPixels) {
    const action = decor.m_decorAction, phase = decor.m_decorPhase;
    const shaken = decor.DecorNextAction();
    decor.m_decorAction = action;
    decor.m_decorPhase = phase;
    const worldWidth = decor.m_dimDecor.x === 0 ? LXIMAGE : worldPixels;
    const view = wideView(shaken, width, worldWidth, uiLeft);
    if (!wideBegin(px, width)) return null;
    try {
        decor.Build(rect, posMouse, view);
    } finally {
        wideEnd(px);
    }
    return view;
}

/**
 * The rest of a wide SetDecor, before MouseBackDraw: the frame's recorded UI over the world view,
 * or the frame centred (menus); then the cursor, at the host's mouse when it is over a side area
 * (or anywhere in the wide editor), else at the game's.
 */
export function composeWide(px, view, ui, width, hostMouse, constants) {
    const hudX = view ? view.hudX : frameOffset(width, false);
    if (view) {
        replay(px, ui, hudX);
    } else {
        wideBegin(px, width);
        wideEnd(px);
        blitFrame(px, px.m_lpDDSBack, hudX);
    }
    let at = null;
    if (hostMouse) {
        const side = (hostMouse.x < 0 || hostMouse.x >= LXIMAGE) && hostMouse.x >= -hudX && hostMouse.x < width - hudX &&
            hostMouse.y >= 0 && hostMouse.y < LYIMAGE;
        if (side || (view && view.hudX === 0 && width > LXIMAGE)) at = hostMouse;
    }
    wideCursor(px, hudX, at, constants);
    px.m_wideHudX = hudX;
    px.m_wideFrameX = view ? view.frameX : hudX;
    px.m_wideWorld = !!view;
    px.m_wideWrites = px.m_backWrites;
}

/** Whether the wide composition is the current picture (nothing drawn into the frame since). */
export function wideCurrent(px, width) {
    return !!px.m_wide && px.m_wide.width === width && px.m_wideWrites === px.m_backWrites;
}

/** Presents the current picture: the wide composition, or the frame centred in the view. */
export function presentView(px, presenter, mode) {
    if (!px) return;
    const width = presenter.width;
    if (width > LXIMAGE && wideCurrent(px, width)) {
        presenter.frameX = px.m_wideHudX;
        presenter.present({ surface: px.m_wide.surface, palette: px.devicePalette }, 0);
        mode.wide = true;
        return;
    }
    const x = width > LXIMAGE ? frameOffset(width, false) : 0;
    if (mode.wide) {
        presenter.clear();
        mode.wide = false;
    }
    presenter.frameX = x;
    presenter.present(px.screen(), x);
}

/** The picture a view of that width shows now, as {surface, palette} (headless screenshots). */
export function viewScreen(px, width) {
    if (!px) return null;
    if (width > LXIMAGE && wideCurrent(px, width)) return { surface: px.m_wide.surface, palette: px.devicePalette };
    return px.screen();
}
