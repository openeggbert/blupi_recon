// CDecor, src/decmove.cpp: network packets (TreatNetData, smoothing, lifts), notifications, moving
// objects (MoveObjectStep, MoveObjectStepLine, MoveObjectStepIcon), lifts, boxes, detections and
// the object table's helpers.

import { pt, sprintf, IntersectRect } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { LoadString } from './misc.js';
import { CDecor } from './decor.js';
import { NetMessage, NetPacket, MoveObject } from './decor_types.js';
// @imports-begin
import {
    ACTION_DOWN, ACTION_MOCKERY, ACTION_MOCKERYi, ACTION_POP, ACTION_PUSH, BLUPIFLOOR, BLUPIOFFY,
    CHBLUPI1, CHBLUPI2, CHBLUPI3, CHELEMENT, CHEXPLO, DIMBLUPIX, DIMBLUPIY, DIMOBJX, DIMOBJY,
    DIR_LEFT, DIR_RIGHT, DPSEND_GUARANTEED, JAUGE_POWER, LXIMAGE, LYIMAGE, MAXCELX, MAXCELY,
    MAXMESSAGEPERPACKET, MAXMOVEOBJECT, MAXNETMESSAGE, MAXNETPLAYER, MAXNOTIF, NOTIFDELAY,
    PK_ABANDON, PK_ASCENSEUREND, PK_ASCENSEURSTART, PK_DIE, PK_LOST, PK_MODIFDECOR, PK_MOVE,
    PK_OBJECTDELETE, PK_OBJECTSTART, PK_PAUSE, PK_PLAYSOUND, PK_STOPCLOUD, PK_STOPSOUND, SEC_CLOUD,
    SOUND_BOUM, SOUND_ELECTRO, SOUND_FIREOK, SOUND_TRESOR, STEP_ADVANCE, STEP_RECEDE, STEP_STOPEND,
    STEP_STOPSTART, TYPE_ASCENSEUR, TYPE_BALLE, TYPE_BLUP, TYPE_BLUPIHELICO, TYPE_BLUPITANK,
    TYPE_BOMBEDOWN, TYPE_BOMBEMOVE, TYPE_BOMBEPERSO1, TYPE_BOMBEPERSO2, TYPE_BOMBEPERSO3,
    TYPE_BOMBEPERSO4, TYPE_BOMBEUP, TYPE_BULLDOZER, TYPE_BULLET, TYPE_CAISSE, TYPE_CHARGE,
    TYPE_CLE, TYPE_CLEAR, TYPE_DOOR, TYPE_DRINK, TYPE_EGG, TYPE_ELECTRO, TYPE_EXPLO1, TYPE_EXPLO2,
    TYPE_EXPLO3, TYPE_EXPLO4, TYPE_GLU, TYPE_GOAL, TYPE_HELICO, TYPE_JEEP, TYPE_MAGICTRACK,
    TYPE_OISEAU, TYPE_PLOUF, TYPE_POISSON, TYPE_POLLUTION, TYPE_POWER, TYPE_SHIELD, TYPE_SKATE,
    TYPE_TANK, TYPE_TIPLOUF, TYPE_TRESOR, WM_PHASE_BUILD,
} from './generated/constants.js';
import {
    table_blup, table_blupih_left, table_blupih_right, table_blupih_turn2l, table_blupih_turn2r,
    table_blupit_left, table_blupit_right, table_blupit_turn2l, table_blupit_turn2r,
    table_bulldozer_left, table_bulldozer_right, table_bulldozer_turn2l, table_bulldozer_turn2r,
    table_charge, table_cle, table_clear, table_electro, table_explo2, table_explo3, table_explo4,
    table_glu, table_magictrack, table_oiseau_left, table_oiseau_right, table_oiseau_turn2l,
    table_oiseau_turn2r, table_plouf, table_poisson_left, table_poisson_right,
    table_poisson_turn2l, table_poisson_turn2r, table_pollution, table_power, table_shield,
    table_skate, table_tiplouf,
} from './generated/tables.js';
// @imports-end

const P = CDecor.prototype;

P.NetDataFlush = function () {
    for (let i = 0; i < MAXNETPLAYER; i++) {
        this.m_netBlupiIcon[i] = -1;
        this.m_netTimes[i] = 0;
        this.m_netPrevTimes[i] = 0;
        this.m_netVitesses[i].x = 0;
        this.m_netVitesses[i].y = 0;
    }
    this.m_netPacketsSent = 0;
    this.m_netPacketsSent2 = 0;
    this.m_netPacketsReceived = 0;
    this.m_netPacketsReceived2 = 0;
    this.m_netPacketIcon = -1;
    this.NetMessageIndexFlush();
};

P.NetSendBarePacket = function (type, num) {
    const data = new Uint8Array(4);
    data[0] = 4;
    data[1] = type & 0xff;
    new DataView(data.buffer).setInt16(2, num, true);
    this.m_pNetwork.Send(data, 4, DPSEND_GUARANTEED);
};

const RELIABLE_EXEMPT = () => [TYPE_EXPLO1, TYPE_EXPLO2, TYPE_EXPLO3, TYPE_EXPLO4, TYPE_PLOUF, TYPE_BLUP, TYPE_MAGICTRACK, TYPE_TIPLOUF, TYPE_POLLUTION];

