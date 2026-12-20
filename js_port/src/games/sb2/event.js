// CEvent (src/event.cpp), part 1: construction, buttons, DrawButtons, the mouse sprite and
// ChangePhase. The other parts of the TU are event_buttons.js (ChangeButtons, editor and the
// small helpers after ChangePhase), event_io.js (player info, demos, chat, text input, saves) and
// event_input.js (TreatEvent, TreatEventBase); event/index.js assembles them.
//
// Edition switches of the shared source: _EGAMES (Speedy Eggbert 1, version 1.1) is the run-time
// flag this.bEgames, set from the recognised edition (the arms are those of src/event.cpp);
// _DEMO and _VALUE are FALSE here, and the edition subclasses (editions/) override the functions
// their overlays change.

import { pt, rc, sprintf } from '../../core/c.js';
import { PostMessage } from '../../platform/messages.js';
import { G, VERSION_TEXT } from './globals.js';
import { LoadString, ConvLongToPos, ChangeSprite, AddCDPath } from './misc.js';
import { DrawText, DrawTextLeft, DrawTextCenter as DrawTextCenterAt, GetTextWidth } from './text.js';
import { CButton } from './button.js';
import { CMenu } from './menu.js';
import { eggbertTable as rawEggbertTable, blupiTable as rawBlupiTable, cheat_code } from './generated/tables.js';
// @imports-begin
import {
    CHBACK, DIMBUTTONY, DIMLITTLEY, DIMTEXTY, DPSEND_GUARANTEED, FONTGOLD, FONTLITTLE,
    FONTSELECTED, FONTWHITE, JOY_BUTTON1, JOY_BUTTON2, JOY_BUTTON3, JOY_BUTTON4, KEY_DOWN,
    KEY_FIRE, KEY_JUMP, KEY_LEFT, KEY_NONE, KEY_RIGHT, KEY_UP, LANGUAGE_DE, LXIMAGE, LYIMAGE,
    MAXCELX, MAXCELY, MAXCHAT, MAXGAMER, MAXNETPLAYER, MAXSAVE, MESS_JOIN, MESS_LEAVE, MESS_LOBBY,
    MESS_START, MOUSETYPEGRA, PK_ABANDON, PK_PAUSE, SPRITE_ARROW, SPRITE_DISABLE, SPRITE_EMPTY,
    SPRITE_POINTER, SPRITE_WAIT, TX_BUTTON_SETUP7, TX_BUTTON_SETUP8, TX_CHOOSEGAMER, TX_CONTENT,
    TX_DELETEMISSION, TX_DEMOPLAY, TX_DEMOREC, TX_DESIGNMISSION, TX_DISCARDGAME, TX_FULL_END1,
    TX_FULL_END2, TX_FULL_END3, TX_FULL_END4, TX_GAMEPAUSE, TX_HELP, TX_INPUT, TX_INSERT,
    TX_LASTWIN2, TX_LASTWIN3, TX_LOAD_CGAME, TX_LOST1, TX_MISSION2D, TX_MISSIONFREE, TX_MISSNUM,
    TX_MULTI_CREATE, TX_MULTI_GNAME, TX_MUSIC, TX_MUSICVOL, TX_NAMEOFMISSION, TX_NONAME,
    TX_NOTINDEMO, TX_NUMDOOROPEN, TX_NUMDOORSOPEN, TX_OPENMISS, TX_PAUSE, TX_PLAYERFREE, TX_REGION,
    TX_SAVE_CGAME, TX_SETTING, TX_SOUNDVOL, TX_WIN1, TX_WRITENAME, WM_BUTTON1, WM_BUTTON10,
    WM_BUTTON11, WM_BUTTON13, WM_BUTTON14, WM_BUTTON2, WM_BUTTON20, WM_BUTTON3, WM_BUTTON4,
    WM_BUTTON5, WM_BUTTON6, WM_BUTTON7, WM_BUTTON8, WM_CLOSE, WM_DECOR1, WM_DECOR11, WM_DIMS1,
    WM_DIMS2, WM_DIMS3, WM_DIMS4, WM_NEXT, WM_PHASE_BUILD, WM_PHASE_BYE, WM_PHASE_CLEARDESIGN,
    WM_PHASE_CLEARGAMER, WM_PHASE_CREATE, WM_PHASE_DOQUIT, WM_PHASE_DOREADDESIGN,
    WM_PHASE_DP_CANCELCREATE, WM_PHASE_DP_CANCELMULTI, WM_PHASE_DP_CANCELSERVICE,
    WM_PHASE_DP_CANCELSESSION, WM_PHASE_DP_CREATELOBBY, WM_PHASE_DP_DOCREATE,
    WM_PHASE_DP_DOSERVICE, WM_PHASE_DP_JOIN, WM_PHASE_DP_REFRESH, WM_PHASE_DP_STARTMULTI,
    WM_PHASE_GAMER, WM_PHASE_GAMEREAD, WM_PHASE_GAMEREADp, WM_PHASE_GAMEWRITE, WM_PHASE_HELP,
    WM_PHASE_INFO, WM_PHASE_INIT, WM_PHASE_INSERT, WM_PHASE_INTRO1, WM_PHASE_INTRO2,
    WM_PHASE_LASTWIN, WM_PHASE_LOST, WM_PHASE_LOSTDESIGN, WM_PHASE_LOSTMULTI, WM_PHASE_MULTI,
    WM_PHASE_MUSIC, WM_PHASE_NAMEDESIGN, WM_PHASE_NAMEGAMER, WM_PHASE_PLAY, WM_PHASE_PLAYMOVIE,
    WM_PHASE_PLAYTEST, WM_PHASE_QUITPLAY, WM_PHASE_QUITPLAYTEST, WM_PHASE_READDESIGN,
    WM_PHASE_REGION, WM_PHASE_SERVICE, WM_PHASE_SESSION, WM_PHASE_SETUP, WM_PHASE_SETUPp,
    WM_PHASE_STOP, WM_PHASE_TESTCD, WM_PHASE_WIN, WM_PHASE_WINDESIGN, WM_PHASE_WINMOVIE,
    WM_PHASE_WINMOVIEDESIGN, WM_PHASE_WINMOVIEMULTI, WM_PHASE_WINMULTI, WM_PHASE_WRITEDESIGN,
    WM_PREV, WM_USER,
} from './generated/constants.js';
// @imports-end

// The phase table (src/event.cpp `table`), as objects.
export function phaseTableOf(raw, hasLocked = true) {
    const k = hasLocked ? 4 : 3;   // the June 1998 demo's Phase has no bLocked
    return raw.map((p) => ({
        phase: p[0] >>> 0,
        backName: p[1],
        bCDrom: p[2],
        bLocked: hasLocked ? p[3] : 0,
        buttons: p[k].map((b) => ({ message: b[0] >>> 0, type: b[1], iconMenu: Int32Array.from(b[2]), x: b[3], y: b[4], toolTips: Int32Array.from(b[5]) })),
    }));
}

// The phase table (src/event.cpp `table`), as objects: {phase, backName, bCDrom, bLocked, buttons}.
export const eggbertTable = phaseTableOf(rawEggbertTable);
export const blupiTable = phaseTableOf(rawBlupiTable);

export const DEF_TIME_DEMO = 1000;

export function AddCheatCode(pDst, pSrc) {
    if (pDst.length !== 0) pDst += ' / ';
    for (let i = 0; i < pSrc.length; i++) pDst += pSrc[i].toLowerCase();
    return pDst;
}

