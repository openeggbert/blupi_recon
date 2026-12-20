// CEvent (src/event.cpp), part 2: the functions after ChangePhase - saved games, movies, player
// info (data\infoNNN.blp), demos (data\demoNNN.blp), chat, text input, LoadState.

import { sprintf } from '../../core/c.js';
import { defineStruct } from '../../core/struct.js';
import { InitRandom, LoadString, AddUserPath } from './misc.js';
import { DrawTextLeft, GetTextWidth } from './text.js';
import { G } from './globals.js';
import { CEvent } from './event.js';
// @imports-begin
import {
    DPSEND_GUARANTEED, KEY_NONE, LXIMAGE, LYIMAGE, MAXCHAT, MAXDEMO, MESS_CHAT, SOUND_MOVIE,
    SOUND_TRESOR, TX_GAMESAVED, TX_READINFO, VK_BACK, VK_DELETE, VK_DOWN, VK_END, VK_HOME, VK_LEFT,
    VK_RIGHT, VK_UP, WM_BUTTON20, WM_CHAR, WM_KEYDOWN, WM_PHASE_INIT, WM_PHASE_INTRO1,
    WM_PHASE_INTRO2, WM_PHASE_PLAY,
} from './generated/constants.js';
// @imports-end

/** The player file data\infoNNN.blp (528 bytes). */
export const DescInfo = defineStruct('DescInfo', [
    ['majRev', 'i16'], ['minRev', 'i16'], ['reserve1', 'i16', 9], ['name', 'str', 100],
    ['mission', 'i16'], ['speed', 'i16'], ['bMovie', 'i16'], ['bHiliInfoButton', 'i16'],
    ['audioVolume', 'i16'], ['midiVolume', 'i16'], ['bBuildOfficialMissions', 'i16'], ['prive', 'i16'],
    ['skillUnused', 'i16'], ['multi', 'i16'], ['reserve2', 'i16', 92], ['nbVies', 'i16'], ['doors', 'i16', 100],
]);

/** Demo files: a 204-byte header, then 4-byte events. */
export const DemoHeader = defineStruct('DemoHeader', [['majRev', 'i16'], ['minRev', 'i16'], ['reserve', 'i16', 100]]);
export const DemoEvent = defineStruct('DemoEvent', [['time', 'i16'], ['input', 'i16']]);

function writeBytes(file, struct) {
    const b = struct.bytes();
    return file.fwrite(b, b.length, 1);
}

const P = CEvent.prototype;

P.ReadAll = function () {
    if (this.m_fileIndex >= 0 && this.m_bNamesExist[this.m_fileIndex] !== 0) {
        const mission = this.m_pDecor.CurrentWrite(this.m_gamer, 999);
        if (mission !== 0) {
            const bMission = { v: 0 }, bPrivate = { v: 0 };
            const read = this.m_pDecor.CurrentRead(this.m_gamer, this.m_fileIndex, bMission, bPrivate);
            if (read !== 0) this.m_pDecor.DrawMap(0, -1);
            this.m_pDecor.CurrentRead(this.m_gamer, 999, bMission, bPrivate);
        }
    }
};

P.CurrentRead = function (rank) {
    const mission = { v: 0 }, bPrivate = { v: 0 };
    if (!this.m_pDecor.CurrentRead(this.m_gamer, rank, mission, bPrivate)) return 0;
    this.m_bPrivate = bPrivate.v;
    this.SetMission(mission.v);
    this.m_saveIndex = rank;
    return 1;
};

// Passe les images d'introduction.
P.IntroStep = function () {
    if (!this.bEgames) return;   // Speedy Blupi 2 has no timed introduction
    this.m_introTime++;
    if (this.m_introTime > 20 * 3) {
        if (this.m_phase === WM_PHASE_INTRO1) { this.ChangePhase(WM_PHASE_INTRO2); return; }
        if (this.m_phase === WM_PHASE_INTRO2) { this.ChangePhase(WM_PHASE_INIT); return; }
    }
};

P.CurrentWrite = function (rank) {
    if (!this.m_pDecor.CurrentWrite(this.m_gamer, rank)) return 0;
    const str = LoadString(TX_GAMESAVED, 100);
    this.m_pDecor.NotifPush(str);
    this.m_saveIndex = rank;
    return 1;
};

