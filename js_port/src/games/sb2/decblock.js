// CDecor, src/decblock.cpp: creation, images, level initialisation, play/build preparation, the
// tick's MoveStep, Build (the world's drawing, with its state changes: m_blupiSec, m_time, the
// mission-10 clamp in DrawInfo), DrawInfo, DecorNextAction and the sound helpers.

import { pt, sprintf } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { LoadString } from './misc.js';
import { DrawText, DrawTextCenter } from './text.js';
import { CDecor } from './decor.js';
// @imports-begin
import {
    ACTION_STOP, BLUPIOFFY, CHBLUPI, CHBLUPI1, CHBUTTON, CHDECOR, CHELEMENT, CHEXPLO, CHTEMP,
    CLE_BLUE, CLE_GREEN, CLE_RED, DIMBLUPIX, DIMBLUPIY, DIMDECORX, DIMDECORY, DIMOBJX, DIMOBJY,
    DIMTEXTY, DIR_LEFT, DIR_RIGHT, FONTGOLD, FONTWHITE, JAUGE_AIR, JAUGE_POWER, KEY_DOWN, KEY_LEFT,
    KEY_RIGHT, KEY_UP, LXIMAGE, LYIMAGE, MAXCELX, MAXCELY, MAXMOVEOBJECT, MAXNETPLAYER, MAXNOTIF,
    SEC_CLOUD, SEC_HIDE, SEC_POWER, SEC_SHIELD, SOUND_BLITZ, SOUND_HELICOHIGH, SOUND_HELICOLOW,
    SOUND_JEEPHIGH, SOUND_JEEPLOW, SOUND_JUMPEND, SOUND_JUMPTOC, STEP_STOPSTART, TYPE_ASCENSEUR,
    TYPE_ASCENSEURs, TYPE_ASCENSEURsi, TYPE_BALLE, TYPE_BLUPIHELICO, TYPE_BLUPITANK,
    TYPE_BOMBEDOWN, TYPE_BOMBEFOLLOW1, TYPE_BOMBEFOLLOW2, TYPE_BOMBEMOVE, TYPE_BOMBEUP,
    TYPE_BULLDOZER, TYPE_CAISSE, TYPE_CLE, TYPE_CREATURE, TYPE_EGG, TYPE_GOAL, TYPE_GUEPE,
    TYPE_INVERT, TYPE_OISEAU, TYPE_POISSON, TYPE_POWER, TYPE_SHIELD, TYPE_TENTACULE, TYPE_TRESOR,
    WM_PHASE_BUILD, WM_PHASE_PLAY, WM_PHASE_PLAYTEST,
} from './generated/constants.js';
import {
    table_blitz, table_decor_action, table_decor_blitz, table_decor_eau1, table_decor_eau2,
    table_decor_ecraseur, table_decor_goutte, table_decor_lave, table_decor_piege1,
    table_decor_piege2, table_decor_scie, table_decor_temp, table_decor_ventb, table_decor_ventd,
    table_decor_ventg, table_decor_venth, table_decor_ventillob, table_decor_ventillod,
    table_decor_ventillog, table_decor_ventilloh, table_magicloop, table_marine, table_ressort,
    table_shield_blupi, table_shieldloop, table_tutorial,
} from './generated/tables.js';
// @imports-end

const P = CDecor.prototype;

P.Create = function (hWnd, pSound, pPixmap, pNetwork) {
    this.m_pSound = pSound;
    this.m_pPixmap = pPixmap;
    this.m_pNetwork = pNetwork;
    this.m_keyPress = 0;
    this.m_lastKeyPress = 0;
    this.m_bJoystick = 0;
    this.m_bHelicoMarch = 0;
    this.m_bHelicoStop = 0;
    this.m_bJeepMarch = 0;
    this.m_bJeepStop = 0;
    this.InitDecor();

    const pos = { x: 169, y: 450 };
    this.m_jauges[JAUGE_AIR].Create(null, this.m_pPixmap, this.m_pSound, pos, 1, 0);
    this.m_jauges[JAUGE_AIR].SetHide(1);
    pos.x = 295;
    this.m_jauges[JAUGE_POWER].Create(null, this.m_pPixmap, this.m_pSound, pos, 3, 0);
    this.m_jauges[JAUGE_POWER].SetHide(1);
    this.NetMessageIndexFlush();
    this.NotifFlush();
};

/** SB2: the region's decor through BackgroundCache (which picks the image folder). */
P.LoadImages = function () {
    if (this.m_region !== this.m_lastRegion) {
        this.m_lastRegion = this.m_region;
        const totalDim = { x: LXIMAGE, y: LYIMAGE };
        const iconDim = { x: 0, y: 0 };
        if (!this.m_pPixmap.BackgroundCache(3, sprintf('decor%.3d.blp', this.m_region), totalDim, iconDim, 0)) return 0;
    }
    return 1;
};

P.InitGamer = function () {
    this.m_nbVies = 3;
    for (let i = 0; i < 200; i++) this.m_doors[i] = 1;
};

