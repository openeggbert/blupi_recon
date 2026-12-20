// CDecor, src/decblupi.cpp: Blupi's movement and state (BlupiStep), its helpers (GetPosDecor,
// BlupiAddFifo, DecorDetect, TestPath), pollution/splash effects and the decor queries (IsLave,
// IsRessort, water, IsPassIcon, IsBlocIcon, SearchDistRight, IsVentillo, BlupiSearchIcon...).

import { setPt, pt, sprintf } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { LoadString, Random } from './misc.js';
import { CDecor } from './decor.js';
// @imports-begin
import {
    ACTION_ADVANCE, ACTION_AIR, ACTION_BALLOON, ACTION_BYE, ACTION_CHARGE, ACTION_CLEAR1,
    ACTION_CLEAR2, ACTION_CLEAR3, ACTION_CLEAR4, ACTION_CLEAR5, ACTION_CLEAR6, ACTION_CLEAR7,
    ACTION_CLEAR8, ACTION_DOWN, ACTION_DRINK, ACTION_DROWN, ACTION_GLU, ACTION_HELICOGLU,
    ACTION_HIDE, ACTION_JUMP, ACTION_JUMPAIE, ACTION_MARCH, ACTION_MARCHECRASE, ACTION_MARCHHELICO,
    ACTION_MARCHOVER, ACTION_MARCHSURF, ACTION_MOCKERY, ACTION_MOCKERYi, ACTION_MOCKERYp,
    ACTION_OUF1a, ACTION_OUF1b, ACTION_OUF2, ACTION_OUF3, ACTION_OUF4, ACTION_OUF5, ACTION_POP,
    ACTION_PUSH, ACTION_RECEDE, ACTION_STOP, ACTION_STOPECRASE, ACTION_STOPHELICO, ACTION_STOPJUMP,
    ACTION_STOPJUMPh, ACTION_STOPMARCH, ACTION_STOPOVER, ACTION_STOPPOP, ACTION_STOPSURF,
    ACTION_STOPSUSPEND, ACTION_SUCETTE, ACTION_SWITCH, ACTION_TAKESKATE, ACTION_TELEPORTE,
    ACTION_TURN, ACTION_TURNAIR, ACTION_TURNHELICO, ACTION_TURNOVER, ACTION_TURNSKATE, ACTION_UP,
    ACTION_VERTIGO, ACTION_WIN, BLUPIFLOOR, BLUPIOFFY, BLUPISURF, BLUPISUSPEND, CHBUTTON,
    CHELEMENT, CLE_BLUE, CLE_GREEN, CLE_RED, DIMBLUPIX, DIMBLUPIY, DIMOBJX, DIMOBJY, DIR_LEFT,
    DIR_RIGHT, JAUGE_AIR, JAUGE_POWER, KEY_DOWN, KEY_FIRE, KEY_JUMP, KEY_LEFT, KEY_RIGHT, KEY_UP,
    LXIMAGE, LYIMAGE, MAXCELX, MAXCELY, MAXMOVEOBJECT, MAXNETPLAYER, MAXQUART, OVERHEIGHT, PK_DIE,
    PK_LOST, SCROLL_MARGX, SCROLL_MARGY, SCROLL_SPEED, SOUND_ANGEL, SOUND_BLUP, SOUND_BOUM,
    SOUND_BYE, SOUND_CHARGE, SOUND_DOWN, SOUND_DRINK, SOUND_DROWN, SOUND_ECRASE, SOUND_ELECTRO,
    SOUND_ENDKO, SOUND_ENDOK, SOUND_ERROR, SOUND_FALL, SOUND_FIREKO, SOUND_FIREOK, SOUND_GLU,
    SOUND_HELICOHIGH, SOUND_HELICOLOW, SOUND_HELICOSTART, SOUND_HELICOSTOP, SOUND_INVERTSTART,
    SOUND_INVERTSTOP, SOUND_JEEPHIGH, SOUND_JEEPLOW, SOUND_JEEPSTOP, SOUND_JUMP0, SOUND_JUMP1,
    SOUND_JUMP2, SOUND_JUMPAIE, SOUND_JUMPEND, SOUND_JUMPTOC, SOUND_LOOKUP, SOUND_MOCKERY,
    SOUND_OUF1, SOUND_OUF2, SOUND_OUF3, SOUND_OUF4, SOUND_OVERSTOP, SOUND_PATIENT, SOUND_PERSOPOSE,
    SOUND_PLOUF, SOUND_POP, SOUND_PUSH, SOUND_RESSORT, SOUND_SINGE, SOUND_STARTHIDE,
    SOUND_STARTPOWER, SOUND_STARTSHIELD, SOUND_STOPCLOUD, SOUND_STOPHIDE, SOUND_STOPPOWER,
    SOUND_STOPSHIELD, SOUND_SUCETTE, SOUND_SURF, SOUND_SUSPENDJUMP, SOUND_SUSPENDTOC,
    SOUND_TIPLOUF, SOUND_TRESOR, SOUND_TURN, SOUND_UP, SOUND_VERTIGO, STEP_ADVANCE, STEP_RECEDE,
    STEP_STOPSTART, TRAJBYTEX, TYPE_BALLE, TYPE_BLUP, TYPE_BOMBEDOWN, TYPE_BOMBEFOLLOW1,
    TYPE_BOMBEFOLLOW2, TYPE_BOMBEMOVE, TYPE_BOMBEPERSO1, TYPE_BOMBEPERSO4, TYPE_BOMBEUP,
    TYPE_BRIDGE, TYPE_BULLDOZER, TYPE_BULLET, TYPE_CHARGE, TYPE_CLE, TYPE_CLE1, TYPE_CLE2,
    TYPE_CLE3, TYPE_CREATURE, TYPE_DRINK, TYPE_DYNAMITE, TYPE_DYNAMITEf, TYPE_EGG, TYPE_ELECTRO,
    TYPE_EXPLO1, TYPE_EXPLO2, TYPE_EXPLO3, TYPE_EXPLO4, TYPE_EXPLO5, TYPE_EXPLO6, TYPE_EXPLO7,
    TYPE_EXPLO8, TYPE_GLU, TYPE_GOAL, TYPE_GUEPE, TYPE_HELICO, TYPE_INVERT, TYPE_INVERTSPIN,
    TYPE_INVERTSTART, TYPE_INVERTSTOP, TYPE_JEEP, TYPE_MAGICTRACK, TYPE_OISEAU, TYPE_OVER,
    TYPE_PLOUF, TYPE_POISSON, TYPE_POLLUTION, TYPE_POWER, TYPE_SHIELD, TYPE_SHIELDTRACK,
    TYPE_SKATE, TYPE_TANK, TYPE_TENTACULE, TYPE_TIPLOUF, TYPE_TRESOR, TYPE_TRESORTRACK,
    WM_PHASE_PLAY, WM_PHASE_PLAYTEST,
} from './generated/constants.js';
import {
    table_blupi, table_decor_quart, table_mirror, table_vitesse_march, table_vitesse_nage,
    table_vitesse_surf,
} from './generated/tables.js';
// @imports-end

const P = CDecor.prototype;