P.BuildUp = function (pos, fwKeys) { return 1; };
// Modifie le décor lorsque le bouton de la souris est pressé / déplacé / relâché.
P.PlayDown = function (pos, fwKeys) { return 1; };
P.PlayMove = function (pos, fwKeys) { return 1; };
P.PlayUp = function (pos, fwKeys) { return 1; };

P.MouseRelease = function () {
    this.m_bMouseRelease = 1;
    if (G.host && G.host.showCursor) G.host.showCursor(true);
};

P.MouseCapture = function () {
    this.m_bMouseRelease = 0;
    if (G.host && G.host.showCursor) G.host.showCursor(false);
};

P.IsMouseRelease = function () { return this.m_bMouseRelease; };

/** "\User\name.xch" (the folder is the user root's User folder). */
P.AddUserExportPath = function (pFileName) {
    let dst = '\\User\\' + pFileName;
    const suffix = dst.indexOf('.xch');
    if (suffix < 0 || suffix !== dst.length - 4) dst += '.xch';
    return dst;
};

/** Copies a mission file; returns TRUE on error (as the original). */
P.CopyMission = function (srcFileName, dstFileName) {
    const data = G.vfs.read(srcFileName);
    if (!data) return 1;
    G.vfs.write(dstFileName, data);
    return 0;
};

P.StartMovie = function (pFilename) {
    if (!this.m_pMovie.GetEnable()) return 0;
    if (!this.m_bMovie) return 0;
    if (!this.m_pMovie.IsExist(pFilename)) return 0;

    const rect = { left: 1, top: 1, right: LXIMAGE - 2, bottom: LYIMAGE - 2 };
    this.m_pSound.StopMusic();
    this.m_pPixmap.SavePalette();

    const filename = pFilename.slice(0, pFilename.length - 4) + '.blp';
    this.m_pSound.Cache(SOUND_MOVIE, filename);

    if (!this.m_pMovie.Play(null, rect, pFilename)) return 0;
    this.m_bRunMovie = 1;
    this.m_pSound.PlaySoundDS(SOUND_MOVIE, 0, 0, 0);
    return 1;
};

P.StopMovie = function () {
    this.m_pMovie.Stop(null);
    this.m_pPixmap.RestorePalette();
    this.m_pPixmap.MouseInvalidate();
    this.m_pSound.Flush(SOUND_MOVIE);
    this.ChangePhase(this.m_phase);
    this.m_bRunMovie = 0;
};

P.IsMovie = function () { return this.m_bRunMovie; };

P.WriteInfo = function (gamer) {
    if (this.m_6d30 === 0) return 1;
    const filename = AddUserPath(sprintf('data\\info%.3d.blp', gamer));

    const file = G.vfs.fopen(filename, 'wb');
    if (file === null) return 0;

    // The original's DescInfo is an uninitialised stack variable: its reserved fields and the bytes
    // after the name are whatever the stack held. Here they are zero.
    const info = new DescInfo();
    info.majRev = 1;
    info.minRev = 0;
    info.name = this.m_name;
    info.prive = this.m_private;
    info.mission = this.m_mission;
    info.multi = this.m_multi;
    info.nbVies = this.m_nbVies;
    info.speed = this.m_speed;
    info.bMovie = this.m_bMovie;
    info.bHiliInfoButton = this.m_bHiliInfoButton;
    info.bBuildOfficialMissions = this.m_bBuildOfficialMissions;
    info.audioVolume = this.m_pSound.GetAudioVolume();
    info.midiVolume = this.m_pSound.GetMidiVolume();
    this.m_pDecor.GetDoors(new Uint8Array(info.doors.buffer, info.doors.byteOffset, 200));   // SB2: 200 door bytes

    const nb = writeBytes(file, info);
    if (nb < 1) { file.fclose(); return 0; }
    file.fclose();
    return 1;
};

