// CEvent (src/event.cpp), part 3: ChangeButtons, the editor's mouse (BuildDown, BuildMove),
// TreatEvent and TreatEventBase (keys, cheat codes, mouse, phase messages, the lobby's network
// messages).

import { charAt } from '../../core/c.js';
import { PostMessage } from '../../platform/messages.js';
import { ConvLongToPos } from './misc.js';
import { CEvent } from './event.js';
import { cheat_code } from './generated/tables.js';
// @imports-begin
import {
    DPSEND_GUARANTEED, KEY_DOWN, KEY_FIRE, KEY_JUMP, KEY_LEFT, KEY_RIGHT, KEY_UP, LXIMAGE, LYIMAGE,
    MAXCELX, MAXCELY, MAXNETPLAYER, MAXTEAM, MESS_CHAT, MESS_CLOSE, MESS_JOIN, MESS_LEAVE,
    MESS_LOBBY, MESS_READY, MESS_START, MESS_TEAM, MK_LBUTTON, MK_RBUTTON, MOUSETYPEGRA,
    MOUSETYPEWINPOS, SOUND_JUMPEND, SOUND_RESSORT, VK_CONTROL, VK_DOWN, VK_END, VK_ESCAPE, VK_F1,
    VK_F2, VK_F3, VK_F4, VK_HOME, VK_LEFT, VK_PAUSE, VK_RETURN, VK_RIGHT, VK_SHIFT, VK_SPACE,
    VK_UP, WM_BUTTON0, WM_BUTTON1, WM_BUTTON10, WM_BUTTON11, WM_BUTTON12, WM_BUTTON13, WM_BUTTON14,
    WM_BUTTON2, WM_BUTTON20, WM_BUTTON3, WM_BUTTON32, WM_BUTTON4, WM_BUTTON49, WM_BUTTON5,
    WM_BUTTON6, WM_BUTTON7, WM_CHAR, WM_CLOSE, WM_DECOR1, WM_DECOR10, WM_DECOR11, WM_DECOR2,
    WM_DECOR3, WM_DECOR4, WM_DECOR5, WM_DECOR6, WM_DECOR7, WM_DECOR8, WM_DECOR9, WM_DIMS1,
    WM_DIMS2, WM_DIMS3, WM_DIMS4, WM_KEYDOWN, WM_KEYUP, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE,
    WM_MOVIE, WM_NCMOUSEMOVE, WM_NEXT, WM_PHASE_BUILD, WM_PHASE_BYE, WM_PHASE_CLEARDESIGN,
    WM_PHASE_CLEARGAMER, WM_PHASE_CREATE, WM_PHASE_DEMO, WM_PHASE_DOCLEARDESIGN,
    WM_PHASE_DOCLEARGAMER, WM_PHASE_DONAMEDESIGN, WM_PHASE_DONAMEGAMER, WM_PHASE_DOPLAY,
    WM_PHASE_DOQUIT, WM_PHASE_DOREADDESIGN, WM_PHASE_DOWRITEDESIGN, WM_PHASE_DP_CANCELCREATE,
    WM_PHASE_DP_CANCELMULTI, WM_PHASE_DP_CANCELSERVICE, WM_PHASE_DP_CANCELSESSION,
    WM_PHASE_DP_CREATELOBBY, WM_PHASE_DP_DOCREATE, WM_PHASE_DP_DOSERVICE, WM_PHASE_DP_JOIN,
    WM_PHASE_DP_REFRESH, WM_PHASE_DP_STARTMULTI, WM_PHASE_GAMER, WM_PHASE_GAMEREAD,
    WM_PHASE_GAMEREADp, WM_PHASE_GAMEWRITE, WM_PHASE_HELP, WM_PHASE_INFO, WM_PHASE_INIT,
    WM_PHASE_INSERT, WM_PHASE_INTRO1, WM_PHASE_INTRO2, WM_PHASE_LOST, WM_PHASE_LOSTDESIGN,
    WM_PHASE_LOSTMULTI, WM_PHASE_MULTI, WM_PHASE_MUSIC, WM_PHASE_NAMEDESIGN, WM_PHASE_NAMEGAMER,
    WM_PHASE_PLAY, WM_PHASE_PLAYMOVIE, WM_PHASE_PLAYTEST, WM_PHASE_PRIVATE, WM_PHASE_QUITPLAY,
    WM_PHASE_QUITPLAYTEST, WM_PHASE_READDESIGN, WM_PHASE_REGION, WM_PHASE_SERVICE,
    WM_PHASE_SESSION, WM_PHASE_SETUP, WM_PHASE_SETUPp, WM_PHASE_STOP, WM_PHASE_WINMOVIE,
    WM_PHASE_WINMOVIEDESIGN, WM_PHASE_WINMOVIEMULTI, WM_PHASE_WRITEDESIGN, WM_PREV, WM_RBUTTONDOWN,
    WM_RBUTTONUP,
} from './generated/constants.js';
// @imports-end

const P = CEvent.prototype;

/** The list screens' page buttons and selection (service, session, read design). */
function listButtons(ev) {
    let bHide = ev.m_filePageOffset === 0 ? 1 : 0;
    ev.SetHide(WM_BUTTON10, bHide);
    bHide = ev.m_filePageOffset + 6 >= (((ev.m_nbFiles + 5) / 6) | 0) * 6 ? 1 : 0;
    ev.SetHide(WM_BUTTON11, bHide);
    for (let i = 0; i < 6; i++) {
        if (ev.m_filePageOffset + i < ev.m_nbFiles) {
            ev.SetHide(WM_BUTTON1 + i, 0);
            ev.SetState(WM_BUTTON1 + i, ev.m_filePageOffset + i === ev.m_fileIndex ? 1 : 0);
        } else {
            ev.SetHide(WM_BUTTON1 + i, 1);
        }
    }
}

