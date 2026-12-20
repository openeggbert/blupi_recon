// The editor in a wide view, shared by both games: the SDL3 port's PortEditorMouse,
// PortEditorScrollBlocked (port/games/sb1/game/main.cpp), PortEditorSideMouse
// (port/games/sb1/game/editor_wide.cpp) and the launcher's arrow-key bookkeeping
// (port/common/app/launcher.cpp TranslateHostEvent and its loop).
//
// The editor's toolbar sits at the view's left edge and its world is placed like the play view
// (render/wide.js). A press that starts on one of the game's buttons goes to the game unchanged;
// elsewhere the position is a place in the world, handed to the editor's tools in the frame's
// coordinates (including positions outside 0..639 that the original window never saw), while the
// game sees the mouse leave its buttons. The arrow keys stop scrolling where the view reaches a
// world edge, so the camera never moves without the view.

const WM_KEYDOWN = 0x0100, WM_KEYUP = 0x0101;
const WM_MOUSEMOVE = 0x0200, WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_RBUTTONDOWN = 0x0204, WM_RBUTTONUP = 0x0205;
const MK_LBUTTON = 1, MK_RBUTTON = 2;
const VK_LEFT = 0x25, VK_RIGHT = 0x27;
const WM_DECOR1 = 1044;   // WM_DECOR1..WM_DECOR11 follow each other in both games
const LXIMAGE = 640, LYIMAGE = 480, DIMOBJX = 64, DIMOBJY = 64, MAXCELX = 100, MAXCELY = 100;

const makeLParam = (x, y) => ((x & 0xffff) | ((y & 0xffff) << 16)) | 0;
const floorDiv = (a, b) => Math.floor(a / b);

export class WideEditor {
    /** tools: the editor's placing tools (SB1 7: PlaceDecor1..7, SB2 10: PlaceDecor1..10). */
    constructor(G, game, { tools, phaseBuild }) {
        this.G = G;
        this.game = game;
        this.tools = tools;
        this.phaseBuild = phaseBuild;
        this.press = 0;                     // 0 none, 1 the game's buttons, 2 the world
        this.arrowHeld = [false, false];    // left, right arrow keys as passed to the game
    }

    width() { return this.game.viewWidth > LXIMAGE ? this.game.viewWidth : LXIMAGE; }

    /** PortWideEditor: a wide view showing the editor's world, the editor running. */
    active() {
        const { G } = this;
        const px = G.g_pPixmap;
        return this.width() > LXIMAGE && !!px && px.m_wideWorld && px.m_wideHudX === 0 &&
            G.g_pEvent !== null && G.g_pEvent.GetPhase() === this.phaseBuild;
    }

    /** PortEditorScrollBlocked. */
    scrollBlocked(right) {
        const decor = this.G.g_pDecor;
        if (!this.active() || !decor) return false;
        const width = this.width(), centre = ((width - LXIMAGE) / 2) | 0;
        const worldWidth = decor.m_dimDecor.x !== 0 ? MAXCELX * DIMOBJX : LXIMAGE;
        if (worldWidth < width) return false;   // one screen wide: the game does not scroll
        return right ? decor.m_posDecor.x >= worldWidth - width + centre : decor.m_posDecor.x <= centre;
    }

    /** PortEditorOnButton: CButton::Detect's rectangle of a shown button (an open menu included). */
    onButton(x, y) {
        for (const b of this.G.g_pEvent.m_buttons) {
            if (b.m_bHide || b.m_dim.x <= 0) continue;
            let w = b.m_dim.x;
            if (b.m_nbMenu > 1 && b.m_bMouseDown) w += 2 + (b.m_dim.x - 1) * b.m_nbMenu;
            if (x >= b.m_pos.x && x <= b.m_pos.x + w && y >= b.m_pos.y && y <= b.m_pos.y + b.m_dim.y) return true;
        }
        return false;
    }

