// CDecor, src/decdesign.cpp: the editor's tools (ScreenPosToCelPos, PlaceDecor1..10), mission
// title, the simple accessors, the cheat actions and BlupiSearchIcon (Blupi's icon for its action
// and phase).

import { pt } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { G } from './globals.js';
import { CDecor } from './decor.js';
// @imports-begin
import {
    ACTION_ADVANCE, ACTION_CHARGE, ACTION_CLEAR1, ACTION_DRINK, ACTION_GLU, ACTION_MARCH,
    ACTION_MARCHHELICO, ACTION_MARCHSURF, ACTION_PUSH, ACTION_RECEDE, ACTION_STOP,
    ACTION_STOPHELICO, ACTION_STOPSURF, ACTION_STOPSUSPEND, ACTION_SUCETTE, ACTION_TURN,
    ACTION_TURNHELICO, ACTION_VERTIGO, ACTION_WIN, CHBLUPI1, CHBLUPI2, CHBLUPI3, CHELEMENT,
    DIMOBJX, DIMOBJY, DIR_LEFT, DIR_RIGHT, LXIMAGE, LYIMAGE, MAXCELY, MAXMOVEOBJECT, MK_CONTROL,
    MK_LBUTTON, SOUND_BOUM, SOUND_ENDKO, SOUND_ENDOK, SOUND_HELICOHIGH, SOUND_HELICOLOW,
    SOUND_HELICOSTART, SOUND_JEEPHIGH, SOUND_JEEPLOW, SOUND_PATIENT, SOUND_SINGE,
    SOUND_STARTSHIELD, SOUND_TRESOR, STEP_STOPSTART, TYPE_ASCENSEUR, TYPE_BLUPIHELICO,
    TYPE_BLUPITANK, TYPE_BOMBEDOWN, TYPE_BOMBEMOVE, TYPE_BOMBEPERSO1, TYPE_BOMBEPERSO2,
    TYPE_BOMBEPERSO3, TYPE_BOMBEPERSO4, TYPE_BOMBEUP, TYPE_BULLDOZER, TYPE_BULLET, TYPE_CAISSE,
    TYPE_CHARGE, TYPE_CLE, TYPE_DRINK, TYPE_EGG, TYPE_EXPLO1, TYPE_GOAL, TYPE_HELICO, TYPE_JEEP,
    TYPE_OISEAU, TYPE_POISSON, TYPE_POWER, TYPE_SHIELD, TYPE_SKATE, TYPE_TANK, TYPE_TRESOR,
} from './generated/constants.js';
import {
    table_36418, table_36458, table_36488, table_364a0, table_364b0, table_364d0, table_364e8,
    table_364f8, table_36510, table_36520, table_36530, table_36538, table_36548, table_36550,
    table_36570, table_365a8, table_365d0, table_365d8, table_365f0, table_366b0, table_366c0,
    table_366d8, table_366e8, table_366f8, table_36710, table_36848, table_36888, table_368a8,
    table_368c0, table_368e0, table_368f8, table_36908, table_36928, table_36950, table_36968,
    table_36980, table_369c0, table_369c8, table_blupi, table_design_door, table_design_fan,
    table_design_key, table_design_lava, table_design_marine, table_design_wind, table_mirror,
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

// set m_iconLift and m_dimCelHili based on the selected menu
P.SetIconLiftAndStuff = function (menu, index) {
    this.m_dimCelHili.x = 1;
    this.m_dimCelHili.y = 1;
    if (menu === 2 && index !== 3) {
        this.m_dimCelHili.x = 2;
        this.m_dimCelHili.y = 2;
    }
    if (menu === 3) this.m_iconLift = index;
    if (menu === 4) this.m_iconLift = index + 20;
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
    if (cel.x >= 0 && cel.x < 100 && cel.y >= 0 && cel.y < 100) {
        const big = this.m_bigDecor;
        if (index === 0) this.placeFromTable(big, cel, table_366b0, 20, fwKeys, bMix, 1);
        if (index === 1) this.placeFromTable(big, cel, table_366c0, 21, fwKeys, bMix, 1);
        if (index === 2) this.placeFromTable(big, cel, table_366d8, 22, fwKeys, bMix, 1);
        if (index === 3) big[cel.x * MAXCELY + cel.y] = 0xcb;
        if (index === 4) this.placeFromTable(big, cel, table_366e8, 23, fwKeys, bMix, 1);
        if (index === 5) this.placeFromTable(big, cel, table_366f8, 24, fwKeys, bMix, 1);
        if (index === 6) this.placeFromTable(big, cel, table_36710, 25, fwKeys, bMix, 1);
    }
};

P.PlaceDecor2 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (cel.x >= 0 && cel.x < 100 && cel.y >= 0 && cel.y < 100) {
        this.m_iconLift = index;
        const d = this.m_decor;
        const tools = [
            [table_36418, 0], [table_36458, 0], [table_36488, 0], [table_364a0, 1], [table_364b0, 1],
            [table_364d0, 0], [table_364e8, 0], [table_364f8, 1], [table_36510, 0], [table_36520, 0],
        ];
        if (index >= 0 && index <= 9) this.placeFromTable(d, cel, tools[index][0], index, fwKeys, bMix, tools[index][1]);
        this.AdaptBorder(cel);
    }
};