P.ChangeButtons = function (message) {
    const net = this.m_pNetwork;

    if (this.m_phase === WM_PHASE_GAMER && message >= WM_BUTTON1 && message <= WM_BUTTON10) {
        this.m_gamer = message - WM_BUTTON0;
        for (let i = 0; i < 10; i++) this.SetState(WM_BUTTON1 + i, this.m_gamer - 1 === i ? 1 : 0);
        this.ReadInfo(this.m_gamer);
    }
    if (this.m_phase === WM_PHASE_NAMEGAMER && message === WM_PHASE_DONAMEGAMER) {
        this.m_name = this.m_textInput;
        this.WriteInfo(this.m_gamer);
        this.ChangePhase(WM_PHASE_GAMER);
    }
    if (this.m_phase === WM_PHASE_NAMEDESIGN && message === WM_PHASE_DONAMEDESIGN) {
        this.m_pDecor.SetMissionTitle(this.m_textInput);
        this.ChangePhase(WM_PHASE_INFO);
    }
    if (this.m_phase === WM_PHASE_CLEARGAMER && message === WM_PHASE_DOCLEARGAMER) {
        this.ClearGamer(this.m_gamer);
        this.ChangePhase(WM_PHASE_GAMER);
    }
    if (this.m_phase === WM_PHASE_CLEARDESIGN && message === WM_PHASE_DOCLEARDESIGN) {
        this.m_pDecor.DeleteMission(this.m_gamer, this.GetWorld(), this.m_bBuildOfficialMissions ? 0 : 1);
        this.ChangePhase(WM_PHASE_INFO);
    }
    if (this.m_phase === WM_PHASE_MUSIC) {
        this.m_pDecor.SetMusic(message - WM_BUTTON1);
        this.ChangePhase(this.m_phase);
    }
    if (this.m_phase === WM_PHASE_REGION) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON32) {
            this.m_pDecor.SetRegion(message - WM_BUTTON1);
            this.ChangePhase(this.m_phase);
        }
        if (message >= WM_DIMS1 && message <= WM_DIMS4) {
            this.SetState(WM_DIMS1, 0);
            this.SetState(WM_DIMS2, 0);
            this.SetState(WM_DIMS3, 0);
            this.SetState(WM_DIMS4, 0);
            this.SetState(message, 1);
            const dim = { x: 0, y: 0 };
            if (message === WM_DIMS1) { dim.x = MAXCELX; dim.y = MAXCELY; }
            if (message === WM_DIMS2) { dim.x = MAXCELX; dim.y = 0; }
            if (message === WM_DIMS3) { dim.x = 0; dim.y = MAXCELY; }
            if (message === WM_DIMS4) { dim.x = 0; dim.y = 0; }
            this.m_pDecor.SetDim(dim);
        }
    }
    if (this.m_phase === WM_PHASE_SERVICE || this.m_phase === WM_PHASE_SESSION) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON6) this.m_fileIndex = message - WM_BUTTON1 + this.m_filePageOffset;
        if (message === WM_BUTTON10) {
            this.m_filePageOffset = this.m_filePageOffset - 6;
            if (this.m_filePageOffset < 0) this.m_filePageOffset = 0;
        }
        if (message === WM_BUTTON11) this.m_filePageOffset += 6;
        listButtons(this);
    }
    if (this.m_phase === WM_PHASE_MULTI) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON4) {
            const playerId = message - WM_BUTTON1;
            const p = net.m_players[playerId];
            p.team = p.team + 1;
            if (p.team >= MAXTEAM) p.team = 0;
            if (net.IsHost()) {
                this.NetSendLobby();
            } else {
                const netData = new Uint8Array(12);
                const dv = new DataView(netData.buffer);
                netData[0] = 12;
                netData[1] = MESS_TEAM;
                dv.setUint32(4, net.m_dpid >>> 0, true);
                dv.setInt16(8, p.team, true);
                net.Send(netData, 12, DPSEND_GUARANTEED);
            }
            this.DrawMap();
            this.NetAdjustLobbyButtons();
        }
        if (message >= WM_BUTTON11 && message <= WM_BUTTON14) {
            const playerId = message - WM_BUTTON11;
            const p = net.m_players[playerId];
            p.ready = p.ready ? 0 : 1;
            if (net.IsHost()) {
                this.NetSendLobby();
            } else {
                const netData = new Uint8Array(12);
                netData[0] = 12;
                netData[1] = MESS_READY;
                new DataView(netData.buffer).setUint32(4, net.m_dpid >>> 0, true);
                netData[8] = p.ready & 0xff;
                net.Send(netData, 12, DPSEND_GUARANTEED);
            }
            this.NetAdjustLobbyButtons();
        }
        if (message === WM_BUTTON20) this.ChatSend();
    }
    if (this.m_phase === WM_PHASE_READDESIGN) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON6) this.m_fileIndex = this.m_filePageOffset + message - WM_BUTTON1;
        if (message === WM_BUTTON10) {
            this.m_filePageOffset = this.m_filePageOffset - 6;
            if (this.m_filePageOffset < 0) this.m_filePageOffset = 0;
        }
        if (message === WM_BUTTON11) this.m_filePageOffset += 6;
        if (message === WM_PHASE_DOREADDESIGN) {
            const file = this.AddUserExportPath(this.m_filenameBuffer[this.m_fileIndex]);
            const bBuild = this.m_bBuildOfficialMissions ? 0 : 1;
            const out = this.m_pDecor.GetMissionPath(this.m_gamer, this.GetWorld(), bBuild);
            this.CopyMission(file, out);
            this.ChangePhase(WM_PHASE_INFO);
        }
        listButtons(this);
    }
    if (this.m_phase === WM_PHASE_WRITEDESIGN) {
        if (message === WM_BUTTON10) {
            this.m_filePageOffset -= 12;
            if (this.m_filePageOffset < 0) this.m_filePageOffset = 0;
        }
        if (message === WM_BUTTON11) this.m_filePageOffset += 12;
        if (message === WM_PHASE_DOWRITEDESIGN) {
            const str = this.AddUserExportPath(this.m_textInput);
            const filename = this.m_pDecor.GetMissionPath(this.m_gamer, this.GetWorld(), this.m_bBuildOfficialMissions ? 0 : 1);
            this.CopyMission(filename, str);
            this.ChangePhase(WM_PHASE_INFO);
        }
        let bHide = this.m_filePageOffset === 0 ? 1 : 0;
        this.SetHide(WM_BUTTON10, bHide);
        bHide = this.m_filePageOffset + 12 >= 12 * (((this.m_nbFiles + 11) / 12) | 0) ? 1 : 0;
        this.SetHide(WM_BUTTON11, bHide);
    }
    if (this.m_phase === WM_PHASE_GAMEREAD || this.m_phase === WM_PHASE_GAMEREADp) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON6) {
            this.m_fileIndex = message - WM_BUTTON1;
            this.ReadAll();
            for (let n = 0; n < 6; n++) this.SetState(n + WM_BUTTON1, n === this.m_fileIndex ? 1 : 0);
            this.SetEnable(WM_BUTTON20, this.GetState(this.m_fileIndex + WM_BUTTON1));
        }
        if (message === WM_BUTTON20 && this.CurrentRead(this.m_fileIndex)) this.ChangePhase(WM_PHASE_PLAY);
    }
    if (this.m_phase === WM_PHASE_GAMEWRITE) {
        if (message >= WM_BUTTON1 && message <= WM_BUTTON6) {
            this.m_fileIndex = message - WM_BUTTON1;
            this.ReadAll();
            for (let n = 0; n < 6; n++) this.SetState(n + WM_BUTTON1, n === this.m_fileIndex ? 1 : 0);
            this.SetEnable(WM_BUTTON20, this.GetState(this.m_fileIndex + WM_BUTTON1));
        }
        if (message === WM_BUTTON20 && this.CurrentWrite(this.m_fileIndex)) this.ChangePhase(WM_PHASE_PLAY);
    }
    if (this.m_phase === WM_PHASE_SETUP || this.m_phase === WM_PHASE_SETUPp) {
        if (message === WM_BUTTON1) {
            const volume = this.m_pSound.GetAudioVolume();
            if (volume > 0) this.m_pSound.SetAudioVolume(volume - 1);
        }
        if (message === WM_BUTTON2) {
            const volume = this.m_pSound.GetAudioVolume();
            if (volume < 20) this.m_pSound.SetAudioVolume(volume + 1);
        }
        if (message === WM_BUTTON3) {
            const midi = this.m_pSound.GetMidiVolume();
            if (midi > 0) {
                this.m_pSound.SetMidiVolume(midi - 1);
                this.m_pSound.SuspendMusic();
            }
        }
        if (message === WM_BUTTON4) {
            const midi = this.m_pSound.GetMidiVolume();
            if (midi < 20) {
                this.m_pSound.SetMidiVolume(midi + 1);
                this.m_pSound.SuspendMusic();
            }
        }
        // SB2: 256 colours / high colour for the backgrounds (5, 6) and the decor (13, 14).
        const px = this.m_pPixmap;
        if (message === WM_BUTTON5 && px.GetTrueColorBack()) {
            px.SetTrueColorBack(0);
            this.LoadImageFromDisc();
            this.SetState(message, 1);
            this.SetState(WM_BUTTON6, 0);
        }
        if (message === WM_BUTTON6 && !px.GetTrueColorBack()) {
            px.SetTrueColorBack(1);
            this.LoadImageFromDisc();
            this.SetState(WM_BUTTON5, 0);
            this.SetState(message, 1);
        }
        if (message === WM_BUTTON13 && px.GetTrueColorDecor()) {
            px.SetTrueColorDecor(0);
            this.LoadImageFromDisc();
            this.SetState(message, 1);
            this.SetState(WM_BUTTON14, 0);
        }
        if (message === WM_BUTTON14 && !px.GetTrueColorDecor()) {
            px.SetTrueColorDecor(1);
            this.LoadImageFromDisc();
            this.SetState(WM_BUTTON13, 0);
            this.SetState(message, 1);
        }
        if (message >= WM_BUTTON7 && message <= WM_BUTTON12) {
            this.m_joyIndex = message - WM_BUTTON7;
            if (this.m_joyIndex > 0) this.m_joyID = this.m_joyIDList[this.m_joyIndex - 1];
        }
    }
};

