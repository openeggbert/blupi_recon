// CDecor, src/decdesign.cpp: the editor's tools (ScreenPosToCelPos, PlaceDecor1..10), mission
// title, the simple accessors, the cheat actions and BlupiSearchIcon (Blupi's icon for its action
// and phase).

import { pt } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { G } from './globals.js';
import { Random } from './misc.js';
import { CDecor } from './decor.js';
// @imports-begin
import {
    ACTION_CHARGE, ACTION_DRINK, ACTION_SUCETTE, ACTION_WIN, CHBLUPI1, CHBLUPI2, CHBLUPI3,
    CHELEMENT, DIMOBJX, DIMOBJY, DIR_LEFT, DIR_RIGHT, LXIMAGE, LYIMAGE, MAXCELY, MAXMOVEOBJECT,
    MK_CONTROL, MK_LBUTTON, SOUND_BOUM, SOUND_ENDKO, SOUND_ENDOK, SOUND_HELICOHIGH,
    SOUND_HELICOLOW, SOUND_HELICOSTART, SOUND_JEEPHIGH, SOUND_JEEPLOW, SOUND_STARTSHIELD,
    SOUND_TRESOR, STEP_STOPSTART, TYPE_ASCENSEUR, TYPE_ASCENSEURs, TYPE_ASCENSEURsi,
    TYPE_BLUPIHELICO, TYPE_BLUPITANK, TYPE_BOMBEDOWN, TYPE_BOMBEFOLLOW1, TYPE_BOMBEFOLLOW2,
    TYPE_BOMBEMOVE, TYPE_BOMBEPERSO1, TYPE_BOMBEPERSO2, TYPE_BOMBEPERSO3, TYPE_BOMBEPERSO4,
    TYPE_BOMBEUP, TYPE_BULLDOZER, TYPE_BULLET, TYPE_CAISSE, TYPE_CHARGE, TYPE_CLE, TYPE_CLE1,
    TYPE_CLE2, TYPE_CLE3, TYPE_CREATURE, TYPE_DRINK, TYPE_DYNAMITE, TYPE_EGG, TYPE_EXPLO1,
    TYPE_GOAL, TYPE_GUEPE, TYPE_HELICO, TYPE_INVERT, TYPE_JEEP, TYPE_OISEAU, TYPE_OVER,
    TYPE_POISSON, TYPE_POWER, TYPE_SHIELD, TYPE_SKATE, TYPE_TANK, TYPE_TRESOR,
} from './generated/constants.js';
import {
    table_36418, table_36458, table_36488, table_364a0, table_364b0, table_364d0, table_364e8,
    table_364f8, table_36510, table_36520, table_36530, table_36538, table_36550, table_36570,
    table_365a8, table_365d0, table_365d8, table_366b0, table_366c0, table_366d8, table_366e8,
    table_366f8, table_36710, table_36848, table_36888, table_368a8, table_368c0, table_368e0,
    table_368f8, table_36908, table_36928, table_36950, table_36968, table_369c0, table_design_fan,
    table_design_key, table_design_lava, table_design_marine, table_design_wind,
} from './generated/tables.js';
// @imports-end

const P = CDecor.prototype;

P.ScreenPosToCelPos = function (pos) {
    if (pos.x >= 0 && pos.x < LXIMAGE && pos.y >= 0 && pos.y < LYIMAGE) {
        return {
            x: ((this.m_posDecor.x - this.m_dimCelHili.x * 32 + 32 + pos.x) / DIMOBJX) | 0,
            y: ((this.m_posDecor.y - this.m_dimCelHili.y * 32 + 32 + pos.y) / DIMOBJY) | 0,
        };
    }
    return { x: -1, y: -1 };
};

P.SetCelHiliFromScreenPos = function (pos) { this.m_posCelHili = this.ScreenPosToCelPos(pos); };

P.SetIconLiftAndStuff = function (menu, index) {
    this.m_dimCelHili = { x: 1, y: 1 };
    if (menu === 2 && index !== 3 && index !== 9 && index !== 10) this.m_dimCelHili = { x: 2, y: 2 };
    if (menu === 3) this.m_iconLift = index;
    if (menu === 4) this.m_iconLift = index + 20;
    if (menu === 5) this.m_iconLift = index + 40;
    this.m_liftEnd = -1;
};