P.ReadInfo = function (gamer) {
    this.m_6d30 = 1;
    this.m_pDecor.InitGamer();
    this.m_nbVies = 3;
    this.m_mission = 1;
    this.m_private = 1;
    this.m_multi = 1;

    const str = LoadString(TX_READINFO, 100);
    this.m_name = sprintf(str, gamer).slice(0, 99);
    const filename = AddUserPath(sprintf('data\\info%.3d.blp', gamer));

    const file = G.vfs.fopen(filename, 'rb');
    if (file === null) return 0;

    const info = new DescInfo();
    const nb = file.fread(info.bytes(), DescInfo.size, 1);
    if (nb < 1) { file.fclose(); return 0; }

    if (this.m_name.length !== 0) this.m_name = info.name;

    this.m_private = info.prive;
    this.m_mission = info.mission;
    this.m_multi = info.multi;
    this.m_nbVies = info.nbVies;
    this.m_speed = info.speed;
    this.m_bMovie = info.bMovie;
    this.m_bHiliInfoButton = info.bHiliInfoButton;
    this.m_bBuildOfficialMissions = info.bBuildOfficialMissions;

    this.m_pSound.SetAudioVolume(info.audioVolume);
    this.m_pSound.SetMidiVolume(info.midiVolume);
    this.m_pDecor.SetBuildOfficialMissions(info.bBuildOfficialMissions);
    this.m_pDecor.SetDoors(new Uint8Array(info.doors.buffer, info.doors.byteOffset, 200));   // SB2: 200 door bytes
    file.fclose();
    return 1;
};

P.ClearGamer = function (gamer) {
    this.m_6d30 = 0;
    const filename = AddUserPath(sprintf('data\\info%.3d.blp', gamer));
    G.vfs.remove(filename);
    return 1;
};

P.SetNbVies = function (lives) { this.m_nbVies = lives; };
P.GetSpeed = function () { return this.m_speed; };
P.SetSpeed = function (speed) {
    if (speed > 2) speed = 2;
    this.m_speed = speed;
};

P.DemoRecStart = function () {
    this.m_pDemoBuffer = DemoEvent.array(MAXDEMO);
    this.m_demoTime = 0;
    this.m_demoIndex = 0;
    this.m_bDemoRec = 1;
    this.m_bDemoPlay = 0;
    InitRandom();
    this.m_pDecor.SetTime(0);
    this.m_speed = 1;
};

P.DemoRecStop = function () {
    if (this.m_bDemoPlay) return;

    if (this.m_pDemoBuffer !== null) {
        const filename = sprintf('data\\demo%.3d.blp', this.GetWorld());
        G.vfs.remove(filename);
        const file = G.vfs.fopen(filename, 'wb');
        if (file !== null) {
            const header = new DemoHeader();
            header.majRev = 1;
            header.minRev = 0;
            writeBytes(file, header);
            file.fwrite(this.m_pDemoBuffer.bytes(), DemoEvent.size, this.m_demoIndex);
            file.fclose();
        }
        this.m_pDemoBuffer = null;
    }
    this.m_bDemoRec = 0;
    this.m_demoTime = 0;
};

P.DemoPlayStart = function () {
    this.m_pDemoBuffer = DemoEvent.array(MAXDEMO);

    let filename = sprintf('data\\demo%.3d.blp', this.m_demoNumber + 300);
    const file = G.vfs.fopen(filename, 'rb');
    if (file === null) return 0;

    const header = new DemoHeader();
    const nb = file.fread(header.bytes(), DemoHeader.size, 1);
    if (nb < 1) {
        this.DemoPlayStop();
        return 0;
    }

    this.m_demoEnd = file.fread(this.m_pDemoBuffer.bytes(), DemoEvent.size, MAXDEMO);
    file.fclose();

    const mission = this.m_demoNumber + 300;
    this.m_bPrivate = 1;
    this.m_private = mission;

    if (!this.m_pDecor.Read(this.m_gamer, mission, 0)) {
        this.DemoPlayStop();
        return 0;
    }
    if (!this.m_bDemoPlay) {
        const music = this.m_pDecor.GetMusic();
        if (music > 0) {
            this.m_pSound.PlayMusic(null, music);
        }
    }
    this.m_demoTime = 0;
    this.m_demoIndex = 0;
    this.m_bDemoPlay = 1;
    this.m_bDemoRec = 0;
    this.m_keyPress = KEY_NONE;
    this.m_pDecor.KeyChange(KEY_NONE);
    this.ChangePhase(WM_PHASE_PLAY);
    InitRandom();
    this.m_pDecor.SetTime(0);
    this.m_speed = 1;
    return 1;
};

