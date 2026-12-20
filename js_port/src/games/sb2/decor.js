// Speedy Blupi 2's CDecor (games/sb2/src: decor.h, decblock.cpp's constructor, decor.cpp), derived
// from the SB1 module. CDecor: the class (members of decor.h, the constructor of decblock.cpp) and the
// functions of src/decor.cpp (voyages, borders, the map, mission files, saved games, doors).
// The other TUs of the class add their functions to the prototype: decblock.js, decblupi.js,
// decmove.js, decdesign.js, decnet.js; decor_all.js assembles them.
//
// Storage: m_decor and m_bigDecor are one Int16Array each, indexed [x * MAXCELY + y] for the C
// m_decor[x][y].icon, in one buffer as in the class (reading past m_decor reads m_bigDecor);
// m_moveObject is an array of byte-backed MoveObject structs; POINT members are {x, y} objects
// that are copied on assignment (pt()).

import { pt, sprintf } from '../../core/c.js';
import { Random } from './misc.js';
import { rand } from '../../core/rand.js';
import { G } from './globals.js';
import { LoadString, AddUserPath, AddCDPath } from './misc.js';
import { CJauge } from './jauge.js';
import { MoveObject, NetMessage, DescFile, DescGameFile } from './decor_types.js';
// @imports-begin
import {
    ACTION_ADVANCE, ACTION_AIR, ACTION_CLEAR1, ACTION_CLEAR2, ACTION_CLEAR8, ACTION_JUMP,
    ACTION_RECEDE, ACTION_STOP, ACTION_TURN, ACTION_VERTIGO, CHBLUPI1, CHBUTTON, CHELEMENT,
    CLE_BLUE, CLE_GREEN, CLE_RED, DIMOBJX, DIMOBJY, DIR_LEFT, DIR_RIGHT, LXIMAGE, LYIMAGE, MAXCELX,
    MAXCELY, MAXMOVEOBJECT, MAXNETMESSAGE, MAXNETPLAYER, MAXNOTIF, MAXTEAM, SOUND_DOOR, SOUND_EGG,
    SOUND_HELICOHIGH, SOUND_HELICOLOW, SOUND_JEEPHIGH, SOUND_JEEPLOW, SOUND_JUMPEND,
    SOUND_LASTTRESOR, SOUND_NEW, SOUND_PERSOTAKE, SOUND_TAKEGLU, SOUND_TRESOR, STEP_STOPSTART,
    TRAJBYTEX, TYPE_DOOR, TYPE_EXPLO8, WM_PHASE_PLAY,
} from './generated/constants.js';
import {
    table_adapt_decor, table_adapt_fromage,
} from './generated/tables.js';
// @imports-end

const points = (n) => Array.from({ length: n }, () => ({ x: 0, y: 0 }));

export class CDecor {
    constructor() {
        // Zero-filled object (the port's NewZeroed).
        this.m_pSound = null;
        this.m_pPixmap = null;
        this.m_pNetwork = null;
        // m_decor's view spans m_bigDecor too: the original reads m_decor[100][y] (past its end) in a
        // few places, which is m_bigDecor[0][y] in the class.
        const cells = new ArrayBuffer(2 * 2 * MAXCELX * MAXCELY);
        this.m_decor = new Int16Array(cells, 0, 2 * MAXCELX * MAXCELY);
        this.m_bigDecor = new Int16Array(cells, 2 * MAXCELX * MAXCELY, MAXCELX * MAXCELY);
        this.m_balleTraj = new Uint8Array(TRAJBYTEX * MAXCELY);
        this.m_moveTraj = new Uint8Array(TRAJBYTEX * MAXCELY);
        this.m_moveObject = MoveObject.array(MAXMOVEOBJECT);
        this.m_keyPress = 0;
        this.m_lastKeyPress = 0;
        this.m_posDecor = { x: 0, y: 0 };
        this.m_dimDecor = { x: 0, y: 0 };
        this.m_posCelHili = { x: 0, y: 0 };
        this.m_dimCelHili = { x: 0, y: 0 };
        this.m_liftEnd = 0;
        this.m_phase = 0;
        this.m_term = 0;
        this.m_music = 0;
        this.m_region = 0;
        this.m_lastRegion = 0;
        this.m_iconLift = 0;
        this.m_time = 0;
        this.m_missionTitle = '';
        this.m_bPause = 0;
        this.m_nbRankCaisse = 0;
        this.m_rankCaisse = new Int32Array(MAXMOVEOBJECT);
        this.m_nbLinkCaisse = 0;
        this.m_linkCaisse = new Int32Array(MAXMOVEOBJECT);
        this.m_blupiPos = { x: 0, y: 0 };
        this.m_blupiValidPos = { x: 0, y: 0 };
        this.m_blupiAction = 0;
        this.m_blupiDir = 0;
        this.m_blupiPhase = 0;
        this.m_blupiVitesse = { x: 0, y: 0 };
        this.m_blupiIcon = 0;
        this.m_blupiSec = 0;
        this.m_blupiChannel = 0;
        this.m_blupiVector = { x: 0, y: 0 };
        this.m_blupiTransport = 0;
        this.m_blupiFocus = 0;
        this.m_blupiAir = 0;
        this.m_blupiHelico = 0;
        this.m_blupiOver = 0;
        this.m_blupiJeep = 0;
        this.m_blupiTank = 0;
        this.m_blupiSkate = 0;
        this.m_blupiNage = 0;
        this.m_blupiSurf = 0;
        this.m_blupiVent = 0;
        this.m_blupiSuspend = 0;
        this.m_blupiJumpAie = 0;
        this.m_blupiShield = 0;
        this.m_blupiPower = 0;
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        this.m_blupiInvert = 0;
        this.m_blupiBalloon = 0;
        this.m_blupiEcrase = 0;
        this.m_blupiPosHelico = { x: 0, y: 0 };
        this.m_blupiPosMagic = { x: 0, y: 0 };
        this.m_blupiRestart = 0;
        this.m_blupiFront = 0;
        this.m_blupiBullet = 0;
        this.m_blupiCle = 0;
        this.m_blupiPerso = 0;
        this.m_blupiDynamite = 0;
        this.m_blupiNoBarre = 0;
        this.m_blupiTimeShield = 0;
        this.m_blupiTimeFire = 0;
        this.m_blupiTimeMockery = 0;
        this.m_blupiTimeNoAsc = 0;
        this.m_blupiTimeOuf = 0;
        this.m_blupiActionOuf = 0;
        this.m_blupiFifoNb = 0;
        this.m_blupiFifoPos = points(10);
        this.m_blupiStartPos = points(4);
        this.m_blupiStartDir = new Int32Array(4);
        this.m_bMulti = 0;
        this.m_team = 0;
        this.m_netPacketsSent = 0;
        this.m_netPacketsSent2 = 0;
        this.m_netPacketsReceived = 0;
        this.m_netPacketsReceived2 = 0;
        this.m_netBlupiPos = points(MAXNETPLAYER);
        this.m_netBlupiIcon = new Int32Array(MAXNETPLAYER);
        this.m_netBlupiSec = new Int32Array(MAXNETPLAYER);
        this.m_netBlupiTransport = new Int32Array(MAXNETPLAYER);
        this.m_netTransports = new Int32Array(MAXNETPLAYER);
        this.m_netTimes = new Int32Array(MAXNETPLAYER);
        this.m_netPrevTimes = new Int32Array(MAXNETPLAYER);
        this.m_netTimeSincePacket = new Int32Array(MAXNETPLAYER);
        this.m_netVitesses = points(MAXNETPLAYER);
        this.m_netBlupiPrevPos = points(MAXNETPLAYER);
        this.m_netPacketPos = { x: 0, y: 0 };
        this.m_netPacketIcon = 0;
        this.m_netMessages = NetMessage.array(MAXNETMESSAGE);
        this.m_netMessageIndex1 = 0;
        this.m_netMessageIndex2 = 0;
        this.m_netMessageIndex3 = 0;
        this.m_notifText = new Array(MAXNOTIF).fill('');
        this.m_notifTime = 0;
        this.m_jauges = [new CJauge(), new CJauge()];
        this.m_blupiLevel = 0;
        this.m_blupiEnergyUnused = 0;
        this.m_bHelicoMarch = 0;
        this.m_bHelicoStop = 0;
        this.m_bJeepMarch = 0;
        this.m_bJeepStop = 0;
        this.m_bFoundCle = 0;
        this.m_bPrivate = 0;
        this.m_bCheatDoors = 0;
        this.m_bSuperBlupi = 0;
        this.m_bDrawSecret = 0;
        this.m_bBuildOfficialMissions = 0;
        this.m_bNetPacked = 0;
        this.m_bNetMovePredict = 0;
        this.m_bNetDebug = 0;
        this.m_bJoystick = 0;
        this.m_bDemoPlay = 0;
        this.m_mission = 0;
        this.m_doors = new Uint8Array(200);
        this.m_nbVies = 0;
        this.m_nbTresor = 0;
        this.m_totalTresor = 0;
        this.m_goalPhase = 0;
        this.m_scrollFollow = 0;
        this.m_scrollPoint = { x: 0, y: 0 };
        this.m_scrollAdd = { x: 0, y: 0 };
        this.m_voyageIcon = 0;
        this.m_voyageChannel = 0;
        this.m_voyagePhase = 0;
        this.m_voyageTotal = 0;
        this.m_voyageStart = { x: 0, y: 0 };
        this.m_voyageEnd = { x: 0, y: 0 };
        this.m_decorAction = 0;
        this.m_decorPhase = 0;
        this.m_lastDecorIndexes = new Int32Array(200);
        this.m_detectIcon = 0;

        // CDecor::CDecor (src/decblock.cpp)
        for (let i = 0; i < 200; i++) this.m_lastDecorIndexes[i] = 0;
        this.m_lastRegion = -1;
        this.m_iconLift = 0;
        this.m_time = 0;
        this.m_bCheatDoors = 0;
        this.m_bSuperBlupi = 0;
        this.m_bDrawSecret = 0;
        this.m_bBuildOfficialMissions = 0;
        this.m_bNetPacked = 0;
        this.m_bNetMovePredict = 1;
        this.m_bNetDebug = 0;
        this.m_bMulti = 0;
        this.m_team = 0;
        this.m_netPacketsSent = 0;
        this.m_netPacketsSent2 = 0;
        this.m_netPacketsReceived = 0;
        this.m_netPacketsReceived2 = 0;
    }

