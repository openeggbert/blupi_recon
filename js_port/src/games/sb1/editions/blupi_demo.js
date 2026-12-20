// The Speedy Blupi demo of June 1998 (version 0.8; target sb1/blupi/demo): an earlier revision of
// the source with its own tree (games/sb1-blupi-demo/src/, README there). Only what differs from
// the retail source is overridden here; its data tables (the phase table without bLocked, Blupi's
// animation and mirror tables) come from that tree (editions/june_generated/, extracted).
// The single image\ folder and the 8 bpp-only screen are in blupi.js (editionKey 3).

import { sprintf } from '../../../core/c.js';
import { CDecor } from '../decor_all.js';
import { phaseTableOf } from '../event.js';
import { LoadString, AddCDPath } from '../misc.js';
import { DrawText, DrawTextLeft, GetTextWidth } from '../text.js';
import { demoEventArms } from './eggbert_demo.js';
import { CEvent } from '../event_all.js';
import { table as juneRawTable, table_blupi as juneBlupi, table_mirror as juneMirror } from './june_generated/tables.js';
// @imports-begin
import {
    FONTGOLD, FONTLITTLE, FONTWHITE, LXIMAGE, TX_DEMO_END1, TX_DEMO_END2, TX_DEMO_END3,
    TX_DEMO_END4, TX_INFO_SETUP3, TX_NON, TX_OUI, WM_BUTTON5, WM_BUTTON6,
} from '../generated/constants.js';
import {
    table_blupi, table_mirror,
} from '../generated/tables.js';
// @imports-end

const juneTable = phaseTableOf(juneRawTable, false);

export class JuneDemoDecor extends CDecor {
    tableBlupi() { return juneBlupi; }
    tableMirror() { return juneMirror; }

    /** LoadImages: the single image\ folder, no true-colour decor. */
    TrueColorDecor() { return 0; }
    DecorImageName(region) { return sprintf('image\\decor%.3d.blp', region); }

    /** DrawInfo hides the treasure count only for official mission 1. */
    ShowsTreasureCount() { return this.m_mission !== 1 || this.m_bPrivate; }

    /** DecorNextAction advances without the retail edge clamping. */
    DecorActionClamps() { return false; }

    /** GetMissionPath reads official worlds from the CD path. */
    OfficialMissionPath(str) { return AddCDPath(str); }

    /** Level revision 1.2 with the demo marker, without the mission title. */
    WriteRevision(buffer) {
        buffer.minRev = 2;
        buffer.reserve1[0] = 1;
    }
    WriteTitle(buffer) {}
    ReadAccepts(mission, buffer) { return !(mission < 200 && buffer.reserve1[0] === 0); }
    ReadTitle(majRev, minRev, buffer) {}
    SaveMarker() { return 1; }

    /** The demo ends after mission 40. */
    FinalMission() { return 40; }

    /** No decor shake after a glue explosion, a personal bomb, a squashed or shot enemy. */
    ShakeDecor() {}

    /** A swimming Blupi's bubbles: every 100 ticks, at 0 and 38. */
    SwimBlupTime() { return this.m_time % 100 === 0 || this.m_time % 100 === 38; }
}

export class JuneDemoEvent extends demoEventArms(CEvent, 'D E M O') {
    constructor() {
        super();
        this.table = juneTable;
        this.bEgames = 0;
    }

    /** The title shows its VERSION_TEXT ("Version 0.8", games/sb1-blupi-demo/src/def.h) and "D E M O". */
    DrawVersion() {
        DrawText(this.m_pPixmap, { x: 414, y: 437 }, 'Version 0.8', FONTLITTLE);
        DrawText(this.m_pPixmap, { x: 414, y: 450 }, 'D E M O', FONTGOLD);
    }

    ByeTextIds() { return [TX_DEMO_END1, TX_DEMO_END2, TX_DEMO_END3, TX_DEMO_END4]; }

    /** The win screen first lists the demo's closing texts. */
    DrawWinExtra() {
        const px = this.m_pPixmap;
        let res = LoadString(TX_DEMO_END1, 100);
        const lg = GetTextWidth(res, 0);
        DrawText(px, { x: LXIMAGE / 2 - ((lg / 2) | 0), y: 10 }, res, FONTGOLD);
        const rows = [[290, 40], [291, 58], [292, 72], [293, 86], [294, 100], [295, 114]];
        for (const [id, y] of rows) DrawText(px, { x: 350, y }, LoadString(id, 100), FONTWHITE);
        res = LoadString(296, 100);
        DrawText(px, { x: 350, y: 138 }, res, FONTGOLD);
    }

    /** The settings screen's movie switch: its title, then "yes"/"no". */
    DrawSetupExtra1() {
        DrawTextLeft(this.m_pPixmap, { x: 70, y: 300 }, LoadString(TX_INFO_SETUP3, 100), FONTWHITE);
    }
    DrawSetupExtra2() {
        let res;
        if (this.m_pMovie.GetEnable()) res = this.m_bMovie ? LoadString(TX_OUI, 100) : LoadString(TX_NON, 100);
        else res = LoadString(TX_NON, 100);
        DrawTextLeft(this.m_pPixmap, { x: 160, y: 342 }, res, FONTWHITE);
    }
    ChangePhaseSetupDemo() {
        this.SetDemo(WM_BUTTON5, 1);
        this.SetDemo(WM_BUTTON6, 1);
    }

    /** A missing background, mission or first world closes the program. */
    BackgroundFailed() {
        this.postClose();
        return 1;
    }
    MissionReadFailed() {
        this.postClose();
        return 1;
    }
    TestCdFailed() {
        this.postClose();
        return 1;
    }

    /** TryInsert goes directly to the requested phase. */
    TryInsert() {
        if (this.m_tryInsertCount === 0) this.ChangePhase(this.m_tryPhase);
        else this.m_tryInsertCount--;
    }

    DoPlayChecksWorld1() { return false; }
    EscapeReturnsToFirstHub() { return false; }
}
