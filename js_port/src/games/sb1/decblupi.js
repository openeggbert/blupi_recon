// CDecor, src/decblupi.cpp: Blupi's movement and state (BlupiStep), its helpers (GetPosDecor,
// BlupiAddFifo, DecorDetect, TestPath), pollution/splash effects and the decor queries (IsLave,
// IsRessort, water, IsPassIcon, IsBlocIcon, SearchDistRight, IsVentillo, BlupiSearchIcon...).

import { pt, sprintf } from '../../core/c.js';
import { rand } from '../../core/rand.js';
import { LoadString } from './misc.js';
import { CDecor } from './decor.js';
// @imports-begin
import {
    ACTION_ADVANCE, ACTION_AIR, ACTION_BYE, ACTION_CHARGE, ACTION_CLEAR1, ACTION_DOWN,
    ACTION_DRINK, ACTION_DROWN, ACTION_GLU, ACTION_HELICOGLU, ACTION_HIDE, ACTION_JUMP,
    ACTION_JUMPAIE, ACTION_MARCH, ACTION_MOCKERY, ACTION_MOCKERYi, ACTION_OUF1a, ACTION_OUF1b,
    ACTION_OUF2, ACTION_OUF3, ACTION_OUF4, ACTION_OUF5, ACTION_POP, ACTION_PUSH, ACTION_RECEDE,
    ACTION_STOP, ACTION_STOPJUMP, ACTION_STOPJUMPh, ACTION_STOPMARCH, ACTION_STOPPOP,
    ACTION_SUCETTE, ACTION_TAKESKATE, ACTION_TURN, ACTION_TURNAIR, ACTION_UP, ACTION_VERTIGO,
    ACTION_WIN, BLUPIFLOOR, BLUPIOFFY, BLUPISURF, BLUPISUSPEND, CHBUTTON, CHELEMENT, DIMBLUPIX,
    DIMBLUPIY, DIMOBJX, DIMOBJY, DIR_LEFT, DIR_RIGHT, JAUGE_AIR, JAUGE_POWER, KEY_DOWN, KEY_FIRE,
    KEY_JUMP, KEY_LEFT, KEY_RIGHT, KEY_UP, LXIMAGE, LYIMAGE, MAXCELX, MAXCELY, MAXMOVEOBJECT,
    MAXNETPLAYER, MAXQUART, PK_DIE, PK_LOST, SCROLL_MARGX, SCROLL_MARGY, SCROLL_SPEED, SOUND_BLUP,
    SOUND_BOUM, SOUND_BYE, SOUND_CHARGE, SOUND_DOWN, SOUND_DRINK, SOUND_DROWN, SOUND_ELECTRO,
    SOUND_ENDKO, SOUND_ENDOK, SOUND_ERROR, SOUND_FALL, SOUND_FIREKO, SOUND_FIREOK, SOUND_GLU,
    SOUND_HELICOHIGH, SOUND_HELICOLOW, SOUND_HELICOSTART, SOUND_HELICOSTOP, SOUND_JEEPHIGH,
    SOUND_JEEPLOW, SOUND_JEEPSTOP, SOUND_JUMP0, SOUND_JUMP1, SOUND_JUMP2, SOUND_JUMPAIE,
    SOUND_JUMPEND, SOUND_JUMPTOC, SOUND_LOOKUP, SOUND_MOCKERY, SOUND_OUF1, SOUND_OUF2, SOUND_OUF3,
    SOUND_OUF4, SOUND_PERSOPOSE, SOUND_PLOUF, SOUND_POP, SOUND_PUSH, SOUND_RESSORT,
    SOUND_STARTHIDE, SOUND_STARTPOWER, SOUND_STARTSHIELD, SOUND_STOPCLOUD, SOUND_STOPHIDE,
    SOUND_STOPPOWER, SOUND_STOPSHIELD, SOUND_SUCETTE, SOUND_SURF, SOUND_SUSPENDJUMP,
    SOUND_SUSPENDTOC, SOUND_TIPLOUF, SOUND_TRESOR, SOUND_TURN, SOUND_UP, SOUND_VERTIGO,
    STEP_ADVANCE, STEP_STOPSTART, TYPE_BALLE, TYPE_BLUP, TYPE_BOMBEDOWN, TYPE_BOMBEMOVE,
    TYPE_BOMBEPERSO1, TYPE_BOMBEPERSO4, TYPE_BOMBEUP, TYPE_BULLDOZER, TYPE_BULLET, TYPE_CHARGE,
    TYPE_CLE, TYPE_DRINK, TYPE_EGG, TYPE_ELECTRO, TYPE_EXPLO1, TYPE_EXPLO2, TYPE_EXPLO3,
    TYPE_EXPLO4, TYPE_GLU, TYPE_GOAL, TYPE_HELICO, TYPE_JEEP, TYPE_MAGICTRACK, TYPE_OISEAU,
    TYPE_PLOUF, TYPE_POISSON, TYPE_POLLUTION, TYPE_POWER, TYPE_SHIELD, TYPE_SKATE, TYPE_TANK,
    TYPE_TIPLOUF, TYPE_TRESOR, WM_PHASE_PLAY, WM_PHASE_PLAYTEST,
} from './generated/constants.js';
import {
    table_decor_quart, table_vitesse_march, table_vitesse_nage, table_vitesse_surf,
} from './generated/tables.js';
// @imports-end

const P = CDecor.prototype;

