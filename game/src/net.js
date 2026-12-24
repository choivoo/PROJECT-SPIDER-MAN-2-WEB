// Two-player co-op between any devices: WebRTC through PeerJS.  The host owns the enemy; each player judges the hits on themselves.
// A line that breaks is picked up again for a while, delays are measured, and nothing that arrives is trusted before it has been checked.
import { Peer } from 'peerjs';
import { CAST } from './cast.js'; import { DUEL } from './bosses.js';
const PRE = 'crimson-lock-v1-', TRY = 7;
// ---- what may come in.  Returns a cleaned copy, or null
const num = (v, a = -1e9, b = 1e9) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null, vec = (v, r = 60) => Array.isArray(v) && v.length === 3 && v.every(n => num(n) !== null) ? [num(v[0], -r, r), num(v[1], -5, 40), num(v[2], -r, r)] : null, str = (v, n = 16) => typeof v === 'string' && v.length <= n && /^[\w]+$/.test(v) ? v : null;
const opt = (o, k, v) => { if (v !== null && v !== undefined) o[k] = v; return o; };
const SHAPE = {
  ready: d => ({ w: str(d.w) }), full: () => ({}), bye: () => ({}), dead: () => ({}), ping: d => ({ t: num(d.t) ?? 0 }), pong: d => ({ t: num(d.t) ?? 0 }),
  start: d => ({ lv: Math.round(num(d.lv, 1, 99) ?? 1), kd: DUEL.includes(d.kd) ? d.kd : 'keeper' }),
  back: d => ({ lv: Math.round(num(d.lv, 1, 99) ?? 1), kd: DUEL.includes(d.kd) ? d.kd : 'keeper', h: num(d.h, 0, 1e7) ?? 1, m: num(d.m, 1, 1e7) ?? 1, f: Math.round(num(d.f, 1, 3) ?? 1), over: d.over === 'win' || d.over === 'lose' ? d.over : null }),
  act: d => { const p = vec(d.p), y = num(d.y, -50, 50), a = str(d.a); if (!a || !p || y === null || a === 'who' && !CAST[d.w]) return null; return opt({ a, p, y }, 'w', a === 'who' ? d.w : null); },
  s: d => { const p = vec(d.p), y = num(d.y, -50, 50), h = num(d.h, 0, 1e6); if (!p || y === null || h === null) return null; const o = { p, y, h, v: num(d.v, 0, 20) ?? 0, c: d.c ? 1 : 0 }; if (CAST[d.w]) o.w = d.w; const mh = num(d.mh, 1, 1e6); if (mh) o.mh = mh; return o; },
  hit: d => { const n = num(d.d, 0, 9e4); if (n === null) return null; return { d: Math.round(n), s: num(d.s, 0, 120) ?? 0, h: num(d.h, 0, 3) ?? 0, pl: Array.isArray(d.pl) && num(d.pl[0]) !== null && num(d.pl[1]) !== null ? [num(d.pl[0], -30, 30), num(d.pl[1], -30, 30)] : 0 }; },
  aid: d => ({ h: num(d.h, 0, .5) ?? 0, s: num(d.s, 0, 6000) ?? 0 }),
  boss: d => { const a = str(d.a), p = vec(d.p), g = vec(d.g), y = num(d.y, -50, 50); return a && p && g && y !== null ? opt({ a, p, g, y }, 't', d.t === 'g' || d.t === 'h' ? d.t : null) : null; },
  bs: d => { const p = vec(d.p), y = num(d.y, -50, 50), h = num(d.h, 0, 1e7), m = num(d.m, 1, 1e7); return p && y !== null && h !== null && m ? { p, y, h, m, o: num(d.o, 0, 100) ?? 100, f: Math.round(num(d.f, 1, 3) ?? 1), v: num(d.v, 0, 30) ?? 0, c: d.c ? 1 : 0, t: d.t === 'g' ? 'g' : 'h' } : null; },
  ev: d => ['break', 'phase', 'win'].includes(d.e) ? { e: d.e, n: Math.round(num(d.n, 1, 3) ?? 2) } : null,
};
export const clean = d => { if (!d || typeof d !== 'object' || !Object.hasOwn(SHAPE, d.k)) return null; const o = SHAPE[d.k](d); return o ? { k: d.k, ...o } : null; };
export class Net {
  constructor(game) { this.g = game; this.conn = null; this.role = null; this.on = false; this.lost = false; this.rtt = 0; this.bad = 0; addEventListener('pagehide', () => this.close()); }
  opts() { const p = new URLSearchParams(location.search).get('peer'); if (!p) return { debug: 0 }; const [host, port] = p.split(':'); return { host, port: +port, path: '/', secure: false, debug: 0 }; }
  open(id) { return new Promise((ok, no) => { this.drop_(); const p = this.peer = id ? new Peer(id, this.opts()) : new Peer(this.opts()); const to = setTimeout(() => no(new Error('timeout')), 12000); p.on('open', () => { clearTimeout(to); ok(p); }); p.on('error', e => { clearTimeout(to); no(e); if (!this.on && !this.lost) this.g.onNet('error', e.type); }); p.on('disconnected', () => { if (this.peer === p && !p.destroyed) setTimeout(() => { if (this.peer === p && p.disconnected && !p.destroyed) try { p.reconnect(); } catch { /* the room itself goes on without the meeting point */ } }, 1500); }); }); }
  async host() { this.close(); const code = String(Math.floor(10000 + Math.random() * 90000)); const p = await this.open(PRE + code); this.role = 'host'; this.pass = null; p.on('connection', c => { const back = this.pass && c.metadata?.pass === this.pass; if (back) return this.link(c, false, 'back'); if (this.conn || this.pass) { c.on('open', () => { c.send({ k: 'full' }); setTimeout(() => c.close(), 300); }); return; } this.pass = typeof c.metadata?.pass === 'string' && c.metadata.pass.length < 40 ? c.metadata.pass : null; this.link(c); }); return code; }
  dial(p, code) { const c = p.connect(PRE + code, { reliable: true, metadata: { pass: this.pass } }); return new Promise((ok, no) => { const to = setTimeout(() => no(new Error('timeout')), 9000); c.on('open', () => { clearTimeout(to); ok(c); }); c.on('error', no); p.on('error', no); }); }
  async join(code) { this.close(); const p = await this.open(null); this.role = 'guest'; this.code = code; this.pass = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join(''); this.link(await this.dial(p, code), true); }
  link(c, open, how = 'join') {
    const old = this.conn; this.conn = c; if (old && old !== c) old.close(); let last = performance.now(), beat = last; const gone = () => { clearInterval(iv); if (this.conn !== c) return; this.on = false; this.conn = null; if (this.role === 'guest' && this.g.inDuel) this.again(); else { this.g.onNet(this.role === 'host' && this.g.inDuel ? 'lost' : 'leave'); if (this.role === 'host' && this.pass) { clearTimeout(this.wt); this.wt = setTimeout(() => { if (!this.on && this.role === 'host') { this.pass = null; this.g.onNet('leave'); } }, 32000); } } };
    // a closed tab or a lost phone sends nothing: 8 s of silence counts as leaving (time this page itself spent asleep does not)
    const iv = setInterval(() => { const n = performance.now(); if (n - beat > 3500) last = n; beat = n; if (c.open) c.send({ k: 'ping', t: Math.round(n) }); if (this.on && n - last > 8000) { c.close(); gone(); } }, 1000), go = () => { this.on = true; this.lost = false; clearTimeout(this.wt); this.g.onNet(how); }; open ? go() : c.on('open', go);
    c.on('data', q => { last = performance.now(); const d = clean(q); if (!d) { this.bad++; return; } if (d.k === 'ping') return c.open && c.send({ k: 'pong', t: d.t }); if (d.k === 'bye') { this.pass = null; setTimeout(() => c.close(), 50); if (this.conn === c) { clearInterval(iv); this.on = false; this.conn = null; this.g.onNet('leave'); } return; } if (d.k === 'pong') { const r = last - d.t; if (r >= 0 && r < 5000) this.rtt = this.rtt ? this.rtt * .8 + r * .2 : r; return; } try { this.g.onMsg(d); } catch (e) { console.warn('net', e); } }); c.on('close', gone);
  }
  // the guest looks for the room again while the fight stands still
  async again() { this.lost = true; this.g.onNet('hold'); const pass = this.pass; for (let i = 0; i < TRY && this.lost && this.pass === pass; i++) { try { const p = await this.open(null); const c = await this.dial(p, this.code); if (!this.lost || this.pass !== pass) return c.close(); return this.link(c, true, 'back'); } catch { await new Promise(r => setTimeout(r, 1800)); } } if (this.lost && this.pass === pass) { this.lost = false; this.g.onNet('leave'); this.close(); } }
  // half of a round trip, in seconds: how old the other side's news is
  get lag() { return Math.min(.15, this.rtt / 2000); }
  send(m) { if (this.on && this.conn?.open) this.conn.send(m); }
  act(o) { this.send({ k: 'act', ...o }); }
  drop_(ms = 0) { const c = this.conn, p = this.peer; this.conn = this.peer = null; const f = () => { try { c?.close(); p?.destroy(); } catch { /* already gone */ } }; ms ? setTimeout(f, ms) : f(); }
  close() { const was = this.on; if (was) try { this.conn?.send({ k: 'bye' }); } catch { /* already gone */ } this.on = false; this.lost = false; this.pass = null; clearTimeout(this.wt); this.drop_(was ? 300 : 0); this.role = null; this.rtt = 0; }
}