P.DeleteCel = function (cel) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    this.m_decor[cel.x * MAXCELY + cel.y] = -1;
    this.AdaptBorder(cel);
    this.m_bigDecor[cel.x * MAXCELY + cel.y] = -1;
    this.MoveObjectDelete(cel);
};

/** ::PlaceDecor: the new icon of a cell; pLastIndex is lastIndexes[k] (int*). */
export function PlaceDecor(cel, pTable, lastIndexes, k, fwKeys, bMix, bRand) {
    if (fwKeys & MK_CONTROL) {
        if (bRand) cel = pTable[rand() % pTable[0] + 1];
        else cel = pTable[lastIndexes[k] + 1];
    } else if (fwKeys & MK_LBUTTON) {
        if (cel === pTable[lastIndexes[k] + 1]) {
            if (bMix) {
                lastIndexes[k]++;
                if (lastIndexes[k] >= pTable[0]) lastIndexes[k] = 0;
            }
        }
        cel = pTable[lastIndexes[k] + 1];
    }
    return cel;
}

/** Places one tool's table into a cell of m_decor or m_bigDecor. */
P.placeFromTable = function (cells, cel, table, k, fwKeys, bMix, bRand) {
    const index = cel.x * MAXCELY + cel.y;
    cells[index] = PlaceDecor(cells[index], table, this.m_lastDecorIndexes, k, fwKeys, bMix, bRand);
};

P.PlaceDecor1 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const big = this.m_bigDecor, d = this.m_decor;
    if (index === 0) this.placeFromTable(big, cel, table_366b0, 0, fwKeys, bMix, 1);
    if (index === 1) this.placeFromTable(big, cel, table_366c0, 1, fwKeys, bMix, 1);
    if (index === 2) this.placeFromTable(big, cel, table_366d8, 2, fwKeys, bMix, 1);
    if (index === 3) big[cel.x * MAXCELY + cel.y] = 0xcb;
    if (index === 4) this.placeFromTable(big, cel, table_366e8, 3, fwKeys, bMix, 1);
    if (index === 5) this.placeFromTable(big, cel, table_366f8, 4, fwKeys, bMix, 1);
    if (index === 6) this.placeFromTable(big, cel, table_36710, 5, fwKeys, bMix, 1);
    if (index === 7) this.placeFromTable(big, cel, sb2_design_37740, 6, fwKeys, bMix, 1);
    if (index === 8) this.placeFromTable(big, cel, sb2_design_37518, 7, fwKeys, bMix, 1);
    if (index === 9) this.placeFromTable(d, cel, sb2_design_37668, 8, fwKeys, bMix, 0);
    if (index === 10) this.placeFromTable(d, cel, sb2_design_37698, 9, fwKeys, bMix, 0);
};

P.PlaceDecor2 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    this.m_iconLift = index;
    const d = this.m_decor;
    const tools = [[table_364a0, 1], [table_364b0, 1], [table_364d0, 0], [table_364e8, 0], [table_364f8, 1], [table_36510, 0], [table_36520, 0]];
    if (index >= 0 && index <= 6) this.placeFromTable(d, cel, tools[index][0], 10 + index, fwKeys, bMix, tools[index][1]);
    if (index === 7) d[cel.x * MAXCELY + cel.y] = 0xfa;
    this.AdaptBorder(cel);
};

P.PlaceDecor3 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    this.m_iconLift = index + 20;
    const d = this.m_decor, k = cel.x * MAXCELY + cel.y;
    if (index === 0) this.placeFromTable(d, cel, table_36418, 20, fwKeys, bMix, 0);
    if (index === 1) this.placeFromTable(d, cel, table_36458, 21, fwKeys, bMix, 0);
    if (index === 2) this.placeFromTable(d, cel, table_36488, 22, fwKeys, bMix, 0);
    if (index === 3) d[k] = rand() % 2 ? 0x11c : 0x12d;
    if (index === 4) d[k] = 0x151;
    if (index === 5) d[k] = Random(0xf6, 0xf9);
    if (index === 6) d[k] = 0x153;
    if (index === 7) d[k] = 0x155;
    if (index === 8) this.placeFromTable(d, cel, table_365d8, 23, fwKeys, bMix, 0);
    if (index === 9) this.placeFromTable(d, cel, table_design_marine, 24, fwKeys, bMix, 0);
    this.AdaptBorder(cel);
};