P.BuildDown = function (pos, fwKeys, bMix = 1) {
    if (pos.x < 0 || pos.x > LXIMAGE || pos.y < 0 || pos.y > LYIMAGE) return 0;

    if (fwKeys & MK_RBUTTON) {
        const cel = this.m_pDecor.ScreenPosToCelPos(pos);
        this.m_pDecor.DeleteCel(cel);
    } else {
        if (this.GetState(WM_DECOR1) === 1) {
            const cel = this.m_pDecor.ScreenPosToCelPos(pos);
            this.m_pDecor.DeleteCel(cel);
        }
        const tools = [
            [WM_DECOR2, 'PlaceDecor1'], [WM_DECOR3, 'PlaceDecor2'], [WM_DECOR4, 'PlaceDecor3'], [WM_DECOR5, 'PlaceDecor4'],
            [WM_DECOR6, 'PlaceDecor5'], [WM_DECOR7, 'PlaceDecor6'], [WM_DECOR8, 'PlaceDecor7'],
            [WM_DECOR9, 'PlaceDecor8'], [WM_DECOR10, 'PlaceDecor9'], [WM_DECOR11, 'PlaceDecor10'],
        ];
        for (const [button, place] of tools) {
            if (this.GetState(button) === 1) {
                const cel = this.m_pDecor.ScreenPosToCelPos(pos);
                const icon = this.GetMenu(button);
                this.m_pDecor[place](cel, icon, fwKeys, bMix);
            }
        }
    }
    return 1;
};