// handle Blupi's movement and current state.
/** SB2 (games/sb2/src/decblupi.cpp): one tick of Blupi. */
P.BlupiStep = function () {
    let str;
    const bNear = { v: 0 };
    let icon;
    let tinyPoint = { x: 0, y: 0 };
    this.BlupiAdjust();
    const end = pt(this.m_blupiPos);
    let bAirStart = 0;
    let bLastBlupiAir = this.m_blupiAir;
    const lastBlupiAction = this.m_blupiAction;
    let bIsOpen = 0;
    let bIsOpen2 = 0;
    let num;
    end.x += this.m_blupiVector.x;
    end.y += this.m_blupiVector.y;
    let rect = { left: 0, top: 0, right: 0, bottom: 0 };
    const notClear = () => {
        const a = this.m_blupiAction;
        return a !== ACTION_CLEAR1 && a !== ACTION_CLEAR2 && a !== ACTION_CLEAR3 && a !== ACTION_CLEAR4 &&
            a !== ACTION_CLEAR5 && a !== ACTION_CLEAR6 && a !== ACTION_CLEAR7 && a !== ACTION_CLEAR8;
    };
    const vehicleBoom = () => {
        tinyPoint.x = end.x - 34;
        tinyPoint.y = end.y - 34;
        this.ObjectStart(tinyPoint, TYPE_EXPLO2, 0, 1);
        this.m_decorAction = 1;
        this.m_decorPhase = 0;
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
        this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
    };
    // Neither in a vehicle nor swimming, hanging, flying with a balloon or squashed (the many SB2 conditions).
    const onFoot = () => !this.m_blupiHelico && !this.m_blupiOver && !this.m_blupiBalloon && !this.m_blupiEcrase &&
        !this.m_blupiJeep && !this.m_blupiTank;

    if (this.m_blupiVector.x !== 0 || this.m_blupiVector.y !== 0) {
        rect = this.BlupiRect(this.m_blupiPos);
        rect.top = this.m_blupiPos.y + 11;
        rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 2;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    this.m_blupiVent = 0;
    if (this.m_blupiTransport === -1 && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
        const windCell = {
            x: ((end.x + ((DIMBLUPIX / 2) | 0)) / DIMOBJX) | 0,
            y: ((end.y + ((DIMBLUPIY / 2) | 0)) / DIMOBJY) | 0,
        };
        num = this.m_decor[windCell.x * MAXCELY + windCell.y];
        if (num === 110) end.x -= 9;
        if (num === 114) end.x += 9;
        if (num === 118) end.y -= 20;
        if (num === 122) end.y += 20;
        if (num >= 110 && num <= 125) {
            this.m_blupiVent = 1;
            rect.left = this.m_blupiPos.x + 12;
            rect.right = this.m_blupiPos.x + DIMBLUPIX - 12;
            rect.top = this.m_blupiPos.y + 11;
            rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 2;
            this.TestPath(rect, this.m_blupiPos, end);
        }
    }
    if (this.m_blupiTransport === -1) {
        rect = this.BlupiRect(end);
        rect.top = end.y + DIMBLUPIY - 2;
        rect.bottom = end.y + DIMBLUPIY - 1;
        bAirStart = this.DecorDetect(rect) ? 0 : 1;
    } else {
        bAirStart = 0;
    }
    rect = this.BlupiRect(end);
    rect.top = end.y + 10;
    rect.bottom = end.y + 20;
    icon = this.DecorDetect(rect);
    const detectIcon = this.m_detectIcon;
    if (!this.m_blupiAir && onFoot() && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && bAirStart && this.m_blupiFocus) {
        if (this.m_blupiFocus) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
        }
        this.m_blupiVitesse.y = 1;
        this.m_blupiAir = 1;
        bLastBlupiAir = 1;
    }
    if (!this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && !this.m_blupiAir && this.IsRessort(end)) {
        if ((this.m_blupiHelico || this.m_blupiOver) && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiHelico = 0;
            this.m_blupiOver = 0;
            vehicleBoom();
        }
        if (this.m_blupiJeep && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiJeep = 0;
            vehicleBoom();
        }
        if (this.m_blupiTank && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiTank = 0;
            vehicleBoom();
        }
        if (this.m_blupiSkate && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiSkate = 0;
            vehicleBoom();
        }
        if (this.m_blupiFocus && notClear()) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
        }
        if (this.m_keyPress & KEY_JUMP && this.m_keyPress & KEY_UP && this.m_blupiFocus) {
            this.m_blupiVitesse.y = this.m_blupiPower ? -29 : -25;
        } else if (this.m_keyPress & KEY_JUMP && this.m_keyPress & KEY_DOWN && this.m_blupiFocus) {
            this.m_blupiVitesse.y = this.m_blupiPower ? -19 : -16;
        } else if (this.m_keyPress & KEY_JUMP && this.m_blupiFocus) {
            this.m_blupiVitesse.y = this.m_blupiPower ? -25 : -19;
        } else {
            this.m_blupiVitesse.y = this.m_blupiPower ? -16 : -10;
        }
        this.m_blupiAir = 1;
        bLastBlupiAir = 1;
        this.PlaySound(SOUND_RESSORT, end, 0);
    }
    if (this.m_keyPress & KEY_JUMP && onFoot() && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        if (this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_TURN && !this.m_blupiAir) {
            this.m_blupiAction = ACTION_JUMP;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiAction === ACTION_JUMP && this.m_blupiPhase === 3) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
            if (this.m_blupiSkate) {
                this.PlaySound(SOUND_JUMP1, end, 0);
                this.m_blupiVitesse.y = this.m_blupiPower ? -17 : -13;
            } else if (this.m_keyPress & KEY_UP) {
                this.PlaySound(SOUND_JUMP2, end, 0);
                this.m_blupiVitesse.y = this.m_blupiPower ? -26 : -22;
            } else if (this.m_keyPress & KEY_DOWN) {
                this.PlaySound(SOUND_JUMP0, end, 0);
                this.m_blupiVitesse.y = this.m_blupiPower ? -16 : -12;
            } else {
                this.PlaySound(SOUND_JUMP1, end, 0);
                this.m_blupiVitesse.y = this.m_blupiPower ? -22 : -16;
            }
            this.m_blupiAir = 1;
            bLastBlupiAir = 1;
        }
    }
    if (this.m_blupiAir) {
        if (icon && this.m_blupiVitesse.y < 0) {
            if (this.m_blupiVitesse.y < -14 && notClear() && !this.m_blupiSkate) {
                this.m_blupiJumpAie = 1;
                this.PlaySound(SOUND_JUMPAIE, end, 0);
            } else {
                this.PlaySound(this.SoundEnviron(SOUND_JUMPTOC, detectIcon), end, 0);
            }
            this.m_blupiVitesse.y = 1;
        }
        end.y += this.m_blupiVitesse.y * 2;
        if (this.m_blupiVitesse.y < 20) this.m_blupiVitesse.y += 2;
        rect = this.BlupiRect(end);
        rect.top = end.y + DIMBLUPIY - 30;
        rect.bottom = end.y + DIMBLUPIY - 1;
        if (this.m_blupiVitesse.y >= 0 && this.DecorDetect(rect)) {
            end.y = ((end.y / 32) | 0) * 32 + BLUPIOFFY;
            if (!this.IsRessort(end)) this.PlaySound(this.SoundEnviron(SOUND_JUMPEND, this.m_detectIcon), end, 0);
            if (this.m_blupiFocus) {
                this.m_blupiAction = ACTION_STOPJUMP;
                this.m_blupiPhase = 0;
            }
            this.m_blupiAir = 0;
            if (this.m_blupiJumpAie) {
                this.m_blupiJumpAie = 0;
                this.m_blupiAction = ACTION_JUMPAIE;
                this.m_blupiPhase = 0;
            }
        }
        rect.left = end.x + 20;
        rect.right = end.x + DIMBLUPIX - 20;
        rect.top = end.y + DIMBLUPIY - 35;
        rect.bottom = end.y + DIMBLUPIY - 1;
        num = this.AscenseurDetect(rect, this.m_blupiPos, end);
        if (this.m_blupiVitesse.y >= 0 && num !== -1) {
            this.m_blupiTransport = num;
            bAirStart = 0;
            this.PlaySound(SOUND_JUMPEND, end, 0);
            end.y = this.m_moveObject[num].posCurrent.y - DIMOBJY + BLUPIOFFY;
            if (this.m_blupiFocus) {
                this.m_blupiAction = ACTION_STOPJUMP;
                this.m_blupiPhase = 0;
            }
            this.m_blupiAir = 0;
            if (this.m_blupiJumpAie) {
                this.m_blupiJumpAie = 0;
                this.m_blupiAction = ACTION_JUMPAIE;
                this.m_blupiPhase = 0;
            }
        }
    }
    const stopAt = (action, phase) => {
        if (this.m_blupiAction === action && this.m_blupiPhase === phase) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 1;
            return true;
        }
        return false;
    };
    stopAt(ACTION_JUMPAIE, 30);
    if (stopAt(ACTION_CHARGE, 64)) {
        this.m_blupiCloud = 1;
        this.m_blupiTimeShield = 100;
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(ACTION_DRINK, end, 0);
    }
    if (this.m_blupiAction === ACTION_HELICOGLU) {
        if (this.m_blupiPhase === 8) {
            tinyPoint.x = this.m_blupiPos.x;
            tinyPoint.y = this.m_blupiPos.y + 40;
            if (this.m_blupiVitesse.y > 0) tinyPoint.y += this.m_blupiVitesse.y * 4;
            this.m_blupiVitesse.y -= 10;
            if (this.ObjectStart(tinyPoint, TYPE_BALLE, 55, 1)) {
                this.PlaySound(SOUND_FIREOK, this.m_blupiPos, 0);
                this.m_blupiTimeFire = 10;
                this.m_blupiBullet--;
            }
        }
        stopAt(ACTION_HELICOGLU, 14);
    }
    if ((this.m_blupiAction === ACTION_OUF1a || this.m_blupiAction === ACTION_OUF1b) && this.m_blupiPhase === 29) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
        this.m_blupiFocus = 1;
    }
    stopAt(ACTION_OUF2, 32);
    stopAt(ACTION_OUF3, 34);
    if (stopAt(ACTION_OUF4, 40)) {
        num = this.MoveObjectDetect(end, bNear);
        if (num !== -1 && !bNear.v && end.y - BLUPIFLOOR === this.m_moveObject[num].posCurrent.y) {
            if (this.m_blupiDir === DIR_RIGHT && end.x < this.m_moveObject[num].posCurrent.x) {
                tinyPoint = { x: end.x - 16, y: end.y };
                if (this.MoveObjectDetect(tinyPoint, bNear) === -1) {
                    this.m_blupiAction = ACTION_RECEDE;
                    this.m_blupiPhase = 0;
                }
            }
            if (this.m_blupiDir === DIR_LEFT && end.x > this.m_moveObject[num].posCurrent.x) {
                tinyPoint = { x: end.x + 16, y: end.y };
                if (this.MoveObjectDetect(tinyPoint, bNear) === -1) {
                    this.m_blupiAction = ACTION_RECEDE;
                    this.m_blupiPhase = 0;
                }
            }
        }
    }
    if (this.m_blupiAction === ACTION_OUF5) {
        if (this.m_blupiPhase === 4) this.PlaySound(SOUND_OUF2, this.m_blupiPos, 0);
        stopAt(ACTION_OUF5, 44);
    }
    if (this.m_blupiAction === ACTION_MOCKERY) {
        if (this.m_blupiPhase === 1) {
            this.PlaySound(SOUND_MOCKERY, this.m_blupiPos, 0);
            this.m_blupiTimeMockery = 200;
        }
        stopAt(ACTION_MOCKERY, 92);
    }
    if (this.m_blupiAction === ACTION_MOCKERYi) {
        if (this.m_blupiPhase === 6) {
            this.PlaySound(SOUND_MOCKERY, this.m_blupiPos, 0);
            this.m_blupiTimeMockery = 200;
        }
        stopAt(ACTION_MOCKERYi, 104);
    }
    if (this.m_blupiAction === ACTION_MOCKERYp) {
        if (this.m_blupiPhase === 4) this.PlaySound(SOUND_OUF2, this.m_blupiPos, 0);
        stopAt(ACTION_MOCKERYp, 60);
    }
    if (this.m_blupiAction === ACTION_STOPMARCH && this.m_blupiPhase === 3) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if (this.m_blupiAction === ACTION_STOPJUMP && this.m_blupiPhase === 5) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if (this.m_blupiAction === ACTION_STOPJUMPh && this.m_blupiPhase === 2) {
        this.m_blupiAction = ACTION_AIR;
        this.m_blupiPhase = 0;
        this.m_blupiVitesse.y = -12;
        this.m_blupiAir = 1;
        bLastBlupiAir = 1;
    }
    if (stopAt(ACTION_SUCETTE, 36)) {
        this.m_blupiPower = 1;
        this.m_blupiTimeShield = 100;
        this.m_blupiPosMagic = pt(this.m_blupiPos);
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(SOUND_STARTPOWER, end, 0);
    }
    if (stopAt(ACTION_DRINK, 36)) {
        this.m_blupiHide = 1;
        this.m_blupiTimeShield = 100;
        this.m_blupiPosMagic = pt(this.m_blupiPos);
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(SOUND_STARTHIDE, end, 0);
    }
    if (this.m_keyPress & KEY_UP && !(this.m_lastKeyPress & KEY_UP) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        !this.m_blupiAir && onFoot() && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_UP;
        this.m_blupiPhase = 0;
    }
    if (!(this.m_keyPress & KEY_UP) && this.m_lastKeyPress & KEY_UP &&
        !this.m_blupiAir && onFoot() && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if (this.m_keyPress & KEY_DOWN && !(this.m_lastKeyPress & KEY_DOWN) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_DOWN &&
        this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        !this.m_blupiAir && onFoot() && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_DOWN;
        this.m_blupiPhase = 0;
    }
    if (this.m_keyPress & KEY_DOWN && !(this.m_keyPress & (KEY_JUMP | KEY_LEFT | KEY_RIGHT)) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_DOWN &&
        this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        !this.m_blupiAir && onFoot() && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_DOWN;
        this.m_blupiPhase = 0;
    }
    if (!(this.m_keyPress & KEY_DOWN) && this.m_lastKeyPress & KEY_DOWN &&
        !this.m_blupiAir && onFoot() && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if (this.m_blupiAction === ACTION_UP && this.m_blupiPhase === 4) {
        this.m_scrollAdd.y = -150;
        this.PlaySound(SOUND_LOOKUP, end, 0);
    }
    if (this.m_blupiAction === ACTION_DOWN && this.m_blupiPhase === 4) {
        this.m_scrollAdd.y = 150;
        this.PlaySound(SOUND_DOWN, end, 0);
    }
    if (onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        if (this.m_keyPress & KEY_DOWN && !(this.m_keyPress & (KEY_JUMP | KEY_LEFT | KEY_RIGHT)) &&
            this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiDir === DIR_LEFT && (num = this.CaisseInFront()) !== -1) {
            end.x = this.m_moveObject[num].posCurrent.x + 64 - 5;
            this.m_blupiAction = ACTION_STOPPOP;
            this.m_blupiPhase = 0;
            this.m_scrollAdd.y = 0;
            this.PlaySound(SOUND_POP, end, 0);
        }
        if (this.m_keyPress & KEY_DOWN && this.m_keyPress & KEY_RIGHT && !(this.m_keyPress & (KEY_JUMP | KEY_LEFT)) &&
            this.m_blupiAction !== ACTION_POP && this.m_blupiDir === DIR_LEFT && (num = this.CaisseInFront()) !== -1) {
            this.m_blupiAction = ACTION_POP;
            this.m_blupiPhase = 0;
            this.m_scrollAdd.y = 0;
            this.PlaySound(SOUND_POP, end, 0);
        }
        if (this.m_keyPress & KEY_DOWN && !(this.m_keyPress & (KEY_JUMP | KEY_LEFT | KEY_RIGHT)) &&
            this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiDir === DIR_RIGHT && (num = this.CaisseInFront()) !== -1) {
            end.x = this.m_moveObject[num].posCurrent.x - DIMBLUPIX + 5;
            this.m_blupiAction = ACTION_STOPPOP;
            this.m_blupiPhase = 0;
            this.m_scrollAdd.y = 0;
            this.PlaySound(SOUND_POP, end, 0);
        }
        if (this.m_keyPress & KEY_DOWN && this.m_keyPress & KEY_LEFT && !(this.m_keyPress & (KEY_JUMP | KEY_RIGHT)) &&
            this.m_blupiAction !== ACTION_POP && this.m_blupiDir === DIR_RIGHT && (num = this.CaisseInFront()) !== -1) {
            this.m_blupiAction = ACTION_POP;
            this.m_blupiPhase = 0;
            this.m_scrollAdd.y = 0;
            this.PlaySound(SOUND_POP, end, 0);
        }
        if (this.m_blupiAction === ACTION_POP && this.m_blupiActionOuf !== ACTION_OUF3) {
            this.m_blupiActionOuf = ACTION_OUF3;
            this.m_blupiTimeOuf = 0;
        }
    }
    if (this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiAction !== ACTION_POP && this.m_blupiFocus) {
        if (this.m_keyPress & KEY_LEFT && !(this.m_lastKeyPress & KEY_LEFT) && !this.m_blupiAir && this.m_keyPress & (KEY_UP | KEY_DOWN)) {
            this.m_blupiAction = 1;
            this.m_blupiPhase = 0;
        }
        if (!(this.m_keyPress & KEY_LEFT) && this.m_lastKeyPress & KEY_LEFT && this.m_keyPress & (KEY_UP | KEY_DOWN)) {
            this.m_blupiAction = 1;
            this.m_blupiPhase = 0;
        }
        if (this.m_keyPress & KEY_RIGHT && !(this.m_lastKeyPress & KEY_RIGHT) && !this.m_blupiAir && this.m_keyPress & (KEY_UP | KEY_DOWN)) {
            this.m_blupiAction = 1;
            this.m_blupiPhase = 0;
        }
        if (!(this.m_keyPress & KEY_RIGHT) && this.m_lastKeyPress & KEY_RIGHT && this.m_keyPress & (KEY_UP | KEY_DOWN)) {
            this.m_blupiAction = 1;
            this.m_blupiPhase = 0;
        }
    }
    let num3, num4;
    // The walk keys (KEY_LEFT with dir DIR_LEFT, sign -1; KEY_RIGHT with DIR_RIGHT, sign +1).
    const walk = (key, other, dir, back, sign) => {
        if (!(this.m_keyPress & key && !(this.m_keyPress & other) && this.m_blupiFocus)) return;
        if (this.m_blupiDir === back && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_TURNAIR &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            ((!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate) || Math.abs(this.m_blupiVitesse.x) <= 8)) {
            if (this.m_blupiAir) {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURNAIR;
                this.m_blupiPhase = 0;
                this.m_blupiDir = dir;
            } else {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURN;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiDir === dir && this.m_blupiAction !== ACTION_MARCH && this.m_blupiAction !== ACTION_PUSH &&
            this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN &&
            this.m_blupiAction !== ACTION_POP && !this.m_blupiAir) {
            this.m_blupiAction = ACTION_MARCH;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiDir === dir && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend) {
            if (this.m_blupiAction === ACTION_PUSH) {
                end.x += sign * this.CaisseGetMove(5);
            } else {
                num3 = this.m_blupiPhase;
                if (num3 > 3 || this.m_blupiAir) num3 = 3;
                num4 = table_vitesse_march[num3];
                if (this.m_blupiPower) {
                    num4 *= 3;
                    num4 = (num4 / 2) | 0;
                }
                end.x += sign * num4;
            }
        }
        if (this.m_blupiDir === back && this.m_blupiAction === ACTION_POP) end.x += sign * this.CaisseGetMove(3);
    };
    walk(KEY_LEFT, KEY_RIGHT, DIR_LEFT, DIR_RIGHT, -1);
    walk(KEY_RIGHT, KEY_LEFT, DIR_RIGHT, DIR_LEFT, 1);
    const flipDir = () => { this.m_blupiDir = this.m_blupiDir === DIR_LEFT ? DIR_RIGHT : DIR_LEFT; };
    if (this.m_blupiHelico) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.m_blupiAction = ACTION_MARCH;
            flipDir();
        }
    } else if (this.m_blupiOver) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 7) {
            this.m_blupiAction = ACTION_MARCH;
            flipDir();
        }
    } else if (this.m_blupiJeep) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 7) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            flipDir();
        }
    } else if (this.m_blupiTank) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 12) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            flipDir();
        }
    } else if (this.m_blupiSkate) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 7) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            flipDir();
        }
    } else if (this.m_blupiNage || this.m_blupiSurf) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.m_blupiAction = ACTION_MARCH;
            flipDir();
        }
    } else if (this.m_blupiSuspend) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            flipDir();
        }
    } else {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 6) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            flipDir();
        }
        if (this.m_blupiAction === ACTION_TURNAIR && this.m_blupiPhase === 6) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
        }
    }
    if (!this.m_blupiSuspend && this.m_blupiAction === ACTION_JUMP && this.m_blupiPhase === 3) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if ((!(this.m_keyPress & ~KEY_FIRE) || ((this.m_keyPress & KEY_LEFT) && (this.m_keyPress & KEY_RIGHT))) &&
        onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && this.m_blupiFocus) {
        if (this.m_blupiAction === ACTION_PUSH || this.m_blupiAction === ACTION_UP) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiAction === ACTION_MARCH) {
            if (this.m_blupiSuspend || this.m_blupiPhase < 10) {
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
            } else {
                this.m_blupiAction = ACTION_STOPMARCH;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiAction === ACTION_DOWN) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.PlaySound(SOUND_UP, end, 0);
        }
        this.m_scrollAdd.y = 0;
        if (lastBlupiAction === ACTION_PUSH) this.StopSound(SOUND_PUSH);
        if (lastBlupiAction === ACTION_POP || lastBlupiAction === ACTION_STOPPOP) this.StopSound(SOUND_POP);
    }
    if (!this.m_blupiBalloon && !this.m_blupiEcrase && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate &&
        !this.m_blupiNage && !this.m_blupiSurf && this.m_blupiFocus) {
        if (this.m_blupiAction === ACTION_RECEDE && this.m_blupiDir === DIR_LEFT) end.x += 4;
        if (this.m_blupiAction === ACTION_RECEDE && this.m_blupiDir === DIR_RIGHT) end.x -= 4;
        if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiDir === DIR_LEFT) end.x -= 4;
        if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiDir === DIR_RIGHT) end.x += 4;
    }
    if (!(this.m_keyPress & ~KEY_FIRE)) {
        if ((this.m_blupiJeep || this.m_blupiTank || this.m_blupiSkate) && this.m_blupiFocus) {
            if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiDir === DIR_LEFT) end.x -= 5;
            if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiDir === DIR_RIGHT) end.x += 5;
        }
    }
    if (!(this.m_keyPress & ~KEY_FIRE) && this.m_blupiNage && this.m_blupiFocus && this.m_blupiAction === ACTION_MARCH) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    if (!(this.m_keyPress & ~KEY_FIRE) && this.m_blupiSurf && this.m_blupiFocus && this.m_blupiAction === ACTION_MARCH) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
    }
    // Horizontal speed of a flying vehicle (helicopter, hovercraft, balloon...).
    const steer = (limit) => {
        if ((this.m_keyPress & KEY_LEFT) && !(this.m_keyPress & KEY_RIGHT)) {
            if (this.m_blupiVitesse.x > -limit) this.m_blupiVitesse.x -= 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, -1)) this.m_blupiVitesse.x = 0;
        } else if ((this.m_keyPress & KEY_RIGHT) && !(this.m_keyPress & KEY_LEFT)) {
            if (this.m_blupiVitesse.x < limit) this.m_blupiVitesse.x += 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, 1)) this.m_blupiVitesse.x = 0;
        } else {
            if (this.m_blupiVitesse.x > 0) {
                this.m_blupiVitesse.x -= 2;
                if (this.m_blupiVitesse.x < 0) this.m_blupiVitesse.x = 0;
            }
            if (this.m_blupiVitesse.x < 0) {
                this.m_blupiVitesse.x += 2;
                if (this.m_blupiVitesse.x > 0) this.m_blupiVitesse.x = 0;
            }
        }
        end.x += this.m_blupiVitesse.x;
    };
    if (this.m_blupiHelico && (this.m_blupiFocus || this.m_blupiAction === ACTION_HELICOGLU)) {
        if (this.m_keyPress & KEY_FIRE && this.m_blupiTimeFire === 0 && this.m_blupiAction !== ACTION_TURN &&
            this.m_blupiAction !== ACTION_HELICOGLU && bAirStart) {
            if (this.m_blupiBullet === 0) {
                this.PlaySound(SOUND_FIREKO, this.m_blupiPos, 0);
            } else {
                this.m_blupiAction = ACTION_HELICOGLU;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
            }
        }
        if (bAirStart && this.m_bHelicoStop) {
            this.StopSound(SOUND_HELICOLOW);
            this.PlaySound(SOUND_HELICOHIGH, this.m_blupiPos, 1);
        }
        if (!bAirStart && this.m_bHelicoMarch) {
            this.StopSound(SOUND_HELICOHIGH);
            this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
        }
        if (this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_HELICOGLU) {
            if (bAirStart) {
                this.m_blupiAction = ACTION_MARCH;
            } else {
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiVitesse.y = 0;
            }
        }
        if (!(this.m_keyPress & (KEY_UP | KEY_JUMP))) {
            if (this.m_keyPress & KEY_DOWN) {
                if (this.m_blupiVitesse.y < 12) this.m_blupiVitesse.y += 1;
            } else {
                if (this.m_blupiVitesse.y > 1) this.m_blupiVitesse.y -= 1;
                if (this.m_blupiVitesse.y < 1) this.m_blupiVitesse.y += 1;
            }
        } else if (this.m_blupiVitesse.y > -10) {
            this.m_blupiVitesse.y -= 1;
        }
        end.y += this.m_blupiVitesse.y;
        steer(16);
        this.MoveObjectPollution();
        if (this.m_keyPress & KEY_DOWN && !bAirStart && this.m_blupiTransport === -1) {
            rect.left = this.m_blupiPos.x + 20;
            rect.right = this.m_blupiPos.x + 22;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen = this.DecorDetect(rect) ? 0 : 1;
            rect.left = this.m_blupiPos.x + 60 - 22;
            rect.right = this.m_blupiPos.x + 60 - 20;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen2 = this.DecorDetect(rect) ? 0 : 1;
            if (!bIsOpen && !bIsOpen2) {
                tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - BLUPIFLOOR };
                this.ObjectStart(tinyPoint, TYPE_HELICO, 0, 1);
                this.m_blupiHelico = 0;
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiPosHelico = pt(this.m_blupiPos);
                this.m_blupiFocus = 1;
                this.StopSound(SOUND_HELICOHIGH);
                this.StopSound(SOUND_HELICOLOW);
                this.PlaySound(SOUND_HELICOSTOP, this.m_blupiPos, 0);
            }
        }
    }
    if (this.m_blupiOver && (this.m_blupiFocus || this.m_blupiAction === ACTION_HELICOGLU)) {
        if (this.m_keyPress & (KEY_UP | KEY_JUMP) && this.m_bHelicoStop) {
            this.StopSound(SOUND_HELICOLOW);
            this.PlaySound(SOUND_HELICOHIGH, this.m_blupiPos, 1);
        }
        if (!(this.m_keyPress & (KEY_UP | KEY_JUMP)) && this.m_bHelicoMarch) {
            this.StopSound(SOUND_HELICOHIGH);
            this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
        }
        if (this.m_blupiAction !== ACTION_TURN) {
            if (bAirStart) {
                this.m_blupiAction = ACTION_MARCH;
            } else {
                if (this.m_blupiAction !== 1) {
                    this.m_blupiAction = ACTION_STOP;
                    this.m_blupiPhase = 0;
                    this.PlaySound(SOUND_OVERSTOP, this.m_blupiPos, 0);
                }
                this.m_blupiVitesse.y = 0;
            }
        }
        rect = this.BlupiRect(end);
        rect.top = end.y + 60 - 2;
        rect.bottom = end.y + 60 + OVERHEIGHT - 1;
        let bOverAir = this.DecorDetect(rect) ? 0 : 1;
        num = this.MoveAscenseurDetect(this.m_blupiPos, OVERHEIGHT);
        if (num !== -1) bOverAir = 0;
        if (this.m_keyPress & (KEY_JUMP | KEY_UP) && !bOverAir) {
            if (this.m_blupiVitesse.y === 0 && num !== -1) this.m_blupiVitesse.y = -5;
            else if (this.m_blupiVitesse.y > -5) this.m_blupiVitesse.y -= 1;
        } else if (this.m_keyPress & KEY_DOWN) {
            if (this.m_blupiVitesse.y < 12) this.m_blupiVitesse.y += 5;
        } else if (this.m_blupiVitesse.y < 12 && this.m_time % 2 === 0) {
            this.m_blupiVitesse.y += 1;
        }
        end.y += this.m_blupiVitesse.y;
        if (this.m_keyPress & KEY_LEFT && !(this.m_keyPress & KEY_RIGHT) && bAirStart) {
            if (this.m_blupiVitesse.x > -12) this.m_blupiVitesse.x -= 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, -1)) this.m_blupiVitesse.x = 0;
        } else if (this.m_keyPress & KEY_RIGHT && !(this.m_keyPress & KEY_LEFT) && bAirStart) {
            if (this.m_blupiVitesse.x < 12) this.m_blupiVitesse.x += 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, 1)) this.m_blupiVitesse.x = 0;
        } else {
            if (this.m_blupiVitesse.x > 0) this.m_blupiVitesse.x -= 1;
            if (this.m_blupiVitesse.x < 0) this.m_blupiVitesse.x += 1;
        }
        end.x += this.m_blupiVitesse.x;
        this.MoveObjectPollution();
        if (this.m_keyPress & KEY_DOWN && !bAirStart && this.m_blupiTransport === -1) {
            rect.left = this.m_blupiPos.x + 20;
            rect.right = this.m_blupiPos.x + 22;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen = this.DecorDetect(rect) ? 0 : 1;
            rect.left = this.m_blupiPos.x + 60 - 22;
            rect.right = this.m_blupiPos.x + 60 - 20;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen2 = this.DecorDetect(rect) ? 0 : 1;
            if (!bIsOpen && !bIsOpen2) {
                tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - BLUPIFLOOR };
                this.ObjectStart(tinyPoint, TYPE_OVER, 0, 1);
                this.m_blupiOver = 0;
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiPosHelico = pt(this.m_blupiPos);
                this.m_blupiFocus = 1;
                this.StopSound(SOUND_HELICOHIGH);
                this.StopSound(SOUND_HELICOLOW);
                this.PlaySound(SOUND_HELICOSTOP, this.m_blupiPos, 0);
            }
        }
    }
    // Horizontal speed with a limit and a slowing step (balloon, squashed Blupi).
    const glide = (limit, brake) => {
        if (this.m_keyPress & KEY_LEFT && !(this.m_keyPress & KEY_RIGHT)) {
            if (this.m_blupiVitesse.x > -limit) this.m_blupiVitesse.x -= 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, -1)) this.m_blupiVitesse.x = 0;
        } else if (this.m_keyPress & KEY_RIGHT && !(this.m_keyPress & KEY_LEFT)) {
            if (this.m_blupiVitesse.x < limit) this.m_blupiVitesse.x += 1;
            tinyPoint = { x: end.x + this.m_blupiVitesse.x, y: end.y };
            if (this.BlupiBloque(tinyPoint, 1)) this.m_blupiVitesse.x = 0;
        } else {
            if (this.m_blupiVitesse.x > 0) {
                this.m_blupiVitesse.x -= brake;
                if (this.m_blupiVitesse.x < 0) this.m_blupiVitesse.x = 0;
            }
            if (this.m_blupiVitesse.x < 0) {
                this.m_blupiVitesse.x += brake;
                if (this.m_blupiVitesse.x > 0) this.m_blupiVitesse.x = 0;
            }
        }
    };
    if (this.m_blupiBalloon && this.m_blupiFocus) {
        if (!(this.m_keyPress & (KEY_JUMP | KEY_UP))) {
            if (this.m_keyPress & KEY_DOWN) {
                if (this.m_blupiVitesse.y < 0 && this.m_time % 6 === 0) this.m_blupiVitesse.y += 1;
            } else if (this.m_blupiVitesse.y > -3 && this.m_time % 6 === 0) {
                this.m_blupiVitesse.y -= 1;
            }
        } else if (this.m_blupiVitesse.y > -5 && this.m_time % 6 === 0) {
            this.m_blupiVitesse.y -= 1;
        }
        end.y += this.m_blupiVitesse.y;
        glide(10, 2);
        end.x += this.m_blupiVitesse.x;
    }
    if (this.m_blupiEcrase && this.m_blupiFocus) {
        if (bAirStart) {
            if (this.m_blupiVitesse.y < 2) this.m_blupiVitesse.y += 1;
        } else {
            this.m_blupiVitesse.y = 0;
        }
        end.y += this.m_blupiVitesse.y;
        num3 = bAirStart ? 7 : 4;
        // The C negates num3 for the left key and compares with it (m_blupiVitesse.x > -num3).
        glide(num3, 2);
        if (this.m_blupiVitesse.x === 0 && !bAirStart) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        end.x += this.m_blupiVitesse.x;
    }
    // A car's motor sound, fall and lift landing (jeep and tank).
    const carGround = () => {
        if (this.m_blupiAction !== ACTION_STOP && this.m_bJeepStop) {
            this.StopSound(SOUND_JEEPLOW);
            this.PlaySound(SOUND_JEEPHIGH, this.m_blupiPos, 1);
        }
        if (this.m_blupiAction === ACTION_STOP && this.m_bJeepMarch) {
            this.StopSound(SOUND_JEEPHIGH);
            this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
        }
        if (bAirStart) {
            if (this.m_blupiVitesse.y < 50) this.m_blupiVitesse.y += 5;
        } else {
            if (this.m_blupiVitesse.y !== 0) this.PlaySound(SOUND_JUMPEND, this.m_blupiPos, 0);
            this.m_blupiVitesse.y = 0;
        }
        end.y += this.m_blupiVitesse.y;
        if (this.m_blupiTransport === -1) {
            rect.left = end.x + 20;
            rect.right = end.x + 60 - 20;
            rect.top = end.y + 60 - 35;
            rect.bottom = end.y + 60 - 1;
            num = this.AscenseurDetect(rect, this.m_blupiPos, end);
            if (this.m_blupiVitesse.y >= 0 && num !== -1) {
                this.m_blupiTransport = num;
                bAirStart = 0;
                this.PlaySound(SOUND_JUMPEND, end, 0);
                end.y = this.m_moveObject[num].posCurrent.y - 64 + BLUPIOFFY;
            }
        }
    };
    const carSpeed = (limit, brake) => {
        if ((this.m_keyPress & KEY_LEFT) && !(this.m_keyPress & KEY_RIGHT)) {
            if (this.m_blupiVitesse.x > -limit) this.m_blupiVitesse.x -= 1;
        } else if ((this.m_keyPress & KEY_RIGHT) && !(this.m_keyPress & KEY_LEFT)) {
            if (this.m_blupiVitesse.x < limit) this.m_blupiVitesse.x += 1;
        } else {
            if (this.m_blupiVitesse.x > 0) {
                this.m_blupiVitesse.x -= brake;
                if (this.m_blupiVitesse.x < 0) this.m_blupiVitesse.x = 0;
            }
            if (this.m_blupiVitesse.x < 0) {
                this.m_blupiVitesse.x += brake;
                if (this.m_blupiVitesse.x > 0) this.m_blupiVitesse.x = 0;
            }
        }
        if (this.m_blupiAction === 3) this.m_blupiVitesse.x = 0;
        end.x += this.m_blupiVitesse.x;
    };
    if (this.m_blupiJeep && this.m_blupiFocus) {
        if (this.m_blupiVitesse.x === 0 && this.m_blupiAction === 2) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        carGround();
        carSpeed(20, 2);
        this.MoveObjectPollution();
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && this.m_blupiTransport === -1) {
            tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - BLUPIFLOOR };
            this.ObjectStart(tinyPoint, TYPE_JEEP, 0, 1);
            this.m_blupiJeep = 0;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiPosHelico = pt(this.m_blupiPos);
            this.StopSound(SOUND_JEEPHIGH);
            this.StopSound(SOUND_JEEPLOW);
            this.PlaySound(SOUND_JEEPSTOP, this.m_blupiPos, 0);
        }
    }
    if (this.m_blupiTank && this.m_blupiFocus) {
        if (this.m_blupiAction === 53 && this.m_blupiPhase === 6) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        if (this.m_keyPress & KEY_FIRE && this.m_blupiTimeFire === 0 && this.m_blupiAction !== ACTION_TURN) {
            if (this.m_blupiBullet === 0) {
                this.PlaySound(SOUND_FIREKO, this.m_blupiPos, 0);
            } else {
                if (this.m_blupiDir === DIR_LEFT) {
                    tinyPoint = { x: this.m_blupiPos.x - 35, y: this.m_blupiPos.y };
                    num4 = -5;
                    this.m_blupiVitesse.x += 12;
                } else {
                    tinyPoint = { x: this.m_blupiPos.x + 35, y: this.m_blupiPos.y };
                    num4 = 5;
                    this.m_blupiVitesse.x -= 12;
                }
                if (this.ObjectStart(tinyPoint, TYPE_BALLE, num4, 1)) {
                    this.m_blupiAction = 53;
                    this.m_blupiPhase = 0;
                    this.PlaySound(SOUND_FIREOK, this.m_blupiPos, 0);
                    this.m_blupiTimeFire = 10;
                    this.m_blupiBullet--;
                }
            }
        }
        if (this.m_blupiVitesse.x === 0 && this.m_blupiAction === 2) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        carGround();
        carSpeed(12, 3);
        this.MoveObjectPollution();
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && this.m_blupiTransport === -1) {
            tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y };
            this.ObjectStart(tinyPoint, TYPE_TANK, 0, 1);
            this.m_blupiTank = 0;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiPosHelico = pt(this.m_blupiPos);
            this.StopSound(SOUND_JEEPHIGH);
            this.StopSound(SOUND_JEEPLOW);
            this.PlaySound(SOUND_JEEPSTOP, this.m_blupiPos, 0);
        }
    }
    if (this.m_blupiSkate && this.m_blupiFocus) {
        if (!(this.m_keyPress & ~KEY_FIRE) && this.m_blupiAction === ACTION_MARCH) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 130;
        }
        carSpeed(15, 1);
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && !this.m_blupiAir && this.m_blupiTransport === -1 &&
            this.m_blupiVitesse.x < 8) {
            this.m_blupiSkate = 0;
            this.m_blupiAction = 43;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiPosHelico = pt(this.m_blupiPos);
        }
    }
    if (this.m_blupiAction === 42) {
        if (this.m_blupiPhase === 8) {
            num = this.MoveObjectDetect(this.m_blupiPos, bNear);
            if (num !== -1) this.ObjectDelete(pt(this.m_moveObject[num].posCurrent), this.m_moveObject[num].type);
        }
        if (this.m_blupiPhase === 20) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 1;
        }
    }
    if (this.m_blupiAction === 43) {
        if (this.m_blupiPhase === 12) {
            tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - BLUPIFLOOR + 1 };
            this.ObjectStart(tinyPoint, TYPE_SKATE, 0, 1);
        }
        if (this.m_blupiPhase === 20) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 1;
        }
    }
    // Swimming and surfing: KEY_LEFT wins over KEY_RIGHT (no exclusion test), slowing by 2.
    const carSpeedSwim = (limit) => {
        if (this.m_keyPress & KEY_LEFT) {
            if (this.m_blupiVitesse.x > -limit) this.m_blupiVitesse.x -= 1;
        } else if (this.m_keyPress & KEY_RIGHT) {
            if (this.m_blupiVitesse.x < limit) this.m_blupiVitesse.x += 1;
        } else {
            if (this.m_blupiVitesse.x > 0) {
                this.m_blupiVitesse.x -= 2;
                if (this.m_blupiVitesse.x < 0) this.m_blupiVitesse.x = 0;
            }
            if (this.m_blupiVitesse.x < 0) {
                this.m_blupiVitesse.x += 2;
                if (this.m_blupiVitesse.x > 0) this.m_blupiVitesse.x = 0;
            }
        }
    };
    if (this.m_blupiNage && this.m_blupiFocus) {
        if (this.m_blupiTransport === -1) {
            if (!(this.m_keyPress & (KEY_JUMP | KEY_UP))) {
                if (this.m_keyPress & KEY_DOWN) {
                    if (this.m_blupiVitesse.y < 5) this.m_blupiVitesse.y += 1;
                } else {
                    num3 = this.m_blupiAction === 1 ? -1 : 0;
                    if (this.m_blupiVitesse.y > num3) this.m_blupiVitesse.y -= 1;
                    if (this.m_blupiVitesse.y < num3) this.m_blupiVitesse.y += 1;
                }
            } else if (this.m_blupiVitesse.y > -5) {
                this.m_blupiVitesse.y -= 1;
            }
            end.y += this.m_blupiVitesse.y;
        }
        carSpeedSwim(8);
        num = table_vitesse_nage[((this.m_blupiPhase % 14) / 2) | 0];
        end.x += ((this.m_blupiVitesse.x * num) / 7) | 0;
        if (this.m_time % 70 === 0 || this.m_time % 70 === 28) this.MoveObjectBlup(end);
        if (this.m_time % 5 === 0) {
            if (!this.m_blupiShield && !this.m_bSuperBlupi) this.m_blupiLevel--;
            if (this.m_blupiLevel === 25) this.m_jauges[JAUGE_AIR].SetType(1);
            this.m_jauges[JAUGE_AIR].SetLevel(this.m_blupiLevel);
            if (this.m_blupiLevel === 0) {
                this.m_blupiAction = ACTION_DROWN;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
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
                this.m_blupiAir = 0;
                this.m_blupiRestart = 1;
                this.m_blupiActionOuf = 0;
                this.m_jauges[JAUGE_AIR].SetHide(1);
                this.m_jauges[JAUGE_POWER].SetHide(1);
                this.PlaySound(SOUND_DROWN, end, 0);
            }
        }
    }
    if (this.m_blupiSurf && this.m_blupiFocus) {
        if (this.m_blupiTransport === -1) {
            if (!(this.m_keyPress & (KEY_JUMP | KEY_UP))) {
                if (this.m_keyPress & KEY_DOWN) {
                    if (this.m_blupiVitesse.y < 5) this.m_blupiVitesse.y += 1;
                } else {
                    if (this.m_blupiVitesse.y > -2) this.m_blupiVitesse.y -= 1;
                    if (this.m_blupiVitesse.y < -2) this.m_blupiVitesse.y += 1;
                }
            } else if (this.m_blupiVitesse.y > -5) {
                this.m_blupiVitesse.y -= 1;
            }
            end.y += this.m_blupiVitesse.y;
            end.y += BLUPISURF;
            if (end.y % 64 > 30) end.y += 64 - end.y % 64;
            end.y -= BLUPISURF;
        }
        carSpeedSwim(8);
        num = table_vitesse_surf[((this.m_blupiPhase % 12) / 2) | 0];
        end.x += ((this.m_blupiVitesse.x * num) / 10) | 0;
    }
    let tinyPoint4 = { x: 0, y: 0 };
    if (this.m_blupiSuspend && this.m_blupiFocus) {
        if (this.m_keyPress & KEY_LEFT && this.m_blupiAction === 2) end.x -= 5;
        if (this.m_keyPress & KEY_RIGHT && this.m_blupiAction === 2) end.x += 5;
        num = this.GetTypeBarre(end);
        if (num === 2) {
            tinyPoint4 = { x: end.x, y: ((end.y / 64) | 0) * 64 + BLUPIOFFY };
            rect = this.BlupiRect(tinyPoint4);
            if (!this.DecorDetect(rect, 1)) {
                this.m_blupiSuspend = 0;
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                setPt(end, tinyPoint4);
                this.m_blupiPos = pt(end);
            }
        }
        if ((this.m_keyPress & KEY_DOWN && this.m_blupiPhase > 5) || num === 0) {
            this.m_blupiSuspend = 0;
            this.m_blupiAir = 1;
            this.m_blupiAction = 5;
            this.m_blupiVitesse.y = 0;
            this.m_blupiNoBarre = 5;
            this.m_blupiActionOuf = 65;
            this.m_blupiTimeOuf = 0;
        }
        if ((this.m_keyPress & KEY_JUMP || this.m_keyPress & KEY_UP) && this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_TURN) {
            this.m_blupiAction = 4;
            this.m_blupiPhase = 0;
        }
        if (!(this.m_keyPress & (KEY_JUMP | KEY_UP)) && this.m_blupiAction === 4) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiAction === 4 && this.m_blupiPhase === 10) {
            this.m_blupiSuspend = 0;
            this.m_blupiAir = 1;
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
            end.y -= 2;
            this.m_blupiVitesse.y = -11;
            this.m_blupiNoBarre = 5;
            this.PlaySound(SOUND_SUSPENDJUMP, end, 0);
        }
    }
    // Ground under both feet (two small rectangles at x+a..x+b and the mirrored ones).
    const openFeet = (a, b) => {
        rect.left = end.x + a;
        rect.right = end.x + b;
        rect.top = end.y + DIMBLUPIY - 2;
        rect.bottom = end.y + DIMBLUPIY;
        bIsOpen = this.DecorDetect(rect) ? 0 : 1;
        rect.left = end.x + DIMBLUPIX - b;
        rect.right = end.x + DIMBLUPIX - a;
        rect.top = end.y + DIMBLUPIY - 2;
        rect.bottom = end.y + DIMBLUPIY;
        bIsOpen2 = this.DecorDetect(rect) ? 0 : 1;
    };
    if (this.m_keyPress & KEY_FIRE && onFoot() && !this.m_blupiSkate && !bAirStart && this.m_blupiTransport === -1 && this.m_blupiFocus) {
        if (this.m_blupiDynamite > 0) {
            openFeet(18, 20);
            if (!bIsOpen && !bIsOpen2 && this.ObjectStart(pt(end), TYPE_DYNAMITEf, 0, 1)) {
                this.m_blupiAction = ACTION_OUF2;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
                this.PlaySound(SOUND_PERSOPOSE, end, 0);
                this.m_blupiDynamite--;
            }
            if (this.m_blupiFocus) {
                this.m_blupiAction = ACTION_OUF3;
                this.m_blupiPhase = 0;
                this.PlaySound(SOUND_ERROR, end, 0);
            }
        } else if (this.m_blupiPerso > 0) {
            num = this.MoveObjectDetect(end, bNear);
            if (num === -1 || this.m_moveObject[num].type !== TYPE_BOMBEPERSO1 + this.m_team) {
                openFeet(18, 20);
                num = this.MoveChargeDetect(end);
                if (num === -1 && !bIsOpen && !bIsOpen2 && this.ObjectStart(pt(end), TYPE_BOMBEPERSO1 + this.m_team, 0, 1)) {
                    this.m_blupiAction = ACTION_OUF2;
                    this.m_blupiPhase = 0;
                    this.m_blupiFocus = 0;
                    this.PlaySound(SOUND_PERSOPOSE, end, 0);
                    this.m_blupiPerso--;
                }
            }
            if (this.m_blupiFocus) {
                this.m_blupiAction = ACTION_OUF3;
                this.m_blupiPhase = 0;
                this.PlaySound(SOUND_ERROR, end, 0);
            }
        } else {
            this.m_blupiAction = ACTION_OUF3;
            this.m_blupiPhase = 0;
            this.PlaySound(SOUND_FIREKO, this.m_blupiPos, 0);
        }
    }
    rect = this.BlupiRect(this.m_blupiPos);
    tinyPoint4 = pt(end);
    this.TestPath(rect, this.m_blupiPos, end);
    if (bLastBlupiAir && this.m_blupiPos.x === end.x && this.m_blupiPos.x !== tinyPoint4.x) {
        end.y = tinyPoint4.y;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiVent && this.m_blupiPos.y === end.y && this.m_blupiPos.y !== tinyPoint4.y) {
        end.x = tinyPoint4.x;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiTransport !== -1 && this.m_blupiPos.x === end.x && this.m_blupiPos.x !== tinyPoint4.x) {
        end.y = tinyPoint4.y;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiHelico || this.m_blupiOver || this.m_blupiBalloon || this.m_blupiEcrase || this.m_blupiJeep ||
        this.m_blupiTank || this.m_blupiSkate || this.m_blupiNage) {
        if (this.m_blupiPos.x === end.x && this.m_blupiPos.x !== tinyPoint4.x) {
            end.y = tinyPoint4.y;
            this.TestPath(rect, this.m_blupiPos, end);
        } else if (this.m_blupiPos.y === end.y && this.m_blupiPos.y !== tinyPoint4.y) {
            end.x = tinyPoint4.x;
            this.TestPath(rect, this.m_blupiPos, end);
        }
    }
    let blupiPos = pt(this.m_blupiPos);
    this.m_blupiPos = pt(end);
    const vertigo = () => {
        const l = { v: 0 }, r = { v: 0 };
        this.AscenseurVertigo(this.m_blupiTransport, l, r);
        bIsOpen = l.v;
        bIsOpen2 = r.v;
    };
    if ((this.m_blupiAction === ACTION_STOP || this.m_blupiAction === ACTION_STOPMARCH || this.m_blupiAction === ACTION_UP ||
        this.m_blupiAction === ACTION_DOWN) && !this.m_blupiAir && !this.m_blupiBalloon && !this.m_blupiEcrase &&
        !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf &&
        !this.m_blupiSuspend && this.m_blupiFocus) {
        if (this.m_blupiTransport !== -1) vertigo();
        else openFeet(24, 26);
        if (this.m_blupiDir === DIR_LEFT && bIsOpen && !bIsOpen2) {
            if (this.m_blupiHelico || this.m_blupiOver || this.AscenseurShift(this.m_blupiTransport)) {
                this.m_blupiAction = ACTION_RECEDE;
                this.m_blupiPhase = 0;
            } else {
                this.PlaySound(SOUND_VERTIGO, end, 0);
                this.m_blupiAction = ACTION_VERTIGO;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiDir === DIR_RIGHT && !bIsOpen && bIsOpen2) {
            if (this.m_blupiHelico || this.m_blupiOver || this.AscenseurShift(this.m_blupiTransport)) {
                this.m_blupiAction = ACTION_RECEDE;
                this.m_blupiPhase = 0;
            } else {
                this.PlaySound(SOUND_VERTIGO, end, 0);
                this.m_blupiAction = ACTION_VERTIGO;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiAction !== ACTION_VERTIGO && this.m_blupiAction !== ACTION_ADVANCE &&
            this.m_blupiAction !== ACTION_RECEDE && (bIsOpen || bIsOpen2)) {
            if (!this.m_blupiHelico && !this.m_blupiOver) this.PlaySound(SOUND_VERTIGO, end, 0);
            this.m_blupiAction = ACTION_ADVANCE;
            this.m_blupiPhase = 0;
        }
    }
    const vehicleEdge = (vehicle, a, b) => {
        if (this.m_blupiAction === ACTION_STOP && vehicle && !this.m_blupiHelico && !this.m_blupiOver &&
            !this.m_blupiBalloon && !this.m_blupiEcrase && !this.m_blupiNage && !this.m_blupiSurf &&
            !this.m_blupiSuspend && this.m_blupiFocus) {
            if (this.m_blupiTransport !== -1) vertigo();
            else openFeet(a, b);
            if (bIsOpen && !bIsOpen2) {
                this.m_blupiAction = ACTION_ADVANCE;
                this.m_blupiPhase = 0;
            }
            if (bIsOpen2 && !bIsOpen) {
                this.m_blupiAction = ACTION_ADVANCE;
                this.m_blupiPhase = 0;
            }
        }
    };
    vehicleEdge(this.m_blupiJeep, 2, 18);
    vehicleEdge(this.m_blupiTank, 2, 18);
    vehicleEdge(this.m_blupiSkate, 12, 19);
    if (this.m_blupiFocus) {
        if (this.m_blupiAction === ACTION_VERTIGO && this.m_blupiPhase === 16) {
            this.m_blupiAction = ACTION_RECEDE;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiAction === ACTION_RECEDE && this.m_blupiPhase === 3) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiActionOuf = 0;
        }
        num3 = 5;
        if (this.m_blupiJeep) num3 = 10;
        if (this.m_blupiTank) num3 = 10;
        if (this.m_blupiSkate) num3 = 10;
        if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiPhase === num3) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
    }
    this.BlupiSearchIcon();
    if (this.m_blupiShield) {
        if (this.m_blupiTimeShield === 10) this.PlaySound(SOUND_STOPSHIELD, this.m_blupiPos, 0);
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiShield = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        } else if (this.m_time % 5 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    if (this.m_blupiPower) {
        if (this.m_blupiTimeShield === 20) this.PlaySound(SOUND_STOPPOWER, this.m_blupiPos, 0);
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiPower = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        } else if (this.m_time % 3 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    if (this.m_blupiCloud) {
        if (this.m_blupiTimeShield === 25) this.PlaySound(SOUND_STOPCLOUD, this.m_blupiPos, 0);
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiCloud = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        } else if (this.m_time % 4 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    if (this.m_blupiHide) {
        if (this.m_blupiTimeShield === 20) this.PlaySound(SOUND_STOPHIDE, this.m_blupiPos, 0);
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiHide = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        } else if (this.m_time % 4 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    if (this.m_blupiInvert) {
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiInvert = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
            this.ObjectStart({ x: this.m_blupiPos.x, y: this.m_blupiPos.y + 100 }, TYPE_INVERTSTOP, -60, 0);
            this.ObjectStart({ x: this.m_blupiPos.x, y: this.m_blupiPos.y - 100 }, TYPE_INVERTSTOP, 60, 0);
            this.ObjectStart({ x: this.m_blupiPos.x - 100, y: this.m_blupiPos.y }, TYPE_INVERTSTOP, 10, 0);
            this.ObjectStart({ x: this.m_blupiPos.x + 100, y: this.m_blupiPos.y }, TYPE_INVERTSTOP, -10, 0);
            tinyPoint = { x: this.m_blupiPos.x + 100, y: this.m_blupiPos.y };
            this.PlaySound(SOUND_INVERTSTOP, end, 0);
        } else if (this.m_time % 3 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    if (this.m_blupiBalloon) {
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiBalloon = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
            tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO6, 0, 1);
            this.PlaySound(SOUND_RESSORT, this.m_blupiPos, 0);
        } else if (this.m_time % 2 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    const invertBurst = () => {
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, -60, 0);
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, 60, 0);
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, 10, 0);
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, -10, 0);
    };
    if (this.m_blupiEcrase) {
        if (this.m_blupiTimeShield === 0) {
            this.m_blupiEcrase = 0;
            this.m_blupiAir = 1;
            this.m_jauges[JAUGE_POWER].SetHide(1);
            invertBurst();
            tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO5, 0, 1);
            this.PlaySound(SOUND_RESSORT, this.m_blupiPos, 0);
        } else if (this.m_time % 2 === 0) {
            this.m_blupiTimeShield--;
            this.m_jauges[JAUGE_POWER].SetLevel(this.m_blupiTimeShield);
        }
    }
    const track = (type) => {
        num = this.MoveObjectFree();
        if (num !== -1) {
            const mo = this.m_moveObject[num];
            mo.type = type;
            mo.phase = 0;
            mo.posCurrent = this.m_blupiPos;
            mo.posStart = mo.posCurrent;
            mo.posEnd = mo.posCurrent;
            mo.step = STEP_STOPSTART;
            mo.time = 0;
            this.MoveObjectStepIcon(num);
            this.m_blupiPosMagic = pt(this.m_blupiPos);
        }
    };
    const farFromMagic = () => Math.abs(this.m_blupiPos.x - this.m_blupiPosMagic.x) + Math.abs(this.m_blupiPos.y - this.m_blupiPosMagic.y) >= 40;
    if (this.m_blupiPower && farFromMagic()) track(TYPE_MAGICTRACK);
    if (this.m_blupiShield && farFromMagic()) track(TYPE_SHIELDTRACK);
    if (this.m_blupiTimeNoAsc > 0) this.m_blupiTimeNoAsc--;
    const boomHere = (decorAction) => {
        tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
        this.ObjectStart(tinyPoint, TYPE_EXPLO2, 0, 1);
        this.m_decorAction = decorAction;
        this.m_decorPhase = 0;
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
        this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
    };
    if (this.m_blupiHelico && this.m_blupiPos.y > 2 && this.m_blupiFocus && !this.m_blupiShield && !this.m_bSuperBlupi) {
        rect = this.BlupiRect(end);
        rect.top = end.y + 4;
        rect.bottom = end.y + 20;
        if (this.DecorDetect(rect)) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiHelico = 0;
            boomHere(1);
        }
    }
    if (onFoot() && !this.m_blupiSkate && this.m_blupiFocus) {
        if (!this.m_blupiNage && !this.m_blupiSurf && this.IsSurfWater(this.m_blupiPos)) {
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAir = 0;
            this.m_blupiNage = 0;
            this.m_blupiSurf = 1;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.MoveObjectPlouf(this.m_blupiPos);
            if (this.m_blupiTransport !== -1) {
                this.m_blupiPos.y -= 10;
                this.m_blupiTransport = -1;
            }
            if (this.m_blupiCloud) {
                this.m_blupiCloud = 0;
                this.m_jauges[JAUGE_POWER].SetHide(1);
            }
        }
        if (!this.m_blupiNage && !this.IsSurfWater(this.m_blupiPos) && this.IsDeepWater(this.m_blupiPos)) {
            if (!this.m_blupiSurf) {
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiVitesse.x = 0;
                this.m_blupiVitesse.y = 0;
                this.MoveObjectPlouf(this.m_blupiPos);
            }
            this.m_blupiAir = 0;
            this.m_blupiSurf = 0;
            this.m_blupiNage = 1;
            this.m_blupiLevel = 100;
            this.m_jauges[JAUGE_AIR].SetLevel(this.m_blupiLevel);
            this.m_jauges[JAUGE_AIR].SetType(2);
            this.m_jauges[JAUGE_AIR].SetHide(0);
        }
        if (this.m_blupiNage && this.IsSurfWater(this.m_blupiPos)) {
            this.m_blupiAir = 0;
            this.m_blupiNage = 0;
            this.m_blupiSurf = 1;
            this.PlaySound(SOUND_SURF, this.m_blupiPos, 0);
            this.m_jauges[JAUGE_AIR].SetHide(1);
        }
        tinyPoint4 = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - DIMBLUPIY };
        if ((this.m_blupiSurf || this.m_blupiNage) &&
            (this.m_blupiPos.y % DIMOBJY === DIMOBJY - BLUPISURF || this.m_blupiPos.y % DIMOBJY === ((DIMOBJY / 2) | 0)) &&
            this.IsOutWater(tinyPoint4) && this.m_keyPress & KEY_JUMP) {
            this.m_blupiNage = 0;
            this.m_blupiSurf = 0;
            this.m_blupiAir = 1;
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = this.m_blupiPower ? -16 : -12;
            this.MoveObjectTiplouf(this.m_blupiPos);
            this.PlaySound(SOUND_JUMP0, this.m_blupiPos, 0);
            this.m_jauges[JAUGE_AIR].SetHide(1);
        }
        if ((this.m_blupiSurf || this.m_blupiNage) && this.IsOutWater(this.m_blupiPos)) {
            if (this.m_blupiVitesse.y < 0) {
                if (this.m_blupiTransport === -1) {
                    this.m_blupiPos = pt(blupiPos);
                } else {
                    this.m_blupiTransport = -1;
                    this.m_blupiNage = 0;
                    this.m_blupiSurf = 0;
                    this.m_blupiAir = 1;
                    this.m_blupiAction = ACTION_AIR;
                    this.m_blupiPhase = 0;
                    this.m_blupiPos.y -= 10;
                    this.m_blupiVitesse.x = 0;
                    this.m_blupiVitesse.y = -10;
                    this.PlaySound(SOUND_JUMP0, this.m_blupiPos, 0);
                    this.m_jauges[JAUGE_AIR].SetHide(1);
                }
            } else if (this.m_blupiVitesse.y > 0) {
                this.m_blupiNage = 0;
                this.m_blupiSurf = 0;
                this.m_blupiAir = 0;
                this.m_blupiAction = ACTION_AIR;
                this.m_blupiPhase = 0;
                this.m_blupiPos.y += 30;
                this.m_blupiVitesse.x = 0;
                this.m_blupiVitesse.y = 0;
                this.PlaySound(SOUND_JUMP0, this.m_blupiPos, 0);
                this.m_jauges[JAUGE_AIR].SetHide(1);
            } else {
                this.m_blupiNage = 0;
                this.m_blupiSurf = 0;
                this.m_blupiAir = 0;
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
                this.m_blupiPos.y -= 10;
                this.m_blupiVitesse.x = 0;
                this.m_blupiVitesse.y = 0;
                this.PlaySound(SOUND_JUMP0, this.m_blupiPos, 0);
                this.m_jauges[JAUGE_AIR].SetHide(1);
            }
        }
        if ((this.m_blupiSurf || this.m_blupiNage) && this.m_blupiActionOuf !== ACTION_OUF1a) {
            this.m_blupiActionOuf = ACTION_OUF1a;
            this.m_blupiTimeOuf = 0;
        }
    }
    if ((this.m_blupiHelico || this.m_blupiOver || this.m_blupiJeep || this.m_blupiTank || this.m_blupiSkate) && this.m_blupiFocus &&
        (this.IsSurfWater(this.m_blupiPos) || this.IsDeepWater(this.m_blupiPos))) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
        this.m_blupiHelico = 0;
        this.m_blupiOver = 0;
        this.m_blupiJeep = 0;
        this.m_blupiTank = 0;
        this.m_blupiSkate = 0;
        boomHere(1);
    }
    if (this.m_blupiFocus && !this.m_blupiSuspend && onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf &&
        this.m_blupiNoBarre === 0 && this.GetTypeBarre(this.m_blupiPos) === 1) {
        tinyPoint4 = { x: this.m_blupiPos.x, y: (((this.m_blupiPos.y + 22) / DIMOBJY) | 0) * DIMOBJY + BLUPISUSPEND };
        rect = this.BlupiRect(tinyPoint4);
        if (!this.DecorDetect(rect, 1)) {
            this.m_blupiPos = pt(tinyPoint4);
            this.m_blupiSuspend = 1;
            this.m_blupiAir = 0;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiActionOuf = 0;
            this.PlaySound(SOUND_SUSPENDTOC, this.m_blupiPos, 0);
        }
    }
    if (this.m_blupiNoBarre > 0) this.m_blupiNoBarre--;
    if (this.IsVentillo(this.m_blupiPos)) {
        if (this.m_blupiFocus && !this.m_blupiShield && !this.m_bSuperBlupi) this.BlupiDead(ACTION_CLEAR1, ACTION_CLEAR2);
        tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
        this.ObjectStart(tinyPoint, TYPE_EXPLO4, 0, 1);
        this.m_decorAction = 2;
        this.m_decorPhase = 0;
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
        this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
    }
    const stopAllMotors = () => {
        this.StopSound(SOUND_HELICOHIGH);
        this.StopSound(SOUND_HELICOLOW);
        this.StopSound(SOUND_JEEPHIGH);
        this.StopSound(SOUND_JEEPLOW);
    };
    if (this.m_blupiAction !== ACTION_BYE && this.m_blupiFocus) {
        num = this.IsWorld(this.m_blupiPos);
        if (num !== -1) {
            stopAllMotors();
            this.PlaySound(SOUND_BYE, this.m_blupiPos, 0);
            this.m_blupiAction = ACTION_BYE;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiFront = 1;
        }
    }
    const tinyPoint2 = { x: 0, y: 0 };
    if (notClear()) {
        if (this.IsLave(this.m_blupiPos) && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.BlupiDead(ACTION_CLEAR3, -1);
            this.m_blupiRestart = 1;
            this.m_blupiPos.y = ((this.m_blupiPos.y / DIMOBJY) | 0) * DIMOBJY + BLUPIOFFY;
            this.PlaySound(SOUND_FALL, this.m_blupiPos, 0);
        }
        const notArmoured = () => !this.m_blupiOver && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiFocus;
        if (this.IsPiege(this.m_blupiPos) && notArmoured()) {
            this.BlupiDead(ACTION_GLU, -1);
            this.m_blupiRestart = 1;
            this.m_blupiAir = 1;
            this.ObjectStart(pt(this.m_blupiPos), TYPE_TENTACULE, 0, 1);
            this.PlaySound(SOUND_GLU, this.m_blupiPos, 0);
        }
        if (this.IsGoutte(this.m_blupiPos, 0) && notArmoured()) {
            this.BlupiDead(ACTION_GLU, -1);
            this.m_blupiRestart = 1;
            this.m_blupiAir = 1;
            this.PlaySound(SOUND_GLU, this.m_blupiPos, 0);
        }
        if (this.IsScie(this.m_blupiPos) && notArmoured()) {
            this.BlupiDead(ACTION_CLEAR4, -1);
            this.m_blupiFront = 1;
            this.m_blupiRestart = 1;
            this.m_blupiAir = 1;
        }
        if (this.IsSwitch(this.m_blupiPos, tinyPoint) && !this.m_blupiOver && !this.m_blupiBalloon && !this.m_blupiJeep &&
            !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiFocus &&
            this.m_blupiPosHelico.x === -1) {
            this.ActiveSwitch(this.m_decor[tinyPoint.x * MAXCELY + tinyPoint.y] === 385 ? 1 : 0, pt(tinyPoint));
            this.m_blupiAction = ACTION_SWITCH;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.m_blupiPosHelico = pt(this.m_blupiPos);
        }
        if (this.IsBlitz(this.m_blupiPos, 0) && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.BlupiDead(ACTION_CLEAR1, -1);
            this.m_blupiRestart = 1;
            this.m_blupiAir = 1;
            this.m_blupiPos.y = ((this.m_blupiPos.y / DIMOBJY) | 0) * DIMOBJY + BLUPIOFFY;
            this.PlaySound(SOUND_FALL, this.m_blupiPos, 0);
        }
        if (this.IsEcraseur(this.m_blupiPos) && !this.m_blupiEcrase && !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiFocus) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.m_blupiEcrase = 1;
            this.m_blupiBalloon = 0;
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
            this.m_blupiTimeShield = 100;
            this.m_blupiPosMagic = pt(this.m_blupiPos);
            this.m_jauges[JAUGE_POWER].SetHide(0);
            if (!this.m_blupiJeep && !this.m_blupiTank) stopAllMotors();
            this.PlaySound(SOUND_ECRASE, this.m_blupiPos, 0);
            invertBurst();
            tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO5, 0, 1);
            this.m_decorAction = 2;
            this.m_decorPhase = 0;
        }
        if (this.IsTeleporte(this.m_blupiPos) !== -1 && onFoot() && !this.m_blupiSkate && !this.m_blupiAir && this.m_blupiFocus &&
            this.m_blupiPosHelico.x === -1) {
            this.m_blupiAction = ACTION_TELEPORTE;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.m_blupiFocus = 0;
            this.m_blupiPos.x = ((this.m_blupiPos.x / DIMOBJX) | 0) * DIMOBJX;
            this.PlaySound(71, this.m_blupiPos, 0);   // SB2 teleporter sound
            tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - 5 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO7, 0, 1);
        }
        if (this.IsBridge(this.m_blupiPos, tinyPoint2) && this.m_blupiFocus) {
            tinyPoint2.x *= DIMOBJX;
            tinyPoint2.y *= DIMOBJY;
            this.ObjectStart(pt(tinyPoint2), TYPE_BRIDGE, 0, 1);
        }
        const num2 = this.IsDoor(this.m_blupiPos, tinyPoint2);
        if (num2 !== -1 && (this.m_blupiCle & (1 << (num2 - 334))) !== 0) {
            this.OpenDoor(pt(tinyPoint2));
            this.m_blupiCle &= ~(1 << (num2 - 334));
            tinyPoint = { x: 520, y: 418 };
            const tinyPoint5 = { x: tinyPoint2.x * 64 - this.m_posDecor.x, y: tinyPoint2.y * 64 - this.m_posDecor.y };
            this.VoyageInit(tinyPoint, tinyPoint5, 214 + (num2 - 334) * 7, 10);
        }
    }
    if (!this.m_blupiHelico && !this.m_blupiSuspend && !this.m_blupiOver && !this.m_blupiBalloon && !this.m_blupiEcrase &&
        !this.m_blupiSkate && !this.m_blupiJeep && !this.m_blupiTank && this.m_blupiFocus) {
        num = this.MockeryDetect(this.m_blupiPos);
        if (num !== 0) {
            this.m_blupiActionOuf = num;
            this.m_blupiTimeOuf = 0;
        }
    }
    this.MoveObjectFollow(this.m_blupiPos);
    num = this.MoveObjectDetect(this.m_blupiPos, bNear);
    const free = () => onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend;
    if (num !== -1 && !bNear.v && this.m_moveObject[num].type === TYPE_BOMBEDOWN && free() && !this.m_blupiShield &&
        !this.m_bSuperBlupi && this.m_blupiFocus) {
        this.m_blupiActionOuf = 48;
        this.m_blupiTimeOuf = 0;
    }
    const dropMagic = () => {
        if (this.m_blupiCloud || this.m_blupiHide) {
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        }
    };
    if (num !== -1 && bNear.v) {
        const mo = this.m_moveObject[num];
        const canBoard = () => free() && this.m_blupiFocus && this.m_blupiPosHelico.x === -1;
        if (mo.type === TYPE_HELICO && canBoard()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAir = 0;
            this.m_blupiHelico = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_HELICOSTART, this.m_blupiPos, 0);
            this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        if (mo.type === TYPE_OVER && canBoard()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAir = 0;
            this.m_blupiOver = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_HELICOSTART, this.m_blupiPos, 0);
            this.PlaySound(SOUND_HELICOLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        if (mo.type === TYPE_JEEP && canBoard()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiAir = 0;
            this.m_blupiJeep = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        if (mo.type === TYPE_TANK && canBoard()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiAir = 0;
            this.m_blupiTank = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        let tinyPoint5 = { x: 0, y: 0 };
        if (mo.type === TYPE_BULLET && this.m_blupiFocus && this.m_blupiBullet < 10) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
            tinyPoint5 = { x: 428, y: 430 };
            this.VoyageInit(tinyPoint, tinyPoint5, 177, 10);
            this.m_blupiBullet += 10;
            if (this.m_blupiBullet > 10) this.m_blupiBullet = 10;
        }
        if (mo.type === TYPE_SKATE && canBoard()) {
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAction = ACTION_TAKESKATE;
            this.m_blupiPhase = 0;
            this.m_blupiPos.y = ((mo.posCurrent.y / DIMOBJY) | 0) * DIMOBJY + BLUPIOFFY;
            this.m_blupiFocus = 0;
            this.m_blupiAir = 0;
            this.m_blupiSkate = 1;
            this.m_blupiVitesse.x = 0;
            dropMagic();
        }
        if ((mo.type === TYPE_BOMBEUP || mo.type === TYPE_BOMBEMOVE || mo.type === TYPE_BOMBEFOLLOW1 || mo.type === TYPE_BOMBEFOLLOW2) &&
            this.m_blupiBalloon && this.m_blupiPosHelico.x === -1) {
            this.m_blupiBalloon = 0;
            this.m_blupiAir = 1;
            this.m_blupiTimeShield = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
            this.m_decorAction = 0;
            tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO6, 0, 1);
            this.PlaySound(SOUND_RESSORT, this.m_blupiPos, 0);
            this.m_blupiPos.y += 4;
            this.m_blupiVitesse.y = 0;
            this.m_blupiPosHelico = pt(this.m_blupiPos);
        } else if ((mo.type === TYPE_BOMBEDOWN || mo.type === TYPE_BOMBEUP || mo.type === TYPE_BOMBEFOLLOW1 ||
            mo.type === TYPE_BOMBEFOLLOW2 || mo.type === TYPE_BOMBEMOVE || mo.type === TYPE_BULLDOZER ||
            mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU) &&
            !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiPosHelico.x === -1) {
            if (!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate &&
                (this.m_blupiFocus || this.m_blupiAction === ACTION_AIR || this.m_blupiAction === ACTION_JUMPAIE)) {
                if (this.m_blupiHelico || this.m_blupiOver || this.m_blupiBalloon || this.m_blupiEcrase) this.m_blupiAir = 1;
                this.BlupiDead(ACTION_CLEAR1, ACTION_CLEAR2);
            }
            tinyPoint = pt(mo.posCurrent);
            this.ObjectDelete(pt(tinyPoint), mo.type);
            tinyPoint.x -= 34;
            tinyPoint.y -= 34;
            if (mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU) {
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                this.m_decorAction = 2;
            } else {
                this.ObjectStart(tinyPoint, TYPE_EXPLO1, 0, 1);
                this.m_decorAction = 1;
            }
            this.m_decorPhase = 0;
            if (!this.m_blupiJeep && !this.m_blupiTank) stopAllMotors();
            this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
        }
        if (mo.type === TYPE_GUEPE && this.m_blupiFocus && !this.m_blupiBalloon && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.m_blupiBalloon = 1;
            this.m_blupiEcrase = 0;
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
            this.m_blupiTimeShield = 100;
            this.m_blupiPosMagic = pt(this.m_blupiPos);
            this.m_jauges[JAUGE_POWER].SetHide(0);
            if (!this.m_blupiJeep && !this.m_blupiTank) stopAllMotors();
            this.PlaySound(SOUND_JUMPAIE, pt(mo.posCurrent), 0);
            tinyPoint = { x: this.m_blupiPos.x - 34, y: this.m_blupiPos.y - 34 };
            this.ObjectStart(tinyPoint, TYPE_EXPLO5, 0, 1);
            this.m_decorAction = 5;
            this.m_decorPhase = 0;
        }
        if (mo.type === TYPE_CREATURE && mo.step !== STEP_ADVANCE && mo.step !== STEP_RECEDE && this.m_blupiFocus &&
            !this.m_blupiBalloon && !this.m_blupiShield && !this.m_bSuperBlupi) {
            tinyPoint = { x: this.m_blupiPos.x, y: (((this.m_blupiPos.y + DIMOBJY - 10) / DIMOBJY) | 0) * DIMOBJY + 4 };
            this.ObjectStart(tinyPoint, TYPE_TENTACULE, 0, 1);
            this.m_blupiAction = ACTION_GLU;
            this.m_blupiPhase = 0;
            this.m_blupiSuspend = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.m_blupiRestart = 1;
            if (bAirStart) this.m_blupiAir = 1;
            if (onFoot() && !this.m_blupiSkate) {
                this.PlaySound(SOUND_GLU, pt(mo.posCurrent), 0);
            } else {
                this.m_blupiHelico = 0;
                this.m_blupiOver = 0;
                this.m_blupiBalloon = 0;
                this.m_blupiEcrase = 0;
                this.m_blupiJeep = 0;
                this.m_blupiTank = 0;
                this.m_blupiSkate = 0;
                tinyPoint = pt(mo.posCurrent);
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                stopAllMotors();
                this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                this.m_decorAction = 1;
                this.m_decorPhase = 0;
            }
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        }
        if (mo.type === TYPE_BALLE && !this.m_blupiShield && !this.m_bSuperBlupi &&
            this.m_blupiAction !== ACTION_WIN && this.m_blupiAction !== ACTION_BYE && notClear() &&
            this.m_blupiAction !== ACTION_GLU && this.m_blupiAction !== 57 && this.m_blupiAction !== ACTION_HIDE) {
            tinyPoint = pt(mo.posCurrent);
            this.ObjectDelete(pt(tinyPoint), mo.type);
            this.m_blupiAction = ACTION_GLU;
            this.m_blupiPhase = 0;
            this.m_blupiSuspend = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.m_blupiRestart = 1;
            if (bAirStart) this.m_blupiAir = 1;
            if (this.m_blupiHelico || this.m_blupiOver || this.m_blupiBalloon || this.m_blupiEcrase || this.m_blupiJeep ||
                this.m_blupiTank || this.m_blupiSkate) {
                this.m_blupiHelico = 0;
                this.m_blupiOver = 0;
                this.m_blupiBalloon = 0;
                this.m_blupiEcrase = 0;
                this.m_blupiJeep = 0;
                this.m_blupiTank = 0;
                this.m_blupiSkate = 0;
            }
            this.StartSploutchGlu(pt(mo.posCurrent));
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        }
        const trackBurst = () => {
            this.ObjectStart(pt(mo.posCurrent), TYPE_TRESORTRACK, -60, 0);
            this.ObjectStart(pt(mo.posCurrent), TYPE_TRESORTRACK, 60, 0);
            this.ObjectStart(pt(mo.posCurrent), TYPE_TRESORTRACK, 10, 0);
            this.ObjectStart(pt(mo.posCurrent), TYPE_TRESORTRACK, -10, 0);
        };
        if (mo.type === TYPE_TRESOR) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            if (this.m_mission === 10) {
                // As the original: no voyage in mission 10 (also a user level numbered 10).
                this.m_nbTresor++;
                this.OpenDoorsTresor();
                this.PlaySound(SOUND_TRESOR, pt(mo.posCurrent), 0);
            } else {
                tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
                this.VoyageInit(tinyPoint, { x: 572, y: 436 }, 6, CHELEMENT);
            }
            trackBurst();
        }
        const takeKey = (type, icon, flag, x) => {
            if (mo.type === type && (this.m_voyageIcon !== icon || this.m_voyageChannel !== CHELEMENT) && !(this.m_blupiCle & flag)) {
                this.ObjectDelete(pt(mo.posCurrent), mo.type);
                tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
                this.VoyageInit(tinyPoint, { x, y: 418 }, icon, CHELEMENT);
                trackBurst();
            }
        };
        takeKey(TYPE_CLE1, 215, CLE_RED, 520);
        takeKey(TYPE_CLE2, 222, CLE_GREEN, 530);
        takeKey(TYPE_CLE3, 229, CLE_BLUE, 540);
        if (mo.type === TYPE_EGG && this.m_nbVies < 10 && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
            this.VoyageInit(tinyPoint, this.VoyageGetPosVie(this.m_nbVies + 1), 21, CHELEMENT);
        }
        if (mo.type === TYPE_SHIELD && !this.m_blupiShield && !this.m_blupiPower && this.m_blupiFocus) {
            this.PlaySound(SOUND_STARTSHIELD, pt(mo.posCurrent), 0);
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiShield = 1;
            this.m_blupiPower = 0;
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_blupiTimeShield = 100;
            this.m_blupiPosMagic = pt(this.m_blupiPos);
            this.m_jauges[JAUGE_POWER].SetHide(0);
        }
        if (mo.type === TYPE_POWER && !this.m_blupiShield && !this.m_blupiPower && onFoot() && !this.m_blupiSkate && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiAction = ACTION_SUCETTE;
            this.m_blupiPhase = 0;
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_blupiFocus = 0;
            this.PlaySound(SOUND_SUCETTE, end, 0);
        }
        if (mo.type === TYPE_INVERT && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiInvert = 1;
            this.m_blupiTimeShield = 100;
            this.m_blupiPosMagic = pt(this.m_blupiPos);
            this.m_jauges[JAUGE_POWER].SetHide(0);
            this.PlaySound(SOUND_INVERTSTART, end, 0);
            this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSPIN, -56, 0);
            invertBurst();
            const keyPress = this.m_keyPress;
            if (keyPress & KEY_LEFT) this.m_keyPress = (this.m_keyPress & ~KEY_LEFT) | KEY_RIGHT;
            if (keyPress & KEY_RIGHT) this.m_keyPress = (this.m_keyPress & ~KEY_RIGHT) | KEY_LEFT;
        }
        if (mo.type === TYPE_DRINK && !this.m_blupiShield && !this.m_blupiPower && !this.m_blupiCloud && !this.m_blupiHide &&
            onFoot() && !this.m_blupiSkate && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiAction = ACTION_DRINK;
            this.m_blupiPhase = 0;
            this.m_blupiShield = 0;
            this.m_blupiPower = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.PlaySound(SOUND_DRINK, end, 0);
        }
        if (mo.type === TYPE_CHARGE && !this.m_blupiShield && !this.m_blupiPower && !this.m_blupiCloud &&
            onFoot() && !this.m_blupiSkate && this.m_blupiFocus) {
            this.m_blupiAction = ACTION_CHARGE;
            this.m_blupiPhase = 0;
            this.m_blupiShield = 0;
            this.m_blupiPower = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.m_blupiCloud = 1;
            this.m_blupiTimeShield = 100;
            this.PlaySound(SOUND_CHARGE, end, 0);
            if (this.m_blupiHide) {
                this.m_blupiHide = 0;
                this.m_jauges[JAUGE_POWER].SetHide(1);
            }
        }
        if (mo.type >= TYPE_BOMBEPERSO1 && mo.type <= TYPE_BOMBEPERSO4 && this.m_blupiFocus) {
            if (mo.type - TYPE_BOMBEPERSO1 === this.m_team) {
                if (this.m_blupiPerso < 5 && this.m_blupiAction === ACTION_DOWN) {
                    this.ObjectDelete(pt(mo.posCurrent), mo.type);
                    tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
                    tinyPoint5 = { x: 465, y: 438 };
                    this.VoyageInit(tinyPoint, tinyPoint5, this.GetIconPerso(), CHBUTTON);
                }
            } else if (!this.m_blupiShield && !this.m_bSuperBlupi) {
                this.ObjectDelete(pt(mo.posCurrent), mo.type);
                this.BlupiDead(ACTION_CLEAR1, ACTION_CLEAR2);
                tinyPoint = pt(mo.posCurrent);
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                this.m_decorAction = 1;
                this.m_decorPhase = 0;
            }
        }
        if (mo.type === TYPE_DYNAMITE && this.m_blupiFocus && this.m_blupiDynamite === 0 &&
            (this.m_voyageIcon !== 252 || this.m_voyageChannel !== CHELEMENT) && this.m_blupiAction === ACTION_DOWN) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            tinyPoint = { x: mo.posCurrent.x - this.m_posDecor.x, y: mo.posCurrent.y - this.m_posDecor.y };
            tinyPoint5 = { x: 505, y: 414 };
            this.VoyageInit(tinyPoint, tinyPoint5, 252, CHELEMENT);
        }
        if (mo.type === 12 && free() && this.m_blupiFocus && this.m_blupiAction === ACTION_MARCH) {
            setPt(end, mo.posCurrent);
            if (this.m_blupiDir === DIR_LEFT && this.m_blupiPos.x > end.x) {
                end.x = this.m_blupiPos.x - 59;
                this.PlaySound(SOUND_PUSH, end, 0);
                this.m_blupiActionOuf = ACTION_OUF1b;
                this.m_blupiTimeOuf = 0;
                this.m_blupiAction = ACTION_PUSH;
                this.m_blupiPhase = 0;
            }
            if (this.m_blupiDir === DIR_RIGHT && this.m_blupiPos.x < end.x) {
                end.x = this.m_blupiPos.x + 55;
                this.PlaySound(SOUND_PUSH, end, 0);
                this.m_blupiActionOuf = ACTION_OUF1b;
                this.m_blupiTimeOuf = 0;
                this.m_blupiAction = ACTION_PUSH;
                this.m_blupiPhase = 0;
            }
            if (!this.TestPushCaisse(num, pt(end), 0)) this.m_blupiPos.x = blupiPos.x;
        }
        if ((mo.type === TYPE_GOAL || mo.type === TYPE_CLE) && this.m_blupiFocus) {
            if (this.m_goalPhase === 0) {
                if (this.m_nbTresor >= this.m_totalTresor) {
                    if (mo.type === TYPE_CLE) this.m_bFoundCle = 1;
                    stopAllMotors();
                    this.PlaySound(SOUND_ENDOK, pt(mo.posCurrent), 0);
                    this.m_blupiAction = ACTION_WIN;
                    this.m_blupiPhase = 0;
                    this.m_blupiFocus = 0;
                    this.m_blupiFront = 1;
                    this.m_blupiPos.y = mo.posCurrent.y;
                } else {
                    this.PlaySound(SOUND_ENDKO, pt(mo.posCurrent), 0);
                }
                this.m_goalPhase = 50;
            } else {
                this.m_goalPhase--;
            }
        } else {
            this.m_goalPhase = 0;
        }
    } else {
        this.m_goalPhase = 0;
    }
    const collide = { v: -1 };
    this.NetPlayerCollide(this.m_blupiPos, collide);
    num = collide.v;
    if (num !== -1 && this.m_netBlupiSec[num] === 3 && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiShield &&
        !this.m_blupiCloud && !this.m_blupiHide && !this.m_bSuperBlupi && this.m_blupiFocus) {
        this.NetStopCloud(num);
        this.m_blupiAction = 57;
        this.m_blupiPhase = 0;
        this.m_blupiSuspend = 0;
        this.m_blupiJumpAie = 0;
        this.m_blupiFocus = 0;
        this.m_blupiRestart = 0;
        if (bAirStart) this.m_blupiAir = 1;
        if (this.m_blupiHelico || this.m_blupiOver || this.m_blupiBalloon || this.m_blupiEcrase || this.m_blupiJeep ||
            this.m_blupiTank || this.m_blupiSkate) {
            if (this.m_blupiHelico) {
                tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - 2 };
                this.ObjectStart(tinyPoint, TYPE_HELICO, 0, 1);
            }
            if (this.m_blupiOver) {
                tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - 2 };
                this.ObjectStart(tinyPoint, TYPE_OVER, 0, 1);
            }
            if (this.m_blupiTransport === -1) {
                if (this.m_blupiJeep) {
                    tinyPoint = pt(this.m_blupiPos);
                    this.ObjectStart(tinyPoint, TYPE_JEEP, 0, 1);
                }
                if (this.m_blupiTank) {
                    tinyPoint = pt(this.m_blupiPos);
                    this.ObjectStart(tinyPoint, TYPE_TANK, 0, 1);
                }
                if (this.m_blupiSkate) {
                    tinyPoint = { x: this.m_blupiPos.x, y: this.m_blupiPos.y - 1 };
                    this.ObjectStart(tinyPoint, TYPE_SKATE, 0, 1);
                }
            }
            this.m_blupiHelico = 0;
            this.m_blupiOver = 0;
            this.m_blupiBalloon = 0;
            this.m_blupiEcrase = 0;
            this.m_blupiJeep = 0;
            this.m_blupiTank = 0;
            this.m_blupiSkate = 0;
            stopAllMotors();
        }
        this.PlaySound(SOUND_ELECTRO, this.m_blupiPos, 0);
    }
    if (this.m_blupiAction === ACTION_PUSH && this.m_blupiFocus) {
        num = this.CaisseInFront();
        if (num !== -1) {
            setPt(end, this.m_moveObject[num].posCurrent);
            end.x = this.m_blupiDir === DIR_LEFT ? this.m_blupiPos.x - 59 : this.m_blupiPos.x + 55;
            if (!this.TestPushCaisse(num, pt(end), 0)) this.m_blupiPos.x = blupiPos.x;
        } else {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
    }
    if (this.m_blupiAction === ACTION_POP && this.m_blupiFocus) {
        num = this.CaisseInFront();
        if (num !== -1) {
            setPt(end, this.m_moveObject[num].posCurrent);
            end.x = this.m_blupiDir === DIR_LEFT ? this.m_blupiPos.x - 59 : this.m_blupiPos.x + 55;
            if (!this.TestPushCaisse(num, pt(end), 1)) {
                this.m_blupiAction = ACTION_STOP;
                this.m_blupiPhase = 0;
            }
        } else {
            this.m_blupiAction = ACTION_STOP;
            this.m_blupiPhase = 0;
        }
    }
    if (onFoot() && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && this.m_blupiFocus) {
        if (this.m_blupiActionOuf === ACTION_OUF1a && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf > 50) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
                this.PlaySound(SOUND_OUF1, this.m_blupiPos, 0);
            }
            this.m_blupiActionOuf = 0;
        }
        if (this.m_blupiActionOuf === ACTION_OUF1b && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf > 50) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
            }
            this.m_blupiActionOuf = 0;
        }
        if (this.m_blupiAction === ACTION_OUF1b && this.m_blupiPhase === ACTION_JUMP) this.PlaySound(SOUND_OUF1, this.m_blupiPos, 0);
        if (this.m_blupiActionOuf === ACTION_OUF5 && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf > 10 && this.m_blupiTimeOuf < 50) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
            }
            this.m_blupiActionOuf = 0;
        }
        if (this.m_blupiActionOuf === ACTION_OUF3 && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf > 60) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
                this.PlaySound(SOUND_OUF3, this.m_blupiPos, 0);
            }
            this.m_blupiActionOuf = 0;
        }
        if (this.m_blupiActionOuf === ACTION_OUF4 && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf < 10) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
                this.PlaySound(SOUND_OUF4, this.m_blupiPos, 0);
            }
            this.m_blupiActionOuf = 0;
        }
        if ((this.m_blupiActionOuf === ACTION_MOCKERY || this.m_blupiActionOuf === ACTION_MOCKERYi ||
            this.m_blupiActionOuf === ACTION_MOCKERYp) && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf < 20) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
            }
            this.m_blupiActionOuf = 0;
        }
    }
    if (this.m_blupiAction === ACTION_MARCH && this.m_blupiActionOuf !== ACTION_MOCKERY &&
        this.m_blupiActionOuf !== ACTION_MOCKERYi && this.m_blupiActionOuf !== ACTION_MOCKERYp &&
        !this.m_blupiSurf && !this.m_blupiNage) {
        this.m_blupiActionOuf = 0;
    }
    if (this.m_blupiActionOuf !== 0) this.m_blupiTimeOuf++;
    if (this.m_blupiTimeMockery > 0) this.m_blupiTimeMockery--;
    if (this.m_blupiPos.x - 30 > this.m_blupiPosHelico.x || this.m_blupiPos.x + 30 < this.m_blupiPosHelico.x ||
        this.m_blupiPos.y - 30 > this.m_blupiPosHelico.y || this.m_blupiPos.y + 30 < this.m_blupiPosHelico.y) {
        this.m_blupiPosHelico.x = -1;
    }
    if (this.m_blupiTimeFire > 0) this.m_blupiTimeFire--;
    if (this.m_blupiAction === ACTION_TELEPORTE && this.m_blupiPhase === 128) {
        const blupiPos2 = { x: 0, y: 0 };
        if (this.SearchTeleporte(this.m_blupiPos, blupiPos2)) {
            this.m_blupiPos = pt(blupiPos2);
            this.ObjectStart(pt(this.m_blupiPos), TYPE_MAGICTRACK, 20, 0);
            this.ObjectStart(pt(this.m_blupiPos), TYPE_MAGICTRACK, -20, 0);
        }
        this.m_blupiFocus = 1;
        this.m_blupiPosHelico = pt(this.m_blupiPos);
    }
    if (this.m_blupiAction === ACTION_SWITCH && this.m_blupiPhase === 10) {
        this.m_blupiAction = ACTION_STOP;
        this.m_blupiPhase = 0;
        this.m_blupiFocus = 1;
    }
    const a = this.m_blupiAction, ph = this.m_blupiPhase;
    if ((a === ACTION_CLEAR1 && ph === 70) || (a === ACTION_CLEAR2 && ph === 100) || (a === ACTION_CLEAR3 && ph === 70) ||
        (a === ACTION_CLEAR4 && ph === 110) || (a === ACTION_CLEAR5 && ph === 90) || (a === ACTION_CLEAR6 && ph === 90) ||
        (a === ACTION_CLEAR7 && ph === 90) || (a === ACTION_CLEAR8 && ph === 90) || (a === ACTION_DROWN && ph === 90) ||
        (a === ACTION_GLU && ph === 100) || (a === 57 && ph === 90)) {
        if (this.m_nbVies > 0) {
            this.m_blupiAction = ACTION_HIDE;
            this.m_blupiIcon = -1;
            this.m_blupiPhase = 0;
            if (this.m_blupiRestart || this.m_bMulti) this.m_blupiPos = pt(this.m_blupiValidPos);
            blupiPos = this.GetPosDecor(this.m_blupiPos);
            tinyPoint = { x: this.m_blupiPos.x - blupiPos.x, y: this.m_blupiPos.y - blupiPos.y };
            this.VoyageInit(this.VoyageGetPosVie(this.m_nbVies), tinyPoint, 48, this.GetBlupiChannelStandard());
            this.NetSendBarePacket(PK_DIE, this.m_nbVies);
        } else {
            this.m_nbVies = -1;
            this.m_term = -1;
            this.DoorsLost();
            this.NetSendBarePacket(PK_LOST, 0);
        }
        this.m_blupiFront = 0;
    }
    if (this.m_bMulti && this.m_blupiAction !== ACTION_WIN) {
        let count = 0;
        for (num = 0; num < MAXNETPLAYER; num++) if (this.m_pNetwork.m_players[num].bIsPresent) count++;
        if (count < 2) {
            stopAllMotors();
            this.PlaySound(14, pt(this.m_moveObject[num].posCurrent), 0);
            this.m_blupiAction = ACTION_WIN;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiFront = 1;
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
            this.m_blupiShield = 0;
            this.m_blupiPower = 0;
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_blupiInvert = 0;
            this.m_blupiBalloon = 0;
            this.m_blupiEcrase = 0;
            str = LoadString(287, 100);
            this.NotifPush(str);
        }
    }
    num3 = this.m_dimDecor.y === 0 ? LYIMAGE : DIMOBJY * MAXCELY;
    if (this.m_blupiPos.y >= num3 + 1 && this.m_blupiPos.y <= num3 + 40) this.PlaySound(SOUND_FALL, this.m_blupiPos, 0);
    if (this.m_blupiPos.y > num3 + 1000) {
        this.m_term = -1;
        this.DoorsLost();
        this.NetSendBarePacket(PK_LOST, 0);
    }
    if (this.m_blupiAction === ACTION_WIN && this.m_blupiPhase === 70) {
        if (this.m_bPrivate) this.m_term = 1;
        else if (this.m_mission === 1) this.m_term = 199;
        else if (this.m_mission === 199) this.m_term = -2;
        else if (this.m_bFoundCle) {
            this.OpenGoldsWin();
            this.m_term = 1;
        } else {
            this.OpenDoorsWin();
            this.m_term = ((this.m_mission / 10) | 0) * 10;
        }
    }
    if (this.m_blupiAction === ACTION_BYE && this.m_blupiPhase === 50) {
        num = this.IsWorld(this.m_blupiPos);
        if (num !== -1) {
            if (this.m_mission === 1) this.m_term = num * 10;
            else if (num === 199) this.m_term = 1;
            else this.m_term = ((this.m_mission / 10) | 0) * 10 + num;
        }
    }
    if (lastBlupiAction === ACTION_MOCKERY && this.m_blupiAction !== ACTION_MOCKERY) {
        this.StopSound(SOUND_MOCKERY);
        this.NetStopSound(SOUND_MOCKERY);
    }
    if (lastBlupiAction === ACTION_MOCKERYi && this.m_blupiAction !== ACTION_MOCKERYi) {
        this.StopSound(SOUND_MOCKERY);
        this.NetStopSound(SOUND_MOCKERY);
    }
    if (lastBlupiAction === ACTION_MOCKERYp && this.m_blupiAction !== ACTION_MOCKERYp) {
        this.StopSound(SOUND_OUF2);
        this.NetStopSound(SOUND_OUF2);
    }
    // The same left-to-right evaluation as the C (the Is* calls have side effects on tinyPoint only).
    if (this.m_blupiFocus && !this.m_blupiAir &&
        (!this.m_blupiHelico || this.BlupiIsGround()) && (!this.m_blupiOver || this.BlupiIsGround()) &&
        !this.m_blupiBalloon && !this.m_blupiEcrase && !this.m_blupiShield && !bIsOpen && !bIsOpen2 &&
        this.m_blupiTransport === -1 && !this.IsLave(this.m_blupiPos) && !this.IsPiege(this.m_blupiPos) &&
        !this.IsGoutte(this.m_blupiPos, 1) && !this.IsScie(this.m_blupiPos) && !this.IsSwitch(this.m_blupiPos, tinyPoint) &&
        !this.IsBridge(this.m_blupiPos, tinyPoint) && this.IsTeleporte(this.m_blupiPos) === -1 &&
        !this.IsBlitz(this.m_blupiPos, 1) && !this.IsTemp(this.m_blupiPos) && !this.IsBalleTraj(this.m_blupiPos) &&
        !this.IsMoveTraj(this.m_blupiPos)) {
        if (this.m_blupiFifoNb > 0) this.m_blupiValidPos = pt(this.m_blupiFifoPos[0]);
        this.BlupiAddFifo(pt(this.m_blupiPos));
    }
    end.x = this.m_blupiPos.x + this.m_scrollAdd.x;
    end.y = this.m_blupiPos.y + this.m_scrollAdd.y;
    const num28 = Math.abs(this.m_scrollPoint.x - end.x);
    const num29 = Math.abs(this.m_scrollPoint.y - end.y);
    num4 = SCROLL_SPEED;
    if (num28 > SCROLL_MARGX * 2) num4 += ((num28 - SCROLL_MARGX * 2) / 4) | 0;
    if (num29 > SCROLL_MARGY * 2) num4 += ((num29 - SCROLL_MARGY * 2) / 4) | 0;
    if (this.m_scrollPoint.x < end.x) {
        this.m_scrollPoint.x += num4;
        if (this.m_scrollPoint.x >= end.x) this.m_scrollPoint.x = end.x;
    }
    if (this.m_scrollPoint.x > end.x) {
        this.m_scrollPoint.x -= num4;
        if (this.m_scrollPoint.x <= end.x) this.m_scrollPoint.x = end.x;
    }
    if (this.m_scrollPoint.y < end.y) {
        this.m_scrollPoint.y += num4;
        if (this.m_scrollPoint.y >= end.y) this.m_scrollPoint.y = end.y;
    }
    if (this.m_scrollPoint.y > end.y) {
        this.m_scrollPoint.y -= num4;
        if (this.m_scrollPoint.y <= end.y) this.m_scrollPoint.y = end.y;
    }
    if ((this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) &&
        this.m_blupiAction !== ACTION_CLEAR2 && this.m_blupiAction !== ACTION_CLEAR3) {
        this.m_posDecor = this.GetPosDecor(this.m_scrollPoint);
    }
    if (this.m_time % 4 === 0) this.AdaptMotorVehicleSound(this.m_blupiPos);
    this.VoyageStep();
    this.m_lastKeyPress = this.m_keyPress;
};