// handle Blupi's movement and current state.
P.BlupiStep = function () {
    let str;
    const bNear = { v: 0 };
    let icon;
    const tinyPoint = { x: 0, y: 0 };
    const end = pt(this.m_blupiPos);
    let bAirStart = 0;
    let bLastBlupiAir = this.m_blupiAir;
    const lastBlupiAction = this.m_blupiAction;
    const bIsOpen = { v: 0 };
    const bIsOpen2 = { v: 0 };
    let num, num2, num3, num4;
    end.x += this.m_blupiVector.x;
    end.y += this.m_blupiVector.y;
    const rect = { left: 0, top: 0, right: 0, bottom: 0 };
    if (this.m_blupiVector.x !== 0 || this.m_blupiVector.y !== 0) {
        rect.left = this.m_blupiPos.x + 12;
        rect.right = this.m_blupiPos.x + DIMBLUPIX - 12;
        rect.top = this.m_blupiPos.y + 11;
        rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 2;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    this.m_blupiVent = 0;
    if (this.m_blupiTransport === -1 && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
        tinyPoint.y = ((end.y + ((DIMBLUPIY / 2) | 0)) / DIMOBJY) | 0;
        tinyPoint.x = ((end.x + ((DIMBLUPIX / 2) | 0)) / DIMOBJX) | 0;
        num = this.m_decor[tinyPoint.x * MAXCELY + tinyPoint.y];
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
        rect.left = end.x + 12; rect.right = end.x + DIMBLUPIX - 12;
        rect.top = end.y + DIMBLUPIY - 2;
        rect.bottom = end.y + DIMBLUPIY - 1;
        bAirStart = this.DecorDetect(rect) ? 0 : 1;
    } else {
        bAirStart = 0;
    }
    rect.left = end.x + 12; rect.right = end.x + DIMBLUPIX - 12;
    rect.top = end.y + 10;
    rect.bottom = end.y + 20;
    icon = this.DecorDetect(rect);
    if (!this.m_blupiAir && !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiNage &&
        !this.m_blupiSurf && !this.m_blupiSuspend && bAirStart && this.m_blupiFocus) {
        if (this.m_blupiFocus) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
        }
        this.m_blupiVitesse.y = 1;
        this.m_blupiAir = 1;
        bLastBlupiAir = 1;
    }
    if (!this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && !this.m_blupiAir && this.IsRessort(end)) {
        const explodeVehicle = () => {
            tinyPoint.x = end.x - 34;
            tinyPoint.y = end.y - 34;
            this.ObjectStart(tinyPoint, TYPE_EXPLO2, 0, 1);
            this.m_decorAction = 1;
            this.m_decorPhase = 0;
            this.StopVehicleSound();
            this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
        };
        if (this.m_blupiHelico && !this.m_blupiShield && !this.m_bSuperBlupi) { this.m_blupiHelico = 0; explodeVehicle(); }
        if (this.m_blupiJeep && !this.m_blupiShield && !this.m_bSuperBlupi) { this.m_blupiJeep = 0; explodeVehicle(); }
        if (this.m_blupiTank && !this.m_blupiShield && !this.m_bSuperBlupi) { this.m_blupiTank = 0; explodeVehicle(); }
        if (this.m_blupiSkate && !this.m_blupiShield && !this.m_bSuperBlupi) { this.m_blupiSkate = 0; explodeVehicle(); }
        if (this.m_blupiFocus && this.m_blupiAction !== ACTION_CLEAR1) {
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
    if (this.m_keyPress & KEY_JUMP && !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank &&
        !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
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
            if (this.m_blupiVitesse.y <= -14 && this.m_blupiAction !== ACTION_CLEAR1 && !this.m_blupiSkate) {
                this.m_blupiJumpAie = 1;
                this.PlaySound(SOUND_JUMPAIE, end, 0);
            } else {
                this.PlaySound(SOUND_JUMPTOC, end, 0);
            }
            this.m_blupiVitesse.y = 1;
        }
        end.y += this.m_blupiVitesse.y * 2;
        if (this.m_blupiVitesse.y < 20) this.m_blupiVitesse.y += 2;
        rect.left = end.x + 12; rect.right = end.x + DIMBLUPIX - 12;
        rect.top = end.y + DIMBLUPIY - 30;
        rect.bottom = end.y + DIMBLUPIY - 1;
        if (this.m_blupiVitesse.y >= 0 && this.DecorDetect(rect)) {
            end.y = ((end.y / 32) | 0) * 32 + BLUPIOFFY;
            if (!this.IsRessort(end)) this.PlaySound(SOUND_JUMPEND, end, 0);
            if (this.m_blupiFocus) {
                this.m_blupiAction = ACTION_STOPJUMP;   // (both arms of the original)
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
                this.m_blupiAction = ACTION_STOPJUMP;   // (both arms of the original)
                this.m_blupiPhase = 0;
            }
            this.m_blupiAir = 0;
            if (this.m_blupiJumpAie) {
                this.m_blupiJumpAie = 0;
                this.m_blupiAction = ACTION_JUMPAIE;
                this.m_blupiPhase = 0;
            }
        }
    } // if (m_blupiAir)

    if (this.m_blupiAction === ACTION_JUMPAIE && this.m_blupiPhase === 30) this.StopBlupi(1);
    if (this.m_blupiAction === ACTION_CHARGE && this.m_blupiPhase === 64) {
        this.StopBlupi(1);
        this.m_blupiCloud = 1;
        this.m_blupiTimeShield = 100;
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(ACTION_DRINK, end, 0);   // (sic: an action number as the sound)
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
        if (this.m_blupiPhase === 14) this.StopBlupi(1);
    }
    if ((this.m_blupiAction === ACTION_OUF1a || this.m_blupiAction === ACTION_OUF1b) && this.m_blupiPhase === 29) this.StopBlupi(1);
    if (this.m_blupiAction === ACTION_OUF2 && this.m_blupiPhase === 32) this.StopBlupi(1);
    if (this.m_blupiAction === ACTION_OUF3 && this.m_blupiPhase === 34) this.StopBlupi(1);
    if (this.m_blupiAction === ACTION_OUF4 && this.m_blupiPhase === 40) {
        this.StopBlupi(1);
        num = this.MoveObjectDetect(end, bNear);
        if (num !== -1 && !bNear.v && end.y - BLUPIFLOOR === this.m_moveObject[num].posCurrent.y) {
            if (this.m_blupiDir === DIR_RIGHT && end.x < this.m_moveObject[num].posCurrent.x) {
                tinyPoint.x = end.x - 16;
                tinyPoint.y = end.y;
                num2 = this.MoveObjectDetect(tinyPoint, bNear);
                if (num2 === -1) {
                    this.m_blupiAction = ACTION_RECEDE;
                    this.m_blupiPhase = 0;
                }
            }
            if (this.m_blupiDir === DIR_LEFT && end.x > this.m_moveObject[num].posCurrent.x) {
                tinyPoint.x = end.x + 16;
                tinyPoint.y = end.y;
                num2 = this.MoveObjectDetect(tinyPoint, bNear);
                if (num2 === -1) {
                    this.m_blupiAction = ACTION_RECEDE;
                    this.m_blupiPhase = 0;
                }
            }
        }
    }
    if (this.m_blupiAction === ACTION_OUF5) {
        if (this.m_blupiPhase === 4) this.PlaySound(SOUND_OUF2, this.m_blupiPos, 0);
        if (this.m_blupiPhase === 44) this.StopBlupi(1);
    }
    if (this.m_blupiAction === ACTION_MOCKERY) {
        if (this.m_blupiPhase === 1) {
            this.PlaySound(SOUND_MOCKERY, this.m_blupiPos, 0);
            this.m_blupiTimeMockery = 200;
        }
        if (this.m_blupiPhase === 92) this.StopBlupi(1);
    }
    if (this.m_blupiAction === ACTION_MOCKERYi) {
        if (this.m_blupiPhase === 6) {
            this.PlaySound(SOUND_MOCKERY, this.m_blupiPos, 0);
            this.m_blupiTimeMockery = 200;
        }
        if (this.m_blupiPhase === 104) this.StopBlupi(1);
    }
    if (this.m_blupiAction === ACTION_STOPMARCH && this.m_blupiPhase === 3) this.StopBlupi();
    if (this.m_blupiAction === ACTION_STOPJUMP && this.m_blupiPhase === 5) this.StopBlupi();
    if (this.m_blupiAction === ACTION_STOPJUMPh && this.m_blupiPhase === 2) {
        this.m_blupiAction = ACTION_AIR;
        this.m_blupiPhase = 0;
        this.m_blupiVitesse.y = -12;
        this.m_blupiAir = 1;
        bLastBlupiAir = 1;
    }
    if (this.m_blupiAction === ACTION_SUCETTE && this.m_blupiPhase === 36) {
        this.StopBlupi(1);
        this.m_blupiPower = 1;
        this.m_blupiTimeShield = 100;
        this.m_blupiPosMagic = pt(this.m_blupiPos);
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(SOUND_STARTPOWER, end, 0);
    }
    if (this.m_blupiAction === ACTION_DRINK && this.m_blupiPhase === 36) {
        this.StopBlupi(1);
        this.m_blupiHide = 1;
        this.m_blupiTimeShield = 100;
        this.m_blupiPosMagic = pt(this.m_blupiPos);
        this.m_jauges[JAUGE_POWER].SetHide(0);
        this.PlaySound(SOUND_STARTHIDE, end, 0);
    }

    const noVehicleNorWater = () => !this.m_blupiAir && !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank &&
        !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend;

    if (this.m_keyPress & KEY_UP && !(this.m_lastKeyPress & KEY_UP) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        noVehicleNorWater() && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_UP;
        this.m_blupiPhase = 0;
    }
    if (!(this.m_keyPress & KEY_UP) && this.m_lastKeyPress & KEY_UP && noVehicleNorWater() && this.m_blupiFocus) {
        this.StopBlupi();
    }
    if (this.m_keyPress & KEY_DOWN && !(this.m_lastKeyPress & KEY_DOWN) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_DOWN &&
        this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        noVehicleNorWater() && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_DOWN;
        this.m_blupiPhase = 0;
    }
    if (this.m_keyPress & KEY_DOWN && !(this.m_keyPress & (KEY_JUMP | KEY_LEFT | KEY_RIGHT)) &&
        this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
        this.m_blupiAction !== ACTION_AIR && this.m_blupiAction !== ACTION_DOWN &&
        this.m_blupiAction !== ACTION_STOPPOP && this.m_blupiAction !== ACTION_VERTIGO &&
        this.m_blupiAction !== ACTION_ADVANCE && this.m_blupiAction !== ACTION_RECEDE &&
        noVehicleNorWater() && this.m_blupiFocus) {
        this.m_blupiAction = ACTION_DOWN;
        this.m_blupiPhase = 0;
    }
    if (!(this.m_keyPress & KEY_DOWN) && this.m_lastKeyPress & KEY_DOWN && noVehicleNorWater() && this.m_blupiFocus) {
        this.StopBlupi();
    }
    if (this.m_blupiAction === ACTION_UP && this.m_blupiPhase === 4) {
        this.m_scrollAdd.y = -150;
        this.PlaySound(SOUND_LOOKUP, end, 0);
    }
    if (this.m_blupiAction === ACTION_DOWN && this.m_blupiPhase === 4) {
        this.m_scrollAdd.y = 150;
        this.PlaySound(SOUND_DOWN, end, 0);
    }
    if (!this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage &&
        !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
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
    if (this.m_keyPress & KEY_LEFT && !(this.m_keyPress & KEY_RIGHT) && this.m_blupiFocus) {
        if (this.m_blupiDir === DIR_RIGHT && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_TURNAIR &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            ((!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate) || Math.abs(this.m_blupiVitesse.x) <= 8)) {
            if (this.m_blupiAir) {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURNAIR;
                this.m_blupiPhase = 0;
                this.m_blupiDir = DIR_LEFT;
            } else {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURN;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiDir === DIR_LEFT && this.m_blupiAction !== ACTION_MARCH && this.m_blupiAction !== ACTION_PUSH &&
            this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN &&
            this.m_blupiAction !== ACTION_POP && !this.m_blupiAir) {
            this.m_blupiAction = ACTION_MARCH;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiDir === DIR_LEFT && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage &&
            !this.m_blupiSurf && !this.m_blupiSuspend) {
            if (this.m_blupiAction === ACTION_PUSH) {
                end.x -= this.CaisseGetMove(5);
            } else {
                num3 = this.m_blupiPhase;
                if (num3 > 3 || this.m_blupiAir) num3 = 3;
                num4 = table_vitesse_march[num3];
                if (this.m_blupiPower) {
                    num4 *= 3;
                    num4 = (num4 / 2) | 0;
                }
                end.x -= num4;
            }
        }
        if (this.m_blupiDir === DIR_RIGHT && this.m_blupiAction === ACTION_POP) end.x -= this.CaisseGetMove(3);
    } // if (m_keyPress & KEY_LEFT && !(m_keyPress & KEY_RIGHT) && m_blupiFocus)

    if (this.m_keyPress & KEY_RIGHT && !(this.m_keyPress & KEY_LEFT) && this.m_blupiFocus) {
        if (this.m_blupiDir === DIR_LEFT && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_TURNAIR &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            ((!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate) || Math.abs(this.m_blupiVitesse.x) <= 8)) {
            if (this.m_blupiAir) {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURNAIR;
                this.m_blupiPhase = 0;
                this.m_blupiDir = DIR_RIGHT;
            } else {
                this.PlaySound(SOUND_TURN, end, 0);
                this.m_blupiAction = ACTION_TURN;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiDir === DIR_RIGHT && this.m_blupiAction !== ACTION_MARCH && this.m_blupiAction !== ACTION_PUSH &&
            this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN &&
            this.m_blupiAction !== ACTION_POP && !this.m_blupiAir) {
            this.m_blupiAction = ACTION_MARCH;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiDir === DIR_RIGHT && this.m_blupiAction !== ACTION_TURN && this.m_blupiAction !== ACTION_JUMP &&
            this.m_blupiAction !== ACTION_UP && this.m_blupiAction !== ACTION_DOWN && this.m_blupiAction !== ACTION_POP &&
            !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage &&
            !this.m_blupiSurf && !this.m_blupiSuspend) {
            if (this.m_blupiAction === ACTION_PUSH) {
                end.x += this.CaisseGetMove(5);
            } else {
                num3 = this.m_blupiPhase;
                if (num3 > 3 || this.m_blupiAir) num3 = 3;
                num4 = table_vitesse_march[num3];
                if (this.m_blupiPower) {
                    num4 *= 3;
                    num4 = (num4 / 2) | 0;
                }
                end.x += num4;
            }
        }
        if (this.m_blupiDir === DIR_LEFT && this.m_blupiAction === ACTION_POP) end.x += this.CaisseGetMove(3);
    } // if (m_keyPress & KEY_RIGHT && !(m_keyPress & KEY_LEFT) && m_blupiFocus)

    const turnAround = () => { this.m_blupiDir = this.m_blupiDir === DIR_LEFT ? DIR_RIGHT : DIR_LEFT; };
    if (this.m_blupiHelico) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.m_blupiAction = ACTION_MARCH;
            turnAround();
        }
    } else if (this.m_blupiJeep) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 7) {
            this.StopBlupi();
            turnAround();
        }
    } else if (this.m_blupiTank) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 12) {
            this.StopBlupi();
            turnAround();
        }
    } else if (this.m_blupiSkate) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 7) {
            this.StopBlupi();
            turnAround();
        }
    } else if (this.m_blupiNage || this.m_blupiSurf) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.m_blupiAction = ACTION_MARCH;
            turnAround();
        }
    } else if (this.m_blupiSuspend) {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 10) {
            this.StopBlupi();
            turnAround();
        }
    } else {
        if (this.m_blupiAction === ACTION_TURN && this.m_blupiPhase === 6) {
            this.StopBlupi();
            turnAround();
        }
        if (this.m_blupiAction === ACTION_TURNAIR && this.m_blupiPhase === 6) {
            this.m_blupiAction = ACTION_AIR;
            this.m_blupiPhase = 0;
        }
    }

    if (!this.m_blupiSuspend && this.m_blupiAction === ACTION_JUMP && this.m_blupiPhase === 3) this.StopBlupi();

    if ((!(this.m_keyPress & ~KEY_FIRE) || ((this.m_keyPress & KEY_LEFT) && (this.m_keyPress & KEY_RIGHT))) &&
        !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage &&
        !this.m_blupiSurf && this.m_blupiFocus) {
        if (this.m_blupiAction === ACTION_PUSH || this.m_blupiAction === ACTION_UP) this.StopBlupi();
        if (this.m_blupiAction === ACTION_MARCH) {
            if (this.m_blupiSuspend || this.m_blupiPhase < 10) {
                this.StopBlupi();
            } else {
                this.m_blupiAction = ACTION_STOPMARCH;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiAction === ACTION_DOWN) {
            this.StopBlupi();
            this.PlaySound(SOUND_UP, end, 0);
        }
        this.m_scrollAdd.y = 0;
        if (lastBlupiAction === ACTION_PUSH) this.StopSound(SOUND_PUSH);
        if (lastBlupiAction === ACTION_POP || lastBlupiAction === ACTION_STOPPOP) this.StopSound(SOUND_POP);
    }
    if (!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && this.m_blupiFocus) {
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
    if (!(this.m_keyPress & ~KEY_FIRE) && this.m_blupiNage && this.m_blupiFocus && this.m_blupiAction === ACTION_MARCH) this.StopBlupi();
    if (!(this.m_keyPress & ~KEY_FIRE) && this.m_blupiSurf && this.m_blupiFocus && this.m_blupiAction === ACTION_MARCH) this.StopBlupi();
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
                this.StopBlupi();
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
        } else {
            if (this.m_blupiVitesse.y > -10) this.m_blupiVitesse.y -= 1;
        }
        end.y += this.m_blupiVitesse.y;

        if ((this.m_keyPress & KEY_LEFT) && !(this.m_keyPress & KEY_RIGHT)) {
            if (this.m_blupiVitesse.x > -16) this.m_blupiVitesse.x -= 1;
        } else if ((this.m_keyPress & KEY_RIGHT) && !(this.m_keyPress & KEY_LEFT)) {
            if (this.m_blupiVitesse.x < 16) this.m_blupiVitesse.x += 1;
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

        this.MoveObjectPollution();

        if (this.m_keyPress & KEY_DOWN && !bAirStart && this.m_blupiTransport === -1) {
            rect.left = this.m_blupiPos.x + 20;
            rect.right = this.m_blupiPos.x + 22;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen.v = this.DecorDetect(rect) ? 0 : 1;
            rect.left = this.m_blupiPos.x + 60 - 22;
            rect.right = this.m_blupiPos.x + 60 - 20;
            rect.top = this.m_blupiPos.y + 60 - 2;
            rect.bottom = this.m_blupiPos.y + 60;
            bIsOpen2.v = this.DecorDetect(rect) ? 0 : 1;
            if (!bIsOpen.v && !bIsOpen2.v) {
                tinyPoint.x = this.m_blupiPos.x;
                tinyPoint.y = this.m_blupiPos.y - BLUPIFLOOR;
                this.ObjectStart(tinyPoint, TYPE_HELICO, 0, 1);
                this.m_blupiHelico = 0;
                this.StopBlupi();
                this.m_blupiPosHelico = pt(this.m_blupiPos);
                this.m_blupiFocus = 1;
                this.StopSound(SOUND_HELICOHIGH);
                this.StopSound(SOUND_HELICOLOW);
                this.PlaySound(SOUND_HELICOSTOP, this.m_blupiPos, 0);
            }
        }
    }

    /** The jeep's and the tank's shared steps: motor sounds, falling, landing on a lift. */
    const vehicleMotor = () => {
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
    /** Horizontal speed: accelerate by 1 up to max, brake by `brake` when no direction is held. */
    const vehicleSpeed = (max, brake) => {
        if ((this.m_keyPress & KEY_LEFT) && !(this.m_keyPress & KEY_RIGHT)) {
            if (this.m_blupiVitesse.x > -max) this.m_blupiVitesse.x -= 1;
        } else if ((this.m_keyPress & KEY_RIGHT) && !(this.m_keyPress & KEY_LEFT)) {
            if (this.m_blupiVitesse.x < max) this.m_blupiVitesse.x += 1;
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
        if (this.m_blupiVitesse.x === 0 && this.m_blupiAction === 2) this.StopBlupi();
        vehicleMotor();
        vehicleSpeed(20, 2);
        this.MoveObjectPollution();
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && this.m_blupiTransport === -1) {
            tinyPoint.x = this.m_blupiPos.x;
            tinyPoint.y = this.m_blupiPos.y - BLUPIFLOOR;
            this.ObjectStart(tinyPoint, TYPE_JEEP, 0, 1);
            this.m_blupiJeep = 0;
            this.StopBlupi();
            this.m_blupiPosHelico = pt(this.m_blupiPos);
            this.StopSound(SOUND_JEEPHIGH);
            this.StopSound(SOUND_JEEPLOW);
            this.PlaySound(SOUND_JEEPSTOP, this.m_blupiPos, 0);
        }
    }
    if (this.m_blupiTank && this.m_blupiFocus) {
        if (this.m_blupiAction === 53 && this.m_blupiPhase === 6) this.StopBlupi();
        if (this.m_keyPress & KEY_FIRE && this.m_blupiTimeFire === 0 && this.m_blupiAction !== ACTION_TURN) {
            if (this.m_blupiBullet === 0) {
                this.PlaySound(SOUND_FIREKO, this.m_blupiPos, 0);
            } else {
                if (this.m_blupiDir === DIR_LEFT) {
                    tinyPoint.x = this.m_blupiPos.x - 35;
                    tinyPoint.y = this.m_blupiPos.y;
                    num4 = -5;
                    this.m_blupiVitesse.x += 12;
                } else {
                    tinyPoint.x = this.m_blupiPos.x + 35;
                    tinyPoint.y = this.m_blupiPos.y;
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
        if (this.m_blupiVitesse.x === 0 && this.m_blupiAction === 2) this.StopBlupi();
        vehicleMotor();
        vehicleSpeed(12, 3);
        this.MoveObjectPollution();
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && this.m_blupiTransport === -1) {
            tinyPoint.x = this.m_blupiPos.x;
            tinyPoint.y = this.m_blupiPos.y;
            this.ObjectStart(tinyPoint, TYPE_TANK, 0, 1);
            this.m_blupiTank = 0;
            this.StopBlupi();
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
        vehicleSpeed(15, 1);
        if (this.m_keyPress & (KEY_UP | KEY_DOWN) && !bAirStart && this.m_blupiTransport === -1 && this.m_blupiVitesse.x < 8) {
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
        if (this.m_blupiPhase === 20) this.StopBlupi(1);
    }
    if (this.m_blupiAction === 43) {
        if (this.m_blupiPhase === 12) {
            tinyPoint.x = this.m_blupiPos.x;
            tinyPoint.y = this.m_blupiPos.y - BLUPIFLOOR + 1;
            this.ObjectStart(tinyPoint, TYPE_SKATE, 0, 1);
        }
        if (this.m_blupiPhase === 20) this.StopBlupi(1);
    }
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
            } else {
                if (this.m_blupiVitesse.y > -5) this.m_blupiVitesse.y -= 1;
            }
            end.y += this.m_blupiVitesse.y;
        }
        if (this.m_keyPress & KEY_LEFT) {
            if (this.m_blupiVitesse.x > -8) this.m_blupiVitesse.x -= 1;
        } else if (this.m_keyPress & KEY_RIGHT) {
            if (this.m_blupiVitesse.x < 8) this.m_blupiVitesse.x += 1;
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
        num = table_vitesse_nage[((this.m_blupiPhase % 14) / 2) | 0];
        end.x += ((this.m_blupiVitesse.x * num) / 7) | 0;
        if (this.SwimBlupTime()) this.MoveObjectBlup(end);
        if (this.m_time % 5 === 0) {
            if (!this.m_blupiShield && !this.m_bSuperBlupi) this.m_blupiLevel--;
            if (this.m_blupiLevel === 25) this.m_jauges[JAUGE_AIR].SetType(1);
            this.m_jauges[JAUGE_AIR].SetLevel(this.m_blupiLevel);
            if (this.m_blupiLevel === 0) {
                this.m_blupiAction = ACTION_DROWN;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
                this.m_blupiHelico = 0;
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
            } else {
                if (this.m_blupiVitesse.y > -5) this.m_blupiVitesse.y -= 1;
            }
            end.y += this.m_blupiVitesse.y;
            end.y += BLUPISURF;
            if (end.y % 64 > 30) end.y += 64 - end.y % 64;
            end.y -= BLUPISURF;
        }
        if (this.m_keyPress & KEY_LEFT) {
            if (this.m_blupiVitesse.x > -8) this.m_blupiVitesse.x -= 1;
        } else if (this.m_keyPress & KEY_RIGHT) {
            if (this.m_blupiVitesse.x < 8) this.m_blupiVitesse.x += 1;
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
        num = table_vitesse_surf[((this.m_blupiPhase % 12) / 2) | 0];
        end.x += ((this.m_blupiVitesse.x * num) / 10) | 0;
    }
    if (this.m_blupiSuspend && this.m_blupiFocus) {
        if (this.m_keyPress & KEY_LEFT && this.m_blupiAction === 2) end.x -= 5;
        if (this.m_keyPress & KEY_RIGHT && this.m_blupiAction === 2) end.x += 5;
        num = this.GetTypeBarre(end);
        if (num === 2) {
            tinyPoint.x = end.x;
            tinyPoint.y = ((end.y / 64) | 0) * 64 + BLUPIOFFY;
            rect.left = tinyPoint.x + 12; rect.right = tinyPoint.x + DIMBLUPIX - 12;
            rect.top = tinyPoint.y + 11; rect.bottom = tinyPoint.y + DIMBLUPIY - 2;
            if (!this.DecorDetect(rect, 1)) {
                this.m_blupiSuspend = 0;
                this.StopBlupi();
                end.x = tinyPoint.x;
                end.y = tinyPoint.y;
                this.m_blupiPos = pt(end);
            }
        }
        if ((this.m_keyPress & KEY_DOWN && this.m_blupiPhase > 5) || num === 0) {
            this.m_blupiSuspend = 0;
            this.m_blupiAir = 1;
            this.m_blupiAction = 5;
            this.m_blupiVitesse.y = 0;
            this.m_blupiActionOuf = 65;
            this.m_blupiNoBarre = 5;
            this.m_blupiTimeOuf = 0;
        }
        if ((this.m_keyPress & KEY_JUMP || this.m_keyPress & KEY_UP) && this.m_blupiAction !== ACTION_JUMP && this.m_blupiAction !== ACTION_TURN) {
            this.m_blupiAction = 4;
            this.m_blupiPhase = 0;
        }
        if (!(this.m_keyPress & (KEY_JUMP | KEY_UP)) && this.m_blupiAction === 4) this.StopBlupi();
        if (this.m_blupiAction === 4 && this.m_blupiPhase === 10) {
            this.m_blupiSuspend = 0;
            this.m_blupiAir = 1;
            this.m_blupiAction = ACTION_AIR;
            end.y -= 2;
            this.m_blupiNoBarre = 5;
            this.m_blupiPhase = 0;
            this.m_blupiVitesse.y = -11;
            this.PlaySound(SOUND_SUSPENDJUMP, end, 0);
        }
    }
    if (this.m_keyPress & KEY_FIRE && !this.m_blupiHelico && !this.m_blupiTank && !this.m_blupiJeep && !this.m_blupiSkate &&
        !bAirStart && this.m_blupiTransport === -1 && this.m_blupiFocus) {
        if (this.m_blupiPerso === 0) {
            this.m_blupiAction = ACTION_OUF3;
            this.m_blupiPhase = 0;
            this.PlaySound(SOUND_FIREKO, this.m_blupiPos, 0);
        } else {
            num = this.MoveObjectDetect(end, bNear);
            if (num === -1 || this.m_moveObject[num].type !== TYPE_BOMBEPERSO1 + this.m_team) {
                rect.left = end.x + 18;
                rect.right = end.x + 20;
                rect.top = end.y + DIMBLUPIY - 2;
                rect.bottom = end.y + DIMBLUPIY;
                bIsOpen.v = this.DecorDetect(rect) ? 0 : 1;
                rect.left = end.x + DIMBLUPIX - 20;
                rect.right = end.x + DIMBLUPIX - 18;
                rect.top = end.y + DIMBLUPIY - 2;
                rect.bottom = end.y + DIMBLUPIY;
                bIsOpen2.v = this.DecorDetect(rect) ? 0 : 1;
                num = this.MoveChargeDetect(end);
                if (num === -1 && !bIsOpen.v && !bIsOpen2.v && this.ObjectStart(end, TYPE_BOMBEPERSO1 + this.m_team, 0, 1)) {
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
        }
    }
    if (!this.m_blupiNage && !this.m_blupiSurf) {
        rect.left = this.m_blupiPos.x + 12; rect.right = this.m_blupiPos.x + DIMBLUPIX - 12;
        rect.top = this.m_blupiPos.y + 11; rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 2;
    } else {
        rect.left = this.m_blupiPos.x + 12; rect.right = this.m_blupiPos.x + DIMBLUPIX - 12;
        rect.top = this.m_blupiPos.y + 15; rect.bottom = this.m_blupiPos.y + DIMBLUPIY - 10;
    }
    let blupiPos = pt(end);
    this.TestPath(rect, this.m_blupiPos, end);
    if (bLastBlupiAir && this.m_blupiPos.x === end.x && this.m_blupiPos.x !== blupiPos.x) {
        end.y = blupiPos.y;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiVent && this.m_blupiPos.y === end.y && this.m_blupiPos.y !== blupiPos.y) {
        end.x = blupiPos.x;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiTransport !== -1 && this.m_blupiPos.x === end.x && this.m_blupiPos.x !== blupiPos.x) {
        end.y = blupiPos.y;
        this.TestPath(rect, this.m_blupiPos, end);
    }
    if (this.m_blupiHelico || this.m_blupiJeep || this.m_blupiTank || this.m_blupiSkate || this.m_blupiNage) {
        if (this.m_blupiPos.x === end.x && this.m_blupiPos.x !== blupiPos.x) {
            end.y = blupiPos.y;
            this.TestPath(rect, this.m_blupiPos, end);
        } else if (this.m_blupiPos.y === end.y && this.m_blupiPos.y !== blupiPos.y) {
            end.x = blupiPos.x;
            this.TestPath(rect, this.m_blupiPos, end);
        }
    }
    blupiPos = pt(this.m_blupiPos);
    this.m_blupiPos = pt(end);

    /** The ground under Blupi's feet at two probes: sets bIsOpen / bIsOpen2 (or asks the lift). */
    const probeGround = (a, b) => {
        if (this.m_blupiTransport !== -1) {
            this.AscenseurVertigo(this.m_blupiTransport, bIsOpen, bIsOpen2);
        } else {
            rect.left = end.x + a;
            rect.right = end.x + b;
            rect.top = end.y + DIMBLUPIY - 2;
            rect.bottom = end.y + DIMBLUPIY;
            bIsOpen.v = this.DecorDetect(rect) ? 0 : 1;
            rect.left = end.x + DIMBLUPIX - b;
            rect.right = end.x + DIMBLUPIX - a;
            rect.top = end.y + DIMBLUPIY - 2;
            rect.bottom = end.y + DIMBLUPIY;
            bIsOpen2.v = this.DecorDetect(rect) ? 0 : 1;
        }
    };

    if ((this.m_blupiAction === ACTION_STOP || this.m_blupiAction === ACTION_STOPMARCH || this.m_blupiAction === ACTION_UP ||
        this.m_blupiAction === ACTION_DOWN) && !this.m_blupiAir && !this.m_blupiJeep && !this.m_blupiTank &&
        !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        probeGround(24, 26);
        if (this.m_blupiDir === DIR_LEFT && bIsOpen.v && !bIsOpen2.v) {
            if (this.m_blupiHelico) {
                this.m_blupiAction = ACTION_RECEDE;
                this.m_blupiPhase = 0;
            } else {
                this.PlaySound(SOUND_VERTIGO, end, 0);
                this.m_blupiAction = ACTION_VERTIGO;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiDir === DIR_RIGHT && !bIsOpen.v && bIsOpen2.v) {
            if (this.m_blupiHelico) {
                this.m_blupiAction = ACTION_RECEDE;
                this.m_blupiPhase = 0;
            } else {
                this.PlaySound(SOUND_VERTIGO, end, 0);
                this.m_blupiAction = ACTION_VERTIGO;
                this.m_blupiPhase = 0;
            }
        }
        if (this.m_blupiAction !== ACTION_VERTIGO && (bIsOpen.v || bIsOpen2.v)) {
            if (!this.m_blupiHelico) this.PlaySound(SOUND_VERTIGO, end, 0);
            this.m_blupiAction = ACTION_ADVANCE;
            this.m_blupiPhase = 0;
        }
    }
    if (this.m_blupiAction === ACTION_STOP && this.m_blupiJeep && !this.m_blupiHelico && !this.m_blupiNage &&
        !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        probeGround(20, 22);
        if (bIsOpen.v && !bIsOpen2.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
        if (bIsOpen2.v && !bIsOpen.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
    }
    if (this.m_blupiAction === ACTION_STOP && this.m_blupiTank && !this.m_blupiHelico && !this.m_blupiNage &&
        !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        probeGround(20, 22);
        if (bIsOpen.v && !bIsOpen2.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
        if (bIsOpen2.v && !bIsOpen.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
    }
    if (this.m_blupiAction === ACTION_STOP && this.m_blupiSkate && !this.m_blupiHelico && !this.m_blupiNage &&
        !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus) {
        probeGround(12, 19);
        if (bIsOpen.v && !bIsOpen2.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
        if (bIsOpen2.v && !bIsOpen.v) { this.m_blupiAction = ACTION_ADVANCE; this.m_blupiPhase = 0; }
    }
    if (this.m_blupiFocus) {
        if (this.m_blupiAction === ACTION_VERTIGO && this.m_blupiPhase === 16) {
            this.m_blupiAction = ACTION_RECEDE;
            this.m_blupiPhase = 0;
        }
        if (this.m_blupiAction === ACTION_RECEDE && this.m_blupiPhase === 3) {
            this.StopBlupi();
            this.m_blupiActionOuf = 0;
        }
        num3 = 5;
        if (this.m_blupiJeep) num3 = 10;
        if (this.m_blupiTank) num3 = 10;
        if (this.m_blupiSkate) num3 = 10;
        if (this.m_blupiAction === ACTION_ADVANCE && this.m_blupiPhase === num3) this.StopBlupi();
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

    if ((this.m_blupiPower || this.m_blupiShield) &&
        Math.abs(this.m_blupiPos.x - this.m_blupiPosMagic.x) + Math.abs(this.m_blupiPos.y - this.m_blupiPosMagic.y) >= 40) {
        num = this.MoveObjectFree();
        if (num !== -1) {
            const mo = this.m_moveObject[num];
            mo.type = TYPE_MAGICTRACK;
            mo.phase = 0;
            mo.posCurrent = this.m_blupiPos;
            mo.posStart = mo.posCurrent;
            mo.posEnd = mo.posCurrent;
            mo.step = STEP_STOPSTART;
            mo.time = 0;
            this.MoveObjectStepIcon(num);
            this.m_blupiPosMagic = pt(this.m_blupiPos);
        }
    }

    if (this.m_blupiHelico && this.m_blupiPos.y > 2 && this.m_blupiFocus && !this.m_blupiShield && !this.m_bSuperBlupi) {
        rect.left = end.x + 12; rect.right = end.x + DIMBLUPIX - 12;
        rect.top = end.y + 4;
        rect.bottom = end.y + 20;
        if (this.DecorDetect(rect)) {
            this.StopBlupi();
            this.m_blupiHelico = 0;
            tinyPoint.x = this.m_blupiPos.x - 34;
            tinyPoint.y = this.m_blupiPos.y - 34;
            this.ObjectStart(tinyPoint, TYPE_EXPLO2, 0, 1);
            this.m_decorAction = 1;
            this.m_decorPhase = 0;
            this.StopVehicleSound();
            this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
        }
    }
    if (!this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
        if (!this.m_blupiNage && !this.m_blupiSurf && this.IsSurfWater(this.m_blupiPos)) {
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.m_blupiAir = 0;
            this.m_blupiNage = 0;
            this.m_blupiSurf = 1;
            this.StopBlupi();
            this.m_blupiVitesse.x = 0;
            this.m_blupiVitesse.y = 0;
            this.MoveObjectPlouf(this.m_blupiPos);
            if (this.m_blupiTransport !== -1) {
                this.m_blupiPos.y = this.m_blupiPos.y - 10;
                this.m_blupiTransport = -1;
            }
            if (this.m_blupiCloud) {
                this.m_blupiCloud = 0;
                this.m_jauges[JAUGE_POWER].SetHide(1);
            }
        }
        if (!this.m_blupiNage && !this.IsSurfWater(this.m_blupiPos) && this.IsDeepWater(this.m_blupiPos)) {
            if (!this.m_blupiSurf) {
                this.StopBlupi();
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
        tinyPoint.x = this.m_blupiPos.x;
        tinyPoint.y = this.m_blupiPos.y - DIMBLUPIY;
        if ((this.m_blupiSurf || this.m_blupiNage) &&
            (this.m_blupiPos.y % DIMOBJY === DIMOBJY - BLUPISURF || this.m_blupiPos.y % DIMOBJY === ((DIMOBJY / 2) | 0)) &&
            this.IsOutWater(tinyPoint) && this.m_keyPress & KEY_JUMP) {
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
                    this.m_blupiPos.y = this.m_blupiPos.y - 10;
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
                this.m_blupiPos.y = this.m_blupiPos.y + 30;
                this.m_blupiVitesse.x = 0;
                this.m_blupiVitesse.y = 0;
                this.PlaySound(SOUND_JUMP0, this.m_blupiPos, 0);
                this.m_jauges[JAUGE_AIR].SetHide(1);
            } else {
                this.m_blupiNage = 0;
                this.m_blupiSurf = 0;
                this.m_blupiAir = 0;
                this.StopBlupi();
                this.m_blupiPos.y = this.m_blupiPos.y - 10;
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
    if ((this.m_blupiHelico || this.m_blupiJeep || this.m_blupiTank || this.m_blupiSkate) && this.m_blupiFocus &&
        (this.IsSurfWater(this.m_blupiPos) || this.IsDeepWater(this.m_blupiPos))) {
        this.StopBlupi();
        this.m_blupiHelico = 0;
        this.m_blupiJeep = 0;
        this.m_blupiTank = 0;
        this.m_blupiSkate = 0;
        tinyPoint.x = this.m_blupiPos.x - 34;
        tinyPoint.y = this.m_blupiPos.y - 34;
        this.ObjectStart(tinyPoint, TYPE_EXPLO2, 0, 1);
        this.m_decorAction = 1;
        this.m_decorPhase = 0;
        this.StopVehicleSound();
        this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
    }
    if (this.m_blupiFocus && !this.m_blupiSuspend && !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank &&
        !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && this.m_blupiNoBarre === 0 &&
        this.GetTypeBarre(this.m_blupiPos) === 1) {
        tinyPoint.x = this.m_blupiPos.x;
        tinyPoint.y = (((this.m_blupiPos.y + 22) / DIMOBJY) | 0) * DIMOBJY + BLUPISUSPEND;
        rect.left = tinyPoint.x + 12; rect.right = tinyPoint.x + DIMBLUPIX - 12;
        rect.top = tinyPoint.y + 11; rect.bottom = tinyPoint.y + DIMBLUPIY - 2;
        if (!this.DecorDetect(rect, 1)) {
            this.m_blupiPos = pt(tinyPoint);
            this.m_blupiSuspend = 1;
            this.m_blupiAir = 0;
            this.StopBlupi();
            this.m_blupiActionOuf = 0;
            this.PlaySound(SOUND_SUSPENDTOC, this.m_blupiPos, 0);
        }
    }
    if (this.m_blupiNoBarre > 0) this.m_blupiNoBarre--;
    if (this.IsVentillo(this.m_blupiPos)) {
        if (this.m_blupiFocus && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiAction = ACTION_CLEAR1;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiHelico = 0;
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
            this.m_blupiRestart = 0;
            this.m_blupiActionOuf = 0;
            this.m_jauges[JAUGE_AIR].SetHide(1);
            this.m_jauges[JAUGE_POWER].SetHide(1);
        }
        tinyPoint.x = this.m_blupiPos.x - 34;
        tinyPoint.y = this.m_blupiPos.y - 34;
        this.ObjectStart(tinyPoint, TYPE_EXPLO4, 0, 1);
        this.m_decorAction = 2;
        this.m_decorPhase = 0;
        this.StopVehicleSound();
        this.PlaySound(SOUND_BOUM, this.m_blupiPos, 0);
    }
    if (this.m_blupiAction !== ACTION_BYE && this.m_blupiFocus) {
        num = this.IsWorld(this.m_blupiPos);
        if (num !== -1) {
            this.StopVehicleSound();
            this.PlaySound(SOUND_BYE, this.m_blupiPos, 0);
            this.m_blupiAction = ACTION_BYE;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiFront = 1;
        }
    }
    if (this.m_blupiAction !== ACTION_CLEAR1) {
        if (this.IsLave(this.m_blupiPos) && !this.m_blupiShield && !this.m_bSuperBlupi) {
            this.m_blupiAction = ACTION_CLEAR1;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiHelico = 0;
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
            this.m_blupiAir = 0;
            this.m_blupiPos.y = ((this.m_blupiPos.y / DIMOBJY) | 0) * DIMOBJY + BLUPIOFFY;
            this.m_blupiRestart = 1;
            this.m_blupiActionOuf = 0;
            this.m_jauges[JAUGE_AIR].SetHide(1);
            this.m_jauges[JAUGE_POWER].SetHide(1);
            this.StopVehicleSound();
            this.PlaySound(SOUND_FALL, this.m_blupiPos, 0);
        }
    }
    const tinyPoint5 = { x: 0, y: 0 };

    if (!this.m_blupiHelico && !this.m_blupiSkate && !this.m_blupiJeep && !this.m_blupiTank && this.m_blupiFocus) {
        num = this.MockeryDetect(this.m_blupiPos);
        if (num !== 0) {
            this.m_blupiActionOuf = num;
            this.m_blupiTimeOuf = 0;
        }
    }
    num = this.MoveObjectDetect(this.m_blupiPos, bNear);
    if (num !== -1 && !bNear.v && this.m_moveObject[num].type === TYPE_BOMBEDOWN && !this.m_blupiHelico && !this.m_blupiJeep &&
        !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend &&
        !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiFocus) {
        this.m_blupiActionOuf = 48;
        this.m_blupiTimeOuf = 0;
    }
    if (num !== -1 && bNear.v) {
        const mo = this.m_moveObject[num];
        const free = () => !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate &&
            !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus && this.m_blupiPosHelico.x === -1;
        const dropMagic = () => {
            if (this.m_blupiCloud || this.m_blupiHide) {
                this.m_blupiCloud = 0;
                this.m_blupiHide = 0;
                this.m_jauges[JAUGE_POWER].SetHide(1);
            }
        };
        if (mo.type === TYPE_HELICO && free()) {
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
        if (mo.type === TYPE_JEEP && free()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.StopBlupi();
            this.m_blupiAir = 0;
            this.m_blupiJeep = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        if (mo.type === TYPE_TANK && free()) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_scrollAdd.x = 0;
            this.m_scrollAdd.y = 0;
            this.StopBlupi();
            this.m_blupiAir = 0;
            this.m_blupiTank = 1;
            this.m_blupiVitesse.x = 0;
            this.PlaySound(SOUND_JEEPLOW, this.m_blupiPos, 1);
            dropMagic();
        }
        if (mo.type === TYPE_BULLET && this.m_blupiFocus && this.m_blupiBullet < 10) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            tinyPoint.x = mo.posCurrent.x - this.m_posDecor.x;
            tinyPoint.y = mo.posCurrent.y - this.m_posDecor.y;
            tinyPoint5.x = 450;
            tinyPoint5.y = 430;
            this.VoyageInit(tinyPoint, tinyPoint5, 177, 10);
            this.m_blupiBullet += 10;
            if (this.m_blupiBullet > 10) this.m_blupiBullet = 10;
        }
        if (mo.type === TYPE_SKATE && free()) {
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
        if ((mo.type === TYPE_BOMBEDOWN || mo.type === TYPE_BOMBEUP || mo.type === TYPE_BOMBEMOVE ||
            mo.type === TYPE_BULLDOZER || mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU) &&
            !this.m_blupiShield && !this.m_bSuperBlupi) {
            if (!this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate &&
                (this.m_blupiFocus || this.m_blupiAction === ACTION_AIR || this.m_blupiAction === ACTION_JUMPAIE)) {
                if (this.m_blupiHelico) this.m_blupiAir = 1;
                this.m_blupiAction = ACTION_CLEAR1;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
                this.m_blupiHelico = 0;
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
                this.m_blupiRestart = 0;
                this.m_blupiActionOuf = 0;
                this.m_jauges[JAUGE_AIR].SetHide(1);
                this.m_jauges[JAUGE_POWER].SetHide(1);
            }
            if (mo.type === TYPE_POISSON || mo.type === TYPE_OISEAU) {
                tinyPoint.x = mo.posCurrent.x;
                tinyPoint.y = mo.posCurrent.y;
                this.ObjectDelete(tinyPoint, mo.type);
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                this.m_decorAction = 2;
                this.m_decorPhase = 0;
            } else {
                tinyPoint.x = mo.posCurrent.x;
                tinyPoint.y = mo.posCurrent.y;
                this.ObjectDelete(tinyPoint, mo.type);
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO1, 0, 1);
                this.m_decorAction = 1;
                this.m_decorPhase = 0;
            }
            if (!this.m_blupiJeep && !this.m_blupiTank) this.StopVehicleSound();
            this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
        }
        if (mo.type === TYPE_BALLE && !this.m_blupiShield && !this.m_bSuperBlupi && this.m_blupiAction !== ACTION_WIN &&
            this.m_blupiAction !== ACTION_BYE && this.m_blupiAction !== ACTION_CLEAR1 && this.m_blupiAction !== ACTION_GLU &&
            this.m_blupiAction !== 57 && this.m_blupiAction !== ACTION_HIDE) {
            tinyPoint.x = mo.posCurrent.x;
            tinyPoint.y = mo.posCurrent.y;
            this.ObjectDelete(tinyPoint, mo.type);
            this.m_blupiAction = ACTION_GLU;
            this.m_blupiPhase = 0;
            this.m_blupiSuspend = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.m_blupiRestart = 1;
            if (bAirStart) this.m_blupiAir = 1;
            if (!this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate) {
                this.PlaySound(SOUND_GLU, pt(mo.posCurrent), 0);
            } else {
                this.m_blupiHelico = 0;
                this.m_blupiJeep = 0;
                this.m_blupiTank = 0;
                this.m_blupiSkate = 0;
                tinyPoint.x = mo.posCurrent.x;
                tinyPoint.y = mo.posCurrent.y;
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                this.StopVehicleSound();
                this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                this.ShakeDecor();
            }
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_jauges[JAUGE_POWER].SetHide(1);
        }
        if (mo.type === TYPE_TRESOR) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            if (this.m_mission === 10) {   // BUG: VoyageInit is skipped in custom levels with id 10.
                this.m_nbTresor++;
                this.PlaySound(SOUND_TRESOR, pt(mo.posCurrent), 0);
            } else {
                tinyPoint.x = mo.posCurrent.x - this.m_posDecor.x;
                tinyPoint.y = mo.posCurrent.y - this.m_posDecor.y;
                const endTresor = { x: 572, y: 436 };   // a local `end` of the original's inner block
                this.VoyageInit(tinyPoint, endTresor, 6, CHELEMENT);
            }
        }
        if (mo.type === TYPE_EGG && this.m_nbVies < 10 && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            tinyPoint.x = mo.posCurrent.x - this.m_posDecor.x;
            tinyPoint.y = mo.posCurrent.y - this.m_posDecor.y;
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
        if (mo.type === TYPE_POWER && !this.m_blupiShield && !this.m_blupiPower && !this.m_blupiHelico && !this.m_blupiJeep &&
            !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiAction = ACTION_SUCETTE;
            this.m_blupiPhase = 0;
            this.m_blupiCloud = 0;
            this.m_blupiHide = 0;
            this.m_blupiFocus = 0;
            this.PlaySound(SOUND_SUCETTE, end, 0);
        }
        if (mo.type === TYPE_DRINK && !this.m_blupiShield && !this.m_blupiPower && !this.m_blupiCloud && !this.m_blupiHide &&
            !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
            this.ObjectDelete(pt(mo.posCurrent), mo.type);
            this.m_blupiAction = ACTION_DRINK;
            this.m_blupiPhase = 0;
            this.m_blupiShield = 0;
            this.m_blupiPower = 0;
            this.m_blupiJumpAie = 0;
            this.m_blupiFocus = 0;
            this.PlaySound(SOUND_DRINK, end, 0);
        }
        if (mo.type === TYPE_CHARGE && !this.m_blupiShield && !this.m_blupiPower && !this.m_blupiCloud && !this.m_blupiHelico &&
            !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && this.m_blupiFocus) {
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
                    tinyPoint.x = mo.posCurrent.x - this.m_posDecor.x;
                    tinyPoint.y = mo.posCurrent.y - this.m_posDecor.y;
                    tinyPoint5.x = 520;
                    tinyPoint5.y = 438;
                    this.VoyageInit(tinyPoint, tinyPoint5, this.GetIconPerso(), CHBUTTON);
                }
            } else if (!this.m_blupiShield && !this.m_bSuperBlupi) {
                this.ObjectDelete(pt(mo.posCurrent), mo.type);
                this.m_blupiAction = ACTION_CLEAR1;
                this.m_blupiPhase = 0;
                this.m_blupiFocus = 0;
                this.m_blupiHelico = 0;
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
                this.m_blupiRestart = 0;
                this.m_blupiActionOuf = 0;
                this.m_jauges[JAUGE_AIR].SetHide(1);
                this.m_jauges[JAUGE_POWER].SetHide(1);
                tinyPoint.x = mo.posCurrent.x;
                tinyPoint.y = mo.posCurrent.y;
                tinyPoint.x -= 34;
                tinyPoint.y -= 34;
                this.ObjectStart(tinyPoint, TYPE_EXPLO3, 0, 1);
                this.StopVehicleSound();
                this.PlaySound(SOUND_BOUM, pt(mo.posCurrent), 0);
                this.ShakeDecor();
            }
        }
        if (mo.type === 12 && !this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate &&
            !this.m_blupiNage && !this.m_blupiSurf && !this.m_blupiSuspend && this.m_blupiFocus &&
            this.m_blupiAction === ACTION_MARCH) {
            end.x = mo.posCurrent.x;
            end.y = mo.posCurrent.y;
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
            if (!this.TestPushCaisse(num, end, 0)) this.m_blupiPos.x = blupiPos.x;
        }
        if ((mo.type === TYPE_GOAL || mo.type === TYPE_CLE) && this.m_blupiFocus) {
            if (this.m_goalPhase === 0) {
                if (this.m_nbTresor >= this.m_totalTresor) {
                    if (mo.type === TYPE_CLE) this.m_bFoundCle = 1;
                    this.StopVehicleSound();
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
    {
        const out = { v: 0 };
        this.NetPlayerCollide(this.m_blupiPos, out);
        num = out.v;
    }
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
        if (this.m_blupiHelico || this.m_blupiJeep || this.m_blupiTank || this.m_blupiSkate) {
            if (this.m_blupiHelico) {
                tinyPoint.x = this.m_blupiPos.x;
                tinyPoint.y = this.m_blupiPos.y;
                tinyPoint.y -= 2;
                this.ObjectStart(tinyPoint, TYPE_HELICO, 0, 1);
            }
            if (this.m_blupiTransport === -1) {
                if (this.m_blupiJeep) this.ObjectStart(pt(this.m_blupiPos), TYPE_JEEP, 0, 1);
                if (this.m_blupiTank) this.ObjectStart(pt(this.m_blupiPos), TYPE_TANK, 0, 1);
                if (this.m_blupiSkate) {
                    tinyPoint.x = this.m_blupiPos.x;
                    tinyPoint.y = this.m_blupiPos.y;
                    tinyPoint.y--;
                    this.ObjectStart(tinyPoint, TYPE_SKATE, 0, 1);
                }
            }
            this.m_blupiHelico = 0;
            this.m_blupiJeep = 0;
            this.m_blupiTank = 0;
            this.m_blupiSkate = 0;
            this.StopVehicleSound();
        }
        this.PlaySound(SOUND_ELECTRO, pt(this.m_blupiPos), 0);
    }

    if (this.m_blupiAction === ACTION_PUSH && this.m_blupiFocus) {
        num = this.CaisseInFront();
        if (num !== -1) {
            end.x = this.m_moveObject[num].posCurrent.x;
            end.y = this.m_moveObject[num].posCurrent.y;
            if (this.m_blupiDir === DIR_LEFT) end.x = this.m_blupiPos.x - 59;
            else end.x = this.m_blupiPos.x + 55;
            if (!this.TestPushCaisse(num, end, 0)) this.m_blupiPos.x = blupiPos.x;
        } else {
            this.StopBlupi();
        }
    }
    if (this.m_blupiAction === ACTION_POP && this.m_blupiFocus) {
        num = this.CaisseInFront();
        if (num !== -1) {
            end.x = this.m_moveObject[num].posCurrent.x;
            end.y = this.m_moveObject[num].posCurrent.y;
            if (this.m_blupiDir === DIR_LEFT) end.x = this.m_blupiPos.x - 59;
            else end.x = this.m_blupiPos.x + 55;
            if (!this.TestPushCaisse(num, end, 1)) this.StopBlupi();
        } else {
            this.StopBlupi();
        }
    }
    if (!this.m_blupiHelico && !this.m_blupiJeep && !this.m_blupiTank && !this.m_blupiSkate && !this.m_blupiNage &&
        !this.m_blupiSurf && this.m_blupiFocus) {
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
        if ((this.m_blupiActionOuf === ACTION_MOCKERY || this.m_blupiActionOuf === ACTION_MOCKERYi) && this.m_blupiAction === ACTION_STOP) {
            if (this.m_blupiTimeOuf < 20) {
                this.m_blupiAction = this.m_blupiActionOuf;
                this.m_blupiPhase = 0;
            }
            this.m_blupiActionOuf = 0;
        }
    }
    if (this.m_blupiAction === ACTION_MARCH && this.m_blupiActionOuf !== ACTION_MOCKERY &&
        this.m_blupiActionOuf !== ACTION_MOCKERYi && !this.m_blupiSurf && !this.m_blupiNage) {
        this.m_blupiActionOuf = 0;
    }
    if (this.m_blupiActionOuf !== 0) this.m_blupiTimeOuf++;
    if (this.m_blupiTimeMockery > 0) this.m_blupiTimeMockery--;
    if (this.m_blupiPos.x - 30 > this.m_blupiPosHelico.x || this.m_blupiPos.x + 30 < this.m_blupiPosHelico.x ||
        this.m_blupiPos.y - 30 > this.m_blupiPosHelico.y || this.m_blupiPos.y + 30 < this.m_blupiPosHelico.y) {
        this.m_blupiPosHelico.x = -1;
    }
    if (this.m_blupiTimeFire > 0) this.m_blupiTimeFire--;
    if ((this.m_blupiAction === ACTION_CLEAR1 && this.m_blupiPhase === 70) ||
        (this.m_blupiAction === ACTION_DROWN && this.m_blupiPhase === 90) ||
        (this.m_blupiAction === ACTION_GLU && this.m_blupiPhase === 90) ||
        (this.m_blupiAction === 57 && this.m_blupiPhase === 90)) {
        if (this.m_nbVies > 0) {
            this.m_blupiAction = ACTION_HIDE;
            this.m_blupiIcon = -1;
            this.m_blupiPhase = 0;
            if (this.m_blupiRestart || this.m_bMulti) this.m_blupiPos = pt(this.m_blupiValidPos);
            blupiPos = this.GetPosDecor(this.m_blupiPos);
            tinyPoint.x = this.m_blupiPos.x - blupiPos.x;
            tinyPoint.y = this.m_blupiPos.y - blupiPos.y;
            this.VoyageInit(this.VoyageGetPosVie(this.m_nbVies), tinyPoint, 48, this.GetBlupiChannelStandard());
            this.NetSendBarePacket(PK_DIE, this.m_nbVies);
        } else {
            this.m_nbVies = -1;
            this.m_term = -1;
            this.DoorsLost();
            this.NetSendBarePacket(PK_LOST, 0);
        }
    }
    if (this.m_bMulti && this.m_blupiAction !== ACTION_WIN) {
        let count = 0;
        for (num = 0; num < MAXNETPLAYER; num++) {
            if (this.m_pNetwork.m_players[num].bIsPresent) count++;
        }
        if (count < 2) {
            this.StopVehicleSound();
            this.PlaySound(14, pt(this.m_moveObject[num].posCurrent), 0);
            this.m_blupiAction = ACTION_WIN;
            this.m_blupiPhase = 0;
            this.m_blupiFocus = 0;
            this.m_blupiFront = 1;
            this.m_blupiAir = 0;
            this.m_blupiHelico = 0;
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
        if (this.m_bPrivate) {
            this.m_term = 1;
        } else if (this.m_mission === 1) {
            this.m_term = this.FirstHubWinTerm();
        } else if (this.m_mission === this.FinalMission()) {
            this.m_term = -2;
        } else if (this.m_bFoundCle) {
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
            else if (num === 99) this.m_term = 1;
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
    if (this.m_blupiFocus && !this.m_blupiAir && !this.m_blupiHelico && !this.m_blupiShield && !bIsOpen.v && !bIsOpen2.v &&
        this.m_blupiTransport === -1) {
        if (this.m_blupiFifoNb > 0) this.m_blupiValidPos = pt(this.m_blupiFifoPos[0]);
        this.BlupiAddFifo(this.m_blupiPos);
    }
    end.x = this.m_blupiPos.x + this.m_scrollAdd.x;
    end.y = this.m_blupiPos.y + this.m_scrollAdd.y;
    const num28 = Math.abs(this.m_scrollPoint.x - end.x);
    const num29 = Math.abs(this.m_scrollPoint.y - end.y);
    num4 = SCROLL_SPEED;
    if (num28 > SCROLL_MARGX * 2) num4 += ((num28 - SCROLL_MARGX * 2) / 4) | 0;
    if (num29 > SCROLL_MARGY * 2) num4 += ((num29 - SCROLL_MARGY * 2) / 4) | 0;
    if (this.m_scrollPoint.x < end.x) {
        this.m_scrollPoint.x = this.m_scrollPoint.x + num4;
        if (this.m_scrollPoint.x >= end.x) this.m_scrollPoint.x = end.x;
    }
    if (this.m_scrollPoint.x > end.x) {
        this.m_scrollPoint.x = this.m_scrollPoint.x - num4;
        if (this.m_scrollPoint.x <= end.x) this.m_scrollPoint.x = end.x;
    }
    if (this.m_scrollPoint.y < end.y) {
        this.m_scrollPoint.y = this.m_scrollPoint.y + num4;
        if (this.m_scrollPoint.y >= end.y) this.m_scrollPoint.y = end.y;
    }
    if (this.m_scrollPoint.y > end.y) {
        this.m_scrollPoint.y = this.m_scrollPoint.y - num4;
        if (this.m_scrollPoint.y <= end.y) this.m_scrollPoint.y = end.y;
    }
    if (this.m_phase === WM_PHASE_PLAY || this.m_phase === WM_PHASE_PLAYTEST) this.m_posDecor = this.GetPosDecor(this.m_scrollPoint);
    if (this.m_time % 4 === 0) this.AdaptMotorVehicleSound(this.m_blupiPos);
    this.VoyageStep();

    this.m_lastKeyPress = this.m_keyPress;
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

/** Whether a rectangle meets the decor's solid quarters (or a box, with bCaisse). */
P.DecorDetect = function (rect, bCaisse = 1) {
    if (rect.left < 0 || rect.top < 0) return 1;
    let num = this.m_dimDecor.x === 0 ? 640 : 6400;
    if (rect.right > num) return 1;
    if (this.m_blupiHelico || this.m_blupiNage || this.m_blupiSurf) {
        num = this.m_dimDecor.y === 0 ? 480 : 6400;
        if (rect.bottom > num) return 1;
    }
    const num2 = (rect.left / 16) | 0;
    const num3 = ((rect.right + 16 - 1) / 16) | 0;
    const num4 = (rect.top / 16) | 0;
    const num5 = ((rect.bottom + 16 - 1) / 16) | 0;
    for (let i = num4; i <= num5; i++) {
        for (let j = num2; j <= num3; j++) {
            let num6 = (j / 4) | 0;
            let num7 = (i / 4) | 0;
            if (num6 >= 0 && num6 < 100 && num7 >= 0 && num7 < 100) {
                const icon = this.m_decor[num6 * MAXCELY + num7];
                if (icon >= 0 && icon < MAXQUART && (!this.m_blupiHelico || icon !== 214)) {
                    num6 = j % 4;
                    num7 = i % 4;
                    if (table_decor_quart[icon * 16 + num7 * 4 + num6] !== 0) {
                        // IntersectRect(&tinyRect, &src, &rect) with src the 16x16 quarter
                        const l = j * 16, t = i * 16;
                        if (rectsMeet(l, t, l + 16, t + 16, rect)) return 1;
                    }
                }
            }
        }
    }
    if (!bCaisse) return 0;
    for (let k = 0; k < this.m_nbRankCaisse; k++) {
        const num8 = this.m_rankCaisse[k];
        const p = this.m_moveObject[num8].posCurrent;
        if (rectsMeet(p.x, p.y, p.x + 64, p.y + 64, rect)) return 1;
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
    let offset = 0;
    let speed;
    const t = this.m_time, ph = this.m_blupiPhase;
    if (this.m_blupiAction === ACTION_TURN) return;
    if (this.m_blupiHelico) {
        if (this.m_blupiVitesse.y < -5) {
            if (![0, 2, 5, 8, 10, 11, 16, 18].includes(t % 20)) return;
        } else if (this.m_blupiVitesse.x === 0) {
            if (![0, 12, 30].includes(t % 50)) return;
        } else {
            if (![0, 3, 5, 11, 15].includes(t % 20)) return;
        }
        offset = 22;
    }
    if (this.m_blupiJeep) {
        if (this.m_blupiVitesse.x === 0) {
            if (![0, 12, 20, 35].includes(ph % 50)) return;
        } else {
            if (![0, 3, 5, 11, 15].includes(ph % 20)) return;
        }
        offset = 32;
    }
    if (this.m_blupiTank) {
        if (this.m_blupiVitesse.x === 0) {
            if (![0, 15, 28].includes(ph % 50)) return;
        } else {
            if (![0, 4, 12].includes(ph % 20)) return;
        }
        offset = 35;
    }
    if (offset !== 0) {
        if (this.m_blupiDir === DIR_RIGHT) {
            pos.x += 5 - offset;
            speed = -20;
        } else {
            pos.x += offset;
            speed = 20;
        }
        this.ObjectStart(pos, TYPE_POLLUTION, speed, 1);
    }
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
    if (icon >= 174 && icon <= 181) return icon - 173;
    if (icon === 184) return 99;
    return -1;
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
    const rect = { left: pos2.x + 12, right: pos2.x + 48, top: pos2.y + 58, bottom: pos2.y + 59 };
    if (this.DecorDetect(rect, 1)) return 2;
    return 1;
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
    if (icon >= 0 && icon < MAXQUART) {
        for (let i = 0; i < 16; i++) if (table_decor_quart[icon * 16 + i] !== 0) return 0;
    }
    return 1;
};

P.IsBlocIcon = function (icon) {
    if (icon < 0 || icon >= MAXQUART) return 0;
    for (let i = 0; i < 16; i++) if (table_decor_quart[icon * 16 + i] === 0) return 0;
    return 1;
};

P.SearchDistRight = function (pos, dir, type) {
    let num = 0;
    const cel = { x: ((pos.x + ((DIMOBJX / 2) | 0)) / DIMOBJX) | 0, y: ((pos.y + ((DIMOBJY / 2) | 0)) / DIMOBJY) | 0 };
    while (this.IsValidCel(cel) && !this.IsBlocIcon(this.m_decor[cel.x * MAXCELY + cel.y])) {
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