/** A new moving object at a cell (PlaceDecor4's repeated blocks). */
P.placeMoveObject = function (rank, type, stepAdvance, stepRecede, timeStopStart, timeStopEnd, cel, channel, icon) {
    const mo = this.m_moveObject[rank];
    mo.type = type;
    mo.stepAdvance = stepAdvance;
    mo.stepRecede = stepRecede;
    mo.timeStopStart = timeStopStart;
    mo.timeStopEnd = timeStopEnd;
    mo.posStart.x = cel.x * DIMOBJX;
    mo.posStart.y = cel.y * DIMOBJY;
    mo.posEnd = mo.posStart;
    mo.posCurrent = mo.posStart;
    mo.step = STEP_STOPSTART;
    mo.time = 0;
    mo.phase = 0;
    mo.channel = channel;
    mo.icon = icon;
};

P.PlaceDecor4 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    this.m_iconLift = index + 40;
    const d = this.m_decor, k = cel.x * MAXCELY + cel.y;
    if (index === 0) {
        let icon = d[k];
        if (icon === 0x182 || icon === 0x183 || (icon >= 0x188 && icon <= 0x18d)) icon = 0x18c;
        d[k] = PlaceDecor(icon, sb2_design_374f0, this.m_lastDecorIndexes, 30, fwKeys, bMix, 0);
    }
    if (index === 1) this.placeFromTable(d, cel, sb2_design_37508, 31, fwKeys, bMix, 0);
    if (index === 2) this.placeFromTable(d, cel, sb2_design_375e8, 32, fwKeys, bMix, 1);
    if (index === 3) this.placeFromTable(d, cel, table_365d0, 33, fwKeys, bMix, 1);
    if (index === 4) d[k] = 0x105;
    if (index === 5) this.placeFromTable(d, cel, sb2_design_375d0, 34, fwKeys, bMix, 1);
    if (index === 6) this.placeFromTable(d, cel, table_36538, 35, fwKeys, bMix, 0);
    if (index === 7) this.placeFromTable(d, cel, table_36550, 37, fwKeys, bMix, 1);
    if (index === 8) this.placeFromTable(d, cel, table_36570, 38, fwKeys, bMix, 1);
    if (index === 9) d[k] = 0xd6;
    this.AdaptBorder(cel);
};

/** A new still object (stepAdvance and stepRecede 1, no stops) at a position (PlaceDecor5..7). */
P.placeItem = function (rank, type, x, y, channel, icon) {
    const mo = this.m_moveObject[rank];
    mo.type = type;
    mo.stepAdvance = 1;
    mo.stepRecede = 1;
    mo.timeStopStart = 0;
    mo.timeStopEnd = 0;
    mo.posStart.x = x;
    mo.posStart.y = y;
    mo.posEnd = mo.posStart;
    mo.posCurrent = mo.posStart;
    mo.step = STEP_STOPSTART;
    mo.time = 0;
    mo.phase = 0;
    mo.channel = channel;
    mo.icon = icon;
};

/** MoveObjectDelete + MoveObjectFree + placeItem; false when the table is full (the C returns). */
P.newItem = function (cel, type, dx, dy, channel, icon) {
    this.MoveObjectDelete(cel);
    const rank = this.MoveObjectFree();
    if (rank === -1) return false;
    this.placeItem(rank, type, cel.x * DIMOBJX + dx, cel.y * DIMOBJY + dy, channel, icon);
    return true;
};