export class CEvent {
    constructor() {
        // Zero-filled object (the port's NewZeroed), then the constructor.
        this.m_joyIndex = 0;
        this.m_joyID = 0;
        this.m_nbJoy = 0;
        this.m_joyNames = new Array(10).fill('');
        this.m_joyIDList = new Int32Array(10);
        this.m_gamer = 0;
        this.m_textHiliStart = 0;
        this.m_textHiliEnd = 0;
        this.m_textCursorIndex = 0;
        this.m_textInput = '';
        this.m_name = '';
        this.m_names = new Array(10).fill('');
        this.m_bNamesExist = new Int32Array(10);
        this.m_filenameBuffer = new Array(256).fill('');
        this.m_nbFiles = 0;
        this.m_filePageOffset = 0;
        this.m_fileIndex = 0;
        this.m_saveIndex = 0;
        this.m_nbVies = 0;
        this.m_speed = 0;
        this.m_mission = 0;
        this.m_private = 0;
        this.m_multi = 0;
        this.m_phase = 0;
        this.m_index = 0;
        this.m_6d30 = 0;
        this.m_bDrawMap = 0;
        this.m_bPrivate = 0;
        this.m_bMulti = 0;
        this.m_bBuildOfficialMissions = 0;
        this.m_bFullScreen = 0;
        this.m_mouseType = 0;
        this.m_pPixmap = null;
        this.m_pDecor = null;
        this.m_pSound = null;
        this.m_pNetwork = null;
        this.m_pMovie = null;
        this.m_movieToStart = '';
        this.m_phaseAfterMovie = 0;
        this.m_buttons = Array.from({ length: 40 }, () => new CButton());
        this.m_bRunMovie = 0;
        this.m_keyPress = 0;
        this.m_menu = new CMenu();
        this.m_96b4 = 0;
        this.m_oldMousePos = { x: 0, y: 0 };
        this.m_bMousePress = 0;
        this.m_bHili = 0;
        this.m_fileWorld = new Int32Array(10);
        this.m_fileTime = new Int32Array(10);
        this.m_posToolTips = { x: 0, y: 0 };
        this.m_textToolTips = '';
        this.m_textToolTips2 = '';
        this.m_mouseSprite = 0;
        this.m_bWaitMouse = 0;
        this.m_bHideMouse = 0;
        this.m_bDisableMouse = 0;
        this.m_bShowMouse = 0;
        this.m_bMouseRelease = 0;
        this.m_rankCheat = 0;
        this.m_posCheat = 0;
        this.m_bMovie = 0;
        this.m_9950 = 0;
        this.m_bAllMissions = 0;
        this.m_bHiliInfoButton = 0;
        this.m_tryPhase = 0;
        this.m_tryInsertCount = 0;
        this.m_bDemoRec = 0;
        this.m_bDemoPlay = 0;
        this.m_pDemoBuffer = null;
        this.m_demoTime = 0;
        this.m_demoIndex = 0;
        this.m_demoEnd = 0;
        this.m_demoNumber = 0;
        this.m_introTime = 0;
        this.m_bInfoHelp = 0;
        this.m_chatZone = new Array(6).fill('');

        this.bEgames = G.edition === 'eggbert' ? 1 : 0;   // _EGAMES
        // The two editions' phase tables (port/games/sb2/game/event.cpp), chosen by the recognised edition.
        this.table = this.bEgames ? eggbertTable : blupiTable;

        this.m_joyIndex = 0;
        this.m_bFullScreen = 1;
        this.m_mouseType = MOUSETYPEGRA;
        this.m_saveIndex = -1;
        this.m_mission = 1;
        this.m_private = 1;
        this.m_multi = 1;
        this.m_index = -1;
        this.m_rankCheat = -1;
        this.m_speed = 1;
        this.m_bMovie = 1;
        this.m_bHiliInfoButton = 1;
        this.m_menuDecor = new Int32Array(20);   // [0]: the selected menu, [1..11]: the choice in each
        this.m_menuDecor[11] = 1;
        this.m_9984 = 0;
        this.m_nbVies = 3;
        this.m_phase = 0;
        this.m_bPrivate = 0;
        this.m_bMulti = 0;
        this.m_bBuildOfficialMissions = 0;
        this.m_bRunMovie = 0;
        this.m_bMousePress = 0;
        this.m_bHili = 0;
        this.m_oldMousePos.x = 0;
        this.m_oldMousePos.y = 0;
        this.m_mouseSprite = 0;
        this.m_bWaitMouse = 0;
        this.m_bHideMouse = 0;
        this.m_bDisableMouse = 0;
        this.m_bShowMouse = 0;
        this.m_bMouseRelease = 0;
        this.m_posCheat = 0;
        this.m_bAllMissions = 0;
        this.m_movieToStart = '';
        this.m_bDemoRec = 0;
        this.m_bDemoPlay = 0;
        this.m_pDemoBuffer = null;
        this.m_demoTime = 0;
        this.m_keyPress = 0;
    }

    /** ~CEvent */
    destroy() { this.WriteInfo(this.m_gamer); }

    OutputNetDebug(str) {
        if (this.m_pDecor.GetNetDebug()) {
            const file = G.vfs.fopen('debug.txt', 'ab');
            if (file) {
                const bytes = new Uint8Array(str.length);
                for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff;
                file.fwrite(bytes, 1, bytes.length);
                file.fclose();
            }
        }
    }

    // Returns the mouse position (GetCursorPos + ScreenToClient; headless: the frame's centre).
    GetMousePos() {
        if (G.host && G.host.getMouse) return G.host.getMouse();
        return { x: (LXIMAGE / 2) | 0, y: (LYIMAGE / 2) | 0 };
    }

    SetFullScreen(bFullScreen) { this.m_bFullScreen = bFullScreen; }

    // Initializes the mouse type.
    SetMouseType(mouseType) { this.m_mouseType = mouseType; }

    Create(hInstance, hWnd, pPixmap, pDecor, pSound, pNetwork, pMovie) {
        this.m_pPixmap = pPixmap;
        this.m_pDecor = pDecor;
        this.m_pSound = pSound;
        this.m_pNetwork = pNetwork;
        this.m_pMovie = pMovie;
        this.m_gamer = 1;
        this.ReadInfo(1);
    }

    GetButtonIndex(button) {
        let i = 0;
        const buttons = this.table[this.m_index].buttons;
        while (buttons[i].message !== 0) {
            if ((button >>> 0) === buttons[i].message) return i;
            i++;
        }
        return -1;
    }