P.TreatNetData = function () {
    const pack = new NetPacket();
    let i, j, dt, type, speed;
    const pos = { x: 0, y: 0 };
    let flag;
    const recentSenders = new Int32Array(MAXNETPLAYER);

    if ((this.m_netMessageIndex1 !== 0 || this.m_blupiIcon !== this.m_netPacketIcon ||
        this.m_blupiPos.x !== this.m_netPacketPos.x || this.m_blupiPos.y !== this.m_netPacketPos.y) &&
        (!this.m_bNetPacked || this.m_time % 2 === 0)) {
        this.m_netPacketPos = pt(this.m_blupiPos);
        this.m_netPacketIcon = this.m_blupiIcon;
        pack.time = this.m_time;
        pack.keyPress = this.m_keyPress;
        pack.blupiPosX = this.m_blupiPos.x;
        pack.blupiPosY = this.m_blupiPos.y;
        pack.blupiIcon = this.m_blupiIcon;
        pack.size = NetPacket.size;
        pack.type = PK_MOVE;
        pack.blupiSec = this.m_blupiSec;
        pack.blupiChannel = this.m_blupiChannel;
        pack.blupiTransport = this.m_blupiTransport;
        pack.nbMessages = 0;
        flag = 0;
        const exempt = RELIABLE_EXEMPT();
        for (i = 0; i < MAXMESSAGEPERPACKET; i++) {
            if (!this.NetMessagePop(pack.messages[i])) break;
            pack.nbMessages = pack.nbMessages + 1;
            const m = pack.messages[i];
            if (m.type === PK_OBJECTSTART || m.type === PK_OBJECTDELETE) {
                if (!exempt.includes(m.moveObjectType)) flag = DPSEND_GUARANTEED;
            }
            if (m.type === PK_MODIFDECOR || m.type === PK_STOPCLOUD) flag = DPSEND_GUARANTEED;
        }
        pack.flag = flag;
        this.m_pNetwork.Send(pack.bytes(), NetMessage.size * pack.nbMessages + 20, flag);
        this.m_netPacketsSent++;
        if (flag) this.m_netPacketsSent2++;
    }

    for (i = 0; i < 10; i++) {
        pack.clear();
        const playerBox = { v: 0 };
        if (!this.m_pNetwork.Receive(pack.bytes(), NetPacket.size, playerBox)) break;
        const player = playerBox.v | 0;

        if (pack.type === PK_MOVE) {
            this.m_netPacketsReceived++;
            if (pack.flag) this.m_netPacketsReceived2++;

            if (player >= 0 && player < MAXNETPLAYER) {
                if (pack.time > this.m_netTimes[player]) {
                    recentSenders[player] = 1;
                    this.m_netPrevTimes[player] = this.m_netTimes[player];
                    this.m_netTimes[player] = pack.time;
                    this.m_netBlupiPos[player].x = pack.blupiPosX;
                    this.m_netBlupiPos[player].y = pack.blupiPosY;
                    this.m_netBlupiIcon[player] = pack.blupiIcon;
                    this.m_netBlupiSec[player] = pack.blupiSec;
                    this.m_netBlupiTransport[player] = pack.blupiChannel;
                    this.m_netTransports[player] = pack.blupiTransport;
                    dt = pack.time - this.m_netPrevTimes[player];
                    if (dt > 0) {
                        this.m_netVitesses[player].x = ((this.m_netBlupiPos[player].x - this.m_netBlupiPrevPos[player].x) / dt) | 0;
                        this.m_netVitesses[player].y = ((this.m_netBlupiPos[player].y - this.m_netBlupiPrevPos[player].y) / dt) | 0;
                    } else {
                        this.m_netVitesses[player].x = 0;
                        this.m_netVitesses[player].y = 0;
                    }
                    this.m_netBlupiPrevPos[player] = pt(this.m_netBlupiPos[player]);
                    this.m_netTimeSincePacket[player] = 0;
                }
            }
            for (j = 0; j < pack.nbMessages; j++) {
                const pMsg = pack.messages[j];
                speed = pMsg.data1;
                pos.x = pMsg.posX;
                pos.y = pMsg.posY;
                type = pMsg.data4;
                if (pMsg.type === PK_OBJECTSTART) this.ObjectStart(pt(pos), type, speed, 0);
                if (pMsg.type === PK_OBJECTDELETE) this.ObjectDelete(pt(pos), type, 0);
                if (pMsg.type === PK_MODIFDECOR) this.ModifDecor(pt(pos), type, 0);
                if (pMsg.type === PK_PLAYSOUND) {
                    pos.x -= this.m_posDecor.x;
                    pos.y -= this.m_posDecor.y;
                    this.m_pSound.PlayImage(type, pt(pos), -1, 0);
                }
                if (pMsg.type === PK_STOPSOUND) this.m_pSound.StopSound(type);
                if (pMsg.type === PK_ASCENSEURSTART) this.NetAscenseurSynchro(type, STEP_STOPSTART);
                if (pMsg.type === PK_ASCENSEUREND) this.NetAscenseurSynchro(type, STEP_STOPEND);
                if (pMsg.type === PK_STOPCLOUD && type === this.m_team) {
                    this.m_blupiCloud = 0;
                    this.m_jauges[JAUGE_POWER].SetHide(1);
                }
            }
        }
        if (pack.type === PK_ABANDON) {
            const res = LoadString(257, 100);
            this.NotifPush(sprintf(res, this.m_pNetwork.m_players[player].name));
            this.m_pNetwork.m_players[player].bIsPresent = 0;
            this.m_netBlupiIcon[player] = -1;
        }
        if (pack.type === PK_LOST) {
            const res2 = LoadString(258, 100);
            this.NotifPush(sprintf(res2, this.m_pNetwork.m_players[player].name));
            this.m_pNetwork.m_players[player].bIsPresent = 0;
            this.m_netBlupiIcon[player] = -1;
        }
        if (pack.type === PK_DIE) {
            let res3;
            if (pack.nbVies === 0) res3 = LoadString(261, 100);
            else if (pack.nbVies === 1) res3 = LoadString(260, 100);
            else res3 = LoadString(259, 100);
            this.NotifPush(sprintf(res3, this.m_pNetwork.m_players[player].name, pack.nbVies));
        }
        if (pack.type === PK_PAUSE) this.m_bPause = (pack.bPause << 24) >> 24;
    }

    for (i = 0; i < MAXNETPLAYER; i++) {
        if (!recentSenders[i]) this.DoNetSmooth(i);
    }
};

P.DoNetSmooth = function (player) {
    if (this.m_bNetMovePredict && this.m_netBlupiIcon[player] !== -1) {
        if (this.m_netTimeSincePacket[player] < 5) {
            const np = this.m_netBlupiPos[player];
            const end = { x: np.x + this.m_netVitesses[player].x, y: np.y + this.m_netVitesses[player].y };
            const rect = { left: np.x + 12, top: np.y + 11, right: np.x + DIMBLUPIX - 12, bottom: np.y + DIMBLUPIY - 2 };
            this.TestPath(rect, np, end);
            this.m_netBlupiPos[player] = pt(end);
        }
        this.m_netTimeSincePacket[player]++;
    }
};

P.NetAdjustToLift = function () {
    for (let i = 0; i < MAXNETPLAYER; i++) {
        if (this.m_netBlupiIcon[i] !== -1 && this.m_netTransports[i] >= 0 && this.m_netTransports[i] < MAXMOVEOBJECT) {
            this.m_netBlupiPos[i].y = this.m_moveObject[this.m_netTransports[i]].posCurrent.y - (DIMBLUPIY - 2);
        }
    }
};