P.PlaceDecor5 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const d = this.m_decor, k = cel.x * MAXCELY + cel.y;
    if (index === 0 && !this.newItem(cel, TYPE_BOMBEDOWN, 2, 4, CHELEMENT, 0xc)) return;
    if (index === 1 && !this.newItem(cel, TYPE_BOMBEUP, 2, 0, CHELEMENT, 0x30)) return;
    if (index === 2 && !this.newItem(cel, TYPE_BOMBEFOLLOW1, 0, 0, CHELEMENT, 0x100)) return;
    if (index === 3) this.placeFromTable(d, cel, table_design_lava, 40, fwKeys, bMix, 0);
    if (index === 4) this.placeFromTable(d, cel, table_design_fan, 41, fwKeys, bMix, 0);
    if (index === 5) this.placeFromTable(d, cel, table_design_wind, 42, fwKeys, bMix, 0);
    if (index === 6) d[k] = 0x175;
    if (index === 7) d[k] = 0x194;
    if (index === 8) this.placeFromTable(d, cel, sb2_design_37830, 43, fwKeys, bMix, 0);
    if (index === 9 && !this.newItem(cel, TYPE_INVERT, 2, 8, CHELEMENT, 0xbb)) return;
    if (index === 10) d[k] = 0x130;
    if (index === 11) d[k] = 0x13d;
    this.AdaptBorder(cel);
};

P.PlaceDecor6 = function (cel, index, fwKeys, bMix) {
    let rank, icon;
    if (!bMix || !this.IsValidCel(cel)) return;
    const iconLift = this.m_iconLift;
    const tables = {
        0: table_36848, 1: table_36888, 2: table_368a8, 3: table_36848, 4: table_368c0, 5: table_368e0, 6: table_368c0,
        7: sb2_design_37998, 20: table_368f8, 21: table_368f8, 22: table_368f8, 23: sb2_design_37978, 24: sb2_design_37978,
        25: sb2_design_379b8, 26: sb2_design_379b8, 27: sb2_design_379c0, 28: table_36968, 40: sb2_design_379a8,
        41: sb2_design_379a8, 42: table_365a8, 43: table_365a8, 44: sb2_design_37980, 45: table_36530, 46: table_36908,
        47: table_36928, 48: table_36950,
    };
    const pTable = tables[iconLift] || table_368f8;
    const idx = this.m_lastDecorIndexes;
    rank = this.m_liftEnd;
    if (rank !== -1) {
        const mo = this.m_moveObject[rank];
        if ((mo.type === TYPE_BLUPIHELICO || mo.type === TYPE_BLUPITANK) &&
            mo.posStart.x === cel.x * DIMOBJX && mo.posStart.y === cel.y * DIMOBJY) {
            icon = mo.channel + 1;
            if (icon > CHBLUPI3) icon = CHBLUPI1;
            mo.channel = icon;
        }
        if (mo.posStart.x === cel.x * DIMOBJX && mo.posStart.y === cel.y * DIMOBJY) {
            idx[50]++;
            if (idx[50] >= pTable[0]) idx[50] = 0;
            mo.icon = pTable[idx[50] + 1];
            return;
        }
        mo.posEnd.x = cel.x * DIMOBJX;
        mo.posEnd.y = cel.y * DIMOBJY;
        const distX = Math.abs(mo.posStart.x - mo.posEnd.x);
        let distY = Math.abs(mo.posStart.y - mo.posEnd.y);
        if (distX > distY) distY = distX;
        distY = (distY / DIMOBJX) | 0;
        mo.stepAdvance = mo.stepAdvance * distY;
        mo.stepRecede = mo.stepRecede * distY;
        this.AscenseurSynchro(rank);
        this.m_liftEnd = -1;
        return;
    }
    const lift = (adv, rec, stopStart, stopEnd) => {
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        if (idx[50] >= pTable[0]) idx[50] = 0;
        this.placeMoveObject(rank, TYPE_ASCENSEUR, adv, rec, stopStart, stopEnd, cel, 1, pTable[idx[50] + 1]);
        this.m_liftEnd = rank;
    };
    if (index === 0) lift(20, 20, 20, 20);
    if (index === 1) lift(10, 10, 10, 10);
    if (index === 2) lift(6, 6, 3, 3);
    if (index === 3) lift(5, 22, 2, 2);
    if (index === 4) {
        let type = this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        if (type === TYPE_ASCENSEURs) type = TYPE_ASCENSEURsi;
        if (type === -1) type = TYPE_ASCENSEURs;
        this.placeMoveObject(rank, type, 10, 10, 10, 10, cel, 1, 0x137);
        this.m_liftEnd = rank;
    }
    const enemy = (type, adv, rec, stopStart, stopEnd, channel, icon0) => {
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        this.placeMoveObject(rank, type, adv, rec, stopStart, stopEnd, cel, channel, icon0);
        this.m_liftEnd = rank;
    };
    if (index === 5) enemy(TYPE_BULLDOZER, 30, 30, 20, 20, 10, 0x39);
    if (index === 6) enemy(TYPE_POISSON, 15, 15, 47, 47, 10, 0x4f);
    if (index === 7) enemy(TYPE_OISEAU, 8, 8, 8, 8, 10, 0x5a);
    if (index === 8) enemy(TYPE_GUEPE, 6, 6, 4, 4, 10, 0xc3);
    if (index === 9) enemy(TYPE_CREATURE, 20, 20, 200, 200, 10, 0xf4);
    if (index === 10) enemy(TYPE_BOMBEMOVE, 10, 10, 0, 0, 10, 0x45);
    if (index === 11) enemy(TYPE_BLUPIHELICO, 8, 8, 25, 25, 12, 0x40);
    if (index === 12) enemy(TYPE_BLUPITANK, 10, 10, 23, 23, 12, 0xf0);
};

