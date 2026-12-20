// The main program of Speedy Blupi 1 / Speedy Eggbert 1: src/blupi.cpp as the SDL3 port replaces
// it (port/games/sb1/game/main.cpp): ReadConfig, UpdateFrame, SetDecor, the window procedure,
// TimerStep, DoInit (object creation order and image cache list), Benchmark and FinishObjects.
//
// Timing is the historical one: the multimedia timer called TimerStep every Timer milliseconds,
// which posted one WM_UPDATE while none was pending (g_timer); each WM_UPDATE ran UpdateFrame,
// SetDecor and Display. The host loop (src/app/loop.js, tools/headless.mjs) calls TimerStep on the
// fixed grid and dispatches the posted messages. SetDecor runs the historical Build (the SDL3 port's
// --reference path, whose traces equal its default path's).

import { sprintf, strstr } from '../../core/c.js';
import { PostMessage, TakeMessage, ClearMessages } from '../../platform/messages.js';
import { G } from './globals.js';
import { InitHInstance, ChangeSprite, OutputDebug } from './misc.js';
import { CPixmap } from './pixmap.js';
import { CSound, PortSoundPoll } from './sound.js';
import { CNetwork } from './network.js';
import { CMovie } from './movie.js';
import { CDecor } from './decor_all.js';
import { CEvent } from './event_all.js';
// @imports-begin
import {
    CHLITTLE, DIMLITTLEX, DIMLITTLEY, LXIMAGE, LYIMAGE, MCI_NOTIFY_SUCCESSFUL, MM_MCINOTIFY,
    SPRITE_WAIT, VK_BACK, VK_ESCAPE, VK_F10, VK_F5, VK_F6, VK_F7, VK_F8, VK_RETURN, VK_SPACE,
    VK_TAB, WM_ACTIVATEAPP, WM_CHAR, WM_CLOSE, WM_KEYDOWN, WM_KEYUP, WM_PHASE_BUILD, WM_PHASE_INIT,
    WM_PHASE_INSERT, WM_PHASE_LOST, WM_PHASE_LOSTDESIGN, WM_PHASE_LOSTMULTI, WM_PHASE_PLAY,
    WM_PHASE_PLAYMOVIE, WM_PHASE_PLAYTEST, WM_PHASE_WINMOVIE, WM_PHASE_WINMOVIEDESIGN,
    WM_PHASE_WINMOVIEMULTI, WM_SYSKEYDOWN, WM_SYSKEYUP, WM_TIMER, WM_UPDATE,
} from './generated/constants.js';
import {
    CHPIXMAP_CURSOR, DIMOBJX, MAXCELX, MOUSETYPEGRA, SPRITE_DISABLE, SPRITE_EMPTY,
} from './generated/constants.js';
import { drawWideWorld, composeWide, recordBegin, recordEnd } from '../../render/wide.js';
// @imports-end

/** Lit un numéro décimal. */
function GetNum(text, at) {
    let n = 0;
    while (at < text.length && text.charCodeAt(at) >= 48 && text.charCodeAt(at) <= 57) {
        n = n * 10 + (text.charCodeAt(at++) - 48);
    }
    return n;
}

export class BlupiGame {
    /**
     * options: { colorDepth: 0|8|16 (--color), editionKey (0 full, 1 Eggbert Demo, 2 Valueware,
     * 3 June 1998 demo), imageDir ('image08\\' or the June demo's 'image\\'), netBackend }
     */
    constructor(options = {}) {
        this.options = options;
        this.portColorDepth = options.colorDepth || 0;
        this.imageDir = options.imageDir || 'image08\\';
        this.frame = 0;                // the frame the next WM_UPDATE completes
        this.onUpdate = null;          // test hook: called after each WM_UPDATE's Display
        ClearMessages();
    }

