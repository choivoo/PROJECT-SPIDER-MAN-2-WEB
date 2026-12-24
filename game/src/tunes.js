// Music as data: every land and every great enemy has its own scale, pulse and voice.  audio.js plays it a moment ahead.
// s step length, b base frequency, r root of each bar, l melody (two bars, '.' rest, digits and letters = semitones in base 36), k/n/t/h drums, g bass, p held chord, v voice
const T = (s, b, r, l, o = {}) => ({ s, b, r, l: l.replace(/\s/g, ''), k: 'x..xx...x.x...x.', n: '....x.......x...', t: '..........xx...x', h: 'x.x.x.x.x.x.x.x.', g: 'x.x.x.x.x.x.x.x.', p: [0, 7, 15], v: 'pluck', w: 'sawtooth', ...o });
export const TUNES = {
  red: T(.115, 55, [0, 0, -4, -2, 0, 3, -4, -5], '0.7.a75.3.57.30. 7.a.c.a7.5.3.0..'),
  still: T(.132, 49, [0, -3, -5, -7, 0, -3, 2, -5], 'c...a..7...5.... 7...3..5...0....', { v: 'bell', p: [0, 7, 14, 17], k: 'x.....x...x.....', h: 'x..xx..xx..xx..x' }),
  forest: T(.125, 58.3, [0, 5, -2, 0, 3, 5, -4, -2], '7..9..c.e..c9... 5..7..9.7..42...', { v: 'flute', p: [0, 7, 16], k: 'x..x..x.x..x..x.', n: '......x.......x.', t: 'x..xx.x..x.xx...', w: 'triangle' }),
  sea: T(.128, 46.2, [0, 0, -5, -5, 3, 3, -2, -4], '0...3...7.a..... c...a...7.3.....', { v: 'horn', p: [0, 7, 12, 19], k: 'x.......x.x.....', n: '........x.......', h: '..x...x...x...x.', w: 'triangle' }),
  deep: T(.14, 41.2, [0, 1, 0, -4, 0, 1, 3, 1], '0.......1....... 7.......8...7...', { v: 'bell', p: [0, 6, 13], k: 'x...x.....x.....' }),
  forge: T(.105, 51.9, [0, 0, 3, 3, -2, -2, 5, 1], '0.0.c.0.a.0.7.5. 0.0.f.0.c.a.7.a.', { v: 'lead', k: 'x...x...x...x...', n: '..x...x...x...xx', t: '...x...x...x....', h: 'xxxxxxxxxxxxxxxx', g: 'x..x..x.x..x..x.' }),
  moon: T(.118, 43.7, [0, 1, -4, -2, 0, 1, 5, 6], 'c..b..7.8..7..3. 5..3..0.1....0..', { v: 'bell', p: [0, 7, 13], k: 'x..x..x...x..x..' }),
  mind: T(.15, 65.4, [0, -3, -7, -5, 0, -3, 2, -5], 'g...e...c....... e...c...9.......', { v: 'bell', p: [0, 7, 16, 23], k: 'x.......x.......', w: 'triangle' }),
  crown: T(.112, 48.9, [0, 5, 3, -2, 0, 5, 7, 7], '7.7.c.e.g...e.c. a.a.c.e.c...7...', { v: 'horn', p: [0, 7, 16], k: 'x..xx...x.xx....', n: '....x..x....x..x' }),
};
const B = (from, o) => ({ ...TUNES[from], ...o, l: (o.l ?? TUNES[from].l).replace(/\s/g, '') });
// one for each great enemy
export const BOSS_T = {
  keeper: TUNES.red, toller: B('still', { s: .108, l: '0.c.0.c.b.c.7... 0.d.0.d.c.a.7...', n: '....x.......x.x.' }), librarian: B('forest', { s: .108, b: 51.9, l: '0.3.7.3.8.7.3.2. 0.3.7.c.b.8.7.5.', v: 'pluck', p: [0, 7, 15] }), saint: B('sea', { s: .118, b: 43.7, l: '7...c...f.e.c... a...7...8.7.3...', k: 'x...x.x...x.x...' }),
  dreamer: B('forge', { s: .098, b: 46.2, l: '0.7.0.a.0.7.c.a. f.0.c.0.a.0.8.7.' }), judge: B('moon', { s: .104, b: 49, l: 'c.c.b.7.c.c.d.c. 8.7.5.3.5.7.8.b.', n: '....x.......x.x.' }), mirror: B('red', { s: .10, b: 61.7, l: '0.3.5.7.5.7.a.. .c.a.7.5.3.5.3.0.', v: 'bell' }), lock: B('crown', { s: .10, b: 41.2, l: '0.7.c.f.e.c.7.3. 5.8.c.h.f.c.8.7.', p: [0, 7, 12, 15] }),
  general: B('red', { s: .096, b: 43.7, k: 'x.x.x.x.x.x.xxx.', n: '..x...x...x...x.', l: '0..0..3.5..5..7. a..a..7.5..3..2.', v: 'horn' }), weeper: B('still', { s: .112, b: 52, l: 'c.b.8.7.8...7... 5.3.2.3.0.......', v: 'bell' }), deer: B('forest', { s: .10, b: 55, v: 'horn', l: '7.7.9.c.7.7.e.c. 9.7.5.7.4.2.0...' }), spider: B('moon', { s: .092, b: 55, v: 'pluck', l: '0106050103060801 0106050a08060501', h: 'xxxxxxxxxxxxxxxx' }), whale: B('sea', { s: .125, b: 36.7, l: '0.....7....... . c.....a.....8.7.', k: 'x.....x.x.......' }), crane: B('forge', { s: .10, b: 49, l: '0.0.6.0.7.0.6.0. 0.0.a.0.9.7.6.3.' }),
};
// the sound of a place: filter frequency, sharpness, level, breathing; then what is heard now and then
export const PLACE = { red: [260, .7, .05, .10, 'drip'], still: [180, 1.2, .025, .05, 'tock'], forest: [900, .5, .045, .13, 'cricket'], sea: [420, .5, .13, .16, 'gull'], deep: [140, 1.5, .10, .07, 'bubble'], forge: [110, 2.2, .14, .5, 'clank'], moon: [520, .8, .08, .09, 'hum'], mind: [300, 2, .03, .06, 'hum'], crown: [620, .6, .07, .08, 'hum'] };