P.PlaceDecor7 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    if (index === 0 && !this.newItem(cel, TYPE_TRESOR, 2, 4, CHELEMENT, 0)) return;
    if (index === 1 && !this.newItem(cel, TYPE_EGG, 2, 8, CHELEMENT, 0x15)) return;
    if (index === 2 && !this.newItem(cel, TYPE_POWER, 2, 8, CHELEMENT, 0x88)) return;
    if (index === 3 && !this.newItem(cel, TYPE_SHIELD, 2, 8, CHELEMENT, 0x90)) return;
    if (index === 4 && !this.newItem(cel, TYPE_DRINK, 2, 6, CHELEMENT, 0xb2)) return;
    if (index === 5 && !this.newItem(cel, TYPE_BULLET, 2, 6, CHELEMENT, 0xb1)) return;
    if (index === 6 && !this.newItem(cel, TYPE_CHARGE, 0, 0, 1, 0xee)) return;
    if (index === 7) {
        let rank = this.MoveObjectSearch({ x: cel.x * DIMOBJX + 2, y: cel.y * DIMOBJY + 6 }, -1);
        let type;
        if (rank !== -1 && bMix) {
            type = this.m_moveObject[rank].type + 1;
            if (type > TYPE_BOMBEPERSO4) type = TYPE_BOMBEPERSO1;
            this.m_lastDecorIndexes[60] = type - TYPE_BOMBEPERSO1;
        }
        type = this.m_lastDecorIndexes[60] + TYPE_BOMBEPERSO1;
        let channel = 2;
        if (type === TYPE_BOMBEPERSO2) channel = CHBLUPI1;
        if (type === TYPE_BOMBEPERSO3) channel = CHBLUPI2;
        if (type === TYPE_BOMBEPERSO4) channel = CHBLUPI3;
        if (!this.newItem(cel, type, 2, 6, channel, 0x101)) return;
    }
    if (index === 8 && !this.newItem(cel, TYPE_DYNAMITE, 2, 6, CHELEMENT, 0xfc)) return;
    this.AdaptBorder(cel);
};