    /** CDecor::ScreenPosToCelPos without the frame bounds test (editor_wide.cpp CelPos). */
    celPos(pos) {
        const d = this.G.g_pDecor;
        const cel = {
            x: floorDiv(d.m_posDecor.x - d.m_dimCelHili.x * 32 + 32 + pos.x, DIMOBJX),
            y: floorDiv(d.m_posDecor.y - d.m_dimCelHili.y * 32 + 32 + pos.y, DIMOBJY),
        };
        if (cel.x < 0 || cel.x >= MAXCELX || cel.y < 0 || cel.y >= MAXCELY) return { x: -1, y: -1 };
        return cel;
    }

    /** CEvent::BuildDown for a cell computed above. */
    buildDown(cel, keys, bMix) {
        const { g_pEvent: event, g_pDecor: decor } = this.G;
        if (cel.x === -1) return;
        if (keys & MK_RBUTTON) {
            decor.DeleteCel(cel);
            return;
        }
        if (event.GetState(WM_DECOR1) === 1) decor.DeleteCel(cel);
        for (let i = 1; i <= this.tools; i++) {
            const button = WM_DECOR1 + i;
            if (event.GetState(button) === 1) decor['PlaceDecor' + i](cel, event.GetMenu(button), keys, bMix);
        }
    }

    /** PortEditorSideMouse: world input in frame coordinates. */
    sideMouse(message, keys, pos) {
        const cel = this.celPos(pos);
        switch (message) {
            case WM_LBUTTONDOWN:
            case WM_RBUTTONDOWN:
                this.buildDown(cel, keys, 1);
                break;
            case WM_MOUSEMOVE:
                // CEvent::BuildMove: draw while a button is held, then the highlight.
                if (keys & (MK_LBUTTON | MK_RBUTTON)) this.buildDown(cel, keys, 0);
                this.G.g_pDecor.m_posCelHili.x = cel.x;
                this.G.g_pDecor.m_posCelHili.y = cel.y;
                break;
            default:
                break;
        }
    }

    /** PortEditorMouse; x, y in the view (the editor's frame is at its left edge). */
    mouse(message, keys, x, y) {
        const windowProc = (m, w, l) => this.game.WindowProc(m, w, l);
        const down = message === WM_LBUTTONDOWN || message === WM_RBUTTONDOWN;
        const up = message === WM_LBUTTONUP || message === WM_RBUTTONUP;
        if (down && this.press === 0) this.press = this.onButton(x, y) ? 1 : 2;
        const buttons = this.press === 1 || (this.press === 0 && this.onButton(x, y));
        if (buttons) {
            windowProc(message, keys, makeLParam(x, y));
        } else {
            // The game's buttons lose the mouse (hover, a press ending elsewhere).
            if (!down) windowProc(up ? message : WM_MOUSEMOVE, 0, makeLParam(-1, -1));
            const worldX = this.G.g_pPixmap.m_wideFrameX | 0;
            this.sideMouse(message, keys, { x: x - worldX, y });
        }
        if (up) this.press = 0;
    }

    /** The port-input hooks host_adapter.translateHostEvent consults. */
    input() {
        return {
            key: (message, vk) => {
                if (vk !== VK_LEFT && vk !== VK_RIGHT) return false;
                const right = vk === VK_RIGHT ? 1 : 0;
                if (message === WM_KEYDOWN) {
                    if (this.scrollBlocked(right === 1)) return true;
                    this.arrowHeld[right] = true;
                } else if (message === WM_KEYUP) {
                    if (!this.arrowHeld[right]) return true;   // already released at the editor's edge
                    this.arrowHeld[right] = false;
                }
                return false;
            },
            wideMouse: (message, keys, x, y) => {
                if (!this.active() || x < 0 || x >= this.width() || y < 0 || y >= LYIMAGE) return false;
                this.mouse(message, keys, x, y);
                return true;
            },
            // Every loop iteration: at a world edge, the held arrow key is released.
            poll: () => {
                for (let right = 0; right < 2; right++) {
                    if (this.arrowHeld[right] && this.scrollBlocked(right === 1)) {
                        this.arrowHeld[right] = false;
                        this.game.WindowProc(WM_KEYUP, right ? VK_RIGHT : VK_LEFT, (1 | (1 << 30) | (1 << 31)) | 0);
                    }
                }
            },
        };
    }
}