/** SB2: Blupi dies (one action, or either of two at random). */
P.BlupiDead = function (action1, action2) {
    if (action2 === -1) this.m_blupiAction = action1;
    else this.m_blupiAction = rand() % 2 === 0 ? action1 : action2;
    this.m_blupiPhase = 0;
    this.m_blupiFocus = 0;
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
    this.m_blupiRestart = 0;
    this.m_blupiActionOuf = 0;
    this.m_jauges[JAUGE_AIR].SetHide(1);
    this.m_jauges[JAUGE_POWER].SetHide(1);
    this.StopSound(SOUND_HELICOHIGH);
    this.StopSound(SOUND_HELICOLOW);
    this.StopSound(SOUND_JEEPHIGH);
    this.StopSound(SOUND_JEEPLOW);
    const screen = () => ({ x: this.m_blupiPos.x - this.m_posDecor.x, y: this.m_blupiPos.y - this.m_posDecor.y });
    if (this.m_blupiAction === ACTION_CLEAR2) {
        const pos2 = screen();
        pos2.y -= 300;
        this.VoyageInit(screen(), pos2, 230, CHELEMENT);
        this.PlaySound(SOUND_ANGEL, this.m_blupiPos, 0);
    }
    if (this.m_blupiAction === ACTION_CLEAR3) {
        const pos2 = screen();
        pos2.y -= 2000;
        this.VoyageInit(screen(), pos2, 40, CHELEMENT);
        this.PlaySound(SOUND_ANGEL, this.m_blupiPos, 0);
    }
    if (this.m_blupiAction === ACTION_CLEAR4) {
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, -70, 0);
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, 20, 0);
        this.ObjectStart(pt(this.m_blupiPos), TYPE_INVERTSTART, -20, 0);
        this.PlaySound(75, this.m_blupiPos, 0);
    }
};