    ReadConfig() {
        const bytes = G.vfs.read('data\\config.def');
        if (!bytes) return 0;
        let buffer = '';
        for (let i = 0; i < Math.min(bytes.length, 199); i++) {
            if (bytes[i] === 0) break;
            buffer += String.fromCharCode(bytes[i]);
        }
        G.g_CDPath = '';
        let p = strstr(buffer, 'SpeedRate=');
        if (p >= 0) {
            G.g_speedRate = GetNum(buffer, p + 10);
            if (G.g_speedRate < 1) G.g_speedRate = 1;
            if (G.g_speedRate > 2) G.g_speedRate = 2;
        }
        p = strstr(buffer, 'Timer=');
        if (p >= 0) {
            G.g_timerInterval = GetNum(buffer, p + 6);
            if (G.g_timerInterval < 10) G.g_timerInterval = 10;
            if (G.g_timerInterval > 1000) G.g_timerInterval = 1000;
        }
        p = strstr(buffer, 'FullScreen=');
        if (p >= 0) {
            G.g_bFullScreen = GetNum(buffer, p + 11);
            if (G.g_bFullScreen !== 0) G.g_bFullScreen = 1;
        }
        p = strstr(buffer, 'MouseType=');
        if (p >= 0) {
            G.g_mouseType = GetNum(buffer, p + 10);
            if (G.g_mouseType < 1) G.g_mouseType = 1;
            if (G.g_mouseType > 9) G.g_mouseType = 9;
        }
        if (G.editionKey !== 1) {   // the Speedy Eggbert Demo's ReadConfig ends after MouseType=
            p = strstr(buffer, 'Benchmark=');
            if (p >= 0) {
                G.g_benchmark = GetNum(buffer, p + 10);
                if (G.g_benchmark < 0) G.g_benchmark = 0;
                if (G.g_benchmark > 100000) G.g_benchmark = 100000;
                if (G.g_benchmark >= 3100) G.g_bTrueColorBack = 1;
            }
            p = strstr(buffer, 'TrueColor=');
            if (p >= 0) {
                const i = GetNum(buffer, p + 10);
                if (i === 8) G.g_bTrueColorBack = 0;
                if (i === 16) G.g_bTrueColorBack = 1;
            }
        }
        // Port: command-line override, applied last like a TrueColor= entry.
        if (this.portColorDepth === 8) G.g_bTrueColorBack = 0;
        if (this.portColorDepth === 16) G.g_bTrueColorBack = 1;
        return 1;
    }

    UpdateFrame() {
        const ev = G.g_pEvent, decor = G.g_pDecor;
        ev.ReadInput();
        const phase = ev.GetPhase();

        if (phase === WM_PHASE_PLAY || phase === WM_PHASE_PLAYTEST || phase === WM_PHASE_BUILD) {
            if (!decor.GetPause()) {
                const speed = ev.GetSpeed() * G.g_speedRate;
                for (let i = 0; i < speed; i++) {
                    decor.MoveStep(i === 0 ? 1 : 0);
                    ev.DemoStep();
                }
            }
        }
        if (phase === WM_PHASE_INIT) ev.DemoStep();   // démarre év. démo automatique
        if (phase === WM_PHASE_PLAYMOVIE || phase === WM_PHASE_WINMOVIE || phase === WM_PHASE_WINMOVIEDESIGN ||
            phase === WM_PHASE_WINMOVIEMULTI) {
            ev.MovieToStart();
        }
        if (phase === WM_PHASE_INSERT) ev.TryInsert();

        if (phase === WM_PHASE_PLAY) {
            const term = decor.IsTerminated();
            if (ev.IsPrivate()) {
                if (term === -1) { ev.ChangePhase(WM_PHASE_LOSTDESIGN); return; }
                if (term !== 0) { ev.ChangePhase(WM_PHASE_WINMOVIEDESIGN); return; }
            } else if (ev.IsMulti()) {
                if (term === -1) { ev.ChangePhase(WM_PHASE_LOSTMULTI); return; }
                if (term !== 0) { ev.ChangePhase(WM_PHASE_WINMOVIEMULTI); return; }
            } else {
                if (term === -1) {
                    ev.GetWorldGroup();
                    ev.SetNbVies(decor.GetNbVies());
                    ev.ChangePhase(WM_PHASE_LOST);
                }
                if (term === -2) {
                    ev.SetNbVies(decor.GetNbVies());
                    ev.ChangePhase(WM_PHASE_WINMOVIE);
                }
                if (term >= 1) {
                    ev.SetNbVies(decor.GetNbVies());
                    ev.SetMission(term);
                    ev.ChangePhase(WM_PHASE_PLAY);
                }
            }
        }
    }

