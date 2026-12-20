// The SB1-family edition programs (port/docs/EDITIONS.md): the full game (key 0), the Speedy
// Eggbert Demo (1), Speedy Eggbert SE Valueware (2) and the June 1998 Speedy Blupi demo (3). Each
// edition overrides exactly the functions its historical overlay changes.

import { CDecor } from '../decor_all.js';
import { CEvent } from '../event_all.js';
import { EggbertDemoDecor, EggbertDemoEvent } from './eggbert_demo.js';
import { EggbertValueDecor, EggbertValueEvent } from './eggbert_value.js';
import { JuneDemoDecor, JuneDemoEvent } from './blupi_demo.js';

export function createEdition(key) {
    if (key === 1) return { makeDecor: () => new EggbertDemoDecor(), makeEvent: () => new EggbertDemoEvent() };
    if (key === 2) return { makeDecor: () => new EggbertValueDecor(), makeEvent: () => new EggbertValueEvent() };
    if (key === 3) return { makeDecor: () => new JuneDemoDecor(), makeEvent: () => new JuneDemoEvent() };
    return { makeDecor: () => new CDecor(), makeEvent: () => new CEvent() };
}
