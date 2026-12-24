// Progress in the browser's own storage.  Every shape the save has ever had can still be read: add a step to UP when it changes.
const KEY = 'crimson.save', BAK = 'crimson.save.bak'; export const VER = 3, LAST = 9; // chapter 9 is the free evening after the ending
export const START = { 1: ['open', [0, 1.1, -188], 'A'] }; // filled in by chapters.js
const world = () => ({ clear: [], sel: {}, own: ['chae'], party: ['chae'], grow: {}, bag: { gear: [], mat: {} }, got: [], warp: [], quest: {}, slain: {}, best: {}, total: 0, main: null });
const blank = () => ({ v: VER, ch: 1, step: 'open', bells: [], frags: [], flags: {}, hp: 10000, at: [0, 1.1, -188], reg: 'A', time: 0, kills: 0, deaths: 0, done: false, ...world() });
const UP = {
  1: s => ({ ...s, bells: Array.isArray(s.bells) ? s.bells : Object.keys(s.bells ?? {}).filter(k => s.bells[k]), flags: s.flags ?? {}, v: 2 }), // v1 kept the bells as { west: true }
  2: s => ({ ...s, ...world(), reg: 'A', clear: s.done ? [1] : [], sel: s.flags?.end !== undefined ? { end1: s.flags.end } : {}, v: 3 }), // v2 knew one chapter and one character
};
const ids = (a, d) => Array.isArray(a) ? a.filter(x => typeof x === 'string') : d, obj = (o, d = {}) => o && typeof o === 'object' && !Array.isArray(o) ? o : d;
export const Save = {
  blank,
  parse(t) { try { let s = JSON.parse(t); if (!s || typeof s !== 'object' || !(s.v >= 1) || s.v > VER) return null; while (s.v < VER) s = UP[s.v](s); s = { ...blank(), ...s }; if (!Array.isArray(s.at) || s.at.length < 3 || s.at.some(n => !Number.isFinite(n)) || typeof s.step !== 'string' || !(s.ch >= 1 && s.ch <= LAST)) return null;
    s.own = ids(s.own, ['chae']); if (!s.own.includes('chae')) s.own.unshift('chae'); s.party = ids(s.party, ['chae']).filter(w => s.own.includes(w)).slice(0, 3); if (!s.party.length) s.party = ['chae']; for (const k of ['flags', 'sel', 'grow', 'quest', 'slain', 'best']) s[k] = obj(s[k]); const b = obj(s.bag); s.bag = { gear: Array.isArray(b.gear) ? b.gear.filter(g => g && typeof g.id === 'string') : [], mat: obj(b.mat) }; for (const k of ['frags', 'got', 'warp', 'bells', 'clear']) if (!Array.isArray(s[k])) s[k] = []; return s; } catch { return null; } },
  // a file that got damaged falls back to the copy made when the last chapter began
  load() { try { const t = localStorage.getItem(KEY); return t ? this.parse(t) ?? null : null; } catch { return null; } },
  store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } },
  backup(s) { try { localStorage.setItem(BAK, JSON.stringify(s)); } catch {} },
  restore() { try { const t = localStorage.getItem(BAK); return t ? this.parse(t) : null; } catch { return null; } },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
  // open a chapter from its beginning; what belongs to the journey (people, levels, bag, shards) stays
  enter(s, ch) { const [step, at, reg] = START[ch]; s.total = (s.total ?? 0) + (s.time ?? 0); Object.assign(s, { ch, step, at: [...at], reg, flags: {}, bells: [], done: false, time: 0, kills: 0, deaths: 0 }); return s; },
  next(s) { if (s.main) { const m = s.main; s.main = null; Object.assign(s, m); return s; } return this.enter(s, Math.min(LAST, s.ch + 1)); },
  // play an old chapter again; the place in the journey is kept aside until it is over
  replay(s, ch) { s.main ??= { ch: s.ch, step: s.step, at: s.at, reg: s.reg, flags: s.flags, bells: s.bells, done: s.done, time: s.time, kills: s.kills, deaths: s.deaths }; const m = s.main; this.enter(s, ch); s.main = m; return s; },
};