P.NetAscenseurSynchro = function (index, step) {
    const mo = this.m_moveObject[index];
    mo.step = step;
    mo.time = 0;
    const type = mo.type;
    const dx = Math.abs(mo.posEnd.x - mo.posStart.x);
    const dy = Math.abs(mo.posEnd.y - mo.posStart.y);
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const o = this.m_moveObject[i];
        if (i !== index && o.type === type) {
            const ox = Math.abs(o.posEnd.x - o.posStart.x);
            const oy = Math.abs(o.posEnd.y - o.posStart.y);
            if (dx === ox && dy === oy && o.stepAdvance === mo.stepAdvance && o.stepRecede === mo.stepRecede &&
                o.timeStopStart === mo.timeStopStart && o.timeStopEnd === mo.timeStopEnd) {
                o.step = step;
                o.time = 0;
            }
        }
    }
};

/** out is a box {v}: the colliding player, or -1. */
P.NetPlayerCollide = function (pos, out) {
    const rect2 = { left: pos.x + 16, right: pos.x + DIMBLUPIX - 16, top: pos.y + 11, bottom: pos.y + DIMBLUPIY - 2 };
    const rect3 = { left: 0, top: 0, right: 0, bottom: 0 };
    for (let i = 0; i < MAXNETPLAYER; i++) {
        if (this.m_netBlupiIcon[i] !== -1) {
            const np = this.m_netBlupiPos[i];
            const rect1 = { left: np.x + 16, right: np.x + DIMBLUPIX - 16, top: np.y + 11, bottom: np.y + DIMBLUPIY - 2 };
            if (this.m_netBlupiSec[i] === SEC_CLOUD) {
                rect1.left -= 40;
                rect1.right += 40;
                rect1.top -= 40;
                rect1.bottom += 40;
            }
            if (IntersectRect(rect3, rect1, rect2)) {
                out.v = i;
                return;
            }
        }
    }
    out.v = -1;
};

P.NetMessageIndexFlush = function () {
    this.m_netMessageIndex1 = 0;
    this.m_netMessageIndex2 = 0;
    this.m_netMessageIndex3 = 0;
};

P.NetMessagePush = function (message) {
    if (this.m_netMessageIndex1 === MAXNETMESSAGE) return 0;
    this.m_netMessages[this.m_netMessageIndex2].copyFrom(message);
    this.m_netMessageIndex1++;
    this.m_netMessageIndex2++;
    if (this.m_netMessageIndex2 === MAXNETMESSAGE) this.m_netMessageIndex2 = 0;
    return 1;
};

P.NetMessagePop = function (outMsg) {
    if (this.m_netMessageIndex1 === 0) return 0;
    outMsg.copyFrom(this.m_netMessages[this.m_netMessageIndex3]);
    this.m_netMessageIndex1--;
    this.m_netMessageIndex3++;
    if (this.m_netMessageIndex3 === MAXNETMESSAGE) this.m_netMessageIndex3 = 0;
    return 1;
};

P.NotifFlush = function () {
    for (let i = 0; i < MAXNOTIF; i++) this.m_notifText[i] = '';
    this.m_notifTime = 0;
};

P.NotifPop = function () {
    for (let i = 0; i < MAXNOTIF - 1; i++) this.m_notifText[i] = this.m_notifText[i + 1];
    this.m_notifText[MAXNOTIF - 1] = '';
    this.m_notifTime = NOTIFDELAY;
};

P.NotifPush = function (str) {
    let index = -1;
    for (let i = 0; i < MAXNOTIF; i++) {
        if (this.m_notifText[i].length === 0) { index = i; break; }
    }
    if (index < 0) {
        this.NotifPop();
        index = MAXNOTIF - 1;
    }
    this.m_notifText[index] = str.slice(0, 99);
    this.m_notifTime = NOTIFDELAY;
    this.m_pSound.PlayImage(SOUND_TRESOR, { x: LXIMAGE / 2, y: LYIMAGE / 2 }, -1, 0);
};

P.NotifStep = function () {
    if (this.m_notifTime === 0) this.NotifPop();
    else this.m_notifTime--;
};

P.MoveObjectStep = function () {
    let num, type;
    let posCurrent;
    this.m_blupiVector.x = 0;
    this.m_blupiVector.y = 0;
    this.m_blupiTransport = -1;
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type !== 0) {
            this.MoveObjectStepLine(i);
            this.MoveObjectStepIcon(i);
            if (mo.type === TYPE_BULLDOZER || mo.type === TYPE_BLUPITANK || mo.type === TYPE_BLUPIHELICO) {
                num = this.MovePersoDetect(mo.posCurrent);
                if (num !== -1) {
                    posCurrent = pt(mo.posCurrent);
                    posCurrent.x -= 34;
                    posCurrent.y -= 34;
                    this.ObjectStart(posCurrent, TYPE_EXPLO1, 0, 1);
                    this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                    this.ShakeDecor();
                    posCurrent = pt(mo.posCurrent);
                    posCurrent.x += 2;
                    posCurrent.y += BLUPIOFFY;
                    this.ObjectDelete(pt(mo.posCurrent), mo.type);
                    this.ObjectStart(posCurrent, TYPE_CLEAR, 0, 1);
                    this.ObjectDelete(pt(this.m_moveObject[num].posCurrent), this.m_moveObject[num].type);
                }
                if (this.BlupiElectro(mo.posCurrent)) {
                    posCurrent = pt(mo.posCurrent);
                    posCurrent.x += 2;
                    posCurrent.y += BLUPIOFFY;
                    this.ObjectDelete(pt(mo.posCurrent), mo.type);
                    this.ObjectStart(posCurrent, TYPE_ELECTRO, 55, 1);
                    this.PlaySound(SOUND_ELECTRO, posCurrent, 0);
                }
            }
            if (mo.type === TYPE_BALLE) {
                num = this.MoveBalleDetect(mo.posCurrent);
                if (num !== -1) {
                    posCurrent = pt(mo.posCurrent);
                    posCurrent.x -= 34;
                    posCurrent.y -= 34;
                    this.ObjectStart(posCurrent, TYPE_EXPLO3, 0, 1);
                    this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                    this.ShakeDecor();
                    this.ObjectDelete(pt(mo.posCurrent), mo.type);
                    type = this.m_moveObject[num].type;
                    posCurrent = pt(this.m_moveObject[num].posCurrent);
                    this.ObjectDelete(posCurrent, type);
                    if (type === TYPE_BLUPIHELICO || type === TYPE_BLUPITANK) {
                        posCurrent.x += 2;
                        posCurrent.y += BLUPIOFFY;
                        this.ObjectStart(posCurrent, TYPE_GLU, 55, 1);
                    }
                }
            }
        }
    }
};