P.InitDecor = function () {
    this.m_posDecor.x = 0;
    this.m_posDecor.y = 0;
    this.m_dimDecor.x = 100;
    this.m_dimDecor.y = 100;
    this.m_music = 1;
    this.m_region = 2;
    this.m_missionTitle = '';
    this.m_decorAction = 0;
    this.m_decor.fill(-1);
    this.m_bigDecor.fill(-1);
    this.m_decor[3 * MAXCELY + 4] = 40;
    this.m_decor[4 * MAXCELY + 4] = 38;
    this.m_decor[5 * MAXCELY + 4] = 39;
    for (let i = 0; i < MAXMOVEOBJECT; i++) this.m_moveObject[i].type = 0;
    this.FlushBalleTraj();
    this.FlushMoveTraj();
    const init = (mo, type, x, y, icon) => {
        mo.type = type;
        mo.stepAdvance = 1;
        mo.stepRecede = 1;
        mo.timeStopStart = 0;
        mo.timeStopEnd = 0;
        mo.posStart.x = x;
        mo.posStart.y = y;
        mo.posEnd = mo.posStart;
        mo.posCurrent = mo.posStart;
        mo.phase = 0;
        mo.step = STEP_STOPSTART;
        mo.time = 0;
        mo.channel = CHELEMENT;
        mo.icon = icon;
    };
    init(this.m_moveObject[0], TYPE_TRESOR, 258, 196, 0);
    init(this.m_moveObject[1], TYPE_GOAL, 322, 196, 29);
    for (let i = 0; i < MAXNETPLAYER; i++) {
        this.m_blupiStartPos[i].x = 194;
        this.m_blupiStartPos[i].y = 198;
        this.m_blupiStartDir[i] = DIR_RIGHT;
    }
    this.m_blupiAction = ACTION_STOP;
    this.m_blupiPhase = 0;
    this.m_blupiIcon = 0;
    this.m_blupiChannel = 2;
    this.m_blupiFocus = 1;
    this.m_blupiAir = 0;
    this.m_blupiHelico = 0;
    this.m_blupiOver = 0;
    this.m_blupiJeep = 0;
    this.m_blupiTank = 0;
    this.m_blupiSkate = 0;
    this.m_blupiNage = 0;
    this.m_blupiSurf = 0;
    this.m_blupiSuspend = 0;
    this.m_blupiJumpAie = 0;
    this.m_blupiShield = 0;
    this.m_blupiPower = 0;
    this.m_blupiCloud = 0;
    this.m_blupiHide = 0;
    this.m_blupiInvert = 0;
    this.m_blupiBalloon = 0;
    this.m_blupiEcrase = 0;
    this.m_blupiPosHelico.x = -1;
    this.m_blupiActionOuf = 0;
    this.m_blupiTimeNoAsc = 0;
    this.m_blupiTimeMockery = 0;
    this.m_blupiVitesse.x = 0;
    this.m_blupiVitesse.y = 0;
    this.m_blupiValidPos = pt(this.m_blupiStartPos[0]);
    this.m_blupiFront = 0;
    this.m_blupiEnergyUnused = 100;
    this.m_blupiBullet = 0;
    this.m_blupiCle = 0;
    this.m_blupiPerso = 0;
    this.m_blupiDynamite = 0;
    this.m_nbTresor = 0;
    this.m_totalTresor = 1;
    this.m_goalPhase = 0;
    this.m_scrollPoint = pt(this.m_blupiStartPos[0]);
    this.m_scrollAdd.x = 0;
    this.m_scrollAdd.y = 0;
    this.m_term = 0;
    this.m_liftEnd = -1;
};

P.SetTime = function (time) { this.m_time = time; };
P.GetTime = function () { return this.m_time; };

P.PlayPrepare = function (bTest) {
    if (bTest) this.m_nbVies = 3;

    if (this.m_bMulti) {
        this.m_nbVies = 10;
        this.m_blupiPos = pt(this.m_blupiStartPos[this.m_team]);
        this.m_blupiDir = this.m_blupiStartDir[this.m_team];
    } else {
        this.m_blupiPos = pt(this.m_blupiStartPos[0]);
        this.m_blupiDir = this.m_blupiStartDir[0];
    }
    this.m_blupiIcon = this.m_blupiDir === DIR_LEFT ? 4 : 0;

    this.m_blupiAction = ACTION_STOP;
    this.m_blupiPhase = 0;
    this.m_blupiFocus = 1;
    this.m_blupiAir = 0;
    this.m_blupiHelico = 0;
    this.m_blupiOver = 0;
    this.m_blupiJeep = 0;
    this.m_blupiTank = 0;
    this.m_blupiNage = 0;
    this.m_blupiSurf = 0;
    this.m_blupiSuspend = 0;
    this.m_blupiJumpAie = 0;
    this.m_blupiShield = 0;
    this.m_blupiPower = 0;
    this.m_blupiCloud = 0;
    this.m_blupiHide = 0;
    this.m_blupiInvert = 0;
    this.m_blupiBalloon = 0;
    this.m_blupiEcrase = 0;

    this.m_blupiActionOuf = 0;
    this.m_blupiTimeNoAsc = 0;
    this.m_blupiTimeMockery = 0;
    this.m_blupiValidPos = pt(this.m_blupiPos);
    this.m_blupiEnergyUnused = 100;
    this.m_blupiBullet = 0;
    this.m_blupiCle = 0;
    this.m_blupiPerso = 0;
    this.m_blupiDynamite = 0;
    this.m_nbTresor = 0;
    this.m_totalTresor = 0;
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type === TYPE_TRESOR) this.m_totalTresor++;
        mo.posCurrent = mo.posStart;
        mo.step = STEP_STOPSTART;
        mo.phase = 0;
        mo.time = 0;

        if (mo.type === TYPE_TRESOR || mo.type === TYPE_EGG || mo.type === TYPE_SHIELD ||
            mo.type === TYPE_POWER || mo.type === TYPE_INVERT || mo.type === TYPE_BOMBEDOWN || mo.type === TYPE_BOMBEUP ||
            mo.type === TYPE_BOMBEFOLLOW1 || mo.type === TYPE_BOMBEFOLLOW2) {
            mo.phase = rand() % 23;
        }
        if (mo.type === TYPE_BALLE) mo.type = 0;
        if (this.m_bMulti && (mo.type === TYPE_CAISSE || mo.type === TYPE_GOAL || mo.type === TYPE_CLE ||
            mo.type === TYPE_BLUPIHELICO || mo.type === TYPE_BLUPITANK)) {
            mo.type = 0;
        }
    }
    this.m_goalPhase = 0;
    this.MoveObjectSort();
    this.UpdateCaisse();
    this.m_nbLinkCaisse = 0;
    this.m_scrollPoint = pt(this.m_blupiPos);
    this.m_scrollAdd.x = 0;
    this.m_scrollAdd.y = 0;
    this.m_blupiPosHelico.x = -1;
    this.m_bHelicoMarch = 0;
    this.m_bHelicoStop = 0;
    this.m_bJeepMarch = 0;
    this.m_bJeepStop = 0;
    this.m_blupiFront = 0;
    this.m_blupiNoBarre = 0;
    this.m_blupiValidPos = pt(this.m_blupiPos);
    this.m_blupiFifoNb = 0;
    this.m_blupiTimeFire = 0;
    this.NetDataFlush();
    this.NotifFlush();
    this.m_voyageIcon = -1;
    this.m_jauges[JAUGE_AIR].SetHide(1);
    this.m_jauges[JAUGE_POWER].SetHide(1);
    this.m_bFoundCle = 0;
    this.m_term = 0;
    this.m_time = 0;
    this.m_bPause = 0;
};