P.PlaceDecor3 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (cel.x >= 0 && cel.x < 100 && cel.y >= 0 && cel.y < 100) {
        this.m_iconLift = index + 20;
        const d = this.m_decor;
        const tools = [
            [table_36530, 1], [table_36538, 0], [table_36548, 1], [table_36550, 1], [table_36570, 1],
            [table_365a8, 1], [table_365d0, 1], [table_365d8, 0], [table_365f0, 0],
        ];
        if (index >= 0 && index <= 8) this.placeFromTable(d, cel, tools[index][0], 10 + index, fwKeys, bMix, tools[index][1]);
        if (index === 9) d[cel.x * MAXCELY + cel.y] = 0xd6;
        this.AdaptBorder(cel);
    }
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
    let rank, icon;
    if (!bMix || !this.IsValidCel(cel)) return;
    const iconLift = this.m_iconLift;
    let pTable = table_368f8;
    if (iconLift === 0) pTable = table_368f8;
    if (iconLift === 1) pTable = table_368f8;
    if (iconLift === 2) pTable = table_368f8;
    if (iconLift === 3) pTable = table_36848;
    if (iconLift === 4) pTable = table_36888;
    if (iconLift === 5) pTable = table_368a8;
    if (iconLift === 6) pTable = table_36848;
    if (iconLift === 7) pTable = table_368c0;
    if (iconLift === 8) pTable = table_368e0;
    if (iconLift === 9) pTable = table_368c0;
    if (iconLift === 21) pTable = table_36908;
    if (iconLift === 22) pTable = table_36980;
    if (iconLift === 23) pTable = table_36928;
    if (iconLift === 24) pTable = table_36950;
    if (iconLift === 27) pTable = table_36968;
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
            idx[40]++;
            if (idx[40] >= pTable[0]) idx[40] = 0;
            mo.icon = pTable[idx[40] + 1];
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
        if (idx[40] >= pTable[0]) idx[40] = 0;
        this.placeMoveObject(rank, TYPE_ASCENSEUR, adv, rec, stopStart, stopEnd, cel, 1, pTable[idx[40] + 1]);
        this.m_liftEnd = rank;
    };
    if (index === 0) lift(20, 20, 20, 20);
    if (index === 1) lift(10, 10, 10, 10);
    if (index === 2) lift(6, 6, 3, 3);
    if (index === 3) lift(5, 22, 2, 2);
    const box = (table) => {
        const pos = { x: cel.x * DIMOBJX, y: cel.y * DIMOBJY };
        rank = this.MoveObjectSearch(pos, -1);
        if (rank !== -1) {
            icon = this.m_moveObject[rank].icon;
            for (let i = 0; i < table[0]; i++) {
                if (icon === table[i + 1]) idx[41] = i;
            }
            idx[41]++;
            if (idx[41] >= table[0]) idx[41] = 0;
        }
        icon = table[idx[41] + 1];
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        this.placeMoveObject(rank, TYPE_CAISSE, 1, 1, 0, 0, cel, 1, icon);
    };
    if (index === 4) box(table_369c0);
    if (index === 5) box(table_369c8);
    const enemy = (type, adv, rec, stopStart, stopEnd, channel, icon0) => {
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        this.placeMoveObject(rank, type, adv, rec, stopStart, stopEnd, cel, channel, icon0);
        this.m_liftEnd = rank;
    };
    if (index === 6) enemy(TYPE_BULLDOZER, 30, 30, 20, 20, 10, 0x39);
    if (index === 7) enemy(TYPE_POISSON, 15, 15, 47, 47, 10, 0x4f);
    if (index === 8) enemy(TYPE_OISEAU, 8, 8, 8, 8, 10, 0x5a);
    if (index === 9) enemy(TYPE_BOMBEMOVE, 10, 10, 0, 0, 10, 0x45);
    if (index === 10) enemy(TYPE_BLUPIHELICO, 8, 8, 25, 25, 12, 0x40);
    if (index === 11) enemy(TYPE_BLUPITANK, 10, 10, 23, 23, 12, 0xf0);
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
    if (index === 0 && !this.newItem(cel, TYPE_TRESOR, 2, 4, 10, 0x0)) return;
    if (index === 1 && !this.newItem(cel, TYPE_EGG, 2, 8, 10, 0x15)) return;
    if (index === 2 && !this.newItem(cel, TYPE_POWER, 2, 8, 10, 0x88)) return;
    if (index === 3 && !this.newItem(cel, TYPE_SHIELD, 2, 8, 10, 0x90)) return;
    if (index === 4 && !this.newItem(cel, TYPE_DRINK, 2, 6, 10, 0xb2)) return;
    if (index === 5 && !this.newItem(cel, TYPE_BULLET, 2, 6, 10, 0xb1)) return;
    if (index === 6 && !this.newItem(cel, TYPE_CHARGE, 0, 0, 1, 0xee)) return;
    if (index >= 7 && index <= 10) {
        if (!bMix) return;
        let rank = index - 7;
        if (fwKeys & MK_CONTROL) rank = 0;
        const pos = { x: cel.x * DIMOBJX + 2, y: cel.y * DIMOBJY + 6 };
        if (pos.x === this.m_blupiStartPos[rank].x && pos.y === this.m_blupiStartPos[rank].y) {
            if (this.m_blupiStartDir[rank] === DIR_LEFT) this.m_blupiStartDir[rank] = DIR_RIGHT;
            else this.m_blupiStartDir[rank] = DIR_LEFT;
        } else {
            this.m_blupiStartPos[rank] = pos;
        }
        if (fwKeys & MK_CONTROL) {
            for (let i = 1; i < 4; i++) {
                this.m_blupiStartPos[i] = pt(this.m_blupiStartPos[0]);
                this.m_blupiStartDir[i] = this.m_blupiStartDir[0];
            }
        }
    }
    if (index === 11) {
        this.MoveObjectDelete(cel);
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            if (this.m_moveObject[i].type === TYPE_GOAL || this.m_moveObject[i].type === TYPE_CLE) this.m_moveObject[i].type = 0;
        }
        const rank = this.MoveObjectFree();
        if (rank === -1) return;
        this.placeItem(rank, TYPE_GOAL, cel.x * DIMOBJX + 2, cel.y * DIMOBJY + 4, 10, 0x1d);
    }
    this.AdaptBorder(cel);
};