P.BuildMove = function (pos, fwKeys) {
    if (fwKeys & (MK_LBUTTON | MK_RBUTTON)) this.BuildDown(pos, fwKeys, 0);
    this.m_pDecor.SetCelHiliFromScreenPos(pos);
    return 1;
};

P.TreatEvent = function (message, wParam, lParam) {
    if (this.m_bDemoPlay) {
        if (message === WM_KEYDOWN || message === WM_KEYUP || message === WM_LBUTTONUP || message === WM_RBUTTONUP) {
            this.DemoPlayStop();
            return 1;
        }
        if (message === WM_MOUSEMOVE) return 1;
    }
    return this.TreatEventBase(message, wParam, lParam);
};

/** The lobby's network message, read at the start of TreatEventBase. */
P.TreatLobbyMessage = function (data) {
    const net = this.m_pNetwork;
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const type = (data[1] << 24) >> 24;
    let i;

    if (type === MESS_JOIN) {
        if (net.IsHost()) {
            for (i = 0; i < MAXNETPLAYER; i++) if (!net.m_players[i].bIsPresent) break;
            if (i < MAXNETPLAYER) {
                const p = net.m_players[i];
                p.bIsPresent = 1;
                p.ready = 0;
                p.dpid = dv.getUint32(4, true);
                p.team = i;
                p.setName(cstrAt(data, 8));
                this.NetSendLobby();
                this.NetAdjustLobbyButtons();
            }
        }
        if (this.m_bDrawMap) this.DrawMap();
    }
    if (type === MESS_LOBBY) {
        this.m_multi = dv.getInt16(2, true);
        net.setPlayersBytes(data.subarray(4, 4 + net.playersSize()));
        this.NetAdjustLobbyButtons();
        this.m_bDrawMap = this.m_pDecor.Read(this.m_gamer, this.m_multi + 200, 0);
        if (this.m_bDrawMap) this.DrawMap();
    }
    if (type === MESS_TEAM) {
        i = this.NetSearchPlayer(dv.getUint32(4, true));
        if (i !== -1) {
            net.m_players[i].team = dv.getInt16(8, true);
            this.NetAdjustLobbyButtons();
        }
        if (this.m_bDrawMap) this.DrawMap();
    }
    if (type === MESS_READY) {
        i = this.NetSearchPlayer(dv.getUint32(4, true));
        if (i !== -1) {
            net.m_players[i].ready = (data[8] << 24) >> 24;
            this.NetAdjustLobbyButtons();
        }
    }
    if (type === MESS_LEAVE) {
        if (net.IsHost()) {
            for (i = 0; i < MAXNETPLAYER; i++) if (net.m_players[i].dpid === dv.getUint32(4, true)) break;
            if (i < MAXNETPLAYER) net.m_players[i].bIsPresent = 0;
            this.NetAdjustLobbyButtons();
        }
        if (this.m_bDrawMap) this.DrawMap();
        if (data[8]) {
            net.Close();
            if (this.NetEnumSessions()) this.ChangePhase(WM_PHASE_SESSION);
            else this.ChangePhase(WM_PHASE_SERVICE);
        }
    }
    if (type === MESS_START) {
        this.OutputNetDebug('Received MESS_START\r\n');
        this.NetStartPlay();
        this.ChangePhase(WM_PHASE_PLAY);
    }
    if (type === MESS_CLOSE) {
        net.Close();
        if (this.NetEnumSessions()) this.ChangePhase(WM_PHASE_SESSION);
        else this.ChangePhase(WM_PHASE_SERVICE);
    }
    if (type === MESS_CHAT) this.ChatPush(cstrAt(data, 8));
};

function cstrAt(bytes, offset) {
    let s = '';
    for (let i = offset; i < bytes.length && bytes[i] !== 0; i++) s += String.fromCharCode(bytes[i]);
    return s;
}

const TEXT_PHASES = () => [WM_PHASE_NAMEGAMER, WM_PHASE_NAMEDESIGN, WM_PHASE_WRITEDESIGN, WM_PHASE_CREATE, WM_PHASE_MULTI];