P.PlaceDecor8 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const d = this.m_decor, k = cel.x * MAXCELY + cel.y, idx = this.m_lastDecorIndexes;
    if (index === 0) {
        let type = this.MoveObjectDelete(cel);
        const rank = this.MoveObjectFree();
        if (rank === -1) return;
        if (type === TYPE_CLE1) type = TYPE_CLE2;
        else if (type === TYPE_CLE2) type = TYPE_CLE3;
        else type = TYPE_CLE1;
        this.placeItem(rank, type, cel.x * DIMOBJX + 2, cel.y * DIMOBJY + 4, CHELEMENT, 0x7d);
    }
    if (index === 1) this.placeFromTable(d, cel, sb2_design_377c8, 70, fwKeys, bMix, 0);
    if (index === 2) this.placeFromTable(d, cel, sb2_design_377d8, 71, fwKeys, bMix, 0);
    if (index === 3) this.placeFromTable(d, cel, sb2_design_37a40, 72, fwKeys, bMix, 0);
    if (index === 4) d[k] = 0x8a;
    if (index === 5) d[k] = 0xd3;
    if (index === 6) d[k] = 0x144;
    if (index === 7) d[k] = 0x16c;
    const box = (table) => {
        let rank = this.MoveObjectSearch({ x: cel.x * DIMOBJX, y: cel.y * DIMOBJY }, -1);
        if (rank !== -1) {
            const icon0 = this.m_moveObject[rank].icon;
            for (let i = 0; i < table[0]; i++) if (icon0 === table[i + 1]) idx[73] = i;
            idx[73]++;
            if (idx[73] >= table[0]) idx[73] = 0;
        }
        const icon = table[idx[73] + 1];
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return false;
        this.placeItem(rank, TYPE_CAISSE, cel.x * DIMOBJX, cel.y * DIMOBJY, 1, icon);
        return true;
    };
    if (index === 8 && !box(table_369c0)) return;
    if (index === 9 && !box(sb2_design_37a10)) return;
    this.AdaptBorder(cel);
};
P.PlaceDecor9 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    if (index === 0 && !this.newItem(cel, TYPE_OVER, 2, 4, CHELEMENT, 0xd0)) return;
    if (index === 1 && !this.newItem(cel, TYPE_HELICO, 2, 4, CHELEMENT, 0x44)) return;
    if (index === 2 && !this.newItem(cel, TYPE_SKATE, 2, 5, CHELEMENT, 0x81)) return;
    if (index === 3 && !this.newItem(cel, TYPE_JEEP, 2, 4, CHELEMENT, 0x59)) return;
    if (index === 4 && !this.newItem(cel, TYPE_TANK, 2, 6, CHELEMENT, 0xa7)) return;
    this.AdaptBorder(cel);
};
P.PlaceDecor10 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const d = this.m_decor;
    const goalOrKey = (type, icon) => {
        this.MoveObjectDelete(cel);
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            if (this.m_moveObject[i].type === TYPE_GOAL || this.m_moveObject[i].type === TYPE_CLE) this.m_moveObject[i].type = 0;
        }
        const rank = this.MoveObjectFree();
        if (rank === -1) return false;
        this.placeItem(rank, type, cel.x * DIMOBJX + 2, cel.y * DIMOBJY + 4, CHELEMENT, icon);
        return true;
    };
    if (index === 0 && !goalOrKey(TYPE_GOAL, 0x1d)) return;
    if (index >= 1 && index <= 4) {
        if (!bMix) return;
        let rank = index - 1;
        if ((fwKeys & MK_CONTROL) || !this.m_bBuildOfficialMissions) rank = 0;
        const pos = { x: cel.x * DIMOBJX + 2, y: cel.y * DIMOBJY + 6 };
        if (pos.x === this.m_blupiStartPos[rank].x && pos.y === this.m_blupiStartPos[rank].y) {
            if (this.m_blupiStartDir[rank] === DIR_LEFT) this.m_blupiStartDir[rank] = DIR_RIGHT;
            else this.m_blupiStartDir[rank] = DIR_LEFT;
        } else {
            this.m_blupiStartPos[rank] = pos;
        }
        if ((fwKeys & MK_CONTROL) || !this.m_bBuildOfficialMissions) {
            for (let i = 1; i < 4; i++) {
                this.m_blupiStartPos[i] = pt(this.m_blupiStartPos[0]);
                this.m_blupiStartDir[i] = this.m_blupiStartDir[0];
            }
        }
    }
    if (index === 5) this.placeFromTable(d, cel, table_design_key, 90, fwKeys, bMix, 0);
    if (index === 6) this.placeFromTable(d, cel, sb2_design_37758, 91, fwKeys, bMix, 0);
    if (index === 7 && !goalOrKey(TYPE_CLE, 0x7d)) return;
    this.AdaptBorder(cel);
};

