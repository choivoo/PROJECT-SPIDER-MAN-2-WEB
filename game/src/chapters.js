// The chapters in order.
import c1 from './chapter1.js'; import c2 from './chapter2.js'; import c3 from './chapter3.js'; import c4 from './chapter4.js'; import c5 from './chapter5.js'; import { START } from './save.js';
export const CHAPTERS = { 1: c1, 2: c2, 3: c3, 4: c4, 5: c5 };
for (const k in CHAPTERS) START[k] = CHAPTERS[k].start;