/** The cheat-code keys; returns TRUE when the key belongs to a code being typed. */
P.TreatCheatKey = function (wParam) {
    let i;
    if (this.m_posCheat === 0) {
        this.m_rankCheat = -1;
        for (i = 0; i < 25; i++) {
            if ((wParam & 0xff) === cheat_code[i].charCodeAt(0)) {
                this.m_rankCheat = i;
                break;
            }
        }
    }
    if (this.m_rankCheat === -1) return 0;
    let c = charAt(cheat_code[this.m_rankCheat], this.m_posCheat);
    if (this.m_posCheat !== 0 && this.m_rankCheat === 0) c = (c + 1) << 24 >> 24;
    if (((wParam << 24) >> 24) !== c) return 0;

    this.m_posCheat++;
    if (charAt(cheat_code[this.m_rankCheat], this.m_posCheat) === 0) {
        let bEnable = 0;
        const rank = this.m_rankCheat;
        const playing = this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST;
        if (rank === 0) bEnable = this.CheatBuildOfficialMissions();
        if (rank === 1) {
            this.m_bAllMissions = this.m_bAllMissions ? 0 : 1;
            this.m_pDecor.SetAllMissions(this.m_bAllMissions);
            bEnable = this.m_bAllMissions;
        }
        if ([2, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 22, 23, 24].includes(rank)) {
            if (playing) {
                this.m_pDecor.CheatAction(rank);
                bEnable = 1;
            }
        }
        if (rank === 3) {
            this.m_pDecor.SetSuperBlupi(this.m_pDecor.GetSuperBlupi() ? 0 : 1);
            bEnable = this.m_pDecor.GetSuperBlupi();
        }
        if (rank === 4) {
            if (playing) {
                this.m_pDecor.SetNbVies(10);   // SB2: straight to ten lives
                bEnable = 1;
            } else if (this.m_nbVies < 10) {
                this.m_nbVies++;
                bEnable = 1;
            }
        }
        if (rank === 5) {
            if (playing) {
                const nbVies = this.m_pDecor.GetNbVies();
                if (nbVies > 0) {
                    this.m_pDecor.SetNbVies(nbVies - 1);
                    bEnable = 1;
                }
            } else if (this.m_nbVies > 0) {
                this.m_nbVies--;
                bEnable = 1;
            }
        }
        if (rank === 11) {
            bEnable = this.m_pDecor.GetDrawSecret() ? 0 : 1;
            this.m_pDecor.SetDrawSecret(bEnable);
            bEnable = this.m_pDecor.GetDrawSecret();
        }
        if (rank === 19) {
            bEnable = this.m_pDecor.GetNetPacked() ? 0 : 1;
            this.m_pDecor.SetNetPacked(bEnable);
            bEnable = this.m_pDecor.GetNetPacked();
        }
        if (rank === 20) {
            bEnable = this.m_pDecor.GetNetDebug() ? 0 : 1;
            this.m_pDecor.SetNetDebug(bEnable);
            bEnable = this.m_pDecor.GetNetDebug();
        }
        if (rank === 21) {
            bEnable = this.m_pDecor.GetNetMovePredict() ? 0 : 1;
            this.m_pDecor.SetNetMovePredict(bEnable);
            bEnable = this.m_pDecor.GetNetMovePredict();
        }
        if (!playing) this.ChangePhase(this.m_phase);
        const pos = { x: LXIMAGE / 2, y: LYIMAGE / 2 };
        if (bEnable) this.m_pSound.PlayImage(SOUND_RESSORT, pos, -1, 0);
        else this.m_pSound.PlayImage(SOUND_JUMPEND, pos, -1, 0);
        this.m_rankCheat = -1;
        this.m_posCheat = 0;
    }
    return 1;
};

