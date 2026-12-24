// Chapter progress in the browser's own storage.  Every shape the save has ever had can still be read: add a step to UP when it changes.
const KEY = 'crimson.save'; export const VER = 2;
const blank = () => ({ v: VER, ch: 1, step: 'open', bells: [], frags: [], flags: {}, hp: 10000, at: [0, 1.1, -188], time: 0, kills: 0, deaths: 0, done: false });
const UP = { 1: s => ({ ...blank(), ...s, bells: Array.isArray(s.bells) ? s.bells : Object.keys(s.bells ?? {}).filter(k => s.bells[k]), flags: s.flags ?? {}, v: 2 }) }; // v1 kept the bells as { west: true }
export const Save = {
  blank,
  parse(t) { try { let s = JSON.parse(t); if (!s || typeof s !== 'object' || !(s.v >= 1) || s.v > VER) return null; while (s.v < VER) s = UP[s.v](s); s = { ...blank(), ...s }; if (!Array.isArray(s.at) || s.at.some(n => !Number.isFinite(n)) || typeof s.step !== 'string') return null; return s; } catch { return null; } },
  load() { try { const t = localStorage.getItem(KEY); return t ? this.parse(t) : null; } catch { return null; } },
  store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
};