P.PlaceDecor6 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const d = this.m_decor;
    if (index === 0 && !this.newItem(cel, TYPE_BOMBEDOWN, 2, 4, 10, 0xc)) return;
    if (index === 1 && !this.newItem(cel, TYPE_BOMBEUP, 2, 0, 10, 0x30)) return;
    if (index === 2) this.placeFromTable(d, cel, table_design_lava, 80, fwKeys, bMix, 0);
    if (index === 3) this.placeFromTable(d, cel, table_design_marine, 81, fwKeys, bMix, 0);
    if (index === 4) this.placeFromTable(d, cel, table_design_fan, 82, fwKeys, bMix, 0);
    if (index === 5) this.placeFromTable(d, cel, table_design_wind, 83, fwKeys, bMix, 0);
    if (index === 6) d[cel.x * MAXCELY + cel.y] = 0x8a;
    if (index === 7) d[cel.x * MAXCELY + cel.y] = 0xd3;
    if (index === 8) {
        let rank = this.MoveObjectSearch({ x: cel.x * DIMOBJX + 2, y: cel.y * DIMOBJY + 6 }, -1);
        let type;
        if (rank !== -1 && bMix) {
            type = this.m_moveObject[rank].type + 1;
            if (type > TYPE_BOMBEPERSO4) type = TYPE_BOMBEPERSO1;
            this.m_lastDecorIndexes[88] = type - TYPE_BOMBEPERSO1;
        }
        type = this.m_lastDecorIndexes[88] + TYPE_BOMBEPERSO1;
        this.MoveObjectDelete(cel);
        rank = this.MoveObjectFree();
        if (rank === -1) return;
        let channel = 2;
        if (type === TYPE_BOMBEPERSO2) channel = CHBLUPI1;
        if (type === TYPE_BOMBEPERSO3) channel = CHBLUPI2;
        if (type === TYPE_BOMBEPERSO4) channel = CHBLUPI3;
        this.placeItem(rank, type, cel.x * DIMOBJX + 2, cel.y * DIMOBJY + 6, channel, 0x101);
    }
    if (index === 9 && !this.newItem(cel, TYPE_HELICO, 2, 4, 10, 0x44)) return;
    if (index === 10 && !this.newItem(cel, TYPE_SKATE, 2, 5, 10, 0x81)) return;
    if (index === 11 && !this.newItem(cel, TYPE_JEEP, 2, 4, 10, 0x59)) return;
    if (index === 12 && !this.newItem(cel, TYPE_TANK, 2, 6, 10, 0xa7)) return;
    this.AdaptBorder(cel);
};

