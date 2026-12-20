// The Speedy Eggbert Demo (eGames, 1999; target sb1/eggbert/demo): the Eggbert 1 source with the
// demo arms resolved (games/sb1-eggbert-demo/, README there). Only the functions that overlay
// changes are overridden; ReadConfig's missing Benchmark=/TrueColor= keys are in blupi.js
// (editionKey 1).

import { CDecor } from '../decor_all.js';
import { CEvent } from '../event_all.js';
import { DrawText } from '../text.js';
// @imports-begin
import {
    FONTGOLD, FONTLITTLE, TX_DEMO_END1, TX_DEMO_END2, TX_DEMO_END3, TX_DEMO_END4, WM_BUTTON2,
    WM_BUTTON3, WM_BUTTON4, WM_BUTTON5, WM_BUTTON6, WM_BUTTON7, WM_BUTTON8, WM_NEXT,
    WM_PHASE_BUILD, WM_PHASE_GAMEREAD, WM_PHASE_GAMEREADp, WM_PHASE_GAMEWRITE, WM_PHASE_MUSIC,
    WM_PHASE_NAMEDESIGN, WM_PHASE_READDESIGN, WM_PHASE_REGION, WM_PHASE_WRITEDESIGN, WM_PREV,
} from '../generated/constants.js';
// @imports-end

/** The eGames demo and Valueware share the demo arms of event.cpp (#if _DEMO || _VALUE). */
export function demoEventArms(Base, label) {
    return class extends Base {
        DrawVersion() {
            DrawText(this.m_pPixmap, { x: 414, y: 437 }, 'Version 1.0', FONTLITTLE);   // its own label, not VERSION_TEXT
            DrawText(this.m_pPixmap, { x: 414, y: 450 }, label, FONTGOLD);
        }

        NetAdjustLobbyHostButtons(allReady, nbReady) {
            this.SetDemo(WM_PREV, 1);
            this.SetDemo(WM_NEXT, 1);
        }

        ChangePhaseInfoButtons() {
            this.SetDemo(WM_PHASE_REGION, 1);
            this.SetDemo(WM_PHASE_NAMEDESIGN, 1);
            this.SetDemo(WM_PHASE_MUSIC, 1);
            this.SetDemo(WM_PREV, 1);
            this.SetDemo(WM_NEXT, 1);
            this.SetHide(WM_PHASE_BUILD, 0);
            this.SetDemo(WM_PHASE_WRITEDESIGN, 1);
            this.SetDemo(WM_PHASE_READDESIGN, 1);
        }

        ChangePhaseGamerDemo() {
            for (const b of [WM_BUTTON2, WM_BUTTON3, WM_BUTTON4, WM_BUTTON5, WM_BUTTON6, WM_BUTTON7, WM_BUTTON8, WM_PHASE_GAMEREAD]) {
                this.SetDemo(b, 1);
            }
        }

        ChangePhaseStopDemo() {
            this.SetDemo(WM_PHASE_GAMEWRITE, 1);
            this.SetDemo(WM_PHASE_GAMEREADp, 1);
        }

        /** Cheat 0 (build official missions) does nothing. */
        CheatBuildOfficialMissions() { return 0; }
    };
}

/** Level and save files carry the demo marker 1; an official level without it is refused. */
export function demoDecorArms(Base) {
    return class extends Base {
        WriteRevision(buffer) {
            buffer.minRev = 3;
            buffer.reserve1[0] = 1;
        }

        ReadAccepts(mission, buffer) { return !(mission < 200 && buffer.reserve1[0] === 0); }

        SaveMarker() { return 1; }
    };
}

export class EggbertDemoDecor extends demoDecorArms(CDecor) {
    /** DrawInfo hides the treasure count only for mission 1. */
    ShowsTreasureCount() { return this.m_mission !== 1 || this.m_bPrivate; }

    /** The demo ends after mission 40. */
    FinalMission() { return 40; }
}

export class EggbertDemoEvent extends demoEventArms(CEvent, 'D E M O') {
    ByeTextIds() { return [TX_DEMO_END1, TX_DEMO_END2, TX_DEMO_END3, TX_DEMO_END4]; }

    /** Without its first world the demo closes. */
    TestCdFailed() {
        this.postClose();
        return 1;
    }

    /** Escape does not return from a world's hub to the first hub. */
    EscapeReturnsToFirstHub() { return false; }
}
