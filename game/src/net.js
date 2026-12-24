// Two-player co-op between any devices: WebRTC through PeerJS.  The host owns the enemy; each player judges the hits on themselves.
import { Peer } from 'peerjs';
const PRE = 'crimson-lock-v1-';
export class Net {
  constructor(game) { this.g = game; this.conn = null; this.role = null; this.t = 0; this.on = false; addEventListener('pagehide', () => this.close()); }
  opts() { const p = new URLSearchParams(location.search).get('peer'); if (!p) return { debug: 0 }; const [host, port] = p.split(':'); return { host, port: +port, path: '/', secure: false, debug: 0 }; }
  open(id) { return new Promise((ok, no) => { this.close(); const p = this.peer = id ? new Peer(id, this.opts()) : new Peer(this.opts()); const to = setTimeout(() => no(new Error('timeout')), 12000); p.on('open', () => { clearTimeout(to); ok(p); }); p.on('error', e => { clearTimeout(to); no(e); this.g.onNet('error', e.type); }); }); }
  async host() { const code = String(Math.floor(10000 + Math.random() * 90000)); const p = await this.open(PRE + code); this.role = 'host'; p.on('connection', c => { if (this.conn) { c.on('open', () => { c.send({ k: 'full' }); setTimeout(() => c.close(), 300); }); return; } this.link(c); }); return code; }
  async join(code) { const p = await this.open(null); this.role = 'guest'; const c = p.connect(PRE + code, { reliable: true }); await new Promise((ok, no) => { const to = setTimeout(() => no(new Error('timeout')), 12000); c.on('open', () => { clearTimeout(to); ok(); }); c.on('error', no); p.on('error', no); }); this.link(c, true); }
  link(c, open) { this.conn = c; let last = performance.now(), beat = last; const gone = () => { clearInterval(iv); if (this.conn !== c) return; this.on = false; this.conn = null; this.g.onNet('leave'); };
    // a closed tab or a lost phone sends nothing: 8 s of silence counts as leaving (time this page itself spent asleep does not)
    const iv = setInterval(() => { const n = performance.now(); if (n - beat > 3500) last = n; beat = n; if (c.open) c.send({ k: 'ping' }); if (this.on && n - last > 8000) { c.close(); gone(); } }, 1000); const go = () => { this.on = true; this.g.onNet('join'); }; open ? go() : c.on('open', go); c.on('data', d => { last = performance.now(); if (d.k === 'ping') return; try { this.g.onMsg(d); } catch (e) { console.warn('net', e); } }); c.on('close', gone); }
  send(m) { if (this.on && this.conn?.open) this.conn.send(m); }
  act(o) { this.send({ k: 'act', ...o }); }
  close() { this.on = false; this.conn?.close(); this.conn = null; this.peer?.destroy(); this.peer = null; this.role = null; }
}