/** m_term when mission 1 (the first hub) is won: 99 (Speedy Eggbert SE Valueware: -2, the end). */
P.FirstHubWinTerm = function () { return 99; };

/** The mission whose win ends the game (m_term -2): 99 (the Speedy Eggbert Demo: 40). */
P.FinalMission = function () { return 99; };

/** The decor's shake after some explosions (absent in the June 1998 demo). */
P.ShakeDecor = function () {
    this.m_decorAction = 1;
    this.m_decorPhase = 0;
};

/** When a swimming Blupi breathes out a bubble (the June 1998 demo: every 100 ticks, at 0 and 38). */
P.SwimBlupTime = function () { return this.m_time % 70 === 0 || this.m_time % 70 === 28; };

P.GetPosDecor = function (pos) {
    const result = { x: 0, y: 0 };
    if (this.m_dimDecor.x === 0) {
        result.x = 0;
    } else {
        result.x = pos.x - LXIMAGE / 2;
        if (result.x < 0) result.x = 0;
        if (result.x > MAXCELX * DIMOBJX - LXIMAGE) result.x = MAXCELX * DIMOBJX - LXIMAGE;
    }
    if (this.m_dimDecor.y === 0) {
        result.y = 0;
        return result;
    }
    result.y = pos.y - LYIMAGE / 2;
    if (result.y < 0) result.y = 0;
    if (result.y > MAXCELY * DIMOBJY - LYIMAGE) result.y = MAXCELY * DIMOBJY - LYIMAGE;
    return result;
};