P.PlaceDecor7 = function (cel, index, fwKeys, bMix) {
    this.m_liftEnd = -1;
    if (!this.IsValidCel(cel)) return;
    const d = this.m_decor;
    if (index === 0) this.placeFromTable(d, cel, table_design_key, 100, fwKeys, bMix, 0);
    if (index === 1) this.placeFromTable(d, cel, table_design_door, 101, fwKeys, bMix, 0);
    if (index === 2) {
        this.MoveObjectDelete(cel);
        for (let i = 0; i < MAXMOVEOBJECT; i++) {
            if (this.m_moveObject[i].type === TYPE_GOAL || this.m_moveObject[i].type === TYPE_CLE) this.m_moveObject[i].type = 0;
        }
        const rank = this.MoveObjectFree();
        if (rank === -1) return;
        this.placeItem(rank, TYPE_CLE, cel.x * DIMOBJX + 2, cel.y * DIMOBJY + 4, 10, 0x7d);
    }
    this.AdaptBorder(cel);
};

// The tools 8 to 10 of Planet Blupi's editor are empty in Speedy Blupi.
P.PlaceDecor8 = function (cel, index, fwKeys, bMix) { this.m_liftEnd = -1; };
P.PlaceDecor9 = function (cel, index, fwKeys, bMix) { this.m_liftEnd = -1; };
P.PlaceDecor10 = function (cel, index, fwKeys, bMix) { this.m_liftEnd = -1; };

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
P.GetDoors = function (out) { for (let i = 0; i < 100; i++) out[i] = this.m_doors[i]; };
P.SetDoors = function (input) { for (let i = 0; i < 100; i++) this.m_doors[i] = input[i]; };

P.SetAllMissions = function (bAllMissions) {
    this.m_bCheatDoors = bAllMissions;
    this.AdaptDoors(this.m_bPrivate, this.m_mission);
};