P.MoveObjectStepLine = function (i) {
    const mo = this.m_moveObject[i];
    let tinyPoint = { x: 0, y: 0 };
    let flag = 0;
    if (mo.type === TYPE_ASCENSEUR && !this.m_blupiSuspend) {
        const src = {
            left: this.m_blupiPos.x + 20, right: this.m_blupiPos.x + DIMBLUPIX - 20,
            top: this.m_blupiPos.y + DIMBLUPIY - 2, bottom: this.m_blupiPos.y + DIMBLUPIY - 1,
        };
        const tinyRect = { left: mo.posCurrent.x, right: mo.posCurrent.x + DIMOBJX, top: mo.posCurrent.y, bottom: mo.posCurrent.y + 16 };
        flag = IntersectRect({ left: 0, top: 0, right: 0, bottom: 0 }, tinyRect, src);
        tinyPoint = pt(mo.posCurrent);
    }
    if (mo.posStart.x !== mo.posEnd.x || mo.posStart.y !== mo.posEnd.y) {
        if (mo.step === STEP_STOPSTART) {
            if (mo.time === 0 && this.m_pNetwork.IsHost()) {
                const msg = new NetMessage();   // data1: stack contents in the original (unused)
                msg.type = PK_ASCENSEURSTART;
                msg.data2 = 0;
                msg.data3 = 0;
                msg.data4 = i;
                this.NetMessagePush(msg);
            }
            if (mo.time < mo.timeStopStart) {
                mo.time = mo.time + 1;
            } else {
                mo.step = STEP_ADVANCE;
                mo.time = 0;
            }
        } else if (mo.step === STEP_ADVANCE) {
            if (mo.posCurrent.x !== mo.posEnd.x || mo.posCurrent.y !== mo.posEnd.y) {
                mo.time = mo.time + 1;
                if (mo.stepAdvance !== 0) {
                    mo.posCurrent.x = (((mo.posEnd.x - mo.posStart.x) * mo.time) / mo.stepAdvance | 0) + mo.posStart.x;
                    mo.posCurrent.y = (((mo.posEnd.y - mo.posStart.y) * mo.time) / mo.stepAdvance | 0) + mo.posStart.y;
                }
            } else if (mo.type === TYPE_BLUP || mo.type === TYPE_BALLE) {
                mo.type = 0;
            } else if (mo.type === TYPE_GLU) {
                mo.posStart = mo.posCurrent;
                mo.posEnd = mo.posCurrent;
                mo.step = STEP_STOPEND;
                mo.time = 0;
            } else {
                mo.step = STEP_STOPEND;
                mo.time = 0;
            }
        } else if (mo.step === STEP_STOPEND) {
            if (mo.time === 0 && this.m_pNetwork.IsHost()) {
                const msg = new NetMessage();
                msg.type = PK_ASCENSEUREND;
                msg.data2 = 0;
                msg.data3 = 0;
                msg.data4 = i;
                this.NetMessagePush(msg);
            }
            if (mo.time < mo.timeStopEnd) {
                mo.time = mo.time + 1;
            } else {
                mo.step = STEP_RECEDE;
                mo.time = 0;
            }
        } else if (mo.step === STEP_RECEDE) {
            if (mo.posCurrent.x !== mo.posStart.x || mo.posCurrent.y !== mo.posStart.y) {
                mo.time = mo.time + 1;
                if (mo.stepRecede !== 0) {
                    mo.posCurrent.x = (((mo.posStart.x - mo.posEnd.x) * mo.time) / mo.stepRecede | 0) + mo.posEnd.x;
                    mo.posCurrent.y = (((mo.posStart.y - mo.posEnd.y) * mo.time) / mo.stepRecede | 0) + mo.posEnd.y;
                }
            } else {
                mo.step = STEP_STOPSTART;
                mo.time = 0;
            }
        }
    }
    if (mo.type === TYPE_DOOR && mo.step === STEP_STOPEND) mo.type = 0;
    if (flag) {
        this.m_blupiVector.x = mo.posCurrent.x - tinyPoint.x;
        this.m_blupiVector.y = mo.posCurrent.y - (this.m_blupiPos.y + DIMBLUPIY - BLUPIFLOOR);
        this.m_blupiTransport = i;
    }
};

/**
 * The icon of a moving enemy by its step: going toward posEnd (left when posStart.x > posEnd.x)
 * or back, turning at either end (MoveObjectStepIcon's bulldozer, fish, bird, helicopter and tank
 * Blupis).
 */
function directedIcon(mo, left, right, turn2l, turn2r, turnLength) {
    const t = mo.time;
    if (mo.posStart.x > mo.posEnd.x) {
        if (mo.step === STEP_STOPSTART) mo.icon = turn2l[t % turnLength];
        if (mo.step === STEP_STOPEND) mo.icon = turn2r[t % turnLength];
        if (mo.step === STEP_ADVANCE) mo.icon = left[t % 8];
        if (mo.step === STEP_RECEDE) mo.icon = right[t % 8];
    } else {
        if (mo.step === STEP_STOPSTART) mo.icon = turn2r[t % turnLength];
        if (mo.step === STEP_STOPEND) mo.icon = turn2l[t % turnLength];
        if (mo.step === STEP_ADVANCE) mo.icon = right[t % 8];
        if (mo.step === STEP_RECEDE) mo.icon = left[t % 8];
    }
}