P.BlupiAddFifo = function (pos) {
    if (this.m_blupiFifoNb < 10) {
        if (this.m_blupiFifoNb > 0 && pos.x === this.m_blupiFifoPos[this.m_blupiFifoNb - 1].x &&
            pos.y === this.m_blupiFifoPos[this.m_blupiFifoNb - 1].y) return;
        this.m_blupiFifoPos[this.m_blupiFifoNb] = pt(pos);
        this.m_blupiFifoNb++;
        return;
    }
    if (pos.x === this.m_blupiFifoPos[9].x && pos.y === this.m_blupiFifoPos[9].y) return;
    for (let i = 0; i < 9; i++) this.m_blupiFifoPos[i] = pt(this.m_blupiFifoPos[i + 1]);
    this.m_blupiFifoPos[9] = pt(pos);
};

/** Whether a rectangle meets the decor's solid quarters (or a box, with bCaisse); SB2 keeps the icon met. */
P.DecorDetect = function (rect, bCaisse = 1) {
    this.m_detectIcon = -1;
    if (rect.left < 0 || rect.top < 0) return 1;
    let num = this.m_dimDecor.x === 0 ? 640 : 6400;
    if (rect.right > num) return 1;
    if (this.m_blupiHelico || this.m_blupiOver || this.m_blupiBalloon || this.m_blupiEcrase || this.m_blupiNage || this.m_blupiSurf) {
        num = this.m_dimDecor.y === 0 ? 480 : 6400;
        if (rect.bottom > num) return 1;
    }
    const num2 = (rect.left / 16) | 0;
    const num3 = ((rect.right + 16 - 1) / 16) | 0;
    const num4 = (rect.top / 16) | 0;
    const num5 = ((rect.bottom + 16 - 1) / 16) | 0;
    const temp = ((this.m_time / 4) | 0) % 20 < 18;
    for (let i = num4; i <= num5; i++) {
        for (let j = num2; j <= num3; j++) {
            let num6 = (j / 4) | 0;
            let num7 = (i / 4) | 0;
            if (num6 >= 0 && num6 < 100 && num7 >= 0 && num7 < 100) {
                const icon = this.m_decor[num6 * MAXCELY + num7];
                if (icon >= 0 && icon < MAXQUART && (!this.m_blupiHelico || icon !== 214) && (!this.m_blupiOver || icon !== 214) &&
                    (icon !== 324 || temp)) {
                    num6 = j % 4;
                    num7 = i % 4;
                    if (table_decor_quart[icon * 16 + num7 * 4 + num6] !== 0) {
                        const l = j * 16, t = i * 16;
                        if (rectsMeet(l, t, l + 16, t + 16, rect)) {
                            this.m_detectIcon = icon;
                            return 1;
                        }
                    }
                }
            }
        }
    }
    if (!bCaisse) return 0;
    for (let k = 0; k < this.m_nbRankCaisse; k++) {
        const num8 = this.m_rankCaisse[k];
        const p = this.m_moveObject[num8].posCurrent;
        if (rectsMeet(p.x, p.y, p.x + 64, p.y + 64, rect)) {
            this.m_detectIcon = this.m_moveObject[num8].icon;
            return 1;
        }
    }
    return 0;
};