    /** The historical SetDecor (the port's reference body): drawing and its state changes together. */
    SetDecor() {
        const px = G.g_pPixmap;
        px.MouseBackClear();
        const posMouse = G.g_pEvent.GetLastMousePos();
        const phase = G.g_pEvent.GetPhase();
        const rect = { left: 0, top: 0, right: LXIMAGE, bottom: LYIMAGE };
        const world = phase === WM_PHASE_PLAY || phase === WM_PHASE_PLAYTEST || phase === WM_PHASE_BUILD;
        // Port: a wide view (render/wide.js) draws its world first, without changing game state,
        // so the frame's own Build below sees exactly what it would have seen.
        const width = this.viewWidth > LXIMAGE ? this.viewWidth : 0;
        const view = width && world && !this.buildDecor
            ? drawWideWorld(px, G.g_pDecor, rect, posMouse, width, phase === WM_PHASE_BUILD, DIMOBJX * MAXCELX) : null;
        if (world) {
            if (this.buildDecor) this.buildDecor(rect, posMouse);
            else G.g_pDecor.Build(rect, posMouse);
        } else {
            px.DrawImage(-1, 0, rect, 1);
        }
        if (width) recordBegin(px);
        G.g_pEvent.DrawButtons();
        G.g_lastPhase = phase;
        if (width) {
            composeWide(px, view, recordEnd(px), width, G.host && G.host.getMouse ? G.host.getMouse() : null,
                { CHPIXMAP_CURSOR, MOUSETYPEGRA, SPRITE_EMPTY, SPRITE_DISABLE });
        }
        px.MouseBackDraw();
    }

    RestoreGame() {
        if (G.g_pPixmap === null) return 0;
        G.g_pEvent.RestoreGame();
        return G.g_pPixmap.Restore();
    }

    FlushGame() {
        if (G.g_pPixmap === null) return 0;
        return G.g_pPixmap.Flush();
    }

    WindowProc(message, wParam, lParam) {
        message >>>= 0;
        // La touche F10 envoie un autre message pour activer le menu dans les applications Windows !
        if (message === WM_SYSKEYDOWN && wParam === VK_F10) message = WM_KEYDOWN;
        if (message === WM_SYSKEYUP && wParam === VK_F10) message = WM_KEYUP;

        if (G.g_pEvent !== null && G.g_pEvent.TreatEvent(message, wParam, lParam)) return 0;

        switch (message) {
            case WM_TIMER:
            case WM_UPDATE:
                if (G.g_pEvent !== null && !G.g_pEvent.IsMovie() && !G.g_pEvent.IsMouseRelease()) {   // pas de film en cours ?
                    G.g_pEvent.GetPhase();
                    if (G.g_bActive) {
                        this.UpdateFrame();
                        if (this.beforeDraw) this.beforeDraw(this.frame);   // test-only (--probe)
                        this.SetDecor();
                    }
                    G.g_pPixmap.Display();
                }
                if (G.g_timer > 0) G.g_timer--;
                break;
            case WM_ACTIVATEAPP:
                G.g_bActive = wParam !== 0 ? 1 : 0;
                if (G.g_pEvent !== null) G.g_pEvent.FlushInput();
                if (G.g_bActive) {
                    if (G.g_bFullScreen) {
                        this.RestoreGame();
                        G.g_lastPhase = 999;
                    }
                    if (!G.g_bFullScreen && G.g_bTermInit) {
                        G.g_pPixmap.Cache(CHLITTLE, this.imageDir + 'little.blp', { x: 256, y: 96 }, { x: DIMLITTLEX, y: DIMLITTLEY }, 1);
                        G.g_pPixmap.SetTransparent(CHLITTLE, RGB_BLUE);
                        G.g_pPixmap.SavePalette();
                        G.g_pPixmap.InitSysPalette();
                    }
                    if (G.g_pSound !== null) G.g_pSound.RestartMusic();
                } else {
                    if (G.g_bFullScreen) this.FlushGame();
                    if (G.g_pSound !== null) G.g_pSound.SuspendMusic();
                }
                return 0;
            case MM_MCINOTIFY:
                OutputDebug('Event MM_MCINOTIFY\n');
                if (G.g_pEvent.IsMovie()) {   // film en cours ?
                    if (wParam === MCI_NOTIFY_SUCCESSFUL) G.g_pEvent.StopMovie();
                } else {
                    // music over, play it again
                    G.g_pSound.SuspendMusic();
                    // if music finished, play it again. Otherwise assume that it was aborted.
                    if (wParam === MCI_NOTIFY_SUCCESSFUL) {
                        OutputDebug('Event MCI_NOTIFY_SUCCESSFUL\n');
                        G.g_pSound.RestartMusic();
                    } else {
                        OutputDebug(sprintf('wParam=%d\n', wParam));
                    }
                }
                break;
            case WM_KEYDOWN:
                switch (wParam) {
                    case VK_F5: G.g_pEvent.SetSpeed(1); break;
                    case VK_F6: G.g_pEvent.SetSpeed(2); break;
                    case VK_F7: G.g_pEvent.SetSpeed(4); break;
                    case VK_F8: G.g_pEvent.SetSpeed(8); break;
                }
                break;
            case WM_CLOSE:
                this.FinishObjects();
                G.g_bQuit = true;
                return 0;
        }
        return 0;
    }