P.TreatKeyDown = function (wParam) {
    if (TEXT_PHASES().includes(this.m_phase)) {
        if (this.TreatTextInput(WM_KEYDOWN, wParam, 0)) return 1;
    }
    if (wParam >= 0x41 && wParam <= 0x5a) {   // 'A'..'Z'
        if (this.TreatCheatKey(wParam)) return 1;
    }
    this.m_rankCheat = -1;
    this.m_posCheat = 0;
    // Speedy Blupi 2 has neither introduction phase; a key skips Eggbert 2's.
    if (this.bEgames) {
        if (this.m_phase === WM_PHASE_INTRO1) {
            this.ChangePhase(WM_PHASE_INTRO2);
            return 1;
        }
        if (this.m_phase === WM_PHASE_INTRO2) {
            this.ChangePhase(WM_PHASE_INIT);
            return 1;
        }
    }
    if (this.m_phase === WM_PHASE_BYE) PostMessage(null, WM_CLOSE, 0, 0);

    const quitPlaytest = () => { this.ChangePhase(WM_PHASE_QUITPLAYTEST); return 1; };
    switch (wParam) {
        case VK_END:
            this.DemoRecStop();
            return 1;
        case VK_ESCAPE:
            if (this.m_bRunMovie) {
                this.StopMovie();
                this.m_pSound.SetSuspendSkip(1);
                return 1;
            }
            if (this.m_phase === WM_PHASE_PLAY) {
                if (!this.m_bPrivate && !this.m_bMulti) {
                    if (this.m_mission === 1) return this.ChangePhase(WM_PHASE_GAMER);
                    if (this.EscapeReturnsToFirstHub() && this.m_mission % 10 === 0 && this.m_mission !== 10) {
                        this.SetMission(1);
                        this.m_phase = WM_PHASE_PLAY;
                        return this.ChangePhase(WM_PHASE_PLAY);
                    }
                }
            } else if (this.m_phase !== WM_PHASE_GAMEREADp && this.m_phase !== WM_PHASE_GAMEWRITE) {
                const ph = this.m_phase;
                if (ph === WM_PHASE_SETUP || ph === WM_PHASE_NAMEGAMER || ph === WM_PHASE_CLEARGAMER || ph === WM_PHASE_GAMEREAD) { this.ChangePhase(WM_PHASE_GAMER); return 1; }
                if (ph === WM_PHASE_SETUPp || ph === WM_PHASE_HELP || ph === WM_PHASE_STOP) { this.ChangePhase(WM_PHASE_PLAY); return 1; }
                if (ph === WM_PHASE_PLAYTEST) return quitPlaytest();
                if (ph === WM_PHASE_LOST || ph === WM_PHASE_LOSTDESIGN || ph === WM_PHASE_BUILD || ph === WM_PHASE_REGION ||
                    ph === WM_PHASE_NAMEDESIGN || ph === WM_PHASE_MUSIC || ph === WM_PHASE_READDESIGN || ph === WM_PHASE_WRITEDESIGN) {
                    // BUG: changing from WM_PHASE_LOST to WM_PHASE_INFO lets the player warp
                    this.ChangePhase(WM_PHASE_INFO);
                    return 1;
                }
                if (ph === WM_PHASE_INFO || ph === WM_PHASE_LOSTMULTI) { this.ChangePhase(WM_PHASE_GAMER); return 1; }
                if (ph === WM_PHASE_GAMER) { this.ChangePhase(WM_PHASE_INIT); return 1; }
                if (ph === WM_PHASE_SERVICE) { this.ChangePhase(WM_PHASE_DP_CANCELSERVICE); return 1; }
                if (ph === WM_PHASE_SESSION) { this.ChangePhase(WM_PHASE_DP_CANCELSESSION); return 1; }
                if (ph === WM_PHASE_CREATE) { this.ChangePhase(WM_PHASE_DP_CANCELCREATE); return 1; }
                if (ph === WM_PHASE_MULTI) { this.ChangePhase(WM_PHASE_DP_CANCELMULTI); return 1; }
                if (ph === WM_PHASE_BYE) {
                    PostMessage(null, WM_CLOSE, 0, 0);
                    return 0;
                }
                return 1;
            }
            this.ChangePhase(WM_PHASE_STOP);
            return 1;
        case VK_RETURN: {
            if (this.m_bRunMovie) {
                this.StopMovie();
                this.m_pSound.SetSuspendSkip(1);
                return 1;
            }
            const ph = this.m_phase;
            if (ph === WM_PHASE_PLAYTEST) return quitPlaytest();
            if (ph === WM_PHASE_SETUP) { this.ChangePhase(WM_PHASE_GAMER); return 1; }
            if (ph === WM_PHASE_NAMEGAMER) { this.m_name = this.m_textInput; this.ChangePhase(WM_PHASE_GAMER); return 1; }
            if (ph === WM_PHASE_NAMEDESIGN) { this.m_pDecor.SetMissionTitle(this.m_textInput); this.ChangePhase(WM_PHASE_INFO); return 1; }
            if (ph === WM_PHASE_SETUPp) { this.ChangePhase(WM_PHASE_PLAY); return 1; }
            if (ph === WM_PHASE_INIT || ph === WM_PHASE_LOSTMULTI) { this.ChangePhase(WM_PHASE_GAMER); return 1; }
            if (ph === WM_PHASE_BUILD || ph === WM_PHASE_LOSTDESIGN || ph === WM_PHASE_LOST) { this.ChangePhase(WM_PHASE_INFO); return 1; }
            if (ph === WM_PHASE_INFO || ph === WM_PHASE_STOP || ph === WM_PHASE_HELP) { this.ChangePhase(WM_PHASE_PLAY); return 1; }
            if (ph === WM_PHASE_SERVICE) { this.ChangePhase(WM_PHASE_DP_DOSERVICE); return 1; }
            if (ph === WM_PHASE_CREATE) { this.ChangePhase(WM_PHASE_DP_DOCREATE); return 1; }
            if (ph === WM_PHASE_MULTI) { this.ChatSend(); return 1; }
            if ((ph === WM_PHASE_GAMEREAD || ph === WM_PHASE_GAMEREADp) && this.m_fileIndex >= 0 && this.CurrentRead(this.m_fileIndex)) {
                this.ChangePhase(WM_PHASE_PLAY);
                return 1;
            }
            if (this.m_phase === WM_PHASE_GAMEWRITE && this.m_fileIndex >= 0 && this.CurrentWrite(this.m_fileIndex)) {
                this.ChangePhase(WM_PHASE_PLAY);
                return 1;
            }
            return 1;
        }
        case VK_SPACE:
            if (this.m_bRunMovie) {
                this.StopMovie();
                this.m_pSound.SetSuspendSkip(1);
                return 1;
            }
            this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_FIRE);
            break;
        case VK_PAUSE:
            this.ChangePause(this.m_pDecor.GetPause() ? 0 : 1, 1);
            return 1;
        case VK_LEFT: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_LEFT); break;
        case VK_RIGHT: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_RIGHT); break;
        case VK_UP: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_UP); break;
        case VK_DOWN: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_DOWN); break;
        case VK_CONTROL: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_JUMP); break;
        case VK_SHIFT: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress | KEY_FIRE); break;
        case VK_HOME:
            return 1;
        case VK_F1:
            if (this.m_phase === WM_PHASE_PLAY) this.ChangePhase(WM_PHASE_HELP);
            return 1;
        case VK_F2:
            if (this.m_phase === WM_PHASE_PLAY) this.ChangePhase(WM_PHASE_SETUPp);
            return 1;
        case VK_F3:
            if (this.m_phase === WM_PHASE_PLAY) this.ChangePhase(WM_PHASE_GAMEWRITE);
            return 1;
        case VK_F4:
            if (this.m_phase === WM_PHASE_PLAY) this.ChangePhase(WM_PHASE_GAMEREADp);
            return 1;
        default:
            return 0;
    }
    // key_recorded:
    this.DemoRecEvent();
    return 1;
};