/** IntersectRect's result for src = (l, t, r, b) and a rectangle. */
function rectsMeet(l, t, r, b, rect) {
    if (l >= r || t >= b || rect.left >= rect.right || rect.top >= rect.bottom) return false;
    return Math.max(l, rect.left) < Math.min(r, rect.right) && Math.max(t, rect.top) < Math.min(b, rect.bottom);
}

/** Moves end back to the last free position on the way from start (end is POINT*). */
P.TestPath = function (rect, start, end) {
    start = pt(start);
    const num = Math.abs(end.x - start.x);
    const num2 = Math.abs(end.y - start.y);
    const tinyPoint = pt(start);
    const rect2 = { left: 0, top: 0, right: 0, bottom: 0 };
    const blocked = (i, j) => {
        rect2.left = rect.left + i;
        rect2.right = rect.right + i;
        rect2.top = rect.top + j;
        rect2.bottom = rect.bottom + j;
        return this.DecorDetect(rect2);
    };
    if (num > num2) {
        if (end.x > start.x) {
            for (let i = 0; i <= num; i++) {
                const j = ((i * (end.y - start.y)) / num) | 0;
                if (blocked(i, j)) { end.x = tinyPoint.x; end.y = tinyPoint.y; return 0; }
                tinyPoint.x = start.x + i;
                tinyPoint.y = start.y + j;
            }
        }
        if (end.x < start.x) {
            for (let i = 0; i >= -num; i--) {
                const j = ((i * (start.y - end.y)) / num) | 0;
                if (blocked(i, j)) { end.x = tinyPoint.x; end.y = tinyPoint.y; return 0; }
                tinyPoint.x = start.x + i;
                tinyPoint.y = start.y + j;
            }
        }
    } else {
        if (end.y > start.y) {
            for (let j = 0; j <= num2; j++) {
                const i = ((j * (end.x - start.x)) / num2) | 0;
                if (blocked(i, j)) { end.x = tinyPoint.x; end.y = tinyPoint.y; return 0; }
                tinyPoint.x = start.x + i;
                tinyPoint.y = start.y + j;
            }
        }
        if (end.y < start.y) {
            for (let j = 0; j >= -num2; j--) {
                const i = ((j * (start.x - end.x)) / num2) | 0;
                if (blocked(i, j)) { end.x = tinyPoint.x; end.y = tinyPoint.y; return 0; }
                tinyPoint.x = start.x + i;
                tinyPoint.y = start.y + j;
            }
        }
    }
    return 1;
};