    FinishObjects() {
        if (G.g_pMovie !== null) {
            G.g_pEvent.StopMovie();
            G.g_pMovie = null;
        }
        if (G.g_pEvent !== null) {
            G.g_pEvent.destroy();
            G.g_pEvent = null;
        }
        G.g_pDecor = null;
        if (G.g_pSound !== null) {
            G.g_pSound.StopMusic();
            G.g_pSound.destroy();
            G.g_pSound = null;
        }
        G.g_pNetwork = null;
        G.g_pPixmap = null;
    }

    /** TimerStep: the multimedia-timer callback. */
    TimerStep() {
        if (G.g_bActive && G.g_timer === 0) {
            G.g_timer = 1;
            PostMessage(null, WM_UPDATE, 0, 0);
        }
    }

    InitFail(msg, bDirectX) {
        const text = (bDirectX ? 'DirectX Init FAILED\n(while ' : 'Error (') + msg + ')';
        G.info(text);
        this.failure = text;
        this.FinishObjects();
        return 0;
    }

    Benchmark() {
        const t1 = Date.now();
        let j = 10;
        do {
            this.UpdateFrame();
            this.SetDecor();
            G.g_pPixmap.Display();
        } while (--j !== 0);
        const time = ((Date.now() - t1) / 10) | 0;
        const text = sprintf('CheckTime = %d\r\n', time);
        const file = G.vfs.fopen('data\\time.blp', 'wb');
        if (file !== null) {
            const bytes = new Uint8Array(text.length);
            for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
            file.fwrite(bytes, bytes.length, 1);
            file.fclose();
        }
        return time;
    }

    /** CPixmap::Create's true-colour parameter (the June 1998 demo has none: always 8 bpp). */
    CreatePixmap(px, dim) {
        if (G.editionKey === 3) px.trueColorParameter = false;
        return px.Create(null, dim, G.g_bFullScreen, G.g_bTrueColorBack, G.g_mouseType);
    }

    DoInit() {
        const bOK = this.ReadConfig();
        InitHInstance(null);
        ChangeSprite(SPRITE_WAIT);
        if (!bOK) return this.InitFail('Game not correctly installed', 0);

        const px = new CPixmap();
        G.g_pPixmap = px;
        if (!this.CreatePixmap(px, { x: LXIMAGE, y: LYIMAGE })) return this.InitFail('Create pixmap', 1);
        OutputDebug('Image: init\n');
        const dir = this.imageDir;
        if (!px.Cache(0, dir + 'init.blp', { x: LXIMAGE, y: LYIMAGE }, { x: 0, y: 0 }, 1)) return 0;
        OutputDebug('SavePalette\n');
        px.SavePalette();
        OutputDebug('InitSysPalette\n');
        px.InitSysPalette();
        px.SetDebug(0);
        px.DrawImage(-1, 0, { left: 0, top: 0, right: LXIMAGE, bottom: LYIMAGE }, 1);
        px.Display();

        const images = [
            [1, 'object.blp', 0x400, 0x500, 0x40, 0x40, 'Cache object.blp'],
            [2, 'blupi000.blp', 0x3c0, 0x4b0, 0x3c, 0x3c, 'Cache blupi.blp'],
            [11, 'blupi001.blp', 0x3c0, 0x4b0, 0x3c, 0x3c, 'Cache blupi001.blp'],
            [12, 'blupi002.blp', 0x3c0, 0x4b0, 0x3c, 0x3c, 'Cache blupi002.blp'],
            [13, 'blupi003.blp', 0x3c0, 0x4b0, 0x3c, 0x3c, 'Cache blupi003.blp'],
            [14, 'temp.blp', 0x40, 0x40, 0x40, 0x40, 'Cache temp.blp'],
            [8, 'map.blp', 0xd0, 0xa0, 0xd0, 0xa0, 'Cache map.blp'],
            [10, 'element.blp', 0x3c0, 0x4b0, 0x3c, 0x3c, 'Cache element.blp'],
            [9, 'explo.blp', 0x800, 0x280, 0x80, 0x80, 'Cache explo.blp'],
            [3, 'decor000.blp', LXIMAGE, LYIMAGE, 0, 0, null],
            [4, 'button00.blp', 0xf0, 0x348, 0x28, 0x28, 'Cache button00.blp'],
            [5, 'jauge.blp', 0x7c, 0x58, 0x7c, 0x16, 'Cache jauge.blp'],
            [6, 'text.blp', 0x100, 0x180, 0x10, 0x10, 'Cache text.blp'],
            [7, 'little.blp', 0x100, 0x60, 0x10, 0x0c, 'Cache little.blp'],
        ];
        for (const [channel, name, tx, ty, ix, iy, fail] of this.cacheList(images)) {
            if (!px.Cache(channel, dir + name, { x: tx, y: ty }, { x: ix, y: iy }, 0)) {
                if (fail === null) return 0;
                return this.InitFail(fail, 1);
            }
            if (fail !== null) px.SetTransparent(channel, RGB_BLUE);
        }

        const sound = new CSound();
        G.g_pSound = sound;
        sound.Create(null);
        sound.CacheAll();
        sound.SetState(1);
        G.g_pNetwork = new CNetwork(this.options.netBackend || null);
        G.g_pMovie = new CMovie();
        G.g_pMovie.Create();
        G.g_pDecor = this.options.makeDecor ? this.options.makeDecor() : new CDecor();
        G.g_pDecor.Create(null, G.g_pSound, G.g_pPixmap, G.g_pNetwork);
        G.g_pEvent = this.options.makeEvent ? this.options.makeEvent() : new CEvent();
        G.g_pEvent.Create(null, null, G.g_pPixmap, G.g_pDecor, G.g_pSound, G.g_pNetwork, G.g_pMovie);
        G.g_pEvent.SetFullScreen(G.g_bFullScreen);
        G.g_pEvent.SetMouseType(G.g_mouseType);
        // Port: the first ChangePhase asks MouseOnButton about table[m_index] before it sets m_index;
        // the original read index -1 (harmless there). The port enters the phase's index first.
        const index = G.g_pEvent.SearchPhase(WM_PHASE_INIT);
        if (index >= 0) G.g_pEvent.m_index = index;
        G.g_pEvent.ChangePhase(WM_PHASE_INIT);
        G.g_bTermInit = 1;
        return 1;
    }