P.GetMissionTitle = function () { return this.m_missionTitle; };
P.SetMissionTitle = function (str) { this.m_missionTitle = str.slice(0, 99); };
P.GetRegion = function () { return this.m_region; };
P.SetRegion = function (region) { this.m_region = region; };
P.GetMusic = function () { return this.m_music; };
P.SetMusic = function (music) { this.m_music = music; };
P.GetDim = function () { return pt(this.m_dimDecor); };
P.SetDim = function (dim) { this.m_dimDecor = pt(dim); };
P.GetNbVies = function () { return this.m_nbVies; };
P.SetNbVies = function (nbVies) { this.m_nbVies = nbVies; };
P.GetPause = function () { return this.m_bPause; };
P.ChangePause = function (bPause) { this.m_bPause = bPause; };
/** SB2: m_doors is BYTE[200]; the caller's buffer (short[100] in the C) is a Uint8Array of 200. */
P.GetDoors = function (out) { for (let i = 0; i < 200; i++) out[i] = this.m_doors[i]; };
P.SetDoors = function (input) { for (let i = 0; i < 200; i++) this.m_doors[i] = input[i]; };

P.SetAllMissions = function (bAllMissions) {
    this.m_bCheatDoors = bAllMissions;
    this.AdaptDoors(this.m_bPrivate, this.m_mission);
};

P.CheatAction = function (cheat) {
    const vehicle = (helico, over, jeep, tank, skate) => {
        this.m_blupiAir = 0;
        this.m_blupiHelico = helico;
        this.m_blupiOver = over;
        this.m_blupiJeep = jeep;
        this.m_blupiTank = tank;
        this.m_blupiSkate = skate;
        this.m_blupiNage = 0;
        this.m_blupiSurf = 0;
        this.m_blupiVent = 0;
        this.m_blupiSuspend = 0;
    };
    if (cheat === 2) {
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            const mo = this.m_moveObject[i];
            const t = mo.type;
            if (t === TYPE_BOMBEDOWN || t === TYPE_BOMBEUP || t === TYPE_BOMBEFOLLOW1 || t === TYPE_BOMBEFOLLOW2 ||
                t === TYPE_BULLDOZER || t === TYPE_BOMBEMOVE || t === TYPE_POISSON || t === TYPE_OISEAU ||
                t === TYPE_GUEPE || t === TYPE_CREATURE || t === TYPE_BLUPIHELICO || t === TYPE_BLUPITANK) {
                this.m_decorAction = 1;
                this.m_decorPhase = 0;
                mo.type = TYPE_EXPLO1;
                mo.phase = 0;
                mo.posCurrent.x = mo.posCurrent.x - 34;
                mo.posCurrent.y = mo.posCurrent.y - 34;
                mo.posStart = mo.posCurrent;
                mo.posEnd = mo.posCurrent;
                this.MoveObjectStepIcon(i);
                this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
            }
        }
    }
    if (cheat === 6) {
        vehicle(0, 0, 0, 0, 1);
        this.StopVehicleSound();
    }
    if (cheat === 7) {
        vehicle(1, 0, 0, 0, 0);
        this.StopVehicleSound();
        this.PlaySound(SOUND_HELICOSTART, this.m_blupiPos, 0);
        this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
    }
    if (cheat === 8) {
        vehicle(0, 0, 1, 0, 0);
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        this.StopVehicleSound();
        this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
    }
    if (cheat === 9) {
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            const mo = this.m_moveObject[i];
            if (mo.type === TYPE_TRESOR) {
                mo.type = 0;
                this.m_nbTresor++;
                this.OpenDoorsTresor();
                this.PlaySound(SOUND_TRESOR, pt(mo.posCurrent), 0);
            }
        }
    }
    if (cheat === 10) {
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            const mo = this.m_moveObject[i];
            if (mo.type === TYPE_GOAL || mo.type === TYPE_CLE) {
                this.m_blupiPos = pt(mo.posCurrent);
                if (this.m_nbTresor >= this.m_totalTresor) {
                    if (mo.type === TYPE_CLE) this.m_bFoundCle = 1;
                    this.StopVehicleSound();
                    this.PlaySound(SOUND_ENDOK, pt(mo.posCurrent), 0);
                    this.m_blupiAction = ACTION_WIN;
                    this.m_blupiPhase = 0;
                    this.m_blupiFocus = 0;
                    this.m_blupiFront = 1;
                    vehicle(0, 0, 0, 0, 0);
                    this.m_blupiShield = 0;
                    this.m_blupiPower = 0;
                    this.m_blupiCloud = 0;
                    this.m_blupiHide = 0;
                    this.m_blupiInvert = 0;
                    this.m_blupiBalloon = 0;
                    this.m_blupiEcrase = 0;
                } else {
                    this.PlaySound(SOUND_ENDKO, pt(mo.posCurrent), 0);
                }
                this.m_goalPhase = 50;
            }
        }
    }
    if (cheat === 12) {
        this.PlaySound(SOUND_STARTSHIELD, this.m_blupiPos, 0);
        this.m_blupiShield = 1;
        this.m_blupiPower = 0;
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        this.m_blupiTimeShield = 100;
        this.m_blupiPosMagic = pt(this.m_blupiPos);
        this.m_jauges[1].SetHide(0);
    }
    const action = (a, sound, jumpAie) => {
        this.m_blupiAction = a;
        this.m_blupiPhase = 0;
        this.m_blupiHelico = 0;
        this.m_blupiOver = 0;
        this.m_blupiJeep = 0;
        this.m_blupiTank = 0;
        this.m_blupiSkate = 0;
        this.m_blupiShield = 0;
        this.m_blupiPower = 0;
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        if (jumpAie) this.m_blupiJumpAie = 0;
        this.m_blupiFocus = 0;
        this.PlaySound(sound, this.m_blupiPos, 0);
    };
    if (cheat === 13) action(ACTION_SUCETTE, 50, false);
    if (cheat === 14) {
        this.m_blupiPerso = 10;
        this.PlaySound(60, this.m_blupiPos, 0);
    }
    if (cheat === 15) this.m_blupiBullet = 10;
    if (cheat === 16) {
        vehicle(0, 0, 0, 1, 0);
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        this.StopVehicleSound();
        this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
    }
    if (cheat === 17) action(ACTION_CHARGE, 58, true);
    if (cheat === 18) action(ACTION_DRINK, 57, true);
    if (cheat === 22) {
        vehicle(0, 1, 0, 0, 0);
        this.StopVehicleSound();
        this.PlaySound(SOUND_HELICOSTART, this.m_blupiPos, 0);
        this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
    }
    if (cheat === 23) {
        this.m_blupiDynamite = 1;
        this.PlaySound(60, this.m_blupiPos, 0);
    }
    if (cheat === 24) this.m_blupiCle |= 7;
    if (!this.m_blupiShield && !this.m_blupiHide && !this.m_blupiCloud && !this.m_blupiPower) this.m_jauges[1].SetHide(1);
    if (!this.m_blupiHelico && !this.m_blupiOver) {
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
    }
    if (!this.m_blupiJeep && !this.m_blupiTank) {
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
    }
};