P.MoveObjectStepIcon = function (i) {
    const mo = this.m_moveObject[i];
    const pos = { x: 0, y: 0 };
    const ph = () => mo.phase;
    if (mo.type === TYPE_BOMBEDOWN) { mo.icon = 12 + ((ph() / 2) | 0) % 9; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_BOMBEUP) { mo.icon = 48 + ((ph() / 2) | 0) % 9; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_BOMBEMOVE) { mo.icon = 69 + ph() % 9; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_BOMBEPERSO1) { mo.icon = 257 + ph() % 6; mo.channel = 2; }
    if (mo.type === TYPE_BOMBEPERSO2) { mo.icon = 257 + ph() % 6; mo.channel = CHBLUPI1; }
    if (mo.type === TYPE_BOMBEPERSO3) { mo.icon = 257 + ph() % 6; mo.channel = CHBLUPI2; }
    if (mo.type === TYPE_BOMBEPERSO4) { mo.icon = 257 + ph() % 6; mo.channel = CHBLUPI3; }
    if (mo.type === TYPE_TRESOR) {
        if (((ph() / 3) | 0) % 22 < 11) mo.icon = ((ph() / 3) | 0) % 11;
        else mo.icon = 11 - ((ph() / 3) | 0) % 11;
        mo.channel = CHELEMENT;
    }
    if (mo.type === TYPE_EGG) { mo.icon = 21 + ((ph() / 4) | 0) % 8; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_GOAL) { mo.icon = 29 + ((ph() / 3) | 0) % 8; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_CLE) { mo.icon = table_cle[((ph() / 3) | 0) % 12]; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_SKATE) { mo.icon = table_skate[ph() % 34]; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_SHIELD) { mo.icon = table_shield[((ph() / 2) | 0) % 14]; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_POWER) { mo.icon = table_power[((ph() / 2) | 0) % 8]; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_CHARGE) { mo.icon = table_charge[((ph() / 2) | 0) % 6]; mo.channel = 1; }
    if (mo.type === TYPE_MAGICTRACK) {
        mo.icon = table_magictrack[ph() % 24];
        mo.channel = CHELEMENT;
        if (ph() >= 24) mo.type = 0;
    }
    if (mo.type === TYPE_EXPLO1) {
        if (ph() >= 36) mo.type = 0;
        else { mo.icon = ((ph() / 3) | 0) % 12; mo.channel = CHEXPLO; }
    }
    if (mo.type === TYPE_EXPLO2) {
        if (ph() >= 20) mo.type = 0;
        else { mo.icon = table_explo2[ph() % 20]; mo.channel = CHEXPLO; }
    }
    if (mo.type === TYPE_EXPLO3) {
        if (ph() >= 20) mo.type = 0;
        else { mo.icon = table_explo3[ph() % 20]; mo.channel = CHEXPLO; }
    }
    if (mo.type === TYPE_EXPLO4) {
        if (ph() >= 9) mo.type = 0;
        else { mo.icon = table_explo4[ph() % 9]; mo.channel = CHEXPLO; }
    }
    if (mo.type === TYPE_POLLUTION) {
        if (ph() >= 16) mo.type = 0;
        else { mo.icon = table_pollution[((ph() / 2) | 0) % 8]; mo.channel = CHELEMENT; }
    }
    if (mo.type === TYPE_PLOUF) {
        if (ph() >= 14) mo.type = 0;
        else { mo.icon = table_plouf[((ph() / 2) | 0) % 7]; mo.channel = 1; }
    }
    if (mo.type === TYPE_TIPLOUF) {
        if (ph() >= 6) mo.type = 0;
        else { mo.icon = table_tiplouf[((ph() / 2) | 0) % 7]; mo.channel = 1; }
    }
    if (mo.type === TYPE_BLUP) { mo.icon = table_blup[((ph() / 2) | 0) % 20]; mo.channel = 1; }
    if (mo.type === TYPE_BULLDOZER) {
        directedIcon(mo, table_bulldozer_left, table_bulldozer_right, table_bulldozer_turn2l, table_bulldozer_turn2r, 22);
        mo.channel = CHELEMENT;
    }
    if (mo.type === TYPE_POISSON) {
        directedIcon(mo, table_poisson_left, table_poisson_right, table_poisson_turn2l, table_poisson_turn2r, 48);
        mo.channel = CHELEMENT;
    }
    if (mo.type === TYPE_OISEAU) {
        directedIcon(mo, table_oiseau_left, table_oiseau_right, table_oiseau_turn2l, table_oiseau_turn2r, 10);
        mo.channel = CHELEMENT;
    }
    if (mo.type === TYPE_BLUPIHELICO) {
        directedIcon(mo, table_blupih_left, table_blupih_right, table_blupih_turn2l, table_blupih_turn2r, 26);
        if (this.m_phase !== WM_PHASE_BUILD && (mo.step === STEP_STOPSTART || mo.step === STEP_STOPEND) && mo.time === 21) {
            pos.x = mo.posCurrent.x;
            pos.y = mo.posCurrent.y + 40;
            if (this.ObjectStart(pt(pos), TYPE_BALLE, 55, 1)) this.PlaySound(SOUND_FIREOK, pt(pos), 0);
        }
    }
    if (mo.type === TYPE_BLUPITANK) {
        directedIcon(mo, table_blupit_left, table_blupit_right, table_blupit_turn2l, table_blupit_turn2r, 24);
        const facing = (mo.posStart.x < mo.posEnd.x && mo.step === STEP_STOPSTART) ||
            (mo.posStart.x > mo.posEnd.x && mo.step === STEP_STOPEND);
        if (this.m_phase !== WM_PHASE_BUILD && (mo.step === STEP_STOPSTART || mo.step === STEP_STOPEND) && mo.time === 3) {
            let speed;
            if (facing) {
                pos.x = mo.posCurrent.x - 30;
                pos.y = mo.posCurrent.y + BLUPIOFFY;
                speed = -5;
            } else {
                pos.x = mo.posCurrent.x + 30;
                pos.y = mo.posCurrent.y + BLUPIOFFY;
                speed = 5;
            }
            if (this.ObjectStart(pt(pos), TYPE_BALLE, speed, 1)) this.PlaySound(SOUND_FIREOK, pt(pos), 0);
        }
        if (this.m_phase !== WM_PHASE_BUILD && (mo.step === STEP_STOPSTART || mo.step === STEP_STOPEND) && mo.time === 21) {
            let speed;
            if ((mo.posStart.x < mo.posEnd.x && mo.step === STEP_STOPSTART) || (mo.posStart.x > mo.posEnd.x && mo.step === STEP_STOPEND)) {
                pos.x = mo.posCurrent.x + 30;
                pos.y = mo.posCurrent.y + BLUPIOFFY;
                speed = 5;
            } else {
                pos.x = mo.posCurrent.x - 30;
                pos.y = mo.posCurrent.y + BLUPIOFFY;
                speed = -5;
            }
            if (this.ObjectStart(pt(pos), TYPE_BALLE, speed, 1)) this.PlaySound(SOUND_FIREOK, pt(pos), 0);
        }
    }
    if (mo.type === TYPE_GLU) { mo.icon = table_glu[ph() % 25]; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_CLEAR) {
        if (ph() >= 70) mo.type = 0;
        else { mo.icon = table_clear[ph() % 70]; mo.channel = CHELEMENT; }
    }
    if (mo.type === TYPE_ELECTRO) {
        if (ph() >= 90) {
            mo.type = 0;
        } else {
            mo.icon = table_electro[ph() % 90];
            mo.channel = ph() < 30 ? CHBLUPI2 : CHELEMENT;
        }
    }
    if (mo.type === TYPE_HELICO) { mo.icon = 68; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_JEEP) { mo.icon = 89; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_TANK) { mo.icon = 167; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_BALLE) { mo.icon = 176; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_BULLET) { mo.icon = 177; mo.channel = CHELEMENT; }
    if (mo.type === TYPE_DRINK) { mo.icon = 178; mo.channel = CHELEMENT; }
    mo.phase = mo.phase + 1;
};