    /** The image cache list of DoInit (an edition may change it). */
    cacheList(images) { return images; }

    /** Initialises the game as the SDL3 port's BlupiMain does before its loop. */
    initialize() {
        G.g_bActive = 1;
        if (!this.DoInit()) return false;
        this.Benchmark();
        return true;
    }

    /** Dispatches the posted messages (the port's DispatchPosted): a WM_KEYDOWN is followed by its WM_CHAR. */
    dispatchPosted() {
        let msg;
        while (!G.g_bQuit && (msg = TakeMessage()) !== null) {
            if (this.intercept && this.intercept(msg)) continue;   // the port's own screens
            this.WindowProc(msg.message, msg.wParam, msg.lParam);
            const ch = msg.message === WM_KEYDOWN ? TranslatedChar(msg.wParam) : 0;
            if (ch !== 0 && !G.g_bQuit) this.WindowProc(WM_CHAR, ch, msg.lParam);
        }
    }

    /**
     * One timer tick as the port's loop runs it: posted messages, the tick's scripted input, the
     * timer's WM_UPDATE. Returns true when a WM_UPDATE frame completed.
     */
    tick(postInput) { return this.pump(true, postInput); }

    /**
     * One iteration of the port's loop: posted messages, and when a tick is due the tick's
     * scripted input and the timer's WM_UPDATE. Returns true when a WM_UPDATE frame completed.
     */
    pump(doTick, postInput) {
        PortSoundPoll();
        this.dispatchPosted();
        if (G.g_bQuit) return false;
        if (doTick) {
            if (this.netTick) this.netTick(this.frame);
            if (postInput) postInput(this.frame);
            if (this.prepareTick) this.prepareTick(this.frame);
            this.dispatchPosted();
            if (G.g_bQuit) return false;
            this.TimerStep();
        }
        const lastTimer = G.g_timer;
        this.dispatchPosted();
        if (G.g_bQuit) return false;
        if (lastTimer === 1 && G.g_timer === 0) {
            this.frame++;
            return true;
        }
        return false;
    }
}

const RGB_BLUE = 0x00ff0000;   // RGB(0, 0, 255)

/** The character a key produces (the port's TranslatedChar for scripted and host keys). */
export function TranslatedChar(vk) {
    if (vk === VK_BACK || vk === VK_TAB || vk === VK_RETURN || vk === VK_ESCAPE || vk === VK_SPACE) return vk;
    if (vk >= 0x30 && vk <= 0x39) return vk;
    if (vk >= 0x41 && vk <= 0x5a) return vk - 0x41 + 0x61;
    return 0;
}