P.TreatKeyUp = function (wParam) {
    switch (wParam) {
        case VK_LEFT: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_LEFT); break;
        case VK_RIGHT: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_RIGHT); break;
        case VK_UP: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_UP); break;
        case VK_DOWN: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_DOWN); break;
        case VK_CONTROL: this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_JUMP); break;
        case VK_SHIFT:
        case VK_SPACE:
            this.m_pDecor.KeyChange(this.m_keyPress = this.m_keyPress & ~KEY_FIRE);
            break;
        default:
            return 0;
    }
    // key_recorded:
    this.DemoRecEvent();
    return 1;
};

const PHASE_MESSAGES = () => new Set([
    WM_PHASE_INIT, WM_PHASE_PLAY, WM_PHASE_BUILD, WM_PHASE_NAMEGAMER, WM_PHASE_CLEARGAMER, WM_PHASE_INFO,
    WM_PHASE_PLAYTEST, WM_PHASE_SETUP, WM_PHASE_MUSIC, WM_PHASE_PLAYMOVIE, WM_PHASE_WINMOVIE, WM_PHASE_SETUPp,
    WM_PHASE_REGION, WM_PHASE_GAMER, WM_PHASE_WINMOVIEDESIGN, WM_PHASE_WINMOVIEMULTI, WM_PHASE_BYE,
    WM_PHASE_NAMEDESIGN, WM_PHASE_WRITEDESIGN, WM_PHASE_READDESIGN, WM_PHASE_CLEARDESIGN, WM_PHASE_SERVICE,
    WM_PHASE_DP_DOSERVICE, WM_PHASE_DP_CANCELSERVICE, WM_PHASE_SESSION, WM_PHASE_DP_JOIN, WM_PHASE_DP_CREATELOBBY,
    WM_PHASE_DP_REFRESH, WM_PHASE_DP_CANCELSESSION, WM_PHASE_MULTI, WM_PHASE_DP_STARTMULTI, WM_PHASE_DP_CANCELMULTI,
    WM_PHASE_CREATE, WM_PHASE_DP_DOCREATE, WM_PHASE_DP_CANCELCREATE, WM_PHASE_STOP, WM_PHASE_HELP,
    WM_PHASE_GAMEWRITE, WM_PHASE_GAMEREADp, WM_PHASE_GAMEREAD, WM_PHASE_QUITPLAY, WM_PHASE_DOQUIT,
]);
let phaseMessages = null;