P.MoveObjectPollution = function () {
    const pos = pt(this.m_blupiPos);
    let bPollution = 0;
    const offset = { x: 0, y: 0 };
    let speed = 20;
    const t = this.m_time;
    if (this.m_blupiAction === ACTION_TURN) return;
    if (this.m_blupiHelico) {
        if (this.m_blupiVitesse.y < -5) {
            if (![0, 2, 5, 8, 10, 11, 16, 18].includes(t % 20)) return;
        } else if (this.m_blupiVitesse.x === 0) {
            if (![0, 12, 30].includes(t % 50)) return;
        } else if (![0, 3, 5, 11, 15].includes(t % 20)) {
            return;
        }
        offset.x = 22;
        bPollution = 1;
    }
    if (this.m_blupiOver) {
        if (!(this.m_keyPress & (KEY_JUMP | KEY_UP))) {
            if (![0, 12, 30].includes(t % 50)) return;
            speed = 20;
            offset.x = 30;
        } else {
            if (![0, 2, 5, 8, 11, 13, 14, 18].includes(t % 20)) return;
            speed = 58;
            offset.x = Random(-10, 10);
            offset.y = 22;
        }
        bPollution = 1;
    }
    const ph = this.m_blupiPhase;
    if (this.m_blupiJeep) {
        if (this.m_blupiVitesse.x === 0) {
            if (![0, 12, 20, 35].includes(ph % 50)) return;
        } else if (![0, 3, 5, 11, 15].includes(ph % 20)) {
            return;
        }
        offset.x = 32;
        bPollution = 1;
    }
    if (this.m_blupiTank) {
        if (this.m_blupiVitesse.x === 0) {
            if (![0, 15, 28].includes(ph % 50)) return;
        } else if (![0, 4, 12].includes(ph % 20)) {
            return;
        }
        offset.x = 35;
        bPollution = 1;
    }
    if (!bPollution) return;
    if (this.m_blupiDir === DIR_RIGHT) {
        pos.x -= offset.x - 5;
        if (speed < 50) speed = -speed;
    } else {
        pos.x += offset.x;
    }
    pos.y += offset.y;
    this.ObjectStart(pos, TYPE_POLLUTION, speed, 1);
};

P.MoveObjectPlouf = function (pos) {
    for (let i = 0; i < MAXMOVEOBJECT; i++) if (this.m_moveObject[i].type === TYPE_PLOUF) return;
    pos = pt(pos);
    pos.y -= 45;
    this.PlaySound(SOUND_PLOUF, pos, 0);
    this.ObjectStart(pos, TYPE_PLOUF, 0, 1);
};

P.MoveObjectTiplouf = function (pos) {
    for (let i = 0; i < MAXMOVEOBJECT; i++) if (this.m_moveObject[i].type === TYPE_TIPLOUF) return;
    pos = pt(pos);
    if (this.m_blupiDir === DIR_RIGHT) pos.x += 5;
    else pos.x -= 5;
    pos.y -= 45;
    this.PlaySound(SOUND_TIPLOUF, pos, 0);
    this.ObjectStart(pos, TYPE_TIPLOUF, 0, 1);
};

P.MoveObjectBlup = function (pos) {
    this.PlaySound(SOUND_BLUP, pos, 0);
    pos = pt(pos);
    pos.y -= 20;
    let num = 0;
    const tinyPoint = pt(pos);
    while (tinyPoint.y > 0) {
        const icon = this.m_decor[(((tinyPoint.x + 16) / DIMOBJX) | 0) * MAXCELY + ((tinyPoint.y / DIMOBJY) | 0)];
        if (icon !== 91 && icon !== 92) break;
        num++;
        tinyPoint.y -= DIMOBJY;
    }
    num--;
    if (num <= 0) return;
    const num2 = this.MoveObjectFree();
    if (num2 === -1) return;
    const mo = this.m_moveObject[num2];
    mo.type = TYPE_BLUP;
    mo.phase = 0;
    mo.posCurrent.x = pos.x;
    mo.posCurrent.y = pos.y;
    mo.posStart = mo.posCurrent;
    mo.posEnd.x = pos.x;
    mo.posEnd.y = pos.y - num * DIMOBJY;
    mo.timeStopStart = 0;
    mo.stepAdvance = num * 10;
    mo.step = STEP_ADVANCE;
    mo.time = 0;
    this.MoveObjectStepIcon(num2);
};

P.IsWorld = function (pos) {
    const x = pos.x + 30, y = pos.y + 30;
    if (x < 0 || x >= 6400 || y < 0 || y >= 6400) return -1;
    const icon = this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)];
    if (icon >= 158 && icon <= 165) return icon - 157;
    if (icon >= 166 && icon <= 173) return icon - 165;
    if (icon === 309 || icon === 310) return 9;
    if (icon >= 411 && icon <= 415) return icon - 401;
    if (icon >= 416 && icon <= 420) return icon - 406;
    if (icon >= 174 && icon <= 181) return icon - 173;
    if (icon === 184) return 199;
    return -1;
};

/** SB2: a switch turns the saws of its row on or off. */
P.ActiveSwitch = function (bState, celIn) {
    const cel = pt(celIn);
    let pos = { x: cel.x * DIMOBJX, y: cel.y * DIMOBJY };
    this.ModifDecor(pos, bState ? 384 : 385);
    this.PlaySound(bState ? 77 : 76, pos, 0);
    cel.x -= 20;
    for (let i = 0; i < 41; i++) {
        if (cel.x >= 0 && cel.x < 100 && this.m_decor[cel.x * MAXCELY + cel.y] === (bState ? 379 : 378)) {
            pos = { x: cel.x * DIMOBJX, y: cel.y * DIMOBJY };
            this.ModifDecor(pos, bState ? 378 : 379);
        }
        cel.x++;
    }
};

P.GetTypeBarre = function (pos) {
    const pos2 = pt(pos);
    const x = pos.x + 30, y = pos.y + 22;
    if (y % 64 > 44) return 0;
    if (x < 0 || x >= 6400 || y < 0 || y >= 6400) return 0;
    let icon = this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)];
    if (icon !== 138 && icon !== 202) return 0;
    if (y >= 6336) return 1;
    icon = this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0) + 1];
    if (!this.IsPassIcon(icon)) return 2;
    const rect = this.BlupiRect(pos2);
    rect.top = pos2.y + 60 - 2;
    rect.bottom = pos2.y + 60 - 1;
    if (this.DecorDetect(rect, 1)) return 2;
    return 1;
};

const cellIcon = (decor, x, y) => decor.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)];
const inWorld = (x, y) => x >= 0 && x < 6400 && y >= 0 && y < 6400;

P.IsPiege = function (pos) {
    const x = pos.x + ((DIMBLUPIX / 2) | 0), y = pos.y + DIMBLUPIY;
    if (x % 64 < 15 || x % 64 > 49 || !inWorld(x, y)) return 0;
    return cellIcon(this, x, y) === 373 ? 1 : 0;
};

P.IsGoutte = function (pos, bAlways) {
    const x = pos.x + ((DIMBLUPIX / 2) | 0), y = pos.y;
    if (x % 64 < 15 || x % 64 > 49) return 0;
    if (!inWorld(x, y)) return 0;
    const icon = cellIcon(this, x, y);
    if (bAlways) return icon === 404 || icon === 410 ? 1 : 0;
    return icon === 404 ? 1 : 0;
};

P.IsScie = function (pos) {
    const x = pos.x + ((DIMBLUPIX / 2) | 0), y = pos.y;
    if (x % 64 < 4 || x % 64 > 60 || !inWorld(x, y)) return 0;
    return cellIcon(this, x, y) === 378 ? 1 : 0;
};

/** outCelSwitch is a POINT object the function fills. */
P.IsSwitch = function (pos, outCelSwitch) {
    if (pos.x % DIMOBJX > 6) return 0;
    const x = pos.x + ((DIMBLUPIX / 2) | 0), y = pos.y;
    if (x < 0 || x >= DIMOBJX * MAXCELX || y < 0 || y >= DIMOBJY * MAXCELY) return 0;
    outCelSwitch.x = (x / DIMOBJX) | 0;
    outCelSwitch.y = (y / DIMOBJY) | 0;
    const icon = cellIcon(this, x, y);
    return icon === 384 || icon === 385 ? 1 : 0;
};