P.GetSuperBlupi = function () { return this.m_bSuperBlupi; };
P.SetSuperBlupi = function (b) { this.m_bSuperBlupi = b; };
P.SetBuildOfficialMissions = function (b) { this.m_bBuildOfficialMissions = b; };
P.GetDrawSecret = function () { return this.m_bDrawSecret; };
P.SetDrawSecret = function (b) { this.m_bDrawSecret = b; };
P.GetNetPacked = function () { return this.m_bNetPacked; };
P.SetNetPacked = function (b) { this.m_bNetPacked = b; };
P.GetNetMovePredict = function () { return this.m_bNetMovePredict; };
P.SetNetMovePredict = function (b) { this.m_bNetMovePredict = b; };
P.GetNetDebug = function () { return this.m_bNetDebug; };
P.SetNetDebug = function (bNetDebug) {
    this.m_bNetDebug = bNetDebug;
    if (bNetDebug) G.vfs.remove('debug.txt');
};

/** strcat of the network statistics to the text (the C changes the caller's buffer). */
P.OutputNetDebug = function (text) {
    if (!this.m_bNetDebug) return text;
    return text + ` / snd=${this.m_netPacketsSent}(${this.m_netPacketsSent2}) rcv=${this.m_netPacketsReceived}(${this.m_netPacketsReceived2})`;
};

P.SetMulti = function (multi) { this.m_bMulti = multi; };
P.SetTeam = function (team) { this.m_team = team; };

