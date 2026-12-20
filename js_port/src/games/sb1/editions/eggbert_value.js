// Speedy Eggbert SE Valueware (eGames; target sb1/eggbert/value): the Eggbert 1 source with the
// _VALUE arms resolved (games/sb1-eggbert-value/, README there).

import { CDecor } from '../decor_all.js';
import { CEvent } from '../event_all.js';
import { demoEventArms, demoDecorArms } from './eggbert_demo.js';

export class EggbertValueDecor extends demoDecorArms(CDecor) {
    /** Winning mission 1 ends the game. */
    FirstHubWinTerm() { return -2; }
}

export class EggbertValueEvent extends demoEventArms(CEvent, 'VALUEWARE') {}