P.BuildPrepare = function () {
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        mo.posCurrent = mo.posStart;
        mo.step = STEP_STOPSTART;
        mo.time = 0;
        mo.phase = 0;
        if (mo.type === TYPE_BALLE) mo.type = 0;
    }
    this.m_voyageIcon = -1;
    this.m_posCelHili.x = -1;
    this.m_liftEnd = -1;
    this.m_time = 0;
    this.m_bPause = 0;
    this.NetDataFlush();
};

P.IsTerminated = function () { return this.m_term; };

P.MoveStep = function (bFirst) {
    const step = 50;
    this.MoveObjectStep();

    if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
        this.BlupiStep();
        this.NetAdjustToLift();
        this.NotifStep();
    }

    if (this.m_phase === WM_PHASE_BUILD) {
        if (this.m_keyPress & KEY_RIGHT) {
            const limit = this.m_dimDecor.x !== 0 ? MAXCELX * DIMOBJX - LXIMAGE : 0;
            this.m_posDecor.x += step;
            if (this.m_posDecor.x > limit) this.m_posDecor.x = limit;
            this.m_posCelHili.x = -1;
        }
        if (this.m_keyPress & KEY_LEFT) {
            this.m_posDecor.x -= 50;
            if (this.m_posDecor.x < 0) this.m_posDecor.x = 0;
            this.m_posCelHili.x = -1;
        }
        if (this.m_keyPress & KEY_DOWN) {
            const limit = this.m_dimDecor.y !== 0 ? MAXCELY * DIMOBJY - LYIMAGE : 0;
            this.m_posDecor.y += step;
            if (this.m_posDecor.y > limit) this.m_posDecor.y = limit;
            this.m_posCelHili.x = -1;
        }
        if (this.m_keyPress & KEY_UP) {
            this.m_posDecor.y -= 50;
            if (this.m_posDecor.y < 0) this.m_posDecor.y = 0;
            this.m_posCelHili.x = -1;
        }
    }
};

P.GetBlupiChannelActual = function () {
    if (this.m_bMulti && this.m_blupiChannel === 2 && this.m_team > 0) return this.m_team + CHBLUPI1 - 1;
    return this.m_blupiChannel;
};

P.GetBlupiChannelStandard = function () {
    if (this.m_bMulti && this.m_team > 0) return this.m_team + CHBLUPI1 - 1;
    return 2;
};

P.GetIconPerso = function () {
    if (this.m_bMulti) return this.m_team + 0x6c;
    return 0x6c;
};

/**
 * m_blupiStartPos[i] / m_blupiStartDir[i] as the editor's start markers read them: i = 4 reads one
 * element past each array, as the original (and the SDL3 port) do. In the class, m_blupiStartPos[4]
 * is m_blupiStartDir[0..1] and m_blupiStartDir[4] is m_bMulti.
 */
P.startPosAt = function (i) {
    if (i < 4) return this.m_blupiStartPos[i];
    return { x: this.m_blupiStartDir[0], y: this.m_blupiStartDir[1] };
};
P.startDirAt = function (i) { return i < 4 ? this.m_blupiStartDir[i] : this.m_bMulti; };

/**
 * view (port, render/wide.js): null for the game's own frame; else the wide view's parameters. In
 * view mode Build draws the world for the view camera over the view's width, the screen layer at
 * view.hudX, and changes no game state (the SDL3 port's BuildScene + DrawView).
 */