P.AscenseurDetect = function (rect, oldpos, newpos) {
    const dest = { left: 0, top: 0, right: 0, bottom: 0 };
    let dy = newpos.y - oldpos.y;
    const half = (DIMBLUPIY / 2) | 0;
    const dirY = dy < 0 ? -half : half;
    dy = Math.abs(dy);
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type === TYPE_ASCENSEUR) {
            const src = { left: mo.posCurrent.x, right: mo.posCurrent.x + DIMOBJX, top: mo.posCurrent.y, bottom: mo.posCurrent.y + 16 };
            if (dy < half) {
                if (IntersectRect(dest, src, rect)) return i;
            } else {
                const src2 = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
                src2.top -= ((dy / half) | 0) * dirY;
                src2.bottom -= ((dy / half) | 0) * dirY;
                for (let j = 0; j <= ((dy / half) | 0); j++) {
                    if (IntersectRect(dest, src, src2)) return i;
                    src2.top += dirY;
                    src2.bottom += dirY;
                }
            }
        }
    }
    return -1;
};

/** pbVertigoLeft / pbVertigoRight are boxes {v}. */
P.AscenseurVertigo = function (i, pbVertigoLeft, pbVertigoRight) {
    pbVertigoLeft.v = 0;
    pbVertigoRight.v = 0;
    if (this.m_blupiPos.x + 20 + 4 < this.m_moveObject[i].posCurrent.x) pbVertigoLeft.v = 1;
    if (this.m_blupiPos.x + DIMBLUPIX - 20 - 4 > this.m_moveObject[i].posCurrent.x + DIMOBJX) pbVertigoRight.v = 1;
};

P.AscenseurSynchro = function (i) {
    for (i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        mo.posCurrent = mo.posStart;
        mo.step = STEP_STOPSTART;
        mo.time = 0;
        mo.phase = 0;
    }
};

P.UpdateCaisse = function () {
    this.m_nbRankCaisse = 0;
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        if (this.m_moveObject[i].type === TYPE_CAISSE) this.m_rankCaisse[this.m_nbRankCaisse++] = i;
    }
};

P.TestPushCaisse = function (i, pos, bPop) {
    const move = { x: pos.x - this.m_moveObject[i].posCurrent.x, y: 0 };
    this.SearchLinkCaisse(i, bPop);
    const y = this.m_moveObject[i].posCurrent.y;
    for (let j = 0; j < this.m_nbLinkCaisse; j++) {
        i = this.m_linkCaisse[j];
        if (!this.TestPushOneCaisse(i, move, y)) return 0;
    }
    for (let j = 0; j < this.m_nbLinkCaisse; j++) {
        const mo = this.m_moveObject[this.m_linkCaisse[j]];
        mo.posCurrent.x = mo.posCurrent.x + move.x;
        mo.posStart.x = mo.posStart.x + move.x;
        mo.posEnd.x = mo.posEnd.x + move.x;
    }
    return 1;
};

P.TestPushOneCaisse = function (i, move, b) {
    const mo = this.m_moveObject[i];
    const num = mo.posCurrent.x + move.x;
    const rect = { left: num, right: num + DIMOBJX, top: mo.posCurrent.y, bottom: mo.posCurrent.y + DIMOBJY };
    if (this.DecorDetect(rect, 0)) return 0;
    if (mo.posCurrent.y !== b) return 1;
    rect.left = num;
    rect.right = num + 20;
    rect.top = mo.posCurrent.y + DIMOBJY;
    rect.bottom = mo.posCurrent.y + DIMOBJY + 2;
    if (!this.DecorDetect(rect)) return 0;
    rect.left = num + DIMOBJX - 20;
    rect.right = num + DIMOBJX;
    rect.top = mo.posCurrent.y + DIMOBJY;
    rect.bottom = mo.posCurrent.y + DIMOBJY + 2;
    return this.DecorDetect(rect) !== 0 ? 1 : 0;
};

P.SearchLinkCaisse = function (rank, bPop) {
    this.m_nbLinkCaisse = 0;
    this.AddLinkCaisse(rank);
    const posCurrent = pt(this.m_moveObject[rank].posCurrent);
    const tinyRect = { left: 0, top: 0, right: 0, bottom: 0 };
    let flag;
    do {
        flag = 0;
        for (let i = 0; i < this.m_nbLinkCaisse; i++) {
            const num = this.m_linkCaisse[i];
            const a = this.m_moveObject[num].posCurrent;
            if (a.y <= posCurrent.y && (!bPop || (a.x >= posCurrent.x - ((DIMOBJX / 2) | 0) && a.x <= posCurrent.x + ((DIMOBJX / 2) | 0)))) {
                const src = { left: a.x - 1, top: a.y - 1, right: 0, bottom: 0 };
                src.right = src.left + DIMOBJX + 1;
                src.bottom = src.top + DIMOBJY + 1;
                for (let j = 0; j < this.m_nbRankCaisse; j++) {
                    const num2 = this.m_rankCaisse[j];
                    const b = this.m_moveObject[num2].posCurrent;
                    if (num2 !== num && b.y <= posCurrent.y && (!bPop || (b.x >= posCurrent.x - 32 && b.x <= posCurrent.x + 32))) {
                        const src2 = { left: b.x - 1, top: b.y - 1, right: 0, bottom: 0 };
                        src2.right = src2.left + DIMOBJX + 1;
                        src2.bottom = src2.top + DIMOBJY + 1;
                        if (IntersectRect(tinyRect, src2, src) && this.AddLinkCaisse(num2)) flag = 1;
                    }
                }
            }
        }
    } while (flag);
};