P.IsEcraseur = function (pos) {
    if (((this.m_time / 3) | 0) % 10 > 2) return 0;
    const x = pos.x + 30, y = pos.y;
    if (!inWorld(x, y)) return 0;
    return cellIcon(this, x, y) === 317 ? 1 : 0;
};

P.IsBlitz = function (pos, bAlways) {
    const x = pos.x + 30, y = pos.y;
    if (!inWorld(x, y)) return 0;
    const tinyPoint = { x: (x / DIMOBJX) | 0, y: (y / DIMOBJY) | 0 };
    if (this.m_decor[tinyPoint.x * MAXCELY + tinyPoint.y] !== 305) return 0;
    if (bAlways) return 1;
    return this.BlitzActif(tinyPoint);
};

P.IsTemp = function (pos) {
    const x = pos.x + 30, y = pos.y + 60;
    if (!inWorld(x, y)) return 0;
    return cellIcon(this, x, y) === 324 ? 1 : 0;
};

/** outCelBridge is a POINT object the function fills. */
P.IsBridge = function (pos, outCelBridge) {
    const x = pos.x + 30;
    let y = pos.y + 60;
    if (inWorld(x, y) && cellIcon(this, x, y) === 364) {
        outCelBridge.x = (x / DIMOBJX) | 0;
        outCelBridge.y = (y / DIMOBJY) | 0;
        return 1;
    }
    y -= 60;
    if (inWorld(x, y) && cellIcon(this, x, y) === 364) {
        outCelBridge.x = (x / DIMOBJX) | 0;
        outCelBridge.y = (y / DIMOBJY) | 0;
        return 1;
    }
    return 0;
};

/** outCelPorte is a POINT object the function fills; returns the door's icon or -1. */
P.IsDoor = function (pos, outCelPorte) {
    const num = this.m_blupiDir === 1 ? -60 : 60;
    let x = pos.x + 30;
    const y = pos.y;
    for (let i = 0; i < 2; i++) {
        if (x >= 0 && x < DIMOBJX * MAXCELX && y >= 0 && y < DIMOBJY * MAXCELY) {
            const icon = cellIcon(this, x, y);
            if (icon >= 334 && icon <= 336) {
                outCelPorte.x = (x / DIMOBJX) | 0;
                outCelPorte.y = (y / DIMOBJY) | 0;
                return icon;
            }
        }
        x += num;
    }
    return -1;
};

P.IsTeleporte = function (pos) {
    if (pos.x % DIMOBJX > 6) return -1;
    const x = pos.x + 30, y = pos.y - 60;
    if (x < 0 || x >= DIMOBJX * MAXCELX || y < 0 || y >= DIMOBJY * MAXCELY) return -1;
    const icon = cellIcon(this, x, y);
    if (icon >= 330 && icon <= 333) return icon;
    return -1;
};

/** newpos is a POINT object the function fills. */
P.SearchTeleporte = function (pos, newpos) {
    const num = this.IsTeleporte(pos);
    if (num === -1) return 0;
    for (let i = 0; i < 100; i++) {
        for (let j = 0; j < 100; j++) {
            if (num === this.m_decor[i * MAXCELY + j]) {
                newpos.x = i * 64;
                newpos.y = j * 64 + 60;
                if (newpos.x < pos.x - 40 || newpos.x > pos.x + 40 || newpos.y < pos.y - 40 || newpos.y > pos.y + 40) return 1;
            }
        }
    }
    return 0;
};

P.IsLave = function (pos) {
    const x = pos.x + ((DIMBLUPIX / 2) | 0), y = pos.y;
    if (x < 0 || x >= 6400 || y < 0 || y >= 6400) return 0;
    return this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)] === 68 ? 1 : 0;
};

P.IsRessort = function (pos) {
    const x = pos.x + 30, y = pos.y + 60;
    if (x < 0 || x >= 6400 || y < 0 || y >= 6400) return 0;
    return this.m_decor[((x / DIMOBJX) | 0) * MAXCELY + ((y / DIMOBJY) | 0)] === 211 ? 1 : 0;
};

P.IsSurfWater = function (pos) {
    if (pos.y % DIMOBJY >= DIMOBJY - BLUPISURF) {
        const x = ((pos.x + ((DIMBLUPIX / 2) | 0)) / DIMOBJX) | 0;
        const icon2 = this.m_decor[x * MAXCELY + (((pos.y + BLUPISURF) / DIMOBJY) | 0)];
        if (this.m_decor[x * MAXCELY + ((pos.y / DIMOBJY) | 0)] !== 92 && icon2 === 92) return 1;
    }
    return 0;
};

P.IsDeepWater = function (pos) {
    const y = (pos.y / DIMOBJY) | 0;
    const x = ((pos.x + 30) / DIMOBJX) | 0;
    const icon = this.m_decor[x * MAXCELY + y];
    return icon === 91 || icon === 92 ? 1 : 0;
};

P.IsOutWater = function (pos) {
    const icon = this.m_decor[(((pos.x + ((DIMBLUPIX / 2) | 0)) / DIMOBJX) | 0) * MAXCELY + (((pos.y + ((DIMBLUPIY / 2) | 0)) / DIMOBJY) | 0)];
    if (icon === 91 || icon === 92) return 0;
    return this.IsPassIcon(icon);
};

P.IsPassIcon = function (icon) {
    if (icon === 324 && ((this.m_time / 4) | 0) % 20 >= 18) return 1;
    if (icon >= 0 && icon < MAXQUART) {
        for (let i = 0; i < 16; i++) if (table_decor_quart[icon * 16 + i] !== 0) return 0;
    }
    return 1;
};

P.IsBlocIcon = function (icon) {
    if (icon < 0 || icon >= MAXQUART) return 0;
    if (icon === 324 && ((this.m_time / 4) | 0) % 20 < 18) return 1;
    for (let i = 0; i < 16; i++) if (table_decor_quart[icon * 16 + i] === 0) return 0;
    return 1;
};

/** SB2: the cells a bullet or a moving object crossed (no restart point there). */
P.FlushBalleTraj = function () { this.m_balleTraj.fill(0); };
P.SetBalleTraj = function (cel) {
    if (!this.IsValidCel(cel)) return;
    this.m_balleTraj[((cel.x / 8) | 0) + cel.y * TRAJBYTEX] |= 1 << (cel.x & 7);
};
P.IsBalleTraj = function (pos) {
    const cel = { x: ((pos.x + ((DIMOBJX / 2) | 0)) / DIMOBJX) | 0, y: ((pos.y + ((DIMOBJY / 2) | 0)) / DIMOBJY) | 0 };
    if (this.IsValidCel(cel)) return this.m_balleTraj[cel.y * TRAJBYTEX + ((cel.x / 8) | 0)] & (1 << (cel.x & 7));
    return 0;
};
P.FlushMoveTraj = function () { this.m_moveTraj.fill(0); };
P.SetMoveTraj = function (cel) {
    if (!this.IsValidCel(cel)) return;
    this.m_moveTraj[cel.y * TRAJBYTEX + ((cel.x / 8) | 0)] |= 1 << (cel.x & 7);
};
P.IsMoveTraj = function (pos) {
    const cel = { x: ((pos.x + ((DIMOBJX / 2) | 0)) / DIMOBJX) | 0, y: ((pos.y + ((DIMOBJY / 2) | 0)) / DIMOBJY) | 0 };
    if (this.IsValidCel(cel)) return this.m_moveTraj[cel.y * TRAJBYTEX + ((cel.x / 8) | 0)] & (1 << (cel.x & 7));
    return 0;
};

P.SearchDistRight = function (pos, dir, type) {
    let num = 0;
    if (type === TYPE_POLLUTION || type === TYPE_TRESORTRACK || type === TYPE_INVERTSTART || type === TYPE_INVERTSTOP ||
        type === TYPE_INVERTSPIN || type === TYPE_EXPLO8) return 500;
    const cel = { x: ((pos.x + ((DIMOBJX / 2) | 0)) / DIMOBJX) | 0, y: ((pos.y + ((DIMOBJY / 2) | 0)) / DIMOBJY) | 0 };
    while (this.IsValidCel(cel) && !this.IsBlocIcon(this.m_decor[cel.x * MAXCELY + cel.y])) {
        if (type === TYPE_BALLE) this.SetBalleTraj(cel);
        num += DIMOBJX;
        cel.x += dir.x;
        cel.y += dir.y;
    }
    if ((type === TYPE_GLU || type === TYPE_ELECTRO) && num >= DIMOBJX) num -= DIMOBJX;
    if (type === TYPE_BALLE && num >= 10) num -= 10;
    return num;
};

P.IsVentillo = function (pos) {
    let num = 0;
    let flag = 0;
    const tinyPoint = { x: 0, y: 0 };
    pos = { x: pos.x + 30, y: pos.y + 30 };
    if (pos.x < 0 || pos.x >= 6400 || pos.y < 0 || pos.y >= 6400) return 0;
    const icon = this.m_decor[((pos.x / DIMOBJX) | 0) * MAXCELY + ((pos.y / DIMOBJY) | 0)];
    if (icon < 126 || icon > 137) return 0;
    if (icon === 126) {
        if (pos.x % 64 <= 16) flag = 1;
        tinyPoint.x = -64; tinyPoint.y = 0;
        num = 110;
    }
    if (icon === 129) {
        if (pos.x % 64 >= 48) flag = 1;
        tinyPoint.x = 64; tinyPoint.y = 0;
        num = 114;
    }
    if (icon === 132) {
        if (pos.y % 64 <= 32) flag = 1;
        tinyPoint.x = 0; tinyPoint.y = -64;
        num = 118;
    }
    if (icon === 135) {
        if (pos.y % 64 >= 48) flag = 1;
        tinyPoint.x = 0; tinyPoint.y = 64;
        num = 122;
    }
    if (!flag) return 0;
    this.ModifDecor(pt(pos), -1);
    for (;;) {
        pos.x += tinyPoint.x;
        pos.y += tinyPoint.y;
        if (num !== this.decorAt(pos.x, pos.y)) break;
        this.ModifDecor(pt(pos), -1);
        if (pos.x < 0 || pos.x >= 6400 || pos.y < 0 || pos.y >= 6400) break;
    }
    return 1;
};

// --- SB2 animation and collision helpers (games/sb2/src/decblupi.cpp, binary definition order) ---

P.BlupiSearchIcon = function () {
    let i = 0;
    let phase;
    let action = this.m_blupiAction;
    let icon = 2;
    if (this.m_blupiVent && !this.m_blupiHelico && !this.m_blupiOver) {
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
    if (this.m_blupiOver) {
        if (action === ACTION_STOP) action = ACTION_STOPOVER;
        if (action === ACTION_MARCH) action = ACTION_MARCHOVER;
        if (action === ACTION_TURN) action = ACTION_TURNOVER;
        if (action === ACTION_ADVANCE) action = ACTION_STOPOVER;
        if (action === ACTION_RECEDE) action = ACTION_STOPOVER;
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
        if (action === ACTION_TURNAIR) action = ACTION_TURNSKATE;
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
    if (this.m_blupiBalloon) action = ACTION_BALLOON;
    if (this.m_blupiEcrase) {
        if (action === ACTION_STOP) action = ACTION_STOPECRASE;
        if (action === ACTION_MARCH) action = ACTION_MARCHECRASE;
        if (action === ACTION_TURN) action = ACTION_MARCHECRASE;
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
    for (; table_blupi[i] !== 0; i += table_blupi[i + 1] + 3) {
        if (action === table_blupi[i]) {
            if (table_blupi[i + 2] === 0 || this.m_blupiPhase <= table_blupi[i + 2]) icon = this.m_blupiPhase % table_blupi[i + 1];
            else icon = table_blupi[i + 2];
            icon = table_blupi[i + 3 + icon];
            break;
        }
    }
    if (action === ACTION_CLEAR1 || action === ACTION_CLEAR2 || action === ACTION_CLEAR3 || action === ACTION_GLU ||
        (action === 57 && icon < 0x10a)) {
        this.m_blupiChannel = CHELEMENT;
    } else {
        this.m_blupiChannel = 2;
    }
    let dir = this.m_blupiDir;
    if (this.m_blupiInvert) {
        if (this.m_blupiDir === DIR_RIGHT) dir = DIR_LEFT;
        if (this.m_blupiDir === DIR_LEFT) dir = DIR_RIGHT;
    }
    if (dir === DIR_LEFT && this.m_blupiChannel === 2) {
        if (action === ACTION_STOPSUSPEND) {
            if (icon === 0x90) icon = 0x9e;
            if (icon === 0x8f) icon = 0x91;
            if (icon === 0x97) icon = 0x92;
        }
        if (icon >= 0 && icon < 0x14f) icon = table_mirror[icon];
    }
    if (dir === DIR_LEFT && this.m_blupiChannel === CHELEMENT && icon >= 0xa8 && icon <= 0xab) icon += 4;
    this.m_blupiIcon = icon;
    this.m_blupiPhase++;
};

P.BlupiIsGround = function () {
    if (this.m_blupiTransport === -1) {
        const rect = this.BlupiRect(this.m_blupiPos);
        rect.top = this.m_blupiPos.y + DIMBLUPIY - 2;
        rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 1;
        return this.DecorDetect(rect, 1);
    }
    return 0;
};

/** Blupi's collision rectangle by what he rides (a new RECT object). */
P.BlupiRect = function (pos) {
    const r = { left: 0, top: 0, right: 0, bottom: 0 };
    if (this.m_blupiNage || this.m_blupiSurf) {
        r.left = pos.x + 12;
        r.right = pos.x + DIMBLUPIX - 12;
        r.top = pos.y + (this.m_blupiAction === ACTION_STOP ? 5 : 15);
        r.bottom = pos.y + DIMBLUPIY - 10;
    } else if (this.m_blupiJeep || this.m_blupiTank) {
        r.left = pos.x + 2;
        r.right = pos.x + DIMBLUPIX - 2;
        r.top = pos.y + 10;
        r.bottom = pos.y + DIMBLUPIY - 2;
    } else if (this.m_blupiOver) {
        r.left = pos.x + 2;
        r.right = pos.x + DIMBLUPIX - 2;
        r.top = pos.y + 2;
        r.bottom = pos.y + DIMBLUPIY - 2;
    } else if (this.m_blupiBalloon) {
        r.left = pos.x + 10;
        r.right = pos.x + DIMBLUPIX - 10;
        r.top = pos.y + 5;
        r.bottom = pos.y + DIMBLUPIY - 2;
    } else if (this.m_blupiEcrase) {
        r.left = pos.x + 5;
        r.right = pos.x + DIMBLUPIX - 5;
        r.top = pos.y + 39;
        r.bottom = pos.y + DIMBLUPIY - 2;
    } else {
        r.left = pos.x + 12;
        r.right = pos.x + DIMBLUPIX - 12;
        r.top = pos.y + 11;
        r.bottom = pos.y + DIMBLUPIY - 2;
    }
    return r;
};

/** Moves Blupi out of the decor he overlaps (down, then sideways). */
P.BlupiAdjust = function () {
    const tinyRect = this.BlupiRect(this.m_blupiPos);
    if (!this.DecorDetect(tinyRect)) return;
    let rect;
    for (let i = 0; i < 50; i++) {
        rect = { ...tinyRect };
        rect.bottom = rect.top + 2;
        rect.left = this.m_blupiPos.x + 12;
        rect.right = this.m_blupiPos.x + 60 - 12;
        if (!this.DecorDetect(rect)) break;
        tinyRect.top += 2;
        tinyRect.bottom += 2;
        this.m_blupiPos.y += 2;
    }
    for (let i = 0; i < 50; i++) {
        rect = { ...tinyRect };
        rect.right = rect.left + 2;
        rect.top = this.m_blupiPos.y + 11;
        rect.bottom = this.m_blupiPos.y + 60 - 2;
        if (!this.DecorDetect(rect)) break;
        tinyRect.left += 2;
        tinyRect.right += 2;
        this.m_blupiPos.x += 2;
    }
    for (let i = 0; i < 50; i++) {
        rect = { ...tinyRect };
        rect.left = rect.right - 2;
        rect.top = this.m_blupiPos.y + 11;
        rect.bottom = this.m_blupiPos.y + 60 - 2;
        if (!this.DecorDetect(rect)) break;
        tinyRect.left -= 2;
        tinyRect.right -= 2;
        this.m_blupiPos.x -= 2;
    }
    for (let i = 0; i < 50; i++) {
        rect = { ...tinyRect };
        rect.right = rect.left + 2;
        if (!this.DecorDetect(rect)) break;
        tinyRect.left += 2;
        tinyRect.right += 2;
        this.m_blupiPos.x += 2;
    }
    for (let i = 0; i < 50; i++) {
        rect = { ...tinyRect };
        rect.left = rect.right - 2;
        if (!this.DecorDetect(rect)) return;
        tinyRect.left -= 2;
        tinyRect.right -= 2;
        this.m_blupiPos.x -= 2;
    }
};

/** Whether a wall blocks Blupi's side (dir > 0 right, < 0 left). */
P.BlupiBloque = function (pos, dir) {
    const rect = this.BlupiRect(pos);
    rect.top = rect.bottom - 20;
    rect.bottom -= 2;
    if (dir > 0) rect.left = rect.right - 2;
    if (dir < 0) rect.right = rect.left + 2;
    return this.DecorDetect(rect);
};