P.CheatAction = function (cheat) {
    const vehicle = (helico, jeep, tank, skate) => {
        this.m_blupiAir = 0;
        this.m_blupiHelico = helico;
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
            if (mo.type === TYPE_BOMBEDOWN || mo.type === TYPE_BOMBEUP || mo.type === TYPE_BULLDOZER || mo.type === TYPE_BOMBEMOVE ||
                mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU || mo.type === TYPE_BLUPIHELICO || mo.type === TYPE_BLUPITANK) {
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
        vehicle(0, 0, 0, 1);
        this.StopVehicleSound();
    }
    if (cheat === 7) {
        vehicle(1, 0, 0, 0);
        this.StopVehicleSound();
        this.PlaySound(SOUND_HELICOSTART, this.m_blupiPos, 0);
        this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
    }
    if (cheat === 8) {
        vehicle(0, 1, 0, 0);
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
                    vehicle(0, 0, 0, 0);
                    this.m_blupiShield = 0;
                    this.m_blupiPower = 0;
                    this.m_blupiCloud = 0;
                    this.m_blupiHide = 0;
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
    const potion = (action, sound, jumpAie) => {
        this.m_blupiAction = action;
        this.m_blupiPhase = 0;
        this.m_blupiHelico = 0;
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
    if (cheat === 13) potion(ACTION_SUCETTE, 50, false);
    if (cheat === 14) {
        this.m_blupiPerso = 10;
        this.PlaySound(60, this.m_blupiPos, 0);
    }
    if (cheat === 15) this.m_blupiBullet = 10;
    if (cheat === 16) {
        vehicle(0, 0, 1, 0);
        this.m_blupiCloud = 0;
        this.m_blupiHide = 0;
        this.StopVehicleSound();
        this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
    }
    if (cheat === 17) potion(ACTION_CHARGE, 58, true);
    if (cheat === 18) potion(ACTION_DRINK, 57, true);
    if (!this.m_blupiShield && !this.m_blupiHide && !this.m_blupiCloud && !this.m_blupiPower) this.m_jauges[1].SetHide(1);
    if (!this.m_blupiHelico) {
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

/** Blupi's animation and mirror tables (src/decblock.cpp; the June 1998 demo has its own). */
P.tableBlupi = function () { return table_blupi; };
P.tableMirror = function () { return table_mirror; };

P.BlupiSearchIcon = function () {
    let i = 0;
    let phase;
    let action = this.m_blupiAction;
    let icon = 2;
    if (this.m_blupiVent && !this.m_blupiHelico) {
        if (action === ACTION_STOP) action = ACTION_VERTIGO;
        if (action === ACTION_MARCH) action = ACTION_PUSH;
    }
    if (this.m_blupiHelico) {
        if (action === ACTION_STOP) action = ACTION_STOPHELICO;
        if (action === ACTION_MARCH) action = ACTION_MARCHHELICO;
        if (action === ACTION_TURN) action = ACTION_TURNHELICO;
        if (action === ACTION_ADVANCE) action = ACTION_STOPHELICO;
        if (action === ACTION_RECEDE) action = ACTION_STOPHELICO;
    }
    if (this.m_blupiJeep) {
        if (action === 1) action = 25;
        if (action === 2) action = 26;
        if (action === 10) action = 26;
        if (action === 3) action = 27;
    }
    if (this.m_blupiTank) {
        if (action === 1) action = 50;
        if (action === 2) action = 51;
        if (action === 10) action = 51;
        if (action === 3) action = 52;
    }
    if (this.m_blupiSkate) {
        if (action === 1) action = 37;
        if (action === 2) action = 38;
        if (action === 10) action = 38;
        if (action === 3) action = 39;
        if (action === 4) action = 40;
        if (action === 5) action = 41;
    }
    if (this.m_blupiNage) {
        if (action === 1) action = 18;
        if (action === 2) action = 19;
        if (action === 3) action = 20;
        if (this.m_blupiVitesse.x === 0) {
            if (action === 18) action = 21;
            if (action === 19) action = 22;
        }
    }
    if (this.m_blupiSurf) {
        if (action === 1) action = 21;
        if (action === 2) action = 22;
        if (action === 3) action = 23;
    }
    if (this.m_blupiSuspend) {
        if (action === 1) action = 31;
        if (action === 2) action = 32;
        if (action === 3) action = 33;
        if (action === 4) action = 34;
    }
    if (action === ACTION_STOP) {
        phase = this.m_blupiPhase % 330;
        if ([125, 129, 135, 139, 215, 219, 225, 229, 235, 239, 245, 249, 255, 259, 265, 269].includes(phase)) {
            this.PlaySound(SOUND_PATIENT, this.m_blupiPos, 0);
        }
    }
    if (action === ACTION_STOPSUSPEND) {
        phase = this.m_blupiPhase % 328;
        if (phase === 0x76 || phase === 0xe6 || phase === 0x116) this.PlaySound(SOUND_SINGE, this.m_blupiPos, 0);
    }
    if ((action === ACTION_STOPSURF || action === ACTION_MARCHSURF) && this.m_blupiPhase % 12 === 0 && this.m_blupiSurf) {
        this.MoveObjectTiplouf(this.m_blupiPos);
    }
    const tb = this.tableBlupi();
    for (; tb[i] !== 0; i += tb[i + 1] + 3) {
        if (action === tb[i]) {
            if (tb[i + 2] === 0 || this.m_blupiPhase <= tb[i + 2]) icon = this.m_blupiPhase % tb[i + 1];
            else icon = tb[i + 2];
            icon = tb[i + 3 + icon];
            break;
        }
    }
    if (action === ACTION_CLEAR1 || action === ACTION_GLU || (action === 57 && icon < 0x10a)) this.m_blupiChannel = CHELEMENT;
    else this.m_blupiChannel = 2;
    if (this.m_blupiDir === DIR_LEFT && this.m_blupiChannel === 2) {
        if (action === ACTION_STOPSUSPEND) {
            if (icon === 0x90) icon = 0x9e;
            if (icon === 0x8f) icon = 0x91;
            if (icon === 0x97) icon = 0x92;
        }
        if (icon >= 0 && icon < 0x120) icon = this.tableMirror()[icon];
    }
    if (this.m_blupiDir === DIR_LEFT && this.m_blupiChannel === CHELEMENT && icon >= 0xa8 && icon <= 0xab) icon += 4;
    this.m_blupiIcon = icon;
    this.m_blupiPhase++;
};