P.AddLinkCaisse = function (rank) {
    for (let i = 0; i < this.m_nbLinkCaisse; i++) {
        if (this.m_linkCaisse[i] === rank) return 0;
    }
    this.m_linkCaisse[this.m_nbLinkCaisse] = rank;
    this.m_nbLinkCaisse++;
    return 1;
};

P.CaisseInFront = function () {
    const tinyPoint = { x: 0, y: this.m_blupiPos.y };
    if (this.m_blupiDir === DIR_LEFT) tinyPoint.x = this.m_blupiPos.x + 16 - ((DIMOBJX / 2) | 0);
    else tinyPoint.x = this.m_blupiPos.x + DIMBLUPIX - 16 + ((DIMOBJX / 2) | 0);
    for (let i = 0; i < this.m_nbRankCaisse; i++) {
        const num = this.m_rankCaisse[i];
        const p = this.m_moveObject[num].posCurrent;
        if (tinyPoint.x > p.x && tinyPoint.x < p.x + DIMOBJX && tinyPoint.y > p.y && tinyPoint.y < p.y + DIMOBJY) return num;
    }
    return -1;
};

P.CaisseGetMove = function (max) {
    max -= ((this.m_nbLinkCaisse - 1) / 2) | 0;
    if (max < 1) max = 1;
    if (this.m_blupiPower) max *= 2;
    if (this.m_blupiPhase < 20) {
        max = ((max * this.m_blupiPhase) / 20) | 0;
        if (max === 0) max++;
    }
    return max;
};

P.MockeryDetect = function (pos) {
    if (this.m_blupiTimeMockery > 0) return 0;
    if (this.m_blupiAir) {
        const tinyPoint = { x: pos.x + 30, y: pos.y + 30 + DIMOBJY };
        if (tinyPoint.x >= 0 && tinyPoint.x < DIMOBJX * MAXCELX && tinyPoint.y >= 0 && tinyPoint.y < DIMOBJY * MAXCELY) {
            if (this.decorAt(tinyPoint.x, tinyPoint.y) === 68) return ACTION_MOCKERYi;
        }
        tinyPoint.y += DIMOBJY;
        if (tinyPoint.x >= 0 && tinyPoint.x < DIMOBJX * MAXCELX && tinyPoint.y >= 0 && tinyPoint.y < DIMOBJY * MAXCELY) {
            if (this.decorAt(tinyPoint.x, tinyPoint.y) === 68) return ACTION_MOCKERYi;
        }
    }
    const src = { left: pos.x, right: pos.x + DIMBLUPIX, top: pos.y + 11, bottom: pos.y + DIMBLUPIY };
    if (this.m_blupiAir) src.bottom += 90;
    const tinyRect = { left: 0, top: 0, right: 0, bottom: 0 };
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type === TYPE_BOMBEDOWN || mo.type === TYPE_BOMBEMOVE || mo.type === TYPE_BULLDOZER || mo.type === TYPE_OISEAU ||
            mo.type === TYPE_BALLE || mo.type === TYPE_BLUPIHELICO || mo.type === TYPE_BLUPITANK) {
            const src2 = { left: mo.posCurrent.x, right: mo.posCurrent.x + DIMBLUPIX, top: mo.posCurrent.y + 36, bottom: mo.posCurrent.y + DIMBLUPIY };
            if (IntersectRect(tinyRect, src2, src)) {
                if (this.m_blupiDir === DIR_RIGHT) {
                    if (pos.x >= src2.left) return ACTION_MOCKERYi;
                    if (mo.type === TYPE_BOMBEDOWN) return 0;
                    return ACTION_MOCKERY;
                }
                if (pos.x < src2.left) return ACTION_MOCKERYi;
                if (mo.type === TYPE_BOMBEDOWN) return 0;
                return ACTION_MOCKERY;
            }
        }
    }
    return 0;
};

P.BlupiElectro = function (pos) {
    if (this.m_phase === WM_PHASE_BUILD) return 0;
    if (!this.m_blupiCloud) return 0;
    const src = { left: pos.x + 16, right: pos.x + DIMBLUPIX - 16, top: pos.y + 11, bottom: pos.y + DIMBLUPIY - 2 };
    const src2 = {
        left: this.m_blupiPos.x - 16 - 40, right: this.m_blupiPos.x + DIMBLUPIX + 16 + 40,
        top: this.m_blupiPos.y + 11 - 40, bottom: this.m_blupiPos.y + DIMBLUPIY - 2 + 40,
    };
    return IntersectRect({ left: 0, top: 0, right: 0, bottom: 0 }, src, src2) !== 0 ? 1 : 0;
};

/** pbNear is a box {v}. */
P.MoveObjectDetect = function (pos, pbNear) {
    const rect = { left: 0, top: 0, right: 0, bottom: 0 };
    const src = { left: pos.x + 16, right: pos.x + DIMBLUPIX - 16, top: pos.y + 11, bottom: pos.y + DIMBLUPIY - 2 };
    const src2 = { left: src.left - 20, right: src.right + 20, top: src.top - 40, bottom: src.bottom + 30 };
    const src3 = { left: 0, top: 0, right: 0, bottom: 0 };
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        const type = mo.type;
        if (type !== 0 && type !== TYPE_MAGICTRACK && type !== TYPE_GLU && type !== TYPE_CLEAR && type !== TYPE_ELECTRO &&
            ((this.m_blupiAction !== ACTION_PUSH && this.m_blupiAction !== ACTION_POP) || type !== TYPE_CAISSE)) {
            const p = mo.posCurrent;
            if ((type === TYPE_HELICO || type === TYPE_JEEP || type === TYPE_SKATE || type === TYPE_TANK) &&
                p.x === this.m_blupiPosHelico.x && p.y <= this.m_blupiPosHelico.y && p.y >= this.m_blupiPosHelico.y - 2) {
                continue;
            }
            src3.left = p.x + 16;
            src3.right = p.x + DIMBLUPIX - 16;
            src3.top = p.y + 36;
            src3.bottom = p.y + DIMBLUPIY;
            if (type === TYPE_BOMBEUP) {
                if (this.m_blupiAction === ACTION_DOWN) continue;
                src3.top = p.y;
                src3.bottom = p.y + 24;
            }
            if (type === TYPE_CAISSE) {
                src3.left = p.x - 16;
                src3.right = p.x + DIMOBJX + 16;
                src3.top = p.y;
                src3.bottom = p.y + DIMOBJY;
                if (this.m_blupiDir === DIR_LEFT) src3.left += 20;
                else src3.right -= 20;
            }
            if (type === TYPE_POISSON || type === TYPE_OISEAU) {
                src3.top = p.y + 16;
                src3.bottom = p.y + DIMBLUPIY - 16;
            }
            if (type === TYPE_BALLE) {
                src3.left = p.x + 24;
                src3.right = p.x + DIMOBJX - 24;
                src3.top = p.y + 10;
                src3.bottom = p.y + DIMBLUPIY - 32;
            }
            if (IntersectRect(rect, src3, src)) {
                pbNear.v = 1;
                return i;
            }
            if (mo.type === TYPE_BOMBEDOWN && IntersectRect(rect, src3, src2)) {
                pbNear.v = 0;
                return i;
            }
        }
    }
    return -1;
};