    /** m_decor[x / DIMOBJX][y / DIMOBJY].icon for a world position (C division). */
    decorAt(x, y) { return this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)]; }

    // --- inline functions of src/decor.h ---------------------------------------------------------

    IsValidCel(cel) { return cel.x >= 0 && cel.x < MAXCELX && cel.y >= 0 && cel.y < MAXCELY ? 1 : 0; }

    MoveObjectCopy(dest, src) { dest.copyFrom(src); }

    StopVehicleSound() {
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
    }

    IsDeadAction(action) {
        return action === ACTION_CLEAR1 || (action >= ACTION_CLEAR2 && action <= ACTION_CLEAR8) ? 1 : 0;
    }

    StopBlupi(bSetFocus = 0) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
        if (bSetFocus) this.m_blupiFocus = 1;
    }

    IsBlupiVehicle() { return this.IsBlupiMotorVehicle() || this.m_blupiSkate ? 1 : 0; }

    IsBlupiMotorVehicle() { return this.m_blupiHelico || this.m_blupiJeep || this.m_blupiTank ? 1 : 0; }

    IsBlupiStanding() {
        return !(this.m_blupiAction === ACTION_TURN || this.m_blupiAction === ACTION_JUMP ||
            this.m_blupiAction === ACTION_AIR || this.m_blupiAction === ACTION_VERTIGO ||
            this.m_blupiAction === ACTION_ADVANCE || this.m_blupiAction === ACTION_RECEDE) &&
            !this.IsBlupiVehicle() &&
            !(this.m_blupiAir || this.m_blupiNage || this.m_blupiSurf || this.m_blupiSuspend) ? 1 : 0;
    }

    // --- src/decor.cpp ---------------------------------------------------------------------------

    VoyageGetPosVie(nbVies) { return { x: nbVies * 20 - 5, y: 417 }; }

    VoyageInit(start, end, icon, channel) {
        if (this.m_voyageIcon !== -1) {
            this.m_voyagePhase = this.m_voyageTotal;
            this.VoyageStep();
        }
        this.m_voyageStart = pt(start);
        this.m_voyageEnd = pt(end);
        this.m_voyageIcon = icon;
        this.m_voyageChannel = channel;
        const num = Math.abs(end.x - start.x);
        const num2 = Math.abs(end.y - start.y);
        this.m_voyagePhase = 0;
        this.m_voyageTotal = ((num + num2) / 10) | 0;
        if (icon === 48 && this.m_voyageChannel === this.GetBlupiChannelStandard()) {
            this.m_voyageTotal = 60;
            this.m_nbVies--;
            this.m_pSound.PlayImage(SOUND_NEW, end, -1, 0);
        }
        const v = this.m_voyageIcon, el = this.m_voyageChannel === CHELEMENT;
        if (v === 21 && el) this.m_pSound.PlayImage(SOUND_EGG, start, -1, 0);
        if (v === 6 && el) {
            if (this.m_nbTresor === this.m_totalTresor - 1) this.m_pSound.PlayImage(SOUND_LASTTRESOR, start, -1, 0);
            else this.m_pSound.PlayImage(SOUND_TRESOR, start, -1, 0);
        }
        if (v === 215 && el) this.m_pSound.PlayImage(SOUND_TRESOR, start, -1, 0);
        if (v === 222 && el) this.m_pSound.PlayImage(SOUND_TRESOR, start, -1, 0);
        if (v === 229 && el) this.m_pSound.PlayImage(SOUND_TRESOR, start, -1, 0);
        if (v === this.GetIconPerso() && this.m_voyageChannel === CHBUTTON) this.m_pSound.PlayImage(SOUND_PERSOTAKE, start, -1, 0);
        if (v === 252 && el) this.m_pSound.PlayImage(SOUND_PERSOTAKE, start, -1, 0);
        if (v === 177 && el) this.m_pSound.PlayImage(SOUND_TAKEGLU, start, -1, 0);
        if (this.m_voyageIcon === 230 && el) this.m_voyageTotal = 100;
        if (this.m_voyageIcon === 40 && el) this.m_voyageTotal = 70;
    }

    VoyageStep() {
        if (this.m_voyageIcon === -1) return;
        const el = this.m_voyageChannel === CHELEMENT;
        if (this.m_voyagePhase < this.m_voyageTotal) {
            if (this.m_time % 2 === 0 && this.m_voyageIcon >= 230 && this.m_voyageIcon <= 241 && el) {
                this.m_voyageIcon++;
                if (this.m_voyageIcon > 241) this.m_voyageIcon = 230;
            }
        } else {
            if (this.m_voyageIcon === 48 && this.m_voyageChannel === this.GetBlupiChannelStandard()) {
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 1;
                this.m_blupiEnergyUnused = 100;
            }
            if (this.m_voyageIcon === 21 && el) {
                this.m_nbVies++;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 6 && el) {
                this.m_nbTresor++;
                this.OpenDoorsTresor();
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 215 && el) {
                this.m_blupiCle |= CLE_RED;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 222 && el) {
                this.m_blupiCle |= CLE_GREEN;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 229 && el) {
                this.m_blupiCle |= CLE_BLUE;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === this.GetIconPerso() && this.m_voyageChannel === CHBUTTON) {
                this.m_blupiPerso++;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 252 && el) {
                this.m_blupiDynamite++;
                this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            }
            if (this.m_voyageIcon === 177 && el) this.m_pSound.PlayImage(SOUND_JUMPEND, this.m_voyageEnd, -1, 0);
            this.m_voyageIcon = -1;
        }
        this.m_voyagePhase++;
    }

    VoyageDraw(view = null) {
        if (this.m_voyageIcon === -1) return;
        const el = this.m_voyageChannel === CHELEMENT;
        let phase = this.m_voyagePhase;
        if (this.m_voyageIcon === 40 && el) {
            phase -= 30;
            if (phase < 0) phase = 0;
        }
        const pos = {
            x: this.m_voyageStart.x + (((this.m_voyageEnd.x - this.m_voyageStart.x) * phase / this.m_voyageTotal) | 0),
            y: this.m_voyageStart.y + (((this.m_voyageEnd.y - this.m_voyageStart.y) * phase / this.m_voyageTotal) | 0),
        };
        if (view) {
            // Wide view: from the object's place (the frame) to its HUD counter (hudX); no particles.
            if (this.m_voyageTotal > 0) pos.x += view.frameX - view.hudX + (((view.hudX - view.frameX) * phase / this.m_voyageTotal) | 0);
            if (this.m_voyageIcon !== 40 || !el || phase !== 0) this.m_pPixmap.QuickIcon(this.m_voyageChannel, this.m_voyageIcon, pos);
            return;
        }
        if (this.m_voyageIcon !== 40 || !el || phase !== 0) this.m_pPixmap.QuickIcon(this.m_voyageChannel, this.m_voyageIcon, pos);
        if (this.m_voyageIcon === 40 && el) {
            pos.x += this.m_posDecor.x - 34;
            pos.y += this.m_posDecor.y;
            let vx = speed[Random(0, 6)];
            let vy = Random(-10, 10);
            if (phase === 0) {
                vx = (vx / 2) | 0;
                vy *= 4;
            }
            pos.y += vy;
            this.ObjectStart(pos, TYPE_EXPLO8, vx, 1);
        }
    }

    IsRightBorder(x, y, dx, dy) {
        const num = this.m_dimDecor.x !== 0 ? 100 : 10;
        const num2 = this.m_dimDecor.y !== 0 ? 100 : 8;
        if (x < 0 || x >= num || y < 0 || y >= num2) return 1;

        let icon = this.m_decor[(x + dx) * MAXCELY + (y + dy)];
        if ((icon >= 386 && icon <= 397) || icon === 400) {
            icon = this.m_decor[x * MAXCELY + y];
            return (icon >= 386 && icon <= 397) || icon === 400 ? 1 : 0;
        }
        if (icon >= 250 && icon <= 260) {
            icon = this.m_decor[x * MAXCELY + y];
            return icon >= 250 && icon <= 260 ? 1 : 0;
        }
        icon = this.m_decor[x * MAXCELY + y];
        if (icon === -1) return 0;
        if (icon === 0x20 || icon === 0x21 || icon === 0x22) return 0;
        if (icon === 0x5c || icon === 0x44) return dy !== -1 ? 1 : 0;
        if (icon === 317) return dy !== 1 ? 1 : 0;
        if (icon === 0x13 || icon === 0x15 || icon === 0x19 || icon === 0x1a || icon === 0x1c) return dy !== 1 ? 1 : 0;
        if (icon === 0x1b) return dx === 0 ? 1 : 0;
        if (icon >= 0x2d && icon <= 0x2f) return dy !== 1 ? 1 : 0;
        if (icon === 0x0f || icon === 0x10 || icon === 0x4b || icon === 0x59 || icon === 0x5a || icon === 0x9b) {
            if (dx === -1 || dy === 1) return 0;
            return 1;
        }
        if (icon === 0x11 || icon === 0x12 || icon === 0x4a || icon === 0x57 || icon === 0x58 || icon === 0x9a) {
            if (dx === 1 || dy === 1) return 0;
            return 1;
        }
        if (icon === 0x4c || icon === 0x4d || icon === 199 || icon === 200) return dx === 0 ? 1 : 0;
        if (icon >= 0x6e && icon <= 0x7d) return 0;
        if (icon === 0x7e) return dx === 1 ? 1 : 0;
        if (icon === 0x81) return dx === -1 ? 1 : 0;
        if (icon === 0x84) return dy === 1 ? 1 : 0;
        if (icon === 0x87) return dy === -1 ? 1 : 0;
        if (icon >= 0x8b && icon <= 0x8f) return 0;
        if (icon === 0x8a) return dy === -1 ? 1 : 0;
        if (icon === 0xca) return 0;
        if (icon === 0x6b || icon === 0x6c || icon === 0x6d || icon === 0x9d) return dx !== 0 ? 1 : 0;
        if ((icon >= 0x9e && icon <= 0xb5) || icon === 309 || icon === 310 || (icon >= 410 && icon <= 420)) return dy === 1 ? 1 : 0;
        if (icon === 0xb6 || icon === 0xb7) return dy !== 0 ? 1 : 0;
        if (icon >= 334 && icon <= 336) return dy !== 0 ? 1 : 0;
        if (icon >= 250 && icon <= 260) return 0;
        if (icon >= 264 && icon <= 282) return 0;
        if (icon === 378) return 0;
        if (icon === 404 || icon === 410) return 0;
        if (icon >= 421 && icon <= 440) return dy !== 0 ? 1 : 0;
        return 1;
    }

    IsFromage(x, y) {
        if (x < 0 || x >= MAXCELX || y < 0 || y >= MAXCELY) return 0;
        const icon = this.m_decor[x * MAXCELY + y];
        if (icon >= 246 && icon <= 249) return 1;
        return icon === 339 ? 1 : 0;
    }

    IsGrotte(x, y) {
        if (x < 0 || x >= MAXCELX || y < 0 || y >= MAXCELY) return 0;
        const icon = this.m_decor[x * MAXCELY + y];
        if (icon === 284 || icon === 301) return 1;
        return icon === 337 ? 1 : 0;
    }

    AdaptMidBorder(x, y) {
        if (x < 0 || x >= MAXCELX || y < 0 || y >= MAXCELY) return;
        const k = x * MAXCELY + y;
        let num = 15;
        if (!this.IsRightBorder(x, y + 1, 0, -1)) num &= ~1;
        if (!this.IsRightBorder(x, y - 1, 0, 1)) num &= ~2;
        if (!this.IsRightBorder(x + 1, y, -1, 0)) num &= ~4;
        if (!this.IsRightBorder(x - 1, y, 1, 0)) num &= ~8;
        let num2 = this.m_decor[k];
        if (num2 === 156) num2 = 35;
        if (num2 === 252 || num2 === 253) num2 = 251;
        if (num2 === 255) num2 = 254;
        if (num2 === 362) num2 = 347;
        if (num2 === 363) num2 = 348;
        if (num2 >= 341 && num2 <= 346) num2 = 341;
        for (let i = 0; i < 144; i++) {
            if (num2 === table_adapt_decor[i]) {
                num2 = table_adapt_decor[((i / 16) | 0) * 16 + num];
                if (num2 === 35 && rand() % 2 === 0) num2 = 156;
                if (num2 === 251) num2 = Random(251, 253);
                if (num2 === 254 && rand() % 2 === 0) num2 = 255;
                if (num2 === 347 && rand() % 2 === 0) num2 = 362;
                if (num2 === 348 && rand() % 2 === 0) num2 = 363;
                if (num2 === 341) num2 = Random(341, 346);
                this.m_decor[k] = num2;
                return;
            }
        }
        num2 = this.m_decor[k];
        if (num2 === -1 || (num2 >= 264 && num2 <= 282)) {
            num = 15;
            if (!this.IsFromage(x, y + 1)) num &= ~1;
            if (!this.IsFromage(x, y - 1)) num &= ~2;
            if (!this.IsFromage(x + 1, y)) num &= ~4;
            if (!this.IsFromage(x - 1, y)) num &= ~8;
            num2 = table_adapt_fromage[num];
            if (num2 === 268 && rand() % 2 === 0) num2 = 279;
            if (num2 === 269 && rand() % 2 === 0) num2 = 280;
            if (num2 === 264 && rand() % 2 === 0) num2 = 281;
            if (num2 === 265 && rand() % 2 === 0) num2 = 282;
            this.m_decor[k] = num2;
        }
        num2 = this.m_decor[k];
        if (num2 === -1 || (num2 >= 285 && num2 <= 303 && num2 !== 301)) {
            num = 15;
            if (!this.IsGrotte(x, y + 1)) num &= ~1;
            if (!this.IsGrotte(x, y - 1)) num &= ~2;
            if (!this.IsGrotte(x + 1, y)) num &= ~4;
            if (!this.IsGrotte(x - 1, y)) num &= ~8;
            num2 = table_adapt_fromage[num + 16];
            if (num2 === 289 && rand() % 2 === 0) num2 = 300;
            if (num2 === 285 && rand() % 2 === 0) num2 = 302;
            if (num2 === 286 && rand() % 2 === 0) num2 = 303;
            this.m_decor[k] = num2;
        }
    }

    AdaptBorder(celIn) {
        const cel = pt(celIn);
        this.AdaptMidBorder(cel.x, cel.y);
        this.AdaptMidBorder(cel.x + 1, cel.y);
        this.AdaptMidBorder(cel.x - 1, cel.y);
        this.AdaptMidBorder(cel.x, cel.y + 1);
        this.AdaptMidBorder(cel.x, cel.y - 1);
        let icon = this.m_decor[cel.x * MAXCELY + cel.y];
        if (icon !== -1 && !this.IsPassIcon(icon)) this.MoveObjectDelete(cel);
        icon = this.m_decor[cel.x * MAXCELY + cel.y];
        if (icon === 304) {
            for (let i = 0; i < 4; i++) {
                cel.y++;
                if (cel.y >= 100) break;
                icon = this.m_decor[cel.x * MAXCELY + cel.y];
                if (icon !== -1) break;
                this.m_decor[cel.x * MAXCELY + cel.y] = 305;
            }
        }
        if (icon === -1) {
            for (let i = 0; i < 4; i++) {
                cel.y++;
                if (cel.y >= 100) return;
                icon = this.m_decor[cel.x * MAXCELY + cel.y];
                if (icon !== 305) return;
                this.m_decor[cel.x * MAXCELY + cel.y] = -1;
            }
        }
    }

    DrawMap(bPlay, team) {
        const oldPosDecor = pt(this.m_posDecor);
        const oldScrollPoint = pt(this.m_scrollPoint);
        const oldPhase = this.m_phase;
        const oldBlupiChannel = this.m_blupiChannel;
        const oldTeam = this.m_team;
        const bOldMulti = this.m_bMulti;
        this.m_blupiChannel = 2;
        this.m_team = 0;
        this.m_phase = WM_PHASE_PLAY;
        this.LoadImages();
        if (bPlay) this.PlayPrepare(1);
        this.m_bMulti = 0;
        if (team >= 0 && team < MAXTEAM) {
            for (let i = 0; i < MAXTEAM; i++) {
                if (this.m_pNetwork.m_players[i].bIsPresent) {
                    const playerTeam = this.m_pNetwork.m_players[i].team;
                    const icon = this.m_blupiStartDir[playerTeam] === DIR_LEFT ? 4 : 0;
                    let channel = 2;
                    if (playerTeam >= 1 && playerTeam < MAXTEAM) channel = CHBLUPI1 + playerTeam - 1;
                    if (i === team) {
                        this.m_blupiPos = pt(this.m_blupiStartPos[playerTeam]);
                        this.m_blupiDir = this.m_blupiStartDir[playerTeam];
                        this.m_blupiIcon = icon;
                        this.m_blupiChannel = channel;
                        this.m_team = playerTeam;
                    } else {
                        this.m_netBlupiPos[i] = pt(this.m_blupiStartPos[playerTeam]);
                        this.m_netBlupiSec[i] = 0;
                        this.m_netBlupiIcon[i] = icon;
                        this.m_netBlupiTransport[i] = channel;
                    }
                } else {
                    this.m_netBlupiIcon[i] = -1;
                }
            }
            this.m_scrollPoint = pt(this.m_blupiPos);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_bMulti = 1;
        }
        const maxx = this.m_dimDecor.x !== 0 ? MAXCELX * DIMOBJX - 522 : 118;
        this.m_posDecor.x = this.m_scrollPoint.x - ((522 / 2) | 0);
        if (this.m_posDecor.x < 0) this.m_posDecor.x = 0;
        if (this.m_posDecor.x > maxx) this.m_posDecor.x = maxx;
        const maxy = this.m_dimDecor.y !== 0 ? MAXCELY * DIMOBJY - 400 : 80;
        this.m_posDecor.y = this.m_scrollPoint.y - 200;
        if (this.m_posDecor.y < 0) this.m_posDecor.y = 0;
        if (this.m_posDecor.y > maxy) this.m_posDecor.y = maxy;

        this.m_scrollPoint = pt(this.m_posDecor);
        this.Build({ left: 0, top: 0, right: LXIMAGE, bottom: LYIMAGE }, { x: 320, y: 240 });
        this.m_pPixmap.DrawMap(8, { left: 0, top: 0, right: 522, bottom: 400 }, { left: 0, top: 0, right: 206, bottom: 158 });
        this.m_posDecor = oldPosDecor;
        this.m_scrollPoint = oldScrollPoint;
        this.m_phase = oldPhase;
        this.m_blupiChannel = oldBlupiChannel;
        this.m_team = oldTeam;
        this.m_bMulti = bOldMulti;
        return 1;
    }

    /** The mission file's path (the C fills str); SB2: both through AddUserPath. */
    GetMissionPath(user, mission, bUser) {
        if (bUser) return AddUserPath(sprintf('data\\u%.3d-%.3d.blp', user, mission));
        return AddUserPath(sprintf('data\\world%.3d.blp', mission));
    }

    /** The !_DEMO arm: official worlds through AddUserPath (the June demo uses AddCDPath). */
    OfficialMissionPath(str) { return AddUserPath(str); }

    /** DescFile's revision fields as written (the !_DEMO arm). */
    WriteRevision(buffer) {
        buffer.minRev = 3;
        buffer.reserve1[0] = 0;
    }

    Write(gamer, mission, bUser) {
        const filename = this.GetMissionPath(gamer, mission, bUser);
        const file = G.vfs.fopen(filename, 'wb');
        if (file === null) return 0;

        const pBuffer = new DescFile();
        pBuffer.majRev = 1;
        this.WriteRevision(pBuffer);
        pBuffer.posDecor = this.m_posDecor;
        pBuffer.dimDecor = this.m_dimDecor;
        pBuffer.music = this.m_music;
        pBuffer.region = this.m_region;
        this.WriteTitle(pBuffer);
        for (let i = 0; i < MAXTEAM; i++) {
            pBuffer.blupiPos[i].x = this.m_blupiStartPos[i].x;
            pBuffer.blupiPos[i].y = this.m_blupiStartPos[i].y;
            pBuffer.blupiDir[i] = this.m_blupiStartDir[i];
        }

        const header = pBuffer.bytes();
        if (file.fwrite(header, header.length, 1) < 1) { file.fclose(); return 0; }
        const cells = new Uint8Array(this.m_decor.buffer);
        if (file.fwrite(cells, 2, MAXCELX * MAXCELY, 0) < MAXCELX * MAXCELY) { file.fclose(); return 0; }
        if (file.fwrite(cells, 2, MAXCELX * MAXCELY, 2 * MAXCELX * MAXCELY) < MAXCELX * MAXCELY) { file.fclose(); return 0; }
        if (file.fwrite(this.m_moveObject.bytes(), MoveObject.size, MAXMOVEOBJECT) < MAXMOVEOBJECT) { file.fclose(); return 0; }
        file.fclose();
        return 1;
    }

    /** The !_DEMO arm: level files store the mission title. */
    WriteTitle(buffer) { buffer.name = this.m_missionTitle; }

    Read(gamer, mission, bUser) {
        this.InitDecor();
        const filename = this.GetMissionPath(gamer, mission, bUser);
        const fail = (file) => {
            if (file) file.fclose();
            this.InitDecor();
            return 0;
        };

        const file = G.vfs.fopen(filename, 'rb');
        if (file === null) return fail(null);

        const pBuffer = new DescFile();
        let nb = file.fread(pBuffer.bytes(), DescFile.size, 1);
        if (nb < 1) return fail(file);

        const majRev = pBuffer.majRev;
        const minRev = pBuffer.minRev;
        this.m_posDecor = pt(pBuffer.posDecor);
        this.m_dimDecor = pt(pBuffer.dimDecor);
        this.m_music = pBuffer.music;
        this.m_region = pBuffer.region;
        this.ReadTitle(majRev, minRev, pBuffer);

        for (let i = 0; i < MAXTEAM; i++) {
            this.m_blupiStartPos[i] = pt(pBuffer.blupiPos[i]);
            this.m_blupiStartDir[i] = pBuffer.blupiDir[i];
        }

        const cells = new Uint8Array(this.m_decor.buffer);
        nb = file.fread(cells, 2, MAXCELX * MAXCELY, 0);
        if (nb < MAXCELX * MAXCELY) return fail(file);
        for (let k = 0; k < MAXCELX * MAXCELY; k++) {
            if (this.m_decor[k] >= 48 && this.m_decor[k] <= 67) this.m_decor[k] = 215;
        }

        if (majRev !== 1 || minRev !== 0) {
            nb = file.fread(cells, 2, MAXCELX * MAXCELY, 2 * MAXCELX * MAXCELY);
            if (nb < MAXCELX * MAXCELY) return fail(file);
        }

        if (majRev === 1 && minRev <= 1) {
            this.m_moveObject.bytes().fill(0);
            nb = file.fread(this.m_moveObject.bytes(), MoveObject.size, MAXMOVEOBJECT / 2);
            if (nb < MAXMOVEOBJECT / 2) return fail(file);
        } else {
            nb = file.fread(this.m_moveObject.bytes(), MoveObject.size, MAXMOVEOBJECT);
            if (nb < MAXMOVEOBJECT) return fail(file);
        }
        file.fclose();
        return 1;
    }

    /** The !_DEMO arm accepts every level (the June demo rejects official levels below 200). */
    ReadAccepts(mission, buffer) { return true; }

    /** The !_DEMO arm: revision 1.3 files carry the mission title. */
    ReadTitle(majRev, minRev, buffer) {
        if (majRev >= 1 && minRev >= 3) this.m_missionTitle = buffer.name;
    }

    DeleteMission(user, mission, bUser) {
        G.vfs.remove(this.GetMissionPath(user, mission, bUser));
        return 1;
    }

    /** DescGameFile's marker at file offset 12 (reseve1[0]; the !_DEMO arm). */
    SaveMarker() { return 0; }

    CurrentWrite(gamer, mission) {
        const filename = AddUserPath(sprintf('data\\s%.3d-%.3d.blp', gamer, mission));
        const file = G.vfs.fopen(filename, 'wb');
        if (file === null) return 0;

        const b = new DescGameFile();
        b.lg = DescGameFile.size;
        b.majRev = 1;
        b.minRev = 4;
        b.reseve1[0] = 0;
        b.decor.set(this.m_decor.subarray(0, MAXCELX * MAXCELY));
        b.bigDecor.set(this.m_bigDecor);
        b.balleTraj.set(this.m_balleTraj);
        b.moveTraj.set(this.m_moveTraj);
        for (let i = 0; i < MAXMOVEOBJECT; i++) b.moveObject[i].copyFrom(this.m_moveObject[i]);
        b.posDecor = this.m_posDecor;
        b.dimDecor = this.m_dimDecor;
        b.phase = this.m_phase;
        b.term = this.m_term;
        b.music = this.m_music;
        b.region = this.m_region;
        b.time = this.m_time;
        storeTitle(b.missionTitle, this.m_missionTitle);
        b.nbRankCaisse = this.m_nbRankCaisse;
        b.rankCaisse.set(this.m_rankCaisse);
        b.nbLinkCaisse = this.m_nbLinkCaisse;
        b.linkCaisse.set(this.m_linkCaisse);
        b.blupiPos = this.m_blupiPos;
        b.blupiValidPos = this.m_blupiValidPos;
        b.blupiAction = this.m_blupiAction;
        b.blupiDir = this.m_blupiDir;
        b.blupiPhase = this.m_blupiPhase;
        b.blupiVitesse = this.m_blupiVitesse;
        b.blupiIcon = this.m_blupiIcon;
        b.blupiSec = this.m_blupiSec;
        b.blupiChannel = this.m_blupiChannel;
        b.blupiVector = this.m_blupiVector;
        b.blupiTransport = this.m_blupiTransport;
        b.blupiFocus = this.m_blupiFocus;
        b.blupiAir = this.m_blupiAir;
        b.blupiHelico = this.m_blupiHelico;
        b.blupiOver = this.m_blupiOver;
        b.blupiJeep = this.m_blupiJeep;
        b.blupiTank = this.m_blupiTank;
        b.blupiSkate = this.m_blupiSkate;
        b.blupiNage = this.m_blupiNage;
        b.blupiSurf = this.m_blupiSurf;
        b.blupiVent = this.m_blupiVent;
        b.blupiSuspend = this.m_blupiSuspend;
        b.blupiJumpAie = this.m_blupiJumpAie;
        b.blupiShield = this.m_blupiShield;
        b.blupiPower = this.m_blupiPower;
        b.blupiCloud = this.m_blupiCloud;
        b.blupiHide = this.m_blupiHide;
        b.blupiInvert = this.m_blupiInvert;
        b.blupiBalloon = this.m_blupiBalloon;
        b.blupiEcrase = this.m_blupiEcrase;
        b.blupiPosHelico = this.m_blupiPosHelico;
        b.blupiPosMagic = this.m_blupiPosMagic;
        b.blupiRestart = this.m_blupiRestart;
        b.blupiFront = this.m_blupiFront;
        b.blupiBullet = this.m_blupiBullet;
        b.blupiCle = this.m_blupiCle;
        b.blupiPerso = this.m_blupiPerso;
        b.blupiDynamite = this.m_blupiDynamite;
        b.blupiNoBarre = this.m_blupiNoBarre;
        b.blupiTimeShield = this.m_blupiTimeShield;
        b.blupiTimeFire = this.m_blupiTimeFire;
        b.blupiTimeNoAsc = this.m_blupiTimeNoAsc;
        b.blupiTimeOuf = this.m_blupiTimeOuf;
        b.blupiActionOuf = this.m_blupiActionOuf;
        b.blupiFifoNb = this.m_blupiFifoNb;
        for (let i = 0; i < 10; i++) b.blupiFifoPos[i] = this.m_blupiFifoPos[i];
        for (let i = 0; i < MAXTEAM; i++) b.blupiStartPos[i] = this.m_blupiStartPos[i];
        b.blupiStartDir.set(this.m_blupiStartDir);
        for (let i = 0; i < 2; i++) {
            b.jaugeHide[i] = this.m_jauges[i].GetHide();
            b.jaugeType[i] = this.m_jauges[i].GetType();
            b.jaugeLevel[i] = this.m_jauges[i].GetLevel();
        }
        b.blupiLevel = this.m_blupiLevel;
        b.energyUnused = this.m_blupiEnergyUnused;
        b.playHelicoHigh = this.m_bHelicoMarch;
        b.playHelicoLow = this.m_bHelicoStop;
        b.playJeepHigh = this.m_bJeepMarch;
        b.playJeepLow = this.m_bJeepStop;
        b.bFoundCle = this.m_bFoundCle;
        b.bPrivate = this.m_bPrivate;
        b.bCheatDoors = this.m_bCheatDoors;
        b.bSuperBlupi = this.m_bSuperBlupi;
        b.bDrawSecret = this.m_bDrawSecret;
        b.bJoystick = this.m_bJoystick;
        b.mission = this.m_mission;
        b.doors.set(this.m_doors);
        b.nbVies = this.m_nbVies;
        b.nbTresor = this.m_nbTresor;
        b.totalTresor = this.m_totalTresor;
        b.goalPhase = this.m_goalPhase;
        b.scrollFollow = this.m_scrollFollow;
        b.scrollPoint = this.m_scrollPoint;
        b.scrollAdd = this.m_scrollAdd;
        b.voyageIcon = this.m_voyageIcon;
        b.voyageChannel = this.m_voyageChannel;
        b.voyagePhase = this.m_voyagePhase;
        b.voyageTotal = this.m_voyageTotal;
        b.voyageStart = this.m_voyageStart;
        b.voyageEnd = this.m_voyageEnd;
        b.decorAction = this.m_decorAction;
        b.decorPhase = this.m_decorPhase;

        const bytes = b.bytes();
        const nb = file.fwrite(bytes, bytes.length, 1);
        file.fclose();
        return nb < 1 ? 0 : 1;
    }

    /** Reads a saved game's DescGameFile, or null. */
    readGameFile(gamer, mission) {
        const filename = AddUserPath(sprintf('data\\s%.3d-%.3d.blp', gamer, mission));
        const file = G.vfs.fopen(filename, 'rb');
        if (file === null) return null;
        const b = new DescGameFile();
        const nb = file.fread(b.bytes(), DescGameFile.size, 1);
        file.fclose();
        if (nb < 1) return null;
        if (b.lg !== DescGameFile.size) return null;
        return b;
    }

    /** pMission and pbPrivate are boxes {v}. */
    CurrentRead(gamer, mission, pMission, pbPrivate) {
        const b = this.readGameFile(gamer, mission);
        if (b === null) return 0;

        const minRev = b.minRev;
        this.m_decor.set(b.decor, 0);
        this.m_bigDecor.set(b.bigDecor);
        if (minRev >= 3) this.m_balleTraj.set(b.balleTraj);
        else this.FlushBalleTraj();
        if (minRev >= 4) this.m_moveTraj.set(b.moveTraj);
        else this.FlushMoveTraj();
        for (let i = 0; i < MAXMOVEOBJECT; i++) this.m_moveObject[i].copyFrom(b.moveObject[i]);
        this.m_posDecor = pt(b.posDecor);
        this.m_dimDecor = pt(b.dimDecor);
        this.m_phase = b.phase;
        this.m_term = b.term;
        this.m_music = b.music;
        this.m_region = b.region;
        this.m_time = b.time;
        this.m_missionTitle = titleOf(b.missionTitle);
        this.m_nbRankCaisse = b.nbRankCaisse;
        this.m_rankCaisse.set(b.rankCaisse);
        this.m_nbLinkCaisse = b.nbLinkCaisse;
        this.m_linkCaisse.set(b.linkCaisse);
        this.m_blupiPos = pt(b.blupiPos);
        this.m_blupiValidPos = pt(b.blupiValidPos);
        this.m_blupiAction = b.blupiAction;
        this.m_blupiDir = b.blupiDir;
        this.m_blupiPhase = b.blupiPhase;
        this.m_blupiVitesse = pt(b.blupiVitesse);
        this.m_blupiIcon = b.blupiIcon;
        this.m_blupiSec = b.blupiSec;
        this.m_blupiChannel = b.blupiChannel;
        this.m_blupiVector = pt(b.blupiVector);
        this.m_blupiTransport = b.blupiTransport;
        this.m_blupiFocus = b.blupiFocus;
        this.m_blupiAir = b.blupiAir;
        this.m_blupiHelico = b.blupiHelico;
        this.m_blupiOver = b.blupiOver;
        this.m_blupiJeep = b.blupiJeep;
        this.m_blupiTank = b.blupiTank;
        this.m_blupiSkate = b.blupiSkate;
        this.m_blupiNage = b.blupiNage;
        this.m_blupiSurf = b.blupiSurf;
        this.m_blupiVent = b.blupiVent;
        this.m_blupiSuspend = b.blupiSuspend;
        this.m_blupiJumpAie = b.blupiJumpAie;
        this.m_blupiShield = b.blupiShield;
        this.m_blupiPower = b.blupiPower;
        this.m_blupiCloud = b.blupiCloud;
        this.m_blupiHide = b.blupiHide;
        this.m_blupiInvert = b.blupiInvert;
        this.m_blupiBalloon = b.blupiBalloon;
        this.m_blupiEcrase = b.blupiEcrase;
        this.m_blupiPosHelico.x = b.blupiPosHelico.x;
        this.m_blupiPosHelico.y = b.blupiPosHelico.y;
        this.m_blupiPosMagic.x = b.blupiPosMagic.x;
        this.m_blupiPosMagic.y = b.blupiPosMagic.y;
        this.m_blupiRestart = b.blupiRestart;
        this.m_blupiFront = b.blupiFront;
        this.m_blupiBullet = b.blupiBullet;
        this.m_blupiCle = b.blupiCle;
        this.m_blupiPerso = b.blupiPerso;
        this.m_blupiDynamite = b.blupiDynamite;
        this.m_blupiNoBarre = b.blupiNoBarre;
        this.m_blupiTimeShield = b.blupiTimeShield;
        this.m_blupiTimeFire = b.blupiTimeFire;
        this.m_blupiTimeNoAsc = b.blupiTimeNoAsc;
        this.m_blupiTimeOuf = b.blupiTimeOuf;
        this.m_blupiActionOuf = b.blupiActionOuf;
        this.m_blupiFifoNb = b.blupiFifoNb;
        for (let i = 0; i < 10; i++) this.m_blupiFifoPos[i] = pt(b.blupiFifoPos[i]);
        for (let i = 0; i < MAXTEAM; i++) this.m_blupiStartPos[i] = pt(b.blupiStartPos[i]);
        this.m_blupiStartDir.set(b.blupiStartDir);
        for (let i = 0; i < 2; i++) {
            this.m_jauges[i].SetHide(b.jaugeHide[i]);
            this.m_jauges[i].SetType(b.jaugeType[i]);
            this.m_jauges[i].SetLevel(b.jaugeLevel[i]);
        }
        this.m_blupiLevel = b.blupiLevel;
        this.m_blupiEnergyUnused = b.energyUnused;
        this.m_bHelicoMarch = b.playHelicoHigh;
        this.m_bHelicoStop = b.playHelicoLow;
        this.m_bJeepMarch = b.playJeepHigh;
        this.m_bJeepStop = b.playJeepLow;
        this.m_bFoundCle = b.bFoundCle;
        this.m_bPrivate = b.bPrivate;
        this.m_bCheatDoors = b.bCheatDoors;
        this.m_bSuperBlupi = b.bSuperBlupi;
        this.m_bDrawSecret = b.bDrawSecret;
        this.m_bJoystick = b.bJoystick;
        this.m_mission = b.mission;
        this.m_doors.set(b.doors);
        this.m_nbVies = b.nbVies;
        this.m_nbTresor = b.nbTresor;
        this.m_totalTresor = b.totalTresor;
        this.m_goalPhase = b.goalPhase;
        this.m_scrollFollow = b.scrollFollow;
        this.m_scrollPoint = pt(b.scrollPoint);
        this.m_scrollAdd = pt(b.scrollAdd);
        this.m_voyageIcon = b.voyageIcon;
        this.m_voyageChannel = b.voyageChannel;
        this.m_voyagePhase = b.voyagePhase;
        this.m_voyageTotal = b.voyageTotal;
        this.m_voyageStart = pt(b.voyageStart);
        this.m_voyageEnd = pt(b.voyageEnd);
        this.m_decorAction = b.decorAction;
        this.m_decorPhase = b.decorPhase;
        pbPrivate.v = this.m_bPrivate;
        pMission.v = this.m_mission;
        return 1;
    }

    /** name is a box {v}: the save's description, as the game lists it. */
    FileExist(gamer, rank, name) {
        const b = this.readGameFile(gamer, rank);
        if (b === null) return 0;
        let open = 0;
        for (let i = 0; i < 200; i++) if (b.doors[i] === 0) open++;

        let temp;
        if (b.bPrivate) {
            temp = LoadString(0x111, 100);
            name.v = sprintf(temp, b.mission, b.nbTresor, b.totalTresor);
        } else if (b.mission === 99) {
            temp = LoadString(0x11c, 100);
            name.v = sprintf(temp, open, b.nbVies, b.nbTresor, b.totalTresor);
        } else if (b.mission < 99) {
            temp = LoadString(((b.mission / 10) | 0) + 274, 100);
            name.v = sprintf(temp, b.mission % 10, open, b.nbVies, b.nbTresor, b.totalTresor);
        } else {
            temp = LoadString(0x11d, 100);
            name.v = sprintf(temp, b.mission, open, b.nbVies, b.nbTresor, b.totalTresor);
        }
        return 1;
    }

    SearchWorld(world, cel, newBlupiPos) {
        for (let x = 0; x < MAXCELX; x++) {
            for (let y = 0; y < MAXCELY; y++) {
                const icon = this.m_decor[x * MAXCELY + y];
                if (icon >= 174 && icon <= 181 && icon - 174 + 1 === world) {
                    if (x > 0 && this.m_decor[(x - 1) * MAXCELY + y] === 182) {
                        cel.x = x - 1; cel.y = y;
                        newBlupiPos.x = (x - 2) * DIMOBJX + 2; newBlupiPos.y = y * DIMOBJY + 6;
                        return 1;
                    }
                    if (x > 1 && this.m_decor[(x - 2) * MAXCELY + y] === 182) {
                        cel.x = x - 2; cel.y = y;
                        newBlupiPos.x = (x - 3) * DIMOBJX + 2; newBlupiPos.y = y * DIMOBJY + 6;
                        return 1;
                    }
                    if (x < MAXCELX - 1 && this.m_decor[(x + 1) * MAXCELY + y] === 182) {
                        cel.x = x + 1; cel.y = y;
                        newBlupiPos.x = (x + 2) * DIMOBJX + 2; newBlupiPos.y = y * DIMOBJY + 6;
                        return 1;
                    }
                    if (x < MAXCELX - 2 && this.m_decor[(x + 2) * MAXCELY + y] === 182) {
                        cel.x = x + 2; cel.y = y;
                        newBlupiPos.x = (x + 3) * DIMOBJX + 2; newBlupiPos.y = y * DIMOBJY + 6;
                        return 1;
                    }
                }
            }
        }
        return 0;
    }

    SearchDoor(n, cel) {
        for (let y = MAXCELY - 1; y >= 0; y--) {
            for (let x = MAXCELX - 1; x >= 0; x--) {
                if (this.m_decor[x * MAXCELY + y] === 183) {
                    cel.x = x;
                    cel.y = y;
                    return 1;
                }
            }
        }
        return 0;
    }

    /** A door opening (a TYPE_DOOR object) at a cell. */
    startDoor(cel, icon) {
        this.m_decor[cel.x * MAXCELY + cel.y] = -1;
        const index = this.MoveObjectFree();
        const mo = this.m_moveObject[index];
        mo.type = TYPE_DOOR;
        mo.stepAdvance = 50;
        mo.stepRecede = 1;
        mo.timeStopStart = 0;
        mo.timeStopEnd = 0;
        mo.posStart.x = cel.x * DIMOBJX;
        mo.posStart.y = cel.y * DIMOBJY;
        mo.posEnd.x = cel.x * DIMOBJX;
        mo.posEnd.y = cel.y * DIMOBJY - DIMOBJY;
        mo.posCurrent = mo.posStart;
        mo.step = STEP_STOPSTART;
        mo.time = 0;
        mo.phase = 0;
        mo.channel = 1;
        mo.icon = icon;
        this.PlaySound(SOUND_DOOR, pt(mo.posStart), 0);
    }

    AdaptDoors(bPrivate, mission) {
        const cel = { x: 0, y: 0 };
        const newPosBlupi = { x: 0, y: 0 };

        this.m_bPrivate = bPrivate;
        this.m_mission = mission;
        if (bPrivate) return;
        if (mission === 1) {
            for (let i = 0; i < 20; ++i) {
                if (this.SearchDoor(i, cel)) {
                    if (!this.m_doors[180 + i] || this.m_bCheatDoors) this.startDoor(cel, 0xb7);
                }
            }
            for (let x = 0; x < MAXCELX; x++) {
                for (let y = 0; y < MAXCELY; y++) {
                    const k = x * MAXCELY + y;
                    const icon = this.m_decor[k];
                    if (icon >= 158 && icon <= 165 && (!this.m_doors[icon - 158 + 181] || this.m_bCheatDoors)) this.m_decor[k] += 8;
                    if (icon === 309 && (!this.m_doors[189] || this.m_bCheatDoors)) this.m_decor[k] = 310;
                    if (icon >= 410 && icon <= 415 && (!this.m_doors[icon - 410 + 189] || this.m_bCheatDoors)) this.m_decor[k] += 5;
                }
            }
        } else if (mission % 10 === 0) {
            for (let i = 0; i < 10; ++i) {
                if (this.SearchWorld(i, cel, newPosBlupi)) {
                    if (!this.m_doors[mission + i] || this.m_bCheatDoors) {
                        this.OpenDoor(cel);
                        for (let j = 0; j < MAXTEAM; j++) {
                            this.m_blupiStartPos[j] = pt(newPosBlupi);
                            if (newPosBlupi.x < cel.x * DIMOBJX) this.m_blupiStartDir[j] = DIR_RIGHT;
                            else this.m_blupiStartDir[j] = DIR_LEFT;
                        }
                    }
                }
            }
        }
    }

    OpenDoorsTresor() {
        for (let x = 0; x < MAXCELX; x++) {
            for (let y = 0; y < MAXCELY; y++) {
                const icon = this.m_decor[x * MAXCELY + y];
                if (icon >= 0x1a5 && icon <= 0x1a5 + this.m_nbTresor - 1) this.OpenDoor({ x, y });
            }
        }
    }

    OpenDoor(cel) {
        this.startDoor(cel, this.m_decor[cel.x * MAXCELY + cel.y]);
    }

    OpenDoorsWin() { this.m_doors[this.m_mission + 1] = 0; }

    OpenGoldsWin() { this.m_doors[180 + ((this.m_mission / 10) | 0)] = 0; }

    DoorsLost() {
        const mission = (this.m_mission / 10) | 0;
        this.m_nbVies = 3;
        const index = mission * 10;
        const end = index + 10;
        for (let i = index; i < end; i++) this.m_doors[i] = 1;
    }
}

/** memcpy of a char[100] title (the bytes after its NUL are zero here). */
function storeTitle(bytes, s) {
    bytes.fill(0);
    for (let i = 0; i < s.length && i < 99; i++) bytes[i] = s.charCodeAt(i) & 0xff;
}

function titleOf(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length && bytes[i] !== 0; i++) s += String.fromCharCode(bytes[i]);
    return s;
}