P.TreatEventBase = function (message, wParam, lParam) {
    message >>>= 0;
    const pos = ConvLongToPos(lParam);
    if (this.m_phase === WM_PHASE_MULTI) {
        const data = new Uint8Array(200);
        const playerId = { v: 0 };
        if (this.m_pNetwork.Receive(data, 200, playerId)) this.TreatLobbyMessage(data);
    }
    const fwKeys = wParam;

    switch (message) {
        case WM_KEYDOWN:
            return this.TreatKeyDown(wParam);
        case WM_KEYUP:
            return this.TreatKeyUp(wParam);
        case WM_LBUTTONDOWN:
        case WM_RBUTTONDOWN:
            this.m_bMousePress = 1;
            this.MouseSprite(pos);
            if (this.EventButtons(message, wParam, lParam)) return 1;
            if (this.m_phase === WM_PHASE_BUILD) {
                if (this.BuildDown(pos, fwKeys)) return 1;
            }
            if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
                if (this.PlayDown(pos, fwKeys)) return 1;
            }
            break;
        case WM_MOUSEMOVE:
            if (this.m_mouseType === MOUSETYPEGRA) {
                if (this.m_bShowMouse) {
                    this.m_pPixmap.MouseShow(1);   // montre sprite
                    this.m_bShowMouse = 0;
                }
            }
            if (this.m_mouseType === MOUSETYPEWINPOS && (pos.x !== this.m_oldMousePos.x || pos.y !== this.m_oldMousePos.y)) {
                this.m_oldMousePos = { x: pos.x, y: pos.y };
                if (G_host_warp) G_host_warp(pos.x, pos.y);   // SetCursorPos (*)
            }
            this.m_oldMousePos = { x: pos.x, y: pos.y };

            this.MouseSprite(pos);
            if (this.EventButtons(message, wParam, lParam)) return 1;
            if (this.m_phase === WM_PHASE_BUILD) {
                if (this.BuildMove(pos, fwKeys)) return 1;
            }
            if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
                if (this.PlayMove(pos, fwKeys)) return 1;
            }
            break;
        case WM_NCMOUSEMOVE:
            if (this.m_mouseType === MOUSETYPEGRA) {
                if (!this.m_bShowMouse) {
                    this.m_pPixmap.MouseShow(0);   // cache sprite
                    this.m_bShowMouse = 1;
                }
            }
            break;
        case WM_LBUTTONUP:
        case WM_RBUTTONUP:
            this.m_bMousePress = 0;
            if (this.EventButtons(message, wParam, lParam)) return 1;
            if (this.m_phase === WM_PHASE_BUILD) {
                if (this.BuildUp(pos, fwKeys)) return 1;
            }
            if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
                if (this.PlayUp(pos, fwKeys)) return 1;
            }
            if (this.m_phase === WM_PHASE_BYE) PostMessage(null, WM_CLOSE, 0, 0);
            break;
        case WM_CHAR:
            if (TEXT_PHASES().includes(this.m_phase)) {
                if (this.TreatTextInput(WM_CHAR, wParam, lParam)) return 1;
            }
            break;
        case WM_PHASE_DEMO:
            this.m_demoNumber = 0;
            this.DemoPlayStart();
            return 0;
        case WM_PHASE_DOPLAY:
            this.m_bPrivate = 0;
            this.m_mission = 1;
            if (this.DoPlayChecksWorld1() && !this.CheckWorld1()) {
                this.m_tryInsertCount = 40;
                this.m_tryPhase = WM_PHASE_PLAY;
                return this.ChangePhase(WM_PHASE_INSERT);
            }
            if (this.ChangePhase(WM_PHASE_PLAY)) return 1;
            break;
        case WM_PHASE_PRIVATE:
            this.m_bPrivate = 1;
            if (this.ChangePhase(WM_PHASE_INFO)) return 1;
            break;
        case WM_PREV: {
            const i = (this.m_keyPress & KEY_JUMP) ? 10 : 1;
            if (this.m_phase === WM_PHASE_MULTI) {
                this.m_multi -= i;
                if (this.m_multi < 1) this.m_multi = 1;
                this.m_bDrawMap = this.m_pDecor.Read(this.m_gamer, this.m_multi + 200, 0);
                if (this.m_bDrawMap) this.DrawMap();
                this.NetSendLobby();
                this.NetAdjustLobbyButtons();
                return 1;
            }
            if (this.m_bPrivate) {
                this.m_private -= i;
                if (this.m_private < 1) this.m_private = 1;
            } else {
                this.m_mission -= i;
                if (this.m_mission < 1) this.m_mission = 1;
            }
            if (this.ChangePhase(WM_PHASE_INFO)) return 1;
            break;
        }
        case WM_NEXT: {
            const i = (this.m_keyPress & KEY_JUMP) ? 10 : 1;
            const maxMission = this.m_bBuildOfficialMissions ? 320 : 20;
            if (this.m_phase === WM_PHASE_MULTI) {
                this.m_multi += i;
                if (this.m_multi > 12) this.m_multi = 12;
                this.m_bDrawMap = this.m_pDecor.Read(this.m_gamer, this.m_multi + 200, 0);
                if (this.m_bDrawMap) this.DrawMap();
                this.NetSendLobby();
                this.NetAdjustLobbyButtons();
                return 1;
            }
            if (this.m_bPrivate) {
                this.m_private += i;
                if (this.m_private > maxMission) this.m_private = maxMission;
            } else {
                this.m_mission += i;
                if (this.m_mission > maxMission) this.m_mission = maxMission;
            }
            if (this.ChangePhase(WM_PHASE_INFO)) return 1;
            break;
        }
        case WM_DECOR1: case WM_DECOR2: case WM_DECOR3: case WM_DECOR4: case WM_DECOR5: case WM_DECOR6:
        case WM_DECOR7: case WM_DECOR8: case WM_DECOR9: case WM_DECOR10: case WM_DECOR11: {
            const decors = [WM_DECOR1, WM_DECOR2, WM_DECOR3, WM_DECOR4, WM_DECOR5, WM_DECOR6, WM_DECOR7, WM_DECOR8,
                WM_DECOR9, WM_DECOR10, WM_DECOR11];
            for (const d of decors) this.SetState(d, d === message ? 1 : 0);
            const i = this.GetMenu(message);
            const k = message - WM_DECOR1;
            this.m_pDecor.SetIconLiftAndStuff(k + 1, i);
            this.m_menuDecor[0] = k;
            this.m_menuDecor[k + 1] = this.GetMenu(message);
            break;
        }
        case WM_PHASE_INTRO1:
        case WM_PHASE_INTRO2:
            if (!this.bEgames) return 0;
            if (this.ChangePhase(message)) return 1;
            break;
        case WM_MOVIE:
            this.StartMovie('movie\\essai.avi');
            this.ChangePhase(WM_PHASE_INIT);
            break;
        default:
            if (phaseMessages === null) phaseMessages = PHASE_MESSAGES();
            if (phaseMessages.has(message)) {
                if (this.ChangePhase(message)) return 1;
                break;
            }
            if (message === WM_PHASE_DONAMEGAMER || message === WM_PHASE_DOCLEARGAMER || message === WM_PHASE_DONAMEDESIGN ||
                message === WM_PHASE_DOWRITEDESIGN || message === WM_PHASE_DOREADDESIGN || message === WM_PHASE_DOCLEARDESIGN ||
                (message >= WM_BUTTON0 && message <= WM_BUTTON49)) {
                this.ChangeButtons(message);
            }
            break;
    }
    return 0;
};

let G_host_warp = null;
/** The host's pointer warp (MouseType 3, SetCursorPos). */
export function setCursorWarp(fn) { G_host_warp = fn; }