P.Build = function (rect, mousePos, view = null) {
    let i, j, num, channel;
    const tinyPoint = { x: 0, y: 0 };
    let pos = { x: 0, y: 0 };
    rect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    const px = this.m_pPixmap;
    const d = (a, b) => (a / b) | 0;
    const W = view ? view.width : LXIMAGE;
    // Cell of the view's left/top edge: Build's division, the floor below 0 in view mode.
    const cell = (v, dim) => (view ? Math.floor(v / dim) : d(v, dim));

    const lastClip = px.GetClipping();
    px.SetClipping(view ? view.clip : rect);

    const posDecor = view ? view.camera : this.DecorNextAction();
    pos.x = d(posDecor.x * 2, 3);
    pos.y = d(posDecor.y * 2, 3);
    if (view) pos = { x: view.parallax.x, y: view.parallax.y };
    const x0 = view ? ((pos.x % DIMDECORX) + DIMDECORX) % DIMDECORX : pos.x % DIMDECORX;
    rect.left = x0;
    const y0 = view ? ((pos.y % DIMDECORY) + DIMDECORY) % DIMDECORY : pos.y % DIMDECORY;
    tinyPoint.x = 0;
    for (i = 0; i < 2 || (view && tinyPoint.x < W && i < 8); i++) {
        tinyPoint.y = 0;
        rect.top = y0;
        rect.right = DIMDECORX;
        rect.bottom = DIMDECORY;
        for (j = 0; j < 2; j++) {
            px.DrawPart(-1, CHDECOR, tinyPoint, rect, 1, 0);
            rect.bottom -= rect.top;
            tinyPoint.y += rect.bottom;
            rect.top = 0;
            rect.bottom = DIMDECORY;
        }
        tinyPoint.x += DIMDECORX - rect.left;
        rect.left = 0;
    }

    tinyPoint.x = cell(posDecor.x, DIMOBJX) * DIMOBJX - posDecor.x - DIMOBJX;
    for (i = cell(posDecor.x, DIMOBJX) - 1; i < cell(posDecor.x, DIMOBJX) + d(W, DIMOBJX) + 3; i++) {
        tinyPoint.y = 2 + cell(posDecor.y, DIMOBJY) * DIMOBJY - posDecor.y - DIMOBJY;
        for (j = cell(posDecor.y, DIMOBJY) - 1; j < cell(posDecor.y, DIMOBJY) + d(LYIMAGE, DIMOBJY) + 2; j++) {
            if (i >= 0 && i < MAXCELX && j >= 0 && j < MAXCELY) {
                num = this.m_bigDecor[i * MAXCELY + j];
                channel = 9;
                if (num !== -1) {
                    pos = { x: tinyPoint.x, y: tinyPoint.y };
                    if (num === 203) {
                        num = table_marine[d(this.m_time, 3) % 11];
                        channel = 1;
                    }
                    if (num >= 66 && num <= 68) pos.y -= 13;
                    if (num >= 87 && num <= 89) pos.y -= 2;
                    px.QuickIcon(channel, num, pos);
                }
            }
            tinyPoint.y += DIMOBJY;
        }
        tinyPoint.x += DIMOBJX;
    }

    tinyPoint.x = cell(posDecor.x, DIMOBJX) * DIMOBJX - posDecor.x;
    for (i = cell(posDecor.x, DIMOBJX); i < cell(posDecor.x, DIMOBJX) + d(W, DIMOBJX) + 2; i++) {
        tinyPoint.y = cell(posDecor.y, DIMOBJY) * DIMOBJY - posDecor.y;
        for (j = cell(posDecor.y, DIMOBJY); j < cell(posDecor.y, DIMOBJY) + d(LYIMAGE, DIMOBJY) + 2; j++) {
            if (i >= 0 && i < MAXCELX && j >= 0 && j < MAXCELY && this.m_decor[i * MAXCELY + j] !== -1) {
                num = this.m_decor[i * MAXCELY + j];
                if (num === 384 || num === 385) px.QuickIcon(1, num, tinyPoint);
            }
            tinyPoint.y += DIMOBJY;
        }
        tinyPoint.x += DIMOBJX;
    }

    if (this.m_phase === WM_PHASE_BUILD) {
        for (i = 3; i >= 0; i--) {
            channel = 2;
            if (i > 0) channel = CHBLUPI1 - 1 + i;
            num = 4;
            if (this.m_blupiStartDir[i] === DIR_RIGHT) num = 0;
            tinyPoint.x = this.m_blupiStartPos[i].x - posDecor.x;
            tinyPoint.y = this.m_blupiStartPos[i].y - posDecor.y;
            px.QuickIcon(channel, num, tinyPoint);
            if (this.m_bBuildOfficialMissions) {
                tinyPoint.x += 10;
                tinyPoint.x += i * 8 - 12;
                tinyPoint.y -= 20;
                px.QuickIcon(CHBUTTON, i + 120, tinyPoint);
            }
        }
    }

    if (this.m_bMulti && this.m_phase !== WM_PHASE_BUILD) {
        for (i = 0; i < 4; i++) {
            if (this.m_netBlupiIcon[i] !== -1 && (this.m_netBlupiIcon[i] < 276 || this.m_netBlupiIcon[i] > 284) && this.m_netBlupiSec[i] !== SEC_HIDE) {
                tinyPoint.x = this.m_netBlupiPos[i].x - posDecor.x;
                tinyPoint.y = this.m_netBlupiPos[i].y - posDecor.y;
                if (this.m_netBlupiSec[i] === SEC_SHIELD) {
                    pos = { x: tinyPoint.x, y: tinyPoint.y - 2 };
                    px.QuickIcon(CHELEMENT, table_shield_blupi[d(this.m_time, 2) % 16], pos);
                    px.QuickIcon(CHELEMENT, table_shieldloop[d(this.m_time, 2) % 5], tinyPoint);
                }
                if (this.m_netBlupiSec[i] === SEC_POWER) {
                    px.QuickIcon(CHELEMENT, table_magicloop[d(this.m_time, 2) % 5], tinyPoint);
                }
                if (this.m_netBlupiSec[i] === SEC_CLOUD) {
                    for (j = 0; j < 3; j++) {
                        pos = { x: tinyPoint.x - 34, y: tinyPoint.y - 34 };
                        px.QuickIcon(CHEXPLO, (i + j + this.m_time) % 6 + 48, pos);
                    }
                }
                let blupiChannel = this.m_netBlupiTransport[i];
                const team = this.m_pNetwork.m_players[i].team;
                if (blupiChannel === 2 && team > 0) blupiChannel = CHBLUPI1 - 1 + team;
                px.QuickIcon(blupiChannel, this.m_netBlupiIcon[i], tinyPoint);
                pos = { x: tinyPoint.x + 10, y: tinyPoint.y - 20 };
                px.QuickIcon(CHBUTTON, team + 120, pos);
            }
        }
    }

    if (this.m_phase !== WM_PHASE_BUILD) {
        const blupiSec = this.m_blupiSec;
        this.m_blupiSec = 0;
        if (!this.m_blupiFront) {
            tinyPoint.x = this.m_blupiPos.x - posDecor.x;
            tinyPoint.y = this.m_blupiPos.y - posDecor.y;
            const timeShow = this.m_blupiTimeShield > 25 || this.m_time % 4 < 2;
            if (this.m_blupiShield) {
                this.m_blupiSec = SEC_SHIELD;
                if (timeShow) {
                    num = table_shield_blupi[d(this.m_time, 2) % 16];
                    tinyPoint.y -= 2;
                    px.QuickIcon(CHELEMENT, num, tinyPoint);
                    tinyPoint.y += 2;
                    num = table_shieldloop[d(this.m_time, 2) % 5];
                    px.QuickIcon(CHELEMENT, num, tinyPoint);
                }
                px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
            } else if (this.m_blupiPower) {
                this.m_blupiSec = SEC_POWER;
                if (timeShow) {
                    num = table_magicloop[d(this.m_time, 2) % 5];
                    px.QuickIcon(CHELEMENT, num, tinyPoint);
                }
                px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
            } else if (this.m_blupiCloud) {
                this.m_blupiSec = SEC_CLOUD;
                if (timeShow) {
                    for (j = 0; j < 3; j++) {
                        pos = { x: tinyPoint.x - 34, y: tinyPoint.y - 34 };
                        px.QuickIcon(CHEXPLO, (j + this.m_time) % 6 + 48, pos);
                    }
                }
                px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
            } else if (this.m_blupiHide) {
                this.m_blupiSec = SEC_HIDE;
                if (timeShow) {
                    const maskOrigin = { x: 0, y: 0 };
                    px.DrawIcon(CHTEMP, 1, 0xf5, maskOrigin, 0, 1);
                    px.DrawIcon(CHTEMP, this.GetBlupiChannelActual(), this.m_blupiIcon, maskOrigin, 1, 0);
                    px.DrawIcon(CHTEMP, 1, 0xed, maskOrigin, 0, 1);
                    px.QuickIcon(CHTEMP, 0, tinyPoint);
                } else {
                    px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
                }
            } else {
                px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
            }
        }
        if (view) this.m_blupiSec = blupiSec;
    }

    for (i = MAXMOVEOBJECT - 1; i >= 0; i--) {
        const mo = this.m_moveObject[i];
        const cx = mo.posCurrent.x, cy = mo.posCurrent.y;
        const t = mo.type;
        if (t === 0 || cx < posDecor.x - 64 || cy < posDecor.y - 64 || cx > posDecor.x + W || cy > posDecor.y + LYIMAGE) continue;
        if (t >= 8 && t <= 11) continue;
        if (t >= 90 && t <= 95) continue;
        if (t >= 98 && t <= 100) continue;
        if (t === 53) continue;
        if (t === TYPE_ASCENSEUR || t === TYPE_ASCENSEURs || t === TYPE_ASCENSEURsi) continue;
        tinyPoint.x = cx - posDecor.x;
        tinyPoint.y = cy - posDecor.y;
        if (t === TYPE_BULLDOZER || t === TYPE_BLUPIHELICO || t === TYPE_BLUPITANK) {
            tinyPoint.x += 2;
            tinyPoint.y += BLUPIOFFY;
        }
        if (t === TYPE_CREATURE) tinyPoint.y += BLUPIOFFY;
        px.QuickIcon(mo.channel, mo.icon, tinyPoint);
        if ((this.m_bDrawSecret || this.m_phase !== WM_PHASE_PLAY) && t === TYPE_CAISSE &&
            mo.icon !== 32 && mo.icon !== 33 && mo.icon !== 34) {
            px.QuickIcon(1, 214, tinyPoint);
        }
    }

    tinyPoint.x = cell(posDecor.x, 64) * 64 - posDecor.x;
    for (i = cell(posDecor.x, 64); i < cell(posDecor.x, 64) + d(W, 64) + 2; i++) {
        tinyPoint.y = cell(posDecor.y, 64) * 64 - posDecor.y;
        for (j = cell(posDecor.y, 64); j < cell(posDecor.y, 64) + d(LYIMAGE, 64) + 2; j++) {
            if (i >= 0 && i < 100 && j >= 0 && j < 100 && this.m_decor[i * MAXCELY + j] !== -1) {
                num = this.m_decor[i * MAXCELY + j];
                pos = { x: tinyPoint.x, y: tinyPoint.y };
                if ((num >= 107 && num <= 109) || num === 157) pos.y -= 7;
                if (num === 211) num = table_ressort[(d(this.m_time, 2) + i * 7) % 8];
                if (num === 214 && !this.m_bDrawSecret && this.m_phase === WM_PHASE_PLAY) num = -1;
                if (num === 364) pos.y -= 2;
                if (num !== 68 && num !== 91 && num !== 92 && num !== 305 && num !== 317 &&
                    num !== 324 && num !== 373 && num !== 404 && num !== 410 && num !== 378 &&
                    num !== 384 && num !== 385 && (num < 110 || num > 137)) {
                    px.QuickIcon(1, num, pos);
                }
            }
            tinyPoint.y += DIMOBJY;
        }
        tinyPoint.x += DIMOBJX;
    }

    for (i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        const t = mo.type;
        const lift = t === TYPE_ASCENSEUR || t === TYPE_ASCENSEURs || t === TYPE_ASCENSEURsi;
        if (lift && mo.posCurrent.x >= posDecor.x - 64 && mo.posCurrent.y >= posDecor.y - 64 &&
            mo.posCurrent.x <= posDecor.x + W && mo.posCurrent.y <= posDecor.y + LYIMAGE) {
            tinyPoint.x = mo.posCurrent.x - posDecor.x;
            tinyPoint.y = mo.posCurrent.y - posDecor.y;
            px.QuickIcon(mo.channel, mo.icon, tinyPoint);
        }
        if (this.m_phase === WM_PHASE_BUILD &&
            (lift || t === TYPE_BOMBEMOVE || t === TYPE_BULLDOZER || t === TYPE_POISSON || t === TYPE_OISEAU ||
                t === TYPE_GUEPE || t === TYPE_CREATURE || t === TYPE_BLUPIHELICO || t === TYPE_BLUPITANK)) {
            if (mo.posEnd.x >= posDecor.x - 64 && mo.posEnd.y >= posDecor.y - 64 &&
                mo.posEnd.x <= posDecor.x + W && mo.posEnd.y <= posDecor.y + LYIMAGE) {
                tinyPoint.x = mo.posEnd.x - posDecor.x;
                tinyPoint.y = mo.posEnd.y - posDecor.y;
                px.QuickIcon(1, 31, tinyPoint);
            }
            if (mo.posStart.x >= posDecor.x - 64 && mo.posStart.y >= posDecor.y - 64 &&
                mo.posStart.x <= posDecor.x + W && mo.posStart.y <= posDecor.y + LYIMAGE) {
                tinyPoint.x = mo.posStart.x - posDecor.x;
                tinyPoint.y = mo.posStart.y - posDecor.y;
                px.QuickIcon(1, 30, tinyPoint);
            }
        }
    }

    tinyPoint.x = cell(posDecor.x, DIMOBJX) * DIMOBJX - posDecor.x;
    for (let x = cell(posDecor.x, DIMOBJX); x < cell(posDecor.x, DIMOBJX) + d(W, DIMOBJX) + 2; x++) {
        tinyPoint.y = cell(posDecor.y, DIMOBJY) * DIMOBJY - posDecor.y;
        for (j = cell(posDecor.y, DIMOBJY); j < cell(posDecor.y, DIMOBJY) + d(LYIMAGE, DIMOBJY) + 2; j++) {
            if (x >= 0 && x < MAXCELX && j >= 0 && j < MAXCELY && this.m_decor[x * MAXCELY + j] !== -1) {
                const k = x * MAXCELY + j;
                const t = this.m_time;
                num = this.m_decor[k];
                pos = { x: tinyPoint.x, y: tinyPoint.y };
                // Each branch replaces num, and the later tests see the new value (as in the C).
                if (num === 68) {
                    num = table_decor_lave[(x * 13 + j * 7 + d(t, 3)) % 8];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 373) {
                    if (this.m_blupiFocus) num = table_decor_piege1[(x * 13 + j * 7 + d(t, 4)) % 16];
                    else num = table_decor_piege2[(x * 13 + j * 7 + d(t, 2)) % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 404 || num === 410) {
                    num = table_decor_goutte[(x * 13 + j * 7 + d(t, 2)) % 48];
                    pos.y -= 9;
                    px.QuickIcon(1, num, pos);
                    if (!view) {
                        if (num >= 404 && num <= 407) this.m_decor[k] = 404;
                        else this.m_decor[k] = 410;
                    }
                }
                if (num === 317) {
                    num = table_decor_ecraseur[d(t, 3) % 10];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 378) {
                    num = table_decor_scie[(x * 13 + j * 7 + t) % 6];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 324) {
                    num = table_decor_temp[d(t, 4) % 20];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 92) {
                    num = table_decor_eau1[(x * 13 + j * 7 + d(t, 3)) % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 91) {
                    num = table_decor_eau2[(x * 13 + j * 7 + d(t, 3)) % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 305) {
                    if (this.BlitzActif({ x, y: j }, !!view)) {
                        num = table_decor_blitz[(x * 13 + j * 7 + t) % 50];
                        px.QuickIcon(1, num, pos);
                    }
                }
                if (num === 110) {
                    num = table_decor_ventg[t % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 114) {
                    num = table_decor_ventd[t % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 118) {
                    num = table_decor_venth[t % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 122) {
                    num = table_decor_ventb[t % 4];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 126) {
                    num = table_decor_ventillog[d(t, 2) % 3];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 129) {
                    num = table_decor_ventillod[d(t, 2) % 3];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 132) {
                    num = table_decor_ventilloh[d(t, 2) % 3];
                    px.QuickIcon(1, num, pos);
                }
                if (num === 135) {
                    num = table_decor_ventillob[d(t, 2) % 3];
                    px.QuickIcon(1, num, pos);
                }
            }
            tinyPoint.y += DIMOBJY;
        }
        tinyPoint.x += DIMOBJX;
    }

    for (i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        const t = mo.type;
        if (t !== 0 && mo.posCurrent.x >= posDecor.x - DIMOBJX && mo.posCurrent.y >= posDecor.y - DIMOBJY &&
            mo.posCurrent.x <= posDecor.x + W && mo.posCurrent.y <= posDecor.y + LYIMAGE &&
            ((t >= 8 && t <= 11) || (t >= 90 && t <= 95) || (t >= 98 && t <= 100) || t === TYPE_TENTACULE)) {
            tinyPoint.x = mo.posCurrent.x - posDecor.x;
            tinyPoint.y = mo.posCurrent.y - posDecor.y;
            px.QuickIcon(mo.channel, mo.icon, tinyPoint);
        }
    }
    if (this.m_blupiFront && this.m_phase !== WM_PHASE_BUILD) {
        tinyPoint.x = this.m_blupiPos.x - posDecor.x;
        tinyPoint.y = this.m_blupiPos.y - posDecor.y;
        px.QuickIcon(this.GetBlupiChannelActual(), this.m_blupiIcon, tinyPoint);
    }
    if (view) {
        // The screen layer at hudX, clipped to the columns that show the world.
        px.m_originX = view.hudX;
        px.SetClipping({ left: view.clip.left - view.hudX, top: 0, right: view.clip.right - view.hudX, bottom: LYIMAGE });
    }
    this.DrawInfo(view);
    this.VoyageDraw(view);
    px.m_originX = 0;
    px.SetClipping(lastClip);
    if (view) return;
    this.m_time++;
    if (this.m_time >= 32768) this.m_time = 0;
};

/** Whether DrawInfo shows the treasure count (the !_DEMO arm). */
P.ShowsTreasureCount = function () {
    return (this.m_mission !== 1 && this.m_mission % 10 !== 0) || this.m_bPrivate;
};

P.DrawInfo = function (view = null) {
    let pos = { x: 0, y: 0 };
    let text;
    const px = this.m_pPixmap;

    if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) {
        pos = { x: 10, y: 10 };
        for (let i = 0; i < MAXNOTIF; i++) {
            if (this.m_notifText[i].length !== 0) DrawText(px, pos, this.m_notifText[i], FONTWHITE);
            pos.y += DIMTEXTY;
        }

        pos = { x: -15, y: 417 };
        for (let i = 0; i < this.m_nbVies; i++) {
            px.QuickIcon(this.GetBlupiChannelStandard(), 48, pos);
            pos.x += 16;
        }

        pos = { x: 398, y: 442 };
        for (let i = 0; i < this.m_blupiBullet; i++) {
            px.QuickIcon(CHELEMENT, 176, pos);
            pos.x += 4;
        }

        if (this.m_blupiPerso > 0) {
            px.QuickIcon(CHBLUPI, this.GetIconPerso(), { x: 465, y: 438 });
            text = sprintf('= %d', this.m_blupiPerso);
            DrawText(px, { x: 497, y: 452 }, text, FONTWHITE);
        }
        if (this.m_blupiDynamite > 0) px.QuickIcon(CHELEMENT, 252, { x: 505, y: 414 });
        if (this.m_blupiCle & CLE_RED) px.QuickIcon(CHELEMENT, 215, { x: 520, y: 418 });
        if (this.m_blupiCle & CLE_GREEN) px.QuickIcon(CHELEMENT, 222, { x: 530, y: 418 });
        if (this.m_blupiCle & CLE_BLUE) px.QuickIcon(CHELEMENT, 229, { x: 540, y: 418 });

        if ((this.m_mission !== 1 && this.m_mission % 10 !== 0) || this.m_bPrivate) {
            text = sprintf('%d/%d', this.m_nbTresor, this.m_totalTresor);
            DrawText(px, { x: 590, y: 452 }, text, FONTWHITE);
        }

        for (let i = 0; i < 2; i++) {
            if (!this.m_jauges[i].GetHide()) {
                const redraw = this.m_jauges[i].m_bRedraw;
                this.m_jauges[i].Draw();
                if (view) this.m_jauges[i].m_bRedraw = redraw;
            }
        }

        if (this.m_mission === 10 && this.m_phase === WM_PHASE_PLAY && !this.m_bPrivate) {
            // View mode: the clamp is the frame's own state change; the hint reads the clamped x.
            let blupiX = this.m_blupiPos.x;
            if (this.m_nbTresor === 0 && blupiX > 212) blupiX = 212;
            if (this.m_nbTresor === 1 && blupiX > 788) blupiX = 788;
            if (!view) this.m_blupiPos.x = blupiX;

            const cel = {
                x: ((blupiX + ((DIMBLUPIX / 2) | 0)) / DIMOBJX) | 0,
                y: ((this.m_blupiPos.y + ((DIMBLUPIY / 2) | 0)) / DIMOBJY) | 0,
            };
            for (let i = 0; table_tutorial[i] !== -1; i += 6) {
                if (cel.x >= table_tutorial[i] && cel.x <= table_tutorial[i + 1] &&
                    cel.y >= table_tutorial[i + 2] && cel.y <= table_tutorial[i + 3] &&
                    (table_tutorial[i + 4] === -1 || this.m_nbTresor === table_tutorial[i + 4])) {
                    if (this.m_bJoystick) text = LoadString(table_tutorial[i + 5] + 100, 100);
                    else text = LoadString(table_tutorial[i + 5], 100);
                    DrawTextCenter(px, { x: 360, y: 460 }, text);
                    break;
                }
            }
        }
    }

    if (this.m_phase === WM_PHASE_BUILD) {
        if (this.m_posCelHili.x !== -1) {
            pos = { x: this.m_posCelHili.x * DIMOBJX - this.m_posDecor.x, y: this.m_posCelHili.y * DIMOBJY - this.m_posDecor.y };
            if (view) pos.x += view.frameX - view.hudX;   // a world item, placed with the frame
            let icon = 0;
            if (this.m_liftEnd !== -1) icon = 31;
            for (let x = 0; x < this.m_dimCelHili.x; x++) {
                for (let y = 0; y < this.m_dimCelHili.y; y++) {
                    px.QuickIcon(1, icon, { x: pos.x + x * DIMOBJX, y: pos.y + y * DIMOBJY });
                }
            }
        }
        text = LoadString(0x66, 100);
        DrawText(px, { x: 200, y: 460 }, text, FONTGOLD);
    }

    if (this.m_phase === WM_PHASE_PLAYTEST) {
        text = LoadString(0x67, 100);
        DrawText(px, { x: 200, y: 460 }, text, FONTGOLD);
    }
};

/** The !_DEMO arm clamps the scripted scroll to the world's edges. */
P.DecorActionClamps = function () { return true; };

P.DecorNextAction = function () {
    let num = 0, num2;
    if (this.m_decorAction === 0 || this.m_bPause) return pt(this.m_posDecor);
    const posDecor = pt(this.m_posDecor);
    while (table_decor_action[num] !== 0) {
        if (this.m_decorAction === table_decor_action[num]) {
            if (this.m_decorPhase < table_decor_action[num + 1]) {
                posDecor.x += 3 * table_decor_action[num + 2 + this.m_decorPhase * 2];
                posDecor.y += 3 * table_decor_action[num + 2 + this.m_decorPhase * 2 + 1];
                {
                    num2 = this.m_dimDecor.x === 0 ? 0 : DIMOBJX * MAXCELX - LXIMAGE;
                    if (posDecor.x < 0) posDecor.x = 0;
                    if (posDecor.x > num2) posDecor.x = num2;
                    num2 = this.m_dimDecor.y === 0 ? 0 : DIMOBJY * MAXCELY - LYIMAGE;
                    if (posDecor.y < 0) posDecor.y = 0;
                    if (posDecor.y > num2) posDecor.y = num2;
                }
                this.m_decorPhase++;
                break;
            }
            this.m_decorAction = 0;
            break;
        } else {
            num += 2 + table_decor_action[num + 1] * 2;
        }
    }
    return posDecor;
};

P.KeyChange = function (keyPress) {
    this.m_keyPress = keyPress;
    if (this.m_blupiInvert) {
        if (keyPress & KEY_LEFT) {
            this.m_keyPress &= ~KEY_LEFT;
            this.m_keyPress |= KEY_RIGHT;
        }
        if (keyPress & KEY_RIGHT) {
            this.m_keyPress &= ~KEY_RIGHT;
            this.m_keyPress |= KEY_LEFT;
        }
    }
};
P.SetJoystickEnable = function (bJoystick) { this.m_bJoystick = bJoystick; };
P.SetDemoPlay = function (param) { this.m_bDemoPlay = param; };

/** out: {pbHelico, pbJeep, pbSkate, pbNage}. */
P.GetBlupiInfo = function (out) {
    out.pbHelico = this.m_blupiHelico;
    out.pbJeep = this.m_blupiJeep | this.m_blupiTank;
    out.pbSkate = this.m_blupiSkate;
    out.pbNage = this.m_blupiSurf | this.m_blupiNage;
};

P.PlaySound = function (sound, pos, bLocal) {
    if (!bLocal) this.NetPlaySound(sound, pos);
    pos = { x: pos.x - this.m_posDecor.x, y: pos.y - this.m_posDecor.y };
    this.m_pSound.PlayImage(sound, pos, -1, bLocal);
    if (sound === SOUND_HELICOHIGH) this.m_bHelicoMarch = 1;
    if (sound === SOUND_HELICOLOW) this.m_bHelicoStop = 1;
    if (sound === SOUND_JEEPHIGH) this.m_bJeepMarch = 1;
    if (sound === SOUND_JEEPLOW) this.m_bJeepStop = 1;
};

P.StopSound = function (sound) {
    this.m_pSound.StopSound(sound);
    if (sound === SOUND_HELICOHIGH) this.m_bHelicoMarch = 0;
    if (sound === SOUND_HELICOLOW) this.m_bHelicoStop = 0;
    if (sound === SOUND_JEEPHIGH) this.m_bJeepMarch = 0;
    if (sound === SOUND_JEEPLOW) this.m_bJeepStop = 0;
};

P.AdaptMotorVehicleSound = function (pos) {
    const blupiPos = { x: pos.x - this.m_posDecor.x, y: pos.y - this.m_posDecor.y };
    if (this.m_bHelicoMarch) this.m_pSound.Play(SOUND_HELICOHIGH, blupiPos.x, blupiPos.y);
    if (this.m_bHelicoStop) this.m_pSound.Play(SOUND_HELICOLOW, blupiPos.x, blupiPos.y);
    if (this.m_bJeepMarch) this.m_pSound.Play(SOUND_JEEPHIGH, blupiPos.x, blupiPos.y);
    if (this.m_bJeepStop) this.m_pSound.Play(SOUND_JEEPLOW, blupiPos.x, blupiPos.y);
};

P.ChangePhase = function (phase) {
    this.m_phase = phase;
    if (phase === WM_PHASE_PLAY || phase === WM_PHASE_PLAYTEST) {
        let channel = -1;
        if (this.m_bHelicoMarch) channel = SOUND_HELICOHIGH;
        if (this.m_bHelicoStop) channel = SOUND_HELICOLOW;
        if (this.m_bJeepMarch) channel = SOUND_JEEPHIGH;
        if (this.m_bJeepStop) channel = SOUND_JEEPLOW;
        if (channel !== -1) this.m_pSound.PlayImage(channel, { x: LXIMAGE / 2, y: LYIMAGE / 2 }, -1, 1);
    } else {
        if (this.m_bHelicoMarch) this.m_pSound.StopSound(SOUND_HELICOHIGH);
        if (this.m_bHelicoStop) this.m_pSound.StopSound(SOUND_HELICOLOW);
        if (this.m_bJeepMarch) this.m_pSound.StopSound(SOUND_JEEPHIGH);
        if (this.m_bJeepStop) this.m_pSound.StopSound(SOUND_JEEPLOW);
    }
};

/** SB2: whether a lightning cell strikes this tick (and its sound near Blupi). */
P.BlitzActif = function (cel, quiet = false) {
    if (this.m_phase === WM_PHASE_BUILD) return this.m_time % 2 === 0 ? 1 : 0;
    const pos = { x: cel.x * DIMOBJX, y: cel.y * DIMOBJY };
    if (this.m_blupiPos.x >= pos.x - 80 && this.m_blupiPos.x <= pos.x + 80 &&
        this.m_blupiPos.y >= pos.y - 500 && this.m_blupiPos.y <= pos.y + 500) {
        if (!quiet && this.m_time % 100 < 70 && cel.y > 0 && this.m_decor[cel.x * MAXCELY + cel.y - 1] === 0x130) {
            this.PlaySound(SOUND_BLITZ, pos, 0);
        }
        for (let i = 0; table_blitz[i] !== -1;) {
            if (this.m_time % 100 === table_blitz[i++]) return 1;
        }
    }
    return 0;
};

/** SB2: the landing and bumping sounds by the material Blupi meets. */
P.SoundEnviron = function (sound, obstacle) {
    const pick = (toc, end) => (sound === SOUND_JUMPTOC ? toc : sound === SOUND_JUMPEND ? end : -1);
    let r;
    if ((obstacle >= 32 && obstacle <= 34) || (obstacle >= 41 && obstacle <= 47) || (obstacle >= 139 && obstacle <= 143)) {
        if ((r = pick(79, 78)) >= 0) return r;
    }
    if ((obstacle >= 1 && obstacle <= 28) || (obstacle >= 78 && obstacle <= 90) || (obstacle >= 250 && obstacle <= 260) ||
        (obstacle >= 311 && obstacle <= 316) || (obstacle >= 324 && obstacle <= 329)) {
        if ((r = pick(81, 80)) >= 0) return r;
    }
    if ((obstacle >= 284 && obstacle <= 303) || obstacle === 338) {
        if ((r = pick(83, 82)) >= 0) return r;
    }
    if (obstacle >= 341 && obstacle <= 363) {
        if ((r = pick(85, 84)) >= 0) return r;
    }
    if (obstacle >= 215 && obstacle <= 234) {
        if ((r = pick(87, 86)) >= 0) return r;
    }
    if (obstacle >= 246 && obstacle <= 249) {
        if ((r = pick(89, 88)) >= 0) return r;
    }
    if (obstacle >= 107 && obstacle <= 109) {
        if ((r = pick(91, 90)) >= 0) return r;
    }
    return sound;
};
