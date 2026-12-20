// CDecor, src/decnet.cpp: objects started and deleted (with their network messages), decor
// changes, network sounds. The messages are queued in m_netMessages also in single-player games
// (only TreatNetData sends them), as in the original.

import { pt } from '../../core/c.js';
import { CDecor } from './decor.js';
import { NetMessage } from './decor_types.js';
// @imports-begin
import {
    DIMOBJX, DIMOBJY, MAXCELY, PK_MODIFDECOR, PK_OBJECTDELETE, PK_OBJECTSTART, PK_PLAYSOUND,
    PK_STOPCLOUD, PK_STOPSOUND, SOUND_GLU, STEP_ADVANCE, TYPE_BALLE, TYPE_SPLOUTCH1,
    TYPE_SPLOUTCH2, TYPE_SPLOUTCH3,
} from './generated/constants.js';
// @imports-end

const P = CDecor.prototype;

P.NetStopCloud = function (rank) {
    const msg = new NetMessage();
    msg.type = PK_STOPCLOUD;
    msg.data1 = 0;
    msg.data2 = 0;
    msg.data3 = 0;
    msg.data4 = rank;
    this.NetMessagePush(msg);
};

P.ObjectStart = function (pos, type, speed, bMulti = 1) {
    pos = pt(pos);
    const index = this.MoveObjectFree();
    if (index === -1) return 0;
    const mo = this.m_moveObject[index];
    mo.type = type;
    mo.phase = 0;
    mo.posCurrent = pos;
    mo.posStart = pos;
    mo.posEnd = pos;
    this.MoveObjectStepIcon(index);
    if (speed !== 0) {
        let dist = 0;
        const tinyPoint = pt(pos);
        let num2 = speed;
        if (num2 > 50) {
            num2 -= 50;
            dist = this.SearchDistRight(tinyPoint, { x: 0, y: 1 }, type);
            tinyPoint.y += dist;
        } else if (num2 < -50) {
            num2 += 50;
            dist = this.SearchDistRight(tinyPoint, { x: 0, y: -1 }, type);
            tinyPoint.y -= dist;
        } else if (num2 > 0) {
            dist = this.SearchDistRight(tinyPoint, { x: 1, y: 0 }, type);
            tinyPoint.x += dist;
        } else if (num2 < 0) {
            dist = this.SearchDistRight(tinyPoint, { x: -1, y: 0 }, type);
            tinyPoint.x -= dist;
        }
        if (dist === 0) {
            if (type === TYPE_BALLE) {
                mo.type = 0;
                return 1;
            }
        } else {
            mo.posEnd = tinyPoint;
            mo.timeStopStart = 0;
            mo.stepAdvance = Math.abs(((dist * num2) / DIMOBJX) | 0);
            mo.step = STEP_ADVANCE;
            mo.time = 0;
        }
    }
    this.MoveObjectPriority(index);
    if (bMulti) {
        const msg = new NetMessage();
        msg.type = PK_OBJECTSTART;
        msg.data1 = speed;
        msg.data2 = pos.x;
        msg.data3 = pos.y;
        msg.data4 = type;
        this.NetMessagePush(msg);
    }
    return 1;
};

P.ObjectDelete = function (pos, type, bMulti = 1) {
    pos = pt(pos);
    const num = this.MoveObjectSearch(pos, type);
    if (num === -1) return 0;
    this.m_moveObject[num].type = 0;
    if (bMulti) {
        const msg = new NetMessage();
        msg.type = PK_OBJECTDELETE;
        msg.data1 = 0;
        msg.data2 = pos.x;
        msg.data3 = pos.y;
        msg.data4 = type;
        this.NetMessagePush(msg);
    }
    return 1;
};

P.ModifDecor = function (pos, icon, bMulti = 1) {
    let index = (pos.x / DIMOBJX) | 0;
    index *= MAXCELY;
    index += (pos.y / DIMOBJY) | 0;
    this.m_decor[index] = icon;   // ((Cellule *)m_decor)[index]
    if (bMulti) {
        const message = new NetMessage();
        message.type = PK_MODIFDECOR;
        message.data1 = 0;
        message.posX = pos.x;
        message.posY = pos.y;
        message.decorIcon = icon;
        this.NetMessagePush(message);
    }
};

P.NetPlaySound = function (channel, pos) {
    const msg = new NetMessage();
    msg.type = PK_PLAYSOUND;
    msg.data1 = 0;
    msg.data2 = pos.x;
    msg.data3 = pos.y;
    msg.data4 = channel;
    this.NetMessagePush(msg);
};

P.NetStopSound = function (channel) {
    const msg = new NetMessage();
    msg.type = PK_STOPSOUND;
    msg.data1 = 0;
    msg.data2 = 0;
    msg.data3 = 0;
    msg.data4 = channel;
    this.NetMessagePush(msg);
};

/** SB2 (games/sb2/src/decnet.cpp): the glue splash around a position. */
P.StartSploutchGlu = function (pos) {
    const at = (dx, dy, type) => this.ObjectStart({ x: pos.x + dx, y: pos.y + dy }, type, 0, 1);
    at(0, 0, TYPE_SPLOUTCH1);
    at(15, 20, TYPE_SPLOUTCH2);
    at(-20, 18, TYPE_SPLOUTCH2);
    at(23, -18, TYPE_SPLOUTCH2);
    at(-15, -18, TYPE_SPLOUTCH2);
    at(32, 10, TYPE_SPLOUTCH3);
    at(-28, 15, TYPE_SPLOUTCH3);
    this.StopVehicleSound();
    this.PlaySound(SOUND_GLU, pos, 0);
};