/** One rectangle against the objects of the given types; the first match's index, or -1. */
function detect(decor, src, match, area) {
    const tinyRect = { left: 0, top: 0, right: 0, bottom: 0 };
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = decor.m_moveObject[i];
        if (!match(mo.type)) continue;
        if (IntersectRect(tinyRect, area(mo.posCurrent), src)) return i;
    }
    return -1;
}

P.MoveChargeDetect = function (pos) {
    const src = { left: pos.x + 16, right: pos.x + DIMBLUPIX - 16, top: pos.y + 11, bottom: pos.y + DIMBLUPIY - 2 };
    return detect(this, src, (t) => t === TYPE_CHARGE,
        (p) => ({ left: p.x - 10, right: p.x + DIMBLUPIX + 10, top: p.y + 36, bottom: p.y + DIMBLUPIY }));
};

P.MovePersoDetect = function (pos) {
    if (this.m_phase === WM_PHASE_BUILD) return -1;
    const src = { left: pos.x + 16, right: pos.x + DIMBLUPIX - 16, top: pos.y + 11, bottom: pos.y + DIMBLUPIY - 2 };
    return detect(this, src, (t) => t >= TYPE_BOMBEPERSO1 && t <= TYPE_BOMBEPERSO4,
        (p) => ({ left: p.x + 16, right: p.x + DIMBLUPIX - 16, top: p.y + 36, bottom: p.y + DIMBLUPIY }));
};

P.MoveBalleDetect = function (pos) {
    if (this.m_phase === WM_PHASE_BUILD) return -1;
    const rcSrc2 = { left: pos.x + 20, right: pos.x + DIMBLUPIX - 16, top: pos.y + 10, bottom: pos.y + 28 };
    const rcDst = { left: 0, top: 0, right: 0, bottom: 0 };
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type === TYPE_BULLDOZER || mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU ||
            mo.type === TYPE_BLUPIHELICO || mo.type === TYPE_BLUPITANK) {
            const p = mo.posCurrent;
            const rcSrc1 = { left: p.x + 16, right: p.x + DIMBLUPIX - 16, top: p.y + 16, bottom: p.y + DIMBLUPIY - 10 };
            if (IntersectRect(rcDst, rcSrc1, rcSrc2)) return i;
        }
    }
    return -1;
};

P.MoveObjectDelete = function (cel) {
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type !== 0) {
            if (cel.x === ((mo.posStart.x / DIMOBJX) | 0) && cel.y === ((mo.posStart.y / DIMOBJY) | 0)) mo.type = 0;
            if (cel.x === ((mo.posEnd.x / DIMOBJX) | 0) && cel.y === ((mo.posEnd.y / DIMOBJY) | 0)) mo.type = 0;
        }
    }
};

P.MoveObjectFree = function () {
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        if (this.m_moveObject[i].type === 0) {
            this.m_moveObject[i].clear();
            return i;
        }
    }
    return -1;
};

export function SortGetType(type) {
    if (type === TYPE_BOMBEDOWN || type === TYPE_BOMBEUP) return 1;
    if (type === TYPE_CAISSE) return 2;
    return 3;
}

P.MoveObjectSort = function () {
    const dst = new MoveObject();
    let num = 0;
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        if (this.m_moveObject[i].type !== 0) this.MoveObjectCopy(this.m_moveObject[num++], this.m_moveObject[i]);
    }
    for (let i = num; i < MAXMOVEOBJECT; i++) this.m_moveObject[i].type = 0;
    if (num > 1) {
        let flag;
        do {
            flag = 0;
            for (let i = 0; i < num - 1; i++) {
                if (SortGetType(this.m_moveObject[i].type) > SortGetType(this.m_moveObject[i + 1].type)) {
                    this.MoveObjectCopy(dst, this.m_moveObject[i]);
                    this.MoveObjectCopy(this.m_moveObject[i], this.m_moveObject[i + 1]);
                    this.MoveObjectCopy(this.m_moveObject[i + 1], dst);
                    flag = 1;
                }
            }
        } while (flag);
    }
};

P.MoveObjectPriority = function (rank) {
    if (rank !== 0 && this.m_moveObject[rank].type === TYPE_BALLE) {
        let i = 0;
        for (; i < MAXMOVEOBJECT; i++) {
            if (this.m_moveObject[i].type !== TYPE_BALLE) break;
        }
        if (i === MAXMOVEOBJECT) return;
        if (i <= rank) {
            const tempMob = new MoveObject();
            this.MoveObjectCopy(tempMob, this.m_moveObject[rank]);
            this.MoveObjectCopy(this.m_moveObject[rank], this.m_moveObject[i]);
            this.MoveObjectCopy(this.m_moveObject[i], tempMob);
            if (this.m_moveObject[rank].type === TYPE_CAISSE || this.m_moveObject[i].type === TYPE_CAISSE) this.UpdateCaisse();
        }
    }
};

P.MoveObjectSearch = function (pos, type) {
    for (let i = 0; i < MAXMOVEOBJECT; i++) {
        const mo = this.m_moveObject[i];
        if (mo.type !== 0 && (type === -1 || mo.type === type)) {
            if (mo.type === TYPE_BALLE && mo.posStart.x !== mo.posEnd.x) {
                if (mo.posCurrent.x >= pos.x - 100 && mo.posCurrent.x <= pos.x + 100 && mo.posCurrent.y === pos.y) return i;
            } else if (mo.type === TYPE_BALLE && mo.posStart.y !== mo.posEnd.y) {
                if (mo.posCurrent.y >= pos.y - 100 && mo.posCurrent.y <= pos.y + 100 && mo.posCurrent.x === pos.x) return i;
            } else if (mo.posCurrent.x === pos.x && mo.posCurrent.y === pos.y) {
                return i;
            }
        }
    }
    return -1;
};