P.DemoPlayStop = function () {
    this.m_pDemoBuffer = null;
    this.m_bDemoPlay = 0;
    this.m_bDemoRec = 0;
    this.m_demoTime = 0;
    this.m_keyPress = KEY_NONE;
    this.m_pDecor.KeyChange(KEY_NONE);
    this.m_private = 1;
    this.ChangePhase(WM_PHASE_INIT);
};

P.DemoStep = function () {
    if (this.m_phase === WM_PHASE_INIT) {
        if (this.m_demoTime > 1000) {   // DEF_TIME_DEMO: ~30 secondes écoulées ?
            this.m_demoNumber = 0;
            this.DemoPlayStart();   // démarre une démo automatique
        }
    }

    if (this.m_bDemoPlay && this.m_pDemoBuffer !== null) {   // démo en lecture ?
        for (;;) {
            const time = this.m_pDemoBuffer[this.m_demoIndex].time;
            if (time > this.m_demoTime) break;

            const input = this.m_pDemoBuffer[this.m_demoIndex].input;
            this.m_keyPress = input;
            this.m_demoIndex++;
            this.m_pDecor.KeyChange(this.m_keyPress);

            if (this.m_demoIndex >= this.m_demoEnd) {
                this.m_demoNumber++;   // démo suivante
                if (!this.DemoPlayStart()) {   // démarre la démo suivante
                    this.m_demoNumber = 0;   // première démo
                    this.DemoPlayStart();
                }
                return;
            }
        }
    }
    this.m_demoTime++;
};

P.DemoRecEvent = function () {
    if (this.m_bDemoRec) {
        this.m_pDemoBuffer[this.m_demoIndex].time = this.m_demoTime;
        this.m_pDemoBuffer[this.m_demoIndex].input = this.m_keyPress;
        this.m_demoIndex++;
        if (this.m_demoIndex >= MAXDEMO) this.DemoRecStop();
    }
};

P.ChatFlush = function () {
    for (let i = 0; i < MAXCHAT; i++) this.m_chatZone[i] = '';
};

P.ChatPop = function () {
    for (let i = 0; i < MAXCHAT - 1; i++) this.m_chatZone[i] = this.m_chatZone[i + 1];
    this.m_chatZone[MAXCHAT - 1] = '';
};

P.ChatPush = function (str) {
    let dest = -1;
    for (let i = 0; i < MAXCHAT; i++) {
        if (this.m_chatZone[i].length === 0) { dest = i; break; }
    }
    if (dest < 0) {
        this.ChatPop();
        dest = MAXCHAT - 1;
    }
    this.m_chatZone[dest] = str.slice(0, 99);
    this.m_pSound.PlayImage(SOUND_TRESOR, { x: LXIMAGE / 2, y: LYIMAGE / 2 }, -1, 0);
};

P.ChatSend = function () {
    if (this.m_textInput.length !== 0) {
        const playerId = this.NetSearchPlayer(this.m_pNetwork.m_dpid);
        let text = '<';
        if (playerId !== -1) text += this.m_pNetwork.m_players[playerId].name;
        text += '> ';
        text += this.m_textInput;
        this.ChatPush(text);
        const data = new Uint8Array(108);   // bytes 2, 3 and after the text: stack contents in the original
        for (let k = 0; k < text.length && 8 + k < 108; k++) data[8 + k] = text.charCodeAt(k) & 0xff;
        data[0] = 108;
        data[1] = MESS_CHAT;
        new DataView(data.buffer).setUint32(4, this.m_pNetwork.m_dpid >>> 0, true);
        this.m_pNetwork.Send(data, 108, DPSEND_GUARANTEED);
        this.m_textInput = '';
        this.m_textHiliStart = 0;
        this.m_textHiliEnd = 0;
        this.m_textCursorIndex = 0;
        this.SetEnable(WM_BUTTON20, 0);
    }
};