    GetState(button) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return 0;
        return this.m_buttons[index].GetState();
    }

    SetState(button, state) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetState(state);
    }

    GetEnable(button) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return 0;
        return 0;
    }

    SetEnable(button, bEnable) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetEnable(bEnable);
    }

    SetDemo(button, bDemo) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetDemo(bDemo);
    }

    SetHide(button, bHide) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetHide(bHide);
    }

    GetMenu(button) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return 0;
        return this.m_buttons[index].GetMenu();
    }

    SetMenu(button, menu) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetMenu(menu);
    }

    SetIconMenu(button, pIcons, nbMenu) {
        const index = this.GetButtonIndex(button);
        if (index < 0) return;
        this.m_buttons[index].SetIconMenu(pIcons, nbMenu);
    }

    // Restore the game after activation in fullScreen mode.
    RestoreGame() {
        if (this.m_phase !== WM_PHASE_PLAY && this.m_phase !== WM_PHASE_PLAYTEST) {
            this.HideMouse(0);
            this.WaitMouse(1);
            this.WaitMouse(0);
            return;
        }
        this.DisableMouse(1);
    }

    FlushInput() {
        this.m_keyPress = 0;
        this.m_pDecor.KeyChange(0);
    }

    ReadInput() {
        if (this.m_bMulti) this.m_pDecor.TreatNetData();

        if (this.m_joyIndex === 0 || this.m_bDemoPlay) {
            this.m_pDecor.SetJoystickEnable(0);
            return;
        }
        const info = { pbHelico: 0, pbJeep: 0, pbSkate: 0, pbNage: 0 };
        this.m_pDecor.GetBlupiInfo(info);
        const bHelicopter = info.pbHelico, bCar = info.pbJeep, bSkateboard = info.pbSkate;
        let bAllowDiagonalDown = 1;
        if (bHelicopter || bCar || bSkateboard) bAllowDiagonalDown = 0;

        const joy = G.host && G.host.joyGetPosEx ? G.host.joyGetPosEx(this.m_joyID) : null;
        if (joy) {   // JOYERR_NOERROR
            let k = 0;
            if (joy.x < 16384) k = KEY_LEFT;
            if (joy.x > 49152) k |= KEY_RIGHT;
            if (k === KEY_NONE && joy.y < 16384) k = KEY_UP;
            if ((k === KEY_NONE || bAllowDiagonalDown) && joy.y > 49152) k |= KEY_DOWN;
            const buttons = joy.buttons & 0xff;
            if (buttons & JOY_BUTTON1) k = (k & ~(KEY_DOWN | KEY_UP)) | KEY_JUMP;
            if (buttons & JOY_BUTTON2) {
                if (bSkateboard) k = (k & ~(KEY_DOWN | KEY_UP)) | KEY_JUMP;
                else k = (k & ~KEY_DOWN) | KEY_UP | KEY_JUMP;
            }
            if (buttons & JOY_BUTTON3) {
                if (bHelicopter) k = k | KEY_DOWN;
                else if (bSkateboard) k = (k & ~(KEY_DOWN | KEY_UP)) | KEY_JUMP;
                else k = k | KEY_DOWN | KEY_JUMP;
                k &= ~KEY_UP;
            }
            if (buttons & JOY_BUTTON4) k = (k & ~(KEY_DOWN | KEY_UP)) | KEY_FIRE;
            this.m_keyPress = k;
            this.m_pDecor.KeyChange(this.m_keyPress);
            this.m_pDecor.SetJoystickEnable(1);
        }
    }

    NetCreate(provider) {
        this.MouseRelease();
        const created = this.m_pNetwork.CreateProvider(provider);
        this.MouseCapture();
        return created;
    }

    NetEnumSessions() {
        this.MouseRelease();
        const enumSess = this.m_pNetwork.EnumSessions();
        this.MouseCapture();
        return enumSess;
    }

    CreateButtons() {
        const bMinimizeRedraw = 0;
        const buttons = this.table[this.m_index].buttons;
        for (let i = 0; buttons[i].message !== 0; i++) {
            const b = buttons[i];
            const pos = { x: b.x, y: b.y };
            this.m_buttons[i].Create(null, this.m_pPixmap, this.m_pSound, pos, b.type, bMinimizeRedraw, b.message);
            let nbMenu = b.iconMenu[0];
            if (!this.m_bBuildOfficialMissions && this.m_phase === WM_PHASE_BUILD && b.message === WM_DECOR11) nbMenu -= 6;   // official-mission objects hidden
            this.m_buttons[i].SetIconMenu(b.iconMenu.subarray(1), nbMenu);
            this.m_buttons[i].SetToolTips(b.toolTips.subarray(1), b.toolTips[0]);
        }
        return 1;
    }

    NetAdjustLobbyButtons() {
        let allReady = 1;
        let nbReady = 0;
        let button = WM_BUTTON11;
        const players = this.m_pNetwork.m_players;
        do {
            const p = players[button - WM_BUTTON11];
            if (p.bIsPresent) {
                this.SetHide(button - 10, 0);
                this.SetHide(button, 0);
                if (p.dpid === this.m_pNetwork.m_dpid && !p.ready) this.SetEnable(button - 10, 1);
                else this.SetEnable(button - 10, 0);
                if (p.dpid === this.m_pNetwork.m_dpid) this.SetEnable(button, 1);
                else this.SetEnable(button, 0);
                let icon = p.team + 108;
                this.SetIconMenu(button - 10, [icon], 1);
                if (p.ready) {
                    icon = 91;
                    this.SetIconMenu(button, [icon], 1);
                    ++nbReady;
                } else {
                    icon = 90;
                    this.SetIconMenu(button, [icon], 1);
                    allReady = 0;
                }
            } else {
                this.SetHide(button - 10, 1);
                this.SetHide(button, 1);
            }
            button++;
        } while (button - WM_BUTTON11 < MAXNETPLAYER);

        if (this.m_pNetwork.IsHost()) {
            this.NetAdjustLobbyHostButtons(allReady, nbReady);
            if (allReady && nbReady > 1) this.SetEnable(WM_PHASE_DP_STARTMULTI, 1);
            else this.SetEnable(WM_PHASE_DP_STARTMULTI, 0);
        } else {
            this.SetHide(WM_PREV, 1);
            this.SetHide(WM_NEXT, 1);
            this.SetHide(WM_PHASE_DP_STARTMULTI, 1);
        }
    }

    /** The host's map buttons in the lobby (the !(_DEMO || _VALUE) arm; the demos override it). */
    NetAdjustLobbyHostButtons(allReady, nbReady) {
        if (this.m_multi > 1 && !(allReady && nbReady > 1)) this.SetEnable(WM_PREV, 1);
        else this.SetEnable(WM_PREV, 0);
        if (this.m_multi < 12 && !(allReady && nbReady > 1)) this.SetEnable(WM_NEXT, 1);
        else this.SetEnable(WM_NEXT, 0);
    }

    ChangePause(bPause, bMulti) {
        this.m_pDecor.ChangePause(bPause);
        if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
            if (bPause) this.m_pSound.SuspendMusic();
            else this.m_pSound.RestartMusic();
        }
        if (this.m_bMulti && bMulti) {
            const data = new Uint8Array([3, PK_PAUSE, bPause & 0xff]);
            this.m_pNetwork.Send(data, 3, DPSEND_GUARANTEED);
        }
    }

    NetSendLobby() {
        const data = new Uint8Array(132);
        const dv = new DataView(data.buffer);
        dv.setInt16(2, this.m_multi, true);
        data[0] = 132;
        data[1] = MESS_LOBBY;
        data.set(this.m_pNetwork.playersBytes(), 4);
        this.m_pNetwork.Send(data, 132, DPSEND_GUARANTEED);
    }

    NetSearchPlayer(dpid) {
        for (let i = 0; i < MAXNETPLAYER; i++) {
            const p = this.m_pNetwork.m_players[i];
            if (p.bIsPresent && dpid === p.dpid) return i;
        }
        return -1;
    }

    NetStartPlay() {
        this.OutputNetDebug('CEvent::NetStartPlay\r\n');

        if (this.m_pNetwork.IsHost()) {
            const data = new Uint8Array([2, MESS_START]);
            this.m_pNetwork.Send(data, 2, DPSEND_GUARANTEED);
            this.OutputNetDebug('Sending MESS_START\r\n');
        }
        this.m_pDecor.SetTeam(0);

        for (let i = 0; i < MAXNETPLAYER; i++) {
            const p = this.m_pNetwork.m_players[i];
            if (p.bIsPresent && this.m_pNetwork.m_dpid === p.dpid) {
                this.m_pDecor.SetTeam(p.team);
                this.OutputNetDebug(sprintf('color=%d\r\n', p.team));
                break;
            }
        }
        this.m_bMulti = 1;
        this.m_bPrivate = 0;
        this.m_pDecor.SetMulti(1);
    }

    NetSendBarePacket(message, data) {
        const packet = new Uint8Array(4);
        packet[0] = 4;
        packet[1] = message & 0xff;
        new DataView(packet.buffer).setInt16(2, data, true);
        this.m_pNetwork.Send(packet, 4, DPSEND_GUARANTEED);
    }

    NetDraw() { this.m_pDecor.DrawMap(1, this.NetSearchPlayer(this.m_pNetwork.m_dpid)); }

    DrawMap() { this.m_pDecor.DrawMap(1, this.NetSearchPlayer(this.m_pNetwork.m_dpid)); }

    // Dessine une texte multi-lignes centré.
    DrawTextCenter(res, x, y, font = 0) {
        const text = LoadString(res, 100);
        DrawTextCenterAt(this.m_pPixmap, { x, y }, text, font);
    }

    /** The title screen's version label (the !(_VALUE || _DEMO) arm; the demos override it). */
    DrawVersion() {
        DrawText(this.m_pPixmap, { x: 414, y: 446 }, VERSION_TEXT(), FONTLITTLE);
    }

    // Dessine tous les boutons de la phase en cours.
    DrawButtons() {
        let pos = { x: 0, y: 0 };
        let res, text, lg, world, volume, bEnable;
        const px = this.m_pPixmap;

        // Speedy Blupi 2 has no timed introduction screens; Eggbert 2 draws nothing over its own.
        if (this.m_phase !== WM_PHASE_INSERT &&
            (!this.bEgames || (this.m_phase !== WM_PHASE_INTRO1 && this.m_phase !== WM_PHASE_INTRO2)) &&
            this.m_phase !== WM_PHASE_BYE) {
            text = '';
            if (this.m_bBuildOfficialMissions) text = AddCheatCode(text, cheat_code[0]);
            if (this.m_bAllMissions) text = AddCheatCode(text, cheat_code[1]);
            if (this.m_pDecor.GetSuperBlupi()) text = AddCheatCode(text, cheat_code[3]);
            if (this.m_pDecor.GetDrawSecret()) text = AddCheatCode(text, cheat_code[11]);
            if (this.m_pDecor.GetNetPacked()) text = AddCheatCode(text, cheat_code[19]);
            if (!this.m_pDecor.GetNetMovePredict()) text = AddCheatCode(text, cheat_code[21]);
            text = this.m_pDecor.OutputNetDebug(text);
            pos.x = 2;
            pos.y = 2;

            if (this.m_phase !== WM_PHASE_PLAY && this.m_phase !== WM_PHASE_PLAYTEST && this.m_phase !== WM_PHASE_BUILD) {
                const rect = { left: pos.x, right: 302, top: pos.y, bottom: 14 };
                px.DrawPart(-1, CHBACK, pos, rect, 1, 0);   // dessine le fond
            }
            DrawTextLeft(px, pos, text, FONTLITTLE);
        }

        if (this.m_phase === WM_PHASE_INIT) this.DrawVersion();

        if (this.m_phase === WM_PHASE_GAMER) {
            // Optional edition text, alongside VERSION_TEXT (the port's catalogue).
            const credit = G.language ? G.language.credit() : '';
            if (credit.length) DrawText(px, { x: 510, y: 465 }, credit, FONTLITTLE);
            res = LoadString(TX_CHOOSEGAMER, 100);
            pos.x = LXIMAGE / 2 - ((GetTextWidth(res) / 2) | 0);
            pos.y = 26;
            DrawTextLeft(px, pos, res, FONTGOLD);
            pos.x = 110;
            pos.y = 69;
            let i = MAXGAMER;
            do {
                DrawText(px, pos, this.m_names[MAXGAMER - i], FONTWHITE);
                pos.y += DIMBUTTONY;
            } while (--i > 0);
            this.SetEnable(WM_PHASE_CLEARGAMER, this.m_bNamesExist[this.m_gamer - 1]);
        }

        if (this.m_phase === WM_PHASE_CREATE) {
            res = LoadString(TX_MULTI_CREATE, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 103 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            res = LoadString(TX_MULTI_GNAME, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 190 };
            DrawTextLeft(px, pos, res, FONTWHITE);
            pos = { x: LXIMAGE / 2, y: 232 };
            this.PutTextInputBox(pos);
            if (this.m_textInput.length === 0) this.SetEnable(WM_PHASE_DP_DOCREATE, 0);
            else this.SetEnable(WM_PHASE_DP_DOCREATE, 1);
        }

        if (this.m_phase === WM_PHASE_NAMEGAMER) {
            res = LoadString(TX_CHOOSEGAMER, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 102 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            res = LoadString(TX_WRITENAME, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 190 };
            DrawTextLeft(px, pos, res, FONTWHITE);
            pos = { x: LXIMAGE / 2, y: 232 };
            this.PutTextInputBox(pos);
        }

        if (this.m_phase === WM_PHASE_NAMEDESIGN) {
            res = LoadString(TX_DESIGNMISSION, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 103 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            res = LoadString(TX_NAMEOFMISSION, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 190 };
            DrawTextLeft(px, pos, res, FONTWHITE);
            pos = { x: LXIMAGE / 2, y: 232 };
            this.PutTextInputBox(pos);
        }

        if (this.m_phase === WM_PHASE_CLEARGAMER) {
            res = LoadString(TX_CHOOSEGAMER, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 102 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            res = LoadString(TX_DISCARDGAME, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 210 };
            DrawTextLeft(px, pos, res, FONTWHITE);
            res = this.m_name + ' ?';
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 230 };
            DrawTextLeft(px, pos, res, FONTWHITE);
        }

        if (this.m_phase === WM_PHASE_CLEARDESIGN) {
            res = LoadString(TX_DESIGNMISSION, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 104 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            res = LoadString(TX_DELETEMISSION, 100);
            text = sprintf(res, this.GetWorld());
            lg = GetTextWidth(text, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 210 };
            DrawTextLeft(px, pos, text, FONTWHITE);
            res = this.m_pDecor.GetMissionTitle();
            if (res.length === 0) res = LoadString(TX_NONAME, 100);
            res += ' ?';
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 230 };
            DrawTextLeft(px, pos, res, FONTWHITE);
        }

        if (this.m_phase === WM_PHASE_SETUP || this.m_phase === WM_PHASE_SETUPp) {
            volume = this.m_pSound.GetAudioVolume();
            bEnable = 1;
            if (volume === 0 || !this.m_pSound.GetEnable()) bEnable = 0;
            this.SetEnable(WM_BUTTON1, bEnable);
            bEnable = 1;
            if (volume >= 20 || !this.m_pSound.GetEnable()) bEnable = 0;
            this.SetEnable(WM_BUTTON2, bEnable);

            volume = this.m_pSound.GetMidiVolume();
            bEnable = 1;
            if (volume === 0 || !this.m_pSound.GetEnable()) bEnable = 0;
            this.SetEnable(WM_BUTTON3, bEnable);
            bEnable = 1;
            if (volume >= 20 || !this.m_pSound.GetEnable()) bEnable = 0;
            this.SetEnable(WM_BUTTON4, bEnable);

            for (let i = 0; i < 6; ++i) this.SetState(WM_BUTTON7 + i, this.m_joyIndex === i ? 1 : 0);
            if (!this.m_pPixmap.GetBenchmarkSuccess()) {
                this.SetEnable(WM_BUTTON6, 0);
                this.SetEnable(WM_BUTTON14, 0);
            }
            this.SetState(WM_BUTTON5, this.m_pPixmap.GetTrueColorBack() ? 0 : 1);
            this.SetState(WM_BUTTON6, this.m_pPixmap.GetTrueColorBack() ? 1 : 0);
            this.SetState(WM_BUTTON13, this.m_pPixmap.GetTrueColorDecor() ? 0 : 1);
            this.SetState(WM_BUTTON14, this.m_pPixmap.GetTrueColorDecor() ? 1 : 0);
        }

        const buttons = this.table[this.m_index].buttons;
        for (let i = 0; buttons[i].message !== 0; i++) this.m_buttons[i].Draw();

        if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
            if (this.m_pDecor.GetPause()) {
                if (this.m_pDecor.GetTime() % 20 < 15) this.DrawTextCenter(TX_PAUSE, LXIMAGE / 2, LYIMAGE / 2, 0);
            } else {
                if (this.m_bDemoRec) {
                    res = LoadString(TX_DEMOREC, 100);
                    DrawTextLeft(px, { x: 10, y: 10 }, res, FONTGOLD);
                }
                if (this.m_bDemoPlay) {
                    res = LoadString(TX_DEMOPLAY, 100);
                    DrawTextLeft(px, { x: 10, y: 10 }, res, FONTGOLD);
                }
            }
            pos = { x: 64, y: LYIMAGE - DIMTEXTY + 1 };
            if (this.m_speed > 1) {
                res = sprintf('x%d', this.m_speed);
                DrawTextLeft(px, pos, res, FONTWHITE);
            }
        }
        if (this.m_phase === WM_PHASE_STOP) {
            res = LoadString(TX_GAMEPAUSE, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0) - 1, y: 103 };
            DrawTextLeft(px, pos, res, FONTGOLD);
        }
        if (this.m_phase === WM_PHASE_HELP) {
            res = LoadString(TX_HELP, 100);
            lg = GetTextWidth(res, 0);
            pos = { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 65 };
            DrawTextLeft(px, pos, res, FONTGOLD);
            // German builds: each description on its own line under its key (LANGUAGE_DE).
            const de = LANGUAGE_DE;   // 0 in the SB2 port
            let y = 140 - 20 * de;
            for (let j = 601; j < 625; j += 3) {
                pos = { x: 110, y };
                if (this.m_joyIndex === 0) res = LoadString(j - 1, 100);
                else res = LoadString(j, 100);
                DrawTextLeft(px, pos, res, FONTGOLD);
                pos.x = 230 - 70 * de;
                y += 13 * de;
                pos.y = y;
                res = LoadString(j + 1, 100);
                DrawTextLeft(px, pos, res, FONTWHITE);
                y += 20 - 2 * de;
            }
        }
        if (this.m_phase === WM_PHASE_MUSIC) {
            res = LoadString(TX_MUSIC, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 84 }, res, FONTGOLD);
        }
        if (this.m_phase === WM_PHASE_REGION) {
            res = LoadString(TX_REGION, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 26 }, res, FONTGOLD);
        }
        if (this.m_phase === WM_PHASE_INFO) {
            res = LoadString(TX_DESIGNMISSION, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 37 }, res, 0);
            if (this.m_bDrawMap) px.DrawIcon(-1, 8, 0, { x: 148, y: 96 }, 0, 0);
            res = LoadString(TX_MISSNUM, 100);
            world = this.m_bPrivate ? this.m_private : this.m_mission;
            text = sprintf(res, world);
            lg = GetTextWidth(text, 0);
            DrawTextLeft(px, { x: 250 - ((lg / 2) | 0), y: 106 }, text, 1);
            res = this.m_pDecor.GetMissionTitle();
            if (res.length === 0) res = LoadString(TX_NONAME, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: 250 - ((lg / 2) | 0), y: 269 }, res, 0);
        }
        if (this.m_phase === WM_PHASE_LOST || this.m_phase === WM_PHASE_LOSTDESIGN || this.m_phase === WM_PHASE_LOSTMULTI) {
            res = LoadString(TX_LOST1 + this.GetWorld() % 5, 100);
            DrawTextLeft(px, { x: 50, y: 424 }, res, FONTWHITE);
        }
        if (this.m_phase === WM_PHASE_WIN || this.m_phase === WM_PHASE_WINDESIGN || this.m_phase === WM_PHASE_WINMULTI) {
            this.DrawWinExtra();
            res = LoadString(TX_WIN1 + this.GetWorld() % 5, 100);
            DrawTextLeft(px, { x: 50, y: 424 }, res, FONTWHITE);
        }
        if (this.m_phase === WM_PHASE_LASTWIN) {
            res = this.m_bPrivate ? LoadString(TX_LASTWIN3, 100) : LoadString(TX_LASTWIN2, 100);
            DrawTextLeft(px, { x: 60, y: 443 }, res, 0);
        }
        if (this.m_phase === WM_PHASE_SETUP || this.m_phase === WM_PHASE_SETUPp) {
            res = LoadString(TX_SETTING, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 34 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 70, y: 80 }, LoadString(TX_SOUNDVOL, 100), FONTWHITE);
            DrawTextLeft(px, { x: 70, y: 190 }, LoadString(TX_MUSICVOL, 100), FONTWHITE);
            DrawTextLeft(px, { x: 70, y: 300 }, LoadString(0xa4, 100), FONTWHITE);   // SB2 colour-depth label
            this.DrawSetupExtra1();
            DrawTextLeft(px, { x: 370, y: 80 }, LoadString(TX_INPUT, 100), FONTWHITE);
            DrawTextLeft(px, { x: 160, y: 122 }, sprintf('%d', this.m_pSound.GetAudioVolume()), FONTWHITE);
            DrawTextLeft(px, { x: 160, y: 232 }, sprintf('%d', this.m_pSound.GetMidiVolume()), FONTWHITE);
            this.DrawSetupExtra2();
            DrawTextLeft(px, { x: 420, y: 122 }, LoadString(TX_BUTTON_SETUP7, 100), FONTWHITE);
            res = LoadString(TX_BUTTON_SETUP8, 100);
            pos = { x: 420, y: 162 };
            for (let i = 0; i < this.m_nbJoy; i++) {
                DrawTextLeft(px, pos, this.m_joyNames[i], FONTWHITE);
                pos.y += 40;
            }
        }
        if (this.m_phase === WM_PHASE_SERVICE) {
            res = LoadString(0xef, 100);
            lg = GetTextWidth(res);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 31 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 140, y: 79 }, LoadString(0xf0, 100), FONTWHITE);
            pos = { x: 190, y: 122 };
            this.m_nbFiles = this.m_pNetwork.GetNbProviders();
            for (let i = 0; i < this.m_nbFiles && i < 6; i++) {
                if (this.m_filePageOffset + i >= this.m_nbFiles) break;
                text = ellipsis(this.m_pNetwork.GetProviderName(this.m_filePageOffset + i), 45);
                DrawTextLeft(px, pos, text, ((this.m_fileIndex !== i + this.m_filePageOffset ? 1 : 0) - 1) & 2);
                pos.y += 40;
            }
        }
        if (this.m_phase === WM_PHASE_SESSION) {
            res = LoadString(0xf3, 100);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((GetTextWidth(res) / 2) | 0), y: 31 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 120, y: 79 }, LoadString(0xf4, 100), FONTWHITE);
            pos = { x: 170, y: 122 };
            this.m_nbFiles = this.m_pNetwork.GetNbSessions();
            for (let i = 0; i < this.m_nbFiles && i < 6; i++) {
                if (this.m_filePageOffset + i >= this.m_nbFiles) break;
                text = ellipsis(this.m_pNetwork.GetSessionName(this.m_filePageOffset + i), 50);
                DrawTextLeft(px, pos, text, ((this.m_fileIndex !== i + this.m_filePageOffset ? 1 : 0) - 1) & 2);
                pos.y += 40;
            }
        }
        if (this.m_phase === WM_PHASE_MULTI) {
            res = LoadString(0xfd, 100);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((GetTextWidth(res) / 2) | 0), y: 32 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 130, y: 82 }, LoadString(0xfe, 100), FONTWHITE);
            DrawTextLeft(px, { x: 288, y: 82 }, LoadString(0x11e, 100), FONTWHITE);
            DrawTextLeft(px, { x: 80, y: 301 }, LoadString(0x100, 100), FONTWHITE);
            if (this.m_bDrawMap) px.DrawIcon(-1, 8, 0, { x: 377, y: 75 });
            res = LoadString(0xff, 100);
            text = sprintf(res, this.m_multi);
            DrawTextLeft(px, { x: 479 - ((GetTextWidth(text) / 2) | 0), y: 217 }, text, FONTWHITE);
            pos = { x: 130, y: 110 };
            for (let i = 0; i < MAXNETPLAYER; i++) {
                const p = this.m_pNetwork.m_players[i];
                if (p.bIsPresent) DrawTextLeft(px, pos, p.name, FONTWHITE);
                pos.y += 42;
            }
            pos = { x: 80, y: 323 };
            for (let i = 0; i < MAXCHAT; i++) {
                if (this.m_chatZone[i].length !== 0) DrawText(px, pos, this.m_chatZone[i], FONTLITTLE);
                pos.y += DIMLITTLEY;
            }
            this.PutTextInputBox({ x: 221, y: 418 });
            if (this.m_textInput.length === 0) this.SetEnable(WM_BUTTON20, 0);
            else this.SetEnable(WM_BUTTON20, 1);
        }
        if (this.m_phase === WM_PHASE_READDESIGN) {
            res = LoadString(TX_OPENMISS, 100);
            lg = GetTextWidth(res, 0);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 31 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 190, y: 79 }, LoadString(TX_CONTENT, 100), FONTWHITE);
            pos = { x: 240, y: 122 };
            for (let i = 0; i < this.m_nbFiles && i < 6; i++) {
                if (this.m_filePageOffset + i >= this.m_nbFiles) break;
                text = ellipsis(this.m_filenameBuffer[this.m_filePageOffset + i], 26);
                DrawTextLeft(px, pos, text, ((this.m_fileIndex !== i + this.m_filePageOffset ? 1 : 0) - 1) & 2);
                pos.y += 40;
            }
        }
        if (this.m_phase === WM_PHASE_WRITEDESIGN) {
            res = LoadString(0xa1, 100);
            DrawTextLeft(px, { x: LXIMAGE / 2 - ((GetTextWidth(res) / 2) | 0), y: 32 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 190, y: 79 }, LoadString(0xc2, 100), FONTWHITE);
            pos = { x: 190, y: 107 };
            for (let i = 0; i < this.m_nbFiles && i < 12; i++) {
                if (this.m_filePageOffset + i >= this.m_nbFiles) break;
                text = ellipsis(this.m_filenameBuffer[this.m_filePageOffset + i], 32);
                DrawTextLeft(px, pos, text, FONTWHITE);
                pos.y += DIMTEXTY;
            }
            this.PutTextInputBox({ x: 320, y: 333 });
        }
        if (this.m_phase === WM_PHASE_GAMEREAD || this.m_phase === WM_PHASE_GAMEREADp || this.m_phase === WM_PHASE_GAMEWRITE) {
            if (this.m_phase === WM_PHASE_GAMEWRITE) res = LoadString(TX_SAVE_CGAME, 100);
            else res = LoadString(TX_LOAD_CGAME, 100);
            DrawTextLeft(px, { x: 415 - ((GetTextWidth(res) / 2) | 0), y: 31 }, res, FONTGOLD);
            DrawTextLeft(px, { x: 280, y: 78 }, LoadString(0x10f, 100), FONTWHITE);
            pos = { x: 330, y: 122 };
            for (let i = 0; i < MAXSAVE; i++) {
                const numberPos = { x: 296, y: pos.y };
                DrawTextLeft(px, numberPos, sprintf('%d', i + 1), this.m_fileIndex === i ? FONTGOLD : FONTWHITE);

                // manually split the string into two draw calls if it contains a newline
                const name = this.m_filenameBuffer[i];
                const nl = name.indexOf('\n');
                if (nl < 0) {
                    DrawTextLeft(px, pos, name, ((this.m_fileIndex !== i ? 1 : 0) - 1) & 2);
                    pos.y += DIMBUTTONY;
                } else {
                    text = name.slice(0, nl);
                    pos.y -= (DIMTEXTY / 2) | 0;
                    DrawTextLeft(px, pos, text, this.m_fileIndex === i ? FONTSELECTED : FONTWHITE);
                    pos.y += DIMTEXTY;
                    DrawTextLeft(px, pos, name.slice(nl + 1), this.m_fileIndex === i ? FONTSELECTED : FONTWHITE);
                    pos.y += DIMBUTTONY - ((DIMTEXTY / 2) | 0);
                }
            }
            if (this.m_fileIndex >= 0) {
                if (this.m_bNamesExist[this.m_fileIndex]) px.DrawIcon(-1, 8, 0, { x: 19, y: 149 });
            }
        }
        if (this.m_phase === WM_PHASE_BYE) {
            const ids = this.ByeTextIds();
            for (const [id, y] of [[ids[0], 20], [ids[1], 40], [ids[2], 430], [ids[3], 450]]) {
                res = LoadString(id, 100);
                lg = GetTextWidth(res);
                DrawTextLeft(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y }, res, FONTGOLD);
            }
        }
        if (this.m_phase === WM_PHASE_INSERT) this.DrawTextCenter(TX_INSERT, LXIMAGE / 2, 20);

        if (this.m_textToolTips.length !== 0) {
            DrawTextLeft(px, this.m_posToolTips, this.m_textToolTips, FONTWHITE);
            if (this.m_textToolTips2.length !== 0) {
                DrawTextLeft(px, { x: this.m_posToolTips.x, y: this.m_posToolTips.y + 14 }, this.m_textToolTips2, FONTGOLD);
            }
        }
        return 1;
    }

    MousePosToSprite(pos) {
        let sprite = SPRITE_POINTER;
        if (this.m_phase !== WM_PHASE_PLAY && this.m_phase !== WM_PHASE_PLAYTEST && this.m_phase !== WM_PHASE_BUILD) {
            if ((this.bEgames && (this.m_phase === WM_PHASE_INTRO1 || this.m_phase === WM_PHASE_INTRO2)) || this.m_phase === WM_PHASE_BYE) sprite = SPRITE_POINTER;
            else if (!this.MouseOnButton(pos)) sprite = SPRITE_ARROW;
        }
        if (this.m_bWaitMouse) sprite = SPRITE_WAIT;
        if (this.m_bHideMouse) sprite = SPRITE_EMPTY;
        if (this.m_bDisableMouse) sprite = SPRITE_DISABLE;
        return sprite;
    }

    MouseSprite(pos) {
        this.m_mouseSprite = this.MousePosToSprite(pos);
        this.m_pPixmap.SetMousePosSprite(pos, this.m_mouseSprite, this.m_bDemoPlay);
        ChangeSprite(this.m_mouseSprite);
    }

    WaitMouse(bWait) {
        this.m_bWaitMouse = bWait;
        if (bWait) this.m_mouseSprite = SPRITE_WAIT;
        else this.m_mouseSprite = this.MousePosToSprite(this.GetMousePos());
        this.m_pPixmap.SetMouseSprite(this.m_mouseSprite, this.m_bDemoPlay);
        ChangeSprite(this.m_mouseSprite);
    }

    HideMouse(bHide) {
        this.m_bHideMouse = bHide;
        this.m_bDisableMouse = 0;
        if (bHide) this.m_mouseSprite = SPRITE_EMPTY;
        else this.m_mouseSprite = this.MousePosToSprite(this.GetMousePos());
        this.m_pPixmap.SetMouseSprite(this.m_mouseSprite, this.m_bDemoPlay);
        ChangeSprite(this.m_mouseSprite);
    }

    DisableMouse(bDisable) {
        this.m_bDisableMouse = bDisable;
        if (bDisable) this.m_mouseSprite = SPRITE_DISABLE;
        else this.m_mouseSprite = this.MousePosToSprite(this.GetMousePos());
        this.m_pPixmap.SetMouseSprite(this.m_mouseSprite, this.m_bDemoPlay);
        ChangeSprite(this.m_mouseSprite);
    }

    EventButtons(message, wParam, lParam) {
        const pos = ConvLongToPos(lParam);
        this.m_textToolTips = '';
        this.m_textToolTips2 = '';
        this.m_posToolTips.x = -1;
        const buttons = this.table[this.m_index].buttons;
        if (this.m_phase !== WM_PHASE_PLAY && this.m_phase !== WM_PHASE_PLAYTEST && buttons[0].message) {
            let i = 0;
            while (buttons[i].message !== 0) {
                let res = this.m_buttons[i].GetToolTips(pos);
                if (res !== -1) {
                    if (res < 0) {
                        this.m_textToolTips2 = LoadString(TX_NOTINDEMO, 50);
                        res = -res;
                        pos.y -= 12;
                    }
                    this.m_textToolTips = LoadString(res, 50);
                    const lg = GetTextWidth(this.m_textToolTips);
                    pos.x += 10;
                    pos.y += 20;
                    if (pos.x > LXIMAGE - lg) pos.x = LXIMAGE - lg;
                    if (pos.y > LYIMAGE - 14) pos.y = LYIMAGE - 14;
                    this.m_posToolTips = pt(pos);
                    break;
                }
                i++;
            }
        }
        let i = 0;
        while (buttons[i].message !== 0) {
            if (this.m_buttons[i].TreatEvent(message, wParam, lParam)) return 1;
            i++;
        }
        if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
            if (this.m_menu.TreatEvent(message, wParam, lParam)) return 1;
        }
        return 0;
    }

    MouseOnButton(pos) {
        // The port enters the first phase with m_index set (PortFirstPhaseIndex); never -1 here.
        const buttons = this.table[this.m_index].buttons;
        let i = 0;
        while (buttons[i].message !== 0) {
            if (this.m_buttons[i].MouseOnButton(pos)) return 1;
            i++;
        }
        return 0;
    }

    SearchPhase(phase) {
        let i = 0;
        while (this.table[i].phase !== 0) {
            if (this.table[i].phase === (phase >>> 0)) return i;
            i++;
        }
        return -1;
    }

    GetWorld() {
        if (this.m_bPrivate) return this.m_private;
        if (this.m_bMulti) return this.m_multi + 200;
        return this.m_mission;
    }

    IsPrivate() { return this.m_bPrivate; }
    IsMulti() { return this.m_bMulti; }

    GetWorldGroup() {
        if (this.m_mission % 10 !== 0 && this.m_mission !== 99) this.m_mission = ((this.m_mission / 10) | 0) * 10;
        else this.m_mission = 1;
    }

    SetMission(index) {
        if (this.m_bPrivate) this.m_private = index;
        else if (this.m_bMulti) this.m_multi = index;
        else this.m_mission = index;
    }

    // REQUIRE_CD is 0 in the SB2 port: no CD check.
    CheckWorld1() { return 1; }

    // Very rough code, needs improvement
    ChangePhase(phase) {
        phase >>>= 0;
        let i, j, num, str, text, res, bEnable, bHide;

        this.OutputNetDebug(sprintf('CEvent::ChangePhase [Begin] --- %d\r\n', phase - WM_USER));
        if (this.bEgames ? phase === WM_PHASE_BYE : phase === WM_PHASE_DOQUIT) {
            PostMessage(null, WM_CLOSE, 0, 0);
            return 1;
        }
        this.m_pDecor.SetDemoPlay(this.m_bDemoPlay);
        if (this.m_mouseType === MOUSETYPEGRA && this.m_bFullScreen) this.m_bShowMouse = 0;
        if (phase === WM_PHASE_QUITPLAYTEST) {
            this.m_pDecor.Read(this.m_gamer, 999, 1);
            phase = WM_PHASE_BUILD;
        }

        if (!this.m_bDemoPlay && (phase !== WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAY) &&
            phase !== WM_PHASE_STOP && phase !== WM_PHASE_SETUPp && phase !== WM_PHASE_HELP &&
            phase !== WM_PHASE_GAMEREAD && phase !== WM_PHASE_GAMEREADp && phase !== WM_PHASE_GAMEWRITE) {
            this.m_pSound.StopMusic();
        }

        this.m_textToolTips = '';
        this.m_posToolTips.x = -1;
        this.m_pDecor.ChangePause(0);
        this.m_bHili = 0;
        this.m_9984 = 0;
        this.m_bInfoHelp = 0;

        if (this.m_bMulti && phase !== WM_PHASE_PLAY && phase !== WM_PHASE_QUITPLAY && phase !== WM_PHASE_STOP &&
            phase !== WM_PHASE_SETUPp && phase !== WM_PHASE_HELP && phase !== WM_PHASE_GAMEREAD &&
            phase !== WM_PHASE_GAMEREADp && phase !== WM_PHASE_GAMEWRITE) {
            this.m_pNetwork.Close();
            this.m_bMulti = 0;
            this.m_pDecor.SetMulti(0);
        }

        if (phase === WM_PHASE_INIT) this.m_demoTime = 0;
        // The introduction timer is Eggbert 2's only.
        if (this.bEgames && (phase === WM_PHASE_INTRO1 || phase === WM_PHASE_INTRO2)) this.m_introTime = 0;
        if (phase === WM_PHASE_PLAY) {
            if (!this.m_bDemoPlay && this.GetWorld() >= 300 && this.GetWorld() < 320) this.DemoRecStart();
        }
        if (phase !== WM_PHASE_PLAY) this.DemoRecStop();
        if (phase === WM_PHASE_QUITPLAY) {
            if (!this.m_bPrivate && !this.m_bMulti) {
                if (this.m_mission === 1) return this.ChangePhase(WM_PHASE_GAMER);
                if (this.m_mission === 99 || this.m_mission % 10 === 0) this.SetMission(1);
                else this.SetMission(10 * ((this.m_mission / 10) | 0));
                this.m_phase = WM_PHASE_PLAY;
                return this.ChangePhase(WM_PHASE_PLAY);
            }
            if (this.m_bMulti) {
                this.NetSendBarePacket(PK_ABANDON, 0);
                this.m_pNetwork.Close();
                this.m_bMulti = 0;
                this.m_pDecor.SetMulti(0);
                return this.ChangePhase(WM_PHASE_GAMER);
            }
            return this.ChangePhase(WM_PHASE_INFO);
        }
        if (phase === WM_PHASE_DP_DOSERVICE) {
            if (this.NetCreate(this.m_fileIndex)) {
                this.m_pNetwork.FreeProviderList();
                if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            }
            this.m_pNetwork.FreeProviderList();
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_CANCELSERVICE) {
            this.m_pNetwork.FreeProviderList();
            return this.ChangePhase(WM_PHASE_GAMER);
        }
        if (phase === WM_PHASE_DP_JOIN) {
            if (this.m_pNetwork.JoinSession(this.m_fileIndex, this.m_name)) {
                this.m_pNetwork.FreeSessionList();
                return this.ChangePhase(WM_PHASE_MULTI);
            }
            this.m_pNetwork.FreeSessionList();
            if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_CREATELOBBY) return this.ChangePhase(WM_PHASE_CREATE);
        if (phase === WM_PHASE_DP_REFRESH) {
            this.m_pNetwork.FreeSessionList();
            if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_CANCELSESSION) {
            this.m_pNetwork.FreeSessionList();
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_DOCREATE) {
            if (this.m_textInput.length === 0) return 0;
            this.m_pNetwork.FreeSessionList();
            if (this.m_pNetwork.CreateSession(this.m_textInput, this.m_name)) return this.ChangePhase(WM_PHASE_MULTI);
            if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_CANCELCREATE) {
            if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            return this.ChangePhase(WM_PHASE_SERVICE);
        }
        if (phase === WM_PHASE_DP_STARTMULTI) {
            this.NetStartPlay();
            return this.ChangePhase(WM_PHASE_PLAY);
        }
        if (phase === WM_PHASE_DP_CANCELMULTI) {
            const netData = new Uint8Array(12);   // bytes 2, 3 and 9..11: stack contents in the original
            netData[0] = 12;
            netData[1] = MESS_LEAVE;
            new DataView(netData.buffer).setUint32(4, this.m_pNetwork.m_dpid >>> 0, true);
            netData[8] = this.m_pNetwork.IsHost() & 0xff;
            this.m_pNetwork.Send(netData, 12, DPSEND_GUARANTEED);
            this.m_pNetwork.Close();
            if (this.NetEnumSessions()) return this.ChangePhase(WM_PHASE_SESSION);
            return this.ChangePhase(WM_PHASE_SERVICE);
        }

        const index = this.SearchPhase(phase);
        if (index < 0) return 0;
        this.m_pPixmap.MouseInvalidate();
        this.HideMouse(0);
        this.WaitMouse(1);

        if (phase === WM_PHASE_PLAY || phase === WM_PHASE_GAMER) {
            this.OutputNetDebug('CEvent::ChangePhase [WriteInfo]\r\n');
            this.WriteInfo(this.m_gamer);
        }

        if ((this.m_phase === WM_PHASE_BUILD && phase === WM_PHASE_INFO) ||
            this.m_phase === WM_PHASE_REGION || this.m_phase === WM_PHASE_NAMEDESIGN || this.m_phase === WM_PHASE_MUSIC) {
            this.m_pDecor.Write(this.m_gamer, this.GetWorld(), this.m_bBuildOfficialMissions ? 0 : 1);
        }

        const oldPhase = this.m_phase;
        this.m_phase = phase;
        this.m_index = index;
        if (this.table[this.m_index].bLocked && !this.CheckWorld1()) {
            this.m_tryInsertCount = 40;
            this.m_tryPhase = this.m_phase;
            return this.ChangePhase(WM_PHASE_INSERT);
        }

        if (this.table[this.m_index].backName.length !== 0) {
            bEnable = this.LoadBackground(this.table[this.m_index]);
            if (!bEnable) return this.BackgroundFailed();
        }

        const resumed = oldPhase === WM_PHASE_SETUPp || oldPhase === WM_PHASE_HELP || oldPhase === WM_PHASE_GAMEREAD ||
            oldPhase === WM_PHASE_GAMEREADp || oldPhase === WM_PHASE_GAMEWRITE || oldPhase === WM_PHASE_STOP;

        if (this.m_phase === WM_PHASE_PLAY && !this.m_bPrivate && !resumed) {
            this.OutputNetDebug(sprintf('CEvent::ChangePhase [Read] %d, %d\r\n', this.m_gamer, this.GetWorld()));
            if (this.m_pDecor.Read(this.m_gamer, this.GetWorld(), 0)) this.m_pDecor.DrawMap(1, -1);
            else return this.MissionReadFailed();
        }

        if (this.m_phase === WM_PHASE_INFO && this.m_bPrivate) {
            this.m_bDrawMap = this.m_pDecor.Read(this.m_gamer, this.GetWorld(), this.m_bBuildOfficialMissions ? 0 : 1);
            if (this.m_bDrawMap) this.m_pDecor.DrawMap(1, -1);
        }

        if ((this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) && !resumed) {
            this.m_pDecor.AdaptDoors(this.m_bPrivate, this.GetWorld());
        }

        if (this.m_phase === WM_PHASE_TESTCD) {
            if (this.m_pDecor.Read(1, 1, 0)) return this.ChangePhase(WM_PHASE_INIT);
            return this.TestCdFailed();
        }

        if (this.m_phase === WM_PHASE_PLAYTEST) {
            this.m_pDecor.Write(this.m_gamer, 999, 1);
            this.m_pDecor.PlayPrepare(1);
        }

        if (this.m_phase === WM_PHASE_PLAY && !resumed) {
            if (this.m_bPrivate || this.m_bMulti) {
                this.m_pDecor.PlayPrepare(1);
            } else {
                this.m_pDecor.PlayPrepare(0);
                this.m_pDecor.SetNbVies(this.m_nbVies);
            }
        }

        if (this.m_phase === WM_PHASE_BUILD) this.m_pDecor.BuildPrepare();

        this.CreateButtons();
        this.m_96b4 = 0;
        this.m_menu.Delete();
        if (this.m_phase === WM_PHASE_BUILD) {
            this.SetState(WM_DECOR1 + this.m_menuDecor[0], 1);
            for (let k = 1; k <= 11; k++) this.SetMenu(WM_DECOR1 + k - 1, this.m_menuDecor[k]);
            this.m_pDecor.SetIconLiftAndStuff(this.m_menuDecor[0] + 1, this.GetMenu(WM_DECOR1 + this.m_menuDecor[0]));
        }
        if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST || this.m_phase === WM_PHASE_BUILD) {
            this.OutputNetDebug('CEvent::ChangePhase [LoadImages]\r\n');
            this.m_pDecor.LoadImages();
        }
        if (this.m_phase === WM_PHASE_INFO) {
            this.ChangePhaseInfoButtons();
            this.SetEnable(WM_PHASE_CLEARDESIGN, this.m_bDrawMap);
            this.SetEnable(WM_PHASE_PLAYMOVIE, this.m_bDrawMap);
        }
        if (this.m_phase === WM_PHASE_GAMER) {
            this.ChangePhaseGamerDemo();
            this.WriteInfo(this.m_gamer);
            for (i = 0; i < 8; i++) {
                if (this.ReadInfo(i + 1)) {
                    this.m_bNamesExist[i] = 1;
                    this.m_names[i] = this.m_name;
                    const door = new Uint8Array(200);
                    this.m_pDecor.GetDoors(door);
                    num = 0;
                    for (j = 0; j < 200; j++) if (door[j] === 0) num++;
                    if (num === 1) {
                        res = LoadString(TX_NUMDOOROPEN, 100);
                        this.m_names[i] += sprintf(res, num);
                    }
                    if (1 < num) {
                        res = LoadString(TX_NUMDOORSOPEN, 100);
                        this.m_names[i] += sprintf(res, num);
                    }
                } else {
                    this.m_bNamesExist[i] = 0;
                    this.m_names[i] = LoadString(TX_PLAYERFREE, 100);
                }
                this.SetState(WM_BUTTON1 + i, this.m_gamer - 1 === i ? 1 : 0);
            }
            this.ReadInfo(this.m_gamer);
        }
        if (this.m_phase === WM_PHASE_NAMEGAMER) {
            this.m_textInput = this.m_name;
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = this.m_textInput.length;
            this.m_textCursorIndex = 0;
        }
        if (this.m_phase === WM_PHASE_NAMEDESIGN) {
            this.m_textInput = this.m_pDecor.GetMissionTitle();
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = this.m_textInput.length;
            this.m_textCursorIndex = 0;
        }
        if (this.m_phase === WM_PHASE_MUSIC) {
            const music = this.m_pDecor.GetMusic();
            for (i = 0; i < 11; i++) this.SetState(WM_BUTTON1 + i, music === i ? 1 : 0);
        }
        if (this.m_phase === WM_PHASE_REGION) {
            const region = this.m_pDecor.GetRegion();
            for (i = 0; i < 32; i++) this.SetState(WM_BUTTON1 + i, region === i ? 1 : 0);
            const dim = this.m_pDecor.GetDim();
            let s;
            if (dim.x === MAXCELX && dim.y === MAXCELY) s = [1, 0, 0, 0];
            else if (dim.x === MAXCELX) s = [0, 1, 0, 0];
            else if (dim.y === MAXCELY) s = [0, 1, 0, 0];
            else s = [0, 0, 0, 1];
            this.SetState(WM_DIMS1, s[0]);
            this.SetState(WM_DIMS2, s[1]);
            this.SetState(WM_DIMS3, s[2]);
            this.SetState(WM_DIMS4, s[3]);
        }
        if (this.m_phase === WM_PHASE_SERVICE || this.m_phase === WM_PHASE_SESSION) {
            if (this.m_phase === WM_PHASE_SERVICE) {
                this.m_pNetwork.EnumProviders();
                this.m_nbFiles = this.m_pNetwork.GetNbProviders();
            } else {
                this.m_nbFiles = this.m_pNetwork.GetNbSessions();
            }
            this.m_filePageOffset = 0;
            this.m_fileIndex = this.m_filePageOffset;
            bHide = this.m_filePageOffset === 0 ? 1 : 0;
            this.SetHide(WM_BUTTON10, bHide);
            bHide = this.m_filePageOffset + 6 >= (((this.m_nbFiles + 5) / 6) | 0) * 6 ? 1 : 0;
            this.SetHide(WM_BUTTON11, bHide);
            for (i = 0; i < 6; ++i) {
                if (this.m_filePageOffset + i < this.m_nbFiles) {
                    this.SetHide(WM_BUTTON1 + i, 0);
                    this.SetState(WM_BUTTON1 + i, this.m_filePageOffset + i === this.m_fileIndex ? 1 : 0);
                } else {
                    this.SetHide(WM_BUTTON1 + i, 1);
                }
            }
            bEnable = this.m_nbFiles === 0 ? 0 : 1;
            this.SetEnable(this.m_phase === WM_PHASE_SERVICE ? WM_PHASE_DP_DOSERVICE : WM_PHASE_DP_JOIN, bEnable);
        }
        if (this.m_phase === WM_PHASE_MULTI) {
            this.m_bDrawMap = this.m_pDecor.Read(this.m_gamer, this.m_multi + 200, 0);
            const players = this.m_pNetwork.m_players;
            for (i = 0; i < MAXNETPLAYER; i++) players[i].bIsPresent = 0;
            if (this.m_pNetwork.IsHost()) {
                players[0].bIsPresent = 1;
                players[0].ready = 0;
                players[0].dpid = this.m_pNetwork.m_dpid;
                players[0].team = 0;
                players[0].setName(this.m_name.slice(0, 20), 20);
                players[0].nameBytes[19] = 0;
            } else {
                const data = new Uint8Array(28);
                data[0] = 28;
                data[1] = MESS_JOIN;
                new DataView(data.buffer).setUint32(4, this.m_pNetwork.m_dpid >>> 0, true);
                const name = this.m_name;
                for (let k = 0; k < 20 && k < name.length; k++) data[8 + k] = name.charCodeAt(k) & 0xff;
                data[27] = 0;
                this.m_pNetwork.Send(data, 28, 1);
            }
            if (this.m_bDrawMap) this.DrawMap();
            this.NetAdjustLobbyButtons();
            this.ChatFlush();
            this.m_textInput = '';
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = 0;
            this.m_textCursorIndex = 0;
        }
        if (this.m_phase === WM_PHASE_CREATE) {
            this.m_textInput = '';
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = 0;
            this.m_textCursorIndex = 0;
        }
        if (this.m_phase === WM_PHASE_STOP) {
            this.ChangePhaseStopDemo();
            if (this.m_bMulti) {
                this.SetEnable(WM_PHASE_GAMEWRITE, 0);
                this.SetEnable(WM_PHASE_GAMEREADp, 0);
            }
        }
        if (this.m_phase === WM_PHASE_WRITEDESIGN || this.m_phase === WM_PHASE_READDESIGN) {
            this.m_nbFiles = 0;
            for (const name of G.vfs.list('\\User\\*.xch')) {
                this.m_filenameBuffer[this.m_nbFiles++] = name;
                if (this.m_nbFiles >= 100) break;
            }
            let bDo;
            do {
                bDo = 0;
                for (i = 0; i < this.m_nbFiles - 1; i++) {
                    if (strcmp(this.m_filenameBuffer[i], this.m_filenameBuffer[i + 1]) > 0) {
                        const temp = this.m_filenameBuffer[i];
                        this.m_filenameBuffer[i] = this.m_filenameBuffer[i + 1];
                        this.m_filenameBuffer[i + 1] = temp;
                        bDo = 1;
                    }
                }
            } while (bDo);
            this.m_filePageOffset = 0;
            this.m_fileIndex = 0;
        }
        if (this.m_phase === WM_PHASE_READDESIGN) {
            bHide = this.m_filePageOffset === 0 ? 1 : 0;
            this.SetHide(WM_BUTTON10, bHide);
            bHide = this.m_filePageOffset + 6 >= (((this.m_nbFiles + 5) / 6) | 0) * 6 ? 1 : 0;
            this.SetHide(WM_BUTTON11, bHide);
            for (i = 0; i < 6; i++) {
                if (i + this.m_filePageOffset < this.m_nbFiles) {
                    this.SetHide(WM_BUTTON1 + i, 0);
                    this.SetState(WM_BUTTON1 + i, i + this.m_filePageOffset === this.m_fileIndex ? 1 : 0);
                } else {
                    this.SetHide(WM_BUTTON1 + i, 1);
                }
            }
            bEnable = this.m_nbFiles === 0 ? 0 : 1;
            this.SetEnable(WM_PHASE_DOREADDESIGN, bEnable);
        }
        if (this.m_phase === WM_PHASE_WRITEDESIGN) {
            bHide = this.m_filePageOffset === 0 ? 1 : 0;
            this.SetHide(WM_BUTTON10, bHide);
            bHide = this.m_filePageOffset + 12 >= 12 * (((this.m_nbFiles + 11) / 12) | 0) ? 1 : 0;
            this.SetHide(WM_BUTTON11, bHide);
            this.m_textInput = this.m_pDecor.GetMissionTitle();
            if (this.m_textInput.length === 0) {
                res = LoadString(TX_MISSION2D, 100);
                this.m_textInput = sprintf(res, this.GetWorld());
            }
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = this.m_textInput.length;
            this.m_textInput += '.xch';
            this.m_textCursorIndex = 0;
        }
        if (this.m_phase === WM_PHASE_GAMEWRITE || this.m_phase === WM_PHASE_GAMEREADp || this.m_phase === WM_PHASE_GAMEREAD) {
            this.m_fileIndex = this.m_saveIndex;
            for (i = 0; i < MAXSAVE; i++) {
                this.SetState(WM_BUTTON1 + i, i === this.m_fileIndex ? 1 : 0);
                const title = { v: this.m_filenameBuffer[i] };
                if (this.m_pDecor.FileExist(this.m_gamer, i, title)) {
                    this.m_filenameBuffer[i] = title.v;
                    this.m_bNamesExist[i] = 1;
                } else {
                    this.m_filenameBuffer[i] = title.v;
                    this.m_bNamesExist[i] = 0;
                    this.m_filenameBuffer[i] = LoadString(TX_MISSIONFREE, 50);
                    if (this.m_phase === WM_PHASE_GAMEREAD || this.m_phase === WM_PHASE_GAMEREADp) this.SetEnable(WM_BUTTON1 + i, 0);
                }
            }
            this.ReadAll();
            if (this.m_fileIndex < 0) this.SetEnable(WM_BUTTON20, 0);
            else this.SetEnable(WM_BUTTON20, this.m_bNamesExist[this.m_fileIndex]);
        }
        if (this.m_phase === WM_PHASE_SETUP || this.m_phase === WM_PHASE_SETUPp) {
            this.ChangePhaseSetupDemo();
            this.m_nbJoy = 0;
            num = G.host && G.host.joyGetNumDevs ? G.host.joyGetNumDevs() : 0;
            for (i = 0; i < num; i++) {
                const name = G.host.joyGetDevName(i);
                if (name !== null) {
                    this.m_joyIDList[this.m_nbJoy] = i;
                    this.m_joyNames[this.m_nbJoy] = name;
                    this.m_nbJoy++;
                    if (this.m_nbJoy >= 5) break;
                }
            }
            for (i = 0; i < 5; ++i) this.SetHide(WM_BUTTON8 + i, i >= this.m_nbJoy ? 1 : 0);
        }
        if ((this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST || this.m_phase === WM_PHASE_MUSIC) && !this.m_bDemoPlay) {
            if (this.m_pSound.IsPlayingMusic()) {
                this.m_pSound.AdaptVolumeMusic();
            } else {
                const music = this.m_pDecor.GetMusic();
                if (music > 0) {
                    this.m_pSound.PlayMusic(null, music);   // SB2: the music number (CSound picks MIDI or CD audio)
                }
            }
        }
        if (phase === WM_PHASE_PLAYMOVIE) {
            this.m_movieToStart = AddCDPath(sprintf('movie\\play%.3d.avi', this.GetWorld()));
            this.m_phaseAfterMovie = WM_PHASE_PLAY;
        }
        if (phase === WM_PHASE_WINMOVIE) {
            this.m_movieToStart = AddCDPath(sprintf('movie\\win%.3d.avi', this.GetWorld()));
            this.m_phaseAfterMovie = WM_PHASE_WIN;
        }
        if (phase === WM_PHASE_WINMOVIEDESIGN) {
            this.m_movieToStart = AddCDPath(sprintf('movie\\win%.3d.avi', this.GetWorld()));
            this.m_phaseAfterMovie = WM_PHASE_WINDESIGN;
        }
        if (phase === WM_PHASE_WINMOVIEMULTI) {
            this.m_movieToStart = AddCDPath(sprintf('movie\\win%.3d.avi', this.GetWorld()));
            this.m_phaseAfterMovie = WM_PHASE_WINMULTI;
        }
        this.WaitMouse(0);
        if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) this.DisableMouse(1);
        this.m_pDecor.ChangePhase(phase);
        this.OutputNetDebug('CEvent::ChangePhase [End]\r\n');
        return 1;
    }

    /** The background of a phase: image16 first in true colour, then image08. */
    /** SB2: the phase's background through BackgroundCache (which picks the image folder). */
    LoadBackground(entry) {
        let str = entry.backName;
        if (str.length === 0) return 0;
        if (entry.bCDrom) str = AddCDPath(str);
        return this.m_pPixmap.BackgroundCache(0, str, { x: LXIMAGE, y: LYIMAGE }, { x: 0, y: 0 }, 0);
    }

    /** WM_PHASE_INFO's buttons (the !(_DEMO || _VALUE) arm; the demos override it). */
    ChangePhaseInfoButtons() {
        let bEnable = 1;
        if (this.GetWorld() === 1) bEnable = 0;
        this.SetEnable(WM_PREV, bEnable);
        bEnable = 1;
        if (!this.m_bBuildOfficialMissions && this.GetWorld() >= 20) bEnable = 0;
        if (this.m_bBuildOfficialMissions && this.GetWorld() >= 320) bEnable = 0;
        this.SetEnable(WM_NEXT, bEnable);
        this.SetHide(WM_PHASE_BUILD, 0);
        this.SetEnable(WM_PHASE_WRITEDESIGN, this.m_bDrawMap);
        this.SetEnable(WM_PHASE_READDESIGN, this.m_bDrawMap ? 0 : 1);
    }

    /** A phase's background did not load (1.1 returns to the title, 1.0 asks for the CD). */
    BackgroundFailed() {
        this.OutputNetDebug('CEvent::ChangePhase [Cache error]\r\n');
        this.WaitMouse(0);
        if (this.bEgames) return this.ChangePhase(WM_PHASE_INIT);
        this.m_tryInsertCount = 40;
        this.m_tryPhase = this.m_phase;
        return this.ChangePhase(WM_PHASE_INSERT);
    }

    /** The mission did not load (1.1 handles it like a background failure). */
    MissionReadFailed() {
        if (this.bEgames) {
            this.OutputNetDebug('CEvent::ChangePhase [Cache error]\r\n');
            this.WaitMouse(0);
            return this.ChangePhase(WM_PHASE_INIT);
        }
        this.OutputNetDebug('CEvent::ChangePhase [Read error]\r\n');
        this.m_tryInsertCount = 40;
        this.m_tryPhase = this.m_phase;
        return this.ChangePhase(WM_PHASE_INSERT);
    }

    /** Extra drawing of the June 1998 demo (win screen, settings screen); none in the full game. */
    DrawWinExtra() {}
    DrawSetupExtra1() {}
    DrawSetupExtra2() {}

    /** The settings screen's demo buttons (the June 1998 demo's movie switches). */
    ChangePhaseSetupDemo() {}

    /** WM_PHASE_DOPLAY checks the CD's first world (not the June 1998 demo). */
    DoPlayChecksWorld1() { return true; }

    /** PostMessage(m_hWnd, WM_CLOSE, 0, 0). */
    postClose() { PostMessage(null, WM_CLOSE, 0, 0); }

    /** The goodbye screen's four texts (the demo has its own). */
    ByeTextIds() { return [TX_FULL_END1, TX_FULL_END2, TX_FULL_END3, TX_FULL_END4]; }

    /** WM_PHASE_TESTCD without the first world: the insert-CD screen (the Eggbert Demo closes). */
    TestCdFailed() {
        this.m_tryInsertCount = 40;
        this.m_tryPhase = this.m_phase;
        return this.ChangePhase(WM_PHASE_INSERT);
    }

    /** Cheat 0 toggles the editing of official missions (absent from the demos); returns bEnable. */
    CheatBuildOfficialMissions() {
        this.m_bBuildOfficialMissions = this.m_bBuildOfficialMissions ? 0 : 1;
        this.m_pDecor.SetBuildOfficialMissions(this.m_bBuildOfficialMissions);
        return this.m_bBuildOfficialMissions;
    }

    /** Escape in a world's hub returns to the first hub (absent from the Eggbert Demo). */
    EscapeReturnsToFirstHub() { return true; }

    /** WM_PHASE_GAMER's demo buttons (none in the full game). */
    ChangePhaseGamerDemo() {}

    /** WM_PHASE_STOP's demo buttons (none in the full game). */
    ChangePhaseStopDemo() {}

    GetPhase() { return this.m_phase; }

    /** SB2: reloads the current phase's background and the decor after a colour-depth change. */
    LoadImageFromDisc() {
        let res = this.table[this.m_index].backName;
        if (res.length !== 0 && this.table[this.m_index].bCDrom) res = AddCDPath(res);
        return this.m_pPixmap.CacheAll(0, null, 1, 1, 1, 1, res, this.m_pDecor.GetRegion());
    }

    TryInsert() {
        if (this.m_tryInsertCount === 0) {
            if (this.CheckWorld1()) this.ChangePhase(this.m_tryPhase);
            else this.m_tryInsertCount = 40;
        } else {
            this.m_tryInsertCount--;
        }
    }

    MovieToStart() {
        if (this.m_movieToStart.length !== 0) {
            this.HideMouse(1);
            if (this.StartMovie(this.m_movieToStart)) this.m_phase = this.m_phaseAfterMovie;
            else this.ChangePhase(this.m_phaseAfterMovie);
            this.m_movieToStart = '';
        }
    }
}

/** strncpy(text, s, 100); strcpy(text + n, "..."): the name cut to n characters plus "...". */
function ellipsis(s, n) {
    const nul = s.indexOf('\0');
    if (nul >= 0) s = s.slice(0, nul);
    s = s.slice(0, 100);
    return s.length >= n ? s.slice(0, n) + '...' : s;
}

/** C strcmp on byte strings. */
export function strcmp(a, b) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const d = (a.charCodeAt(i) & 0xff) - (b.charCodeAt(i) & 0xff);
        if (d !== 0) return d;
    }
    return a.length - b.length;
}