P.PutTextInputBox = function (pos) {
    pos = { x: pos.x, y: pos.y };
    let lg = GetTextWidth(this.m_textInput, 0);
    pos.x -= (lg / 2) | 0;
    let posD = pos.x;

    if (0 < this.m_textHiliStart) {
        const textInput = this.m_textInput.slice(0, this.m_textHiliStart);
        pos.x = posD;
        DrawTextLeft(this.m_pPixmap, pos, textInput, 0);
        lg = GetTextWidth(textInput, 0);
        posD += lg;
    }
    if (this.m_textHiliStart < this.m_textHiliEnd) {
        const textInput = this.m_textInput.slice(this.m_textHiliStart, this.m_textHiliEnd);
        pos.x = posD;
        DrawTextLeft(this.m_pPixmap, pos, textInput, 2);
        posD += GetTextWidth(textInput, 0);
    }
    if (this.m_textCursorIndex % 16 < 8) {
        pos.x = posD;
        DrawTextLeft(this.m_pPixmap, pos, '|', 0);
    }
    if (this.m_textHiliEnd < this.m_textInput.length) {
        pos.x = posD;
        DrawTextLeft(this.m_pPixmap, pos, this.m_textInput.slice(this.m_textHiliEnd), 0);
    }
    this.m_textCursorIndex++;
};

P.TextInputDelete = function () {
    if (this.m_textHiliStart < this.m_textHiliEnd) {
        this.m_textInput = this.m_textInput.slice(0, this.m_textHiliStart) + this.m_textInput.slice(this.m_textHiliEnd);
        this.m_textHiliEnd = this.m_textHiliStart;
        return 1;
    }
    return 0;
};

P.TreatTextInput = function (message, wParam, lParam) {
    let len;
    if (message === WM_CHAR) {
        this.TextInputDelete();
        len = this.m_textInput.length;
        if (len < 40 && wParam >= 0x20 && wParam <= 0xff) {
            const s = this.m_textInput;
            this.m_textInput = s.slice(0, this.m_textHiliStart) + String.fromCharCode(wParam & 0xff) + s.slice(this.m_textHiliStart);
            this.m_textHiliStart++;
            this.m_textHiliEnd++;
            this.m_textCursorIndex = 0;
            return 1;
        }
    }
    if (message === WM_KEYDOWN) {
        if (wParam === VK_BACK && !this.TextInputDelete() && this.m_textHiliStart > 0) {
            const s = this.m_textInput;
            this.m_textInput = s.slice(0, this.m_textHiliStart - 1) + s.slice(this.m_textHiliStart);
            this.m_textHiliStart--;
            this.m_textHiliEnd--;
            this.m_textCursorIndex = 0;
            return 1;
        }
        if (wParam === VK_DELETE && !this.TextInputDelete()) {
            len = this.m_textInput.length;
            if (this.m_textHiliStart < len) {
                const s = this.m_textInput;
                this.m_textInput = s.slice(0, this.m_textHiliStart) + s.slice(this.m_textHiliStart + 1);
                this.m_textCursorIndex = 0;
                return 1;
            }
        }
        if (wParam === VK_LEFT) {
            if (this.m_textHiliStart < this.m_textHiliEnd) this.m_textHiliEnd = this.m_textHiliStart;
            if (this.m_textHiliStart > 0) {
                this.m_textHiliStart--;
                this.m_textHiliEnd--;
            }
            this.m_textCursorIndex = 0;
            return 1;
        }
        if (wParam === VK_RIGHT) {
            len = this.m_textInput.length;
            if (this.m_textHiliStart < this.m_textHiliEnd) this.m_textHiliStart = this.m_textHiliEnd;
            if (this.m_textHiliStart < len) {
                this.m_textHiliStart++;
                this.m_textHiliEnd++;
            }
            this.m_textCursorIndex = 0;
            return 1;
        }
        if (wParam === VK_UP || wParam === VK_HOME) {
            this.m_textHiliStart = 0;
            this.m_textHiliEnd = 0;
            this.m_textCursorIndex = 0;
            return 1;
        }
        if (wParam === VK_DOWN || wParam === VK_END) {
            this.m_textHiliStart = this.m_textInput.length;
            this.m_textHiliEnd = this.m_textHiliStart;
            this.m_textCursorIndex = 0;
            return 1;
        }
    }
    return 0;
};

P.GetLastMousePos = function () { return { x: this.m_oldMousePos.x, y: this.m_oldMousePos.y }; };

P.LoadState = function (save) {
    const saveNum = save;
    const mission = { v: 0 }, bPrivate = { v: save };
    if (this.m_pDecor.CurrentRead(this.m_gamer, save, mission, bPrivate) === 0) return 0;
    this.m_bPrivate = bPrivate.v;
    this.SetMission(mission.v);
    this.m_saveIndex = saveNum;
    return 1;
};
