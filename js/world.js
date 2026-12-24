// 누리결 — 월드: 청크 스트리밍, 블록 편집, 흐르는 물, 레이캐스트
import { CS, H, SEA, AREA, B, BLOCKS, KIND, OPAQUE, WATER0, WATERF, isWater, TRUNK_R } from './defs.js';
// 모듈 워커가 막힌 환경(일부 샌드박스)에서는 소스를 받아 blob 으로 다시 만든다
let workerURL = new URL('./worker.js', import.meta.url).href;
export async function prepareWorker(seed) {
  const probe = u => new Promise(r => { let w; const end = v => { w && w.terminate(); r(v); }; try { w = new Worker(u, { type: 'module' }); } catch { return end(false); } w.onerror = () => end(false); w.onmessage = () => end(true); w.postMessage({ type: 'seed', seed, spawn: 1 }); setTimeout(() => end(false), 15000); });
  if (await probe(workerURL)) return true; const src = async (n, map = {}) => { let t = await (await fetch(new URL('./' + n, import.meta.url))).text(); for (const k in map) t = t.split(`'./${k}'`).join(`'${map[k]}'`); return URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); };
  const defs = await src('defs.js'), gen = await src('gen.js', { 'defs.js': defs }); workerURL = await src('worker.js', { 'defs.js': defs, 'gen.js': gen }); if (!await probe(workerURL)) throw Error('이 브라우저에서는 지형을 만드는 작업자(Web Worker)를 쓸 수 없습니다.'); return false;
}
const K = (x, z) => (x + 32768) * 65536 + (z + 32768);
export class World {
  constructor(R, seed, edits) {
    this.R = R; this.seed = seed; this.ch = new Map(); this.edits = edits || new Map(); this.genQ = new Set(); this.waterQ = new Map(); this.wt = 0; this.dirty = new Map(); this.jobs = new Map(); this.falls = new Map(); this.treeCb = new Map(); this.treeId = 1; this.view = R.q.view; this.far = [null, null]; this.lanterns = new Map(); this.edgesPending = new Set(); this.dryQ = new Map();
    this.spawnP = new Promise(r => this.spawnR = r); this.start(); }
  start() {
    const seed = this.seed, n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)); this.ws = []; for (let i = 0; i < n; i++) { const w = new Worker(workerURL, { type: 'module' }); w.busy = 0; w.onmessage = e => this.msg(w, e.data); w.onerror = e => console.error('worker', e.message, e.filename, e.lineno); w.postMessage({ type: 'seed', seed, spawn: i == 0 }); this.ws.push(w); }
  }
  reset() { // 편집을 모두 버리고 처음 상태로
    for (const w of this.ws) w.terminate(); for (const k of [...this.ch.keys()]) this.R.delChunk(k); for (const m of [this.ch, this.edits, this.genQ, this.waterQ, this.falls, this.lanterns, this.edgesPending, this.dryQ]) m.clear(); this.order = this.lc = null; this.farBusy = false; this.start();
  }
  post(m, tr) { const w = this.ws.reduce((a, b) => a.busy <= b.busy ? a : b); w.busy++; w.postMessage(m, tr || []); }
  msg(w, m) {
    if (m.type == 'spawn') return this.spawnR(m.p); w.busy--;
    if (m.type == 'gen') { this.genQ.delete(m.key); const c = { D: m.D, x: m.x, z: m.z, ver: 1, sent: 0, got: 0, key: m.key }; const e = this.edits.get(m.x + ',' + m.z); if (e) for (const i in e) c.D[i] = e[i]; this.ch.set(m.key, c); for (const i of m.springs) if (c.D[i] == WATER0) this.wake(m.x * 16 + i % 16, i / AREA | 0, m.z * 16 + (i % AREA >> 4)); }
    else if (m.type == 'mesh') { const c = this.ch.get(m.key); if (!c) return; c.got = m.ver; c.pend = false; this.R.setChunk(m.key, c.x, c.z, m); if (m.lights.length) this.lanterns.set(m.key, Array.from({ length: m.lights.length / 3 }, (_, i) => [m.lights[i * 3] + c.x * 16 + .5, m.lights[i * 3 + 1] + .5, m.lights[i * 3 + 2] + c.z * 16 + .5])); else this.lanterns.delete(m.key); }
    else if (m.type == 'tree') { const f = this.treeCb.get(m.id); this.treeCb.delete(m.id); f && f({ W: this.R.mesh(m.W, 'G'), F: this.R.mesh(m.F, 'G') }); }
    else if (m.type == 'far') { this.R.setFar(m.level, m); this.farBusy = false; }
  }
  tree(cells, sky, cb) { const id = this.treeId++; this.treeCb.set(id, cb); this.post({ type: 'tree', id, cells, sky }); }
  chunkAt(x, z) { return this.ch.get(K(x >> 4, z >> 4)); }
  get(x, y, z) { if (y < 0) return B.BEDROCK; if (y >= H) return 0; const kx = x >> 4, kz = z >> 4; let c = this.lc; if (!c || c.x != kx || c.z != kz) { c = this.ch.get(K(kx, kz)); if (!c) return y < SEA ? B.GRANITE : 0; this.lc = c; } return c.D[y * AREA + (z & 15) * 16 + (x & 15)]; }
  set(x, y, z, b, save = true) {
    if (y < 1 || y >= H) return false; const cx = x >> 4, cz = z >> 4, c = this.ch.get(K(cx, cz)); if (!c) return false; const i = y * AREA + (z & 15) * 16 + (x & 15), o = c.D[i]; if (o == b) return false; c.D[i] = b;
    if (save) { const k = cx + ',' + cz; let e = this.edits.get(k); if (!e) this.edits.set(k, e = {}); e[i] = b; } const lx = x & 15, lz = z & 15, lit = BLOCKS[o]?.light || BLOCKS[b]?.light, wide = lit || OPAQUE[o] != OPAQUE[b];
    for (let a = -1; a < 2; a++) for (let d = -1; d < 2; d++) { const near = (a == 0 || (a < 0 ? lx < 2 : lx > 13)) && (d == 0 || (d < 0 ? lz < 2 : lz > 13)); if (near || wide) { const n = this.ch.get(K(cx + a, cz + d)); if (n) { n.ver++; n.pri = near ? 2 : Math.max(n.pri || 0, 1); } } } return true;
  }
  update(px, pz, dt) {
    const cx = Math.floor(px / 16), cz = Math.floor(pz / 16), V = this.view, cap = this.ws.length * 2; let load = this.ws.reduce((a, w) => a + w.busy, 0);
    if (this.cx != cx || this.cz != cz || !this.order) { this.cx = cx; this.cz = cz; const o = []; for (let a = -V - 1; a <= V + 1; a++) for (let b = -V - 1; b <= V + 1; b++) { const d = Math.hypot(a, b); if (d <= V + 1.5) o.push([a, b, d]); } o.sort((p, q) => p[2] - q[2]); this.order = o; for (const [k, c] of this.ch) if (Math.hypot(c.x - cx, c.z - cz) > V + 3) { this.ch.delete(k); this.R.delChunk(k); this.lanterns.delete(k); if (this.lc == c) this.lc = null; } }
    // 편집 우선
    for (const c of this.ch.values()) if (c.pri && c.ver != c.sent && !c.pend && load < cap + 6) { this.mesh(c); load++; }
    for (const [a, b, d] of this.order) { if (load >= cap) break; const x = cx + a, z = cz + b, k = K(x, z), c = this.ch.get(k); if (!c) { if (!this.genQ.has(k)) { this.genQ.add(k); this.post({ type: 'gen', key: k, x, z }); load++; } } else if (d <= V && c.ver != c.sent && !c.pend) { if (this.mesh(c)) load++; } }
    if (!this.farBusy) { const q = this.R.q.far; for (const l of [0, 1]) { const st = l ? 16 : q[1], f = this.far[l], g = st * 16; if (!f || Math.hypot(f[0] - px, f[1] - pz) > g * 1.5) { const x = Math.round(px / g) * g, z = Math.round(pz / g) * g; this.far[l] = [x, z]; this.farBusy = true; this.post({ type: 'far', level: l, x, z, size: q[0], step: st }); break; } } }
    this.wt += dt; if (this.wt > .16) { this.wt = 0; this.flow(); }
  }
  mesh(c) { const n = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = this.ch.get(K(c.x + i, c.z + j)); if (!q) return false; n.push(q.D); } c.sent = c.ver; c.pend = true; c.pri = 0; this.post({ type: 'mesh', key: c.key, ver: c.ver, n }); return true; }
  readyAround(px, pz, r) { let n = 0, t = 0; const cx = Math.floor(px / 16), cz = Math.floor(pz / 16); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { t++; const c = this.ch.get(K(cx + a, cz + b)); if (c && c.got) n++; } return n / t; }
  // ------------------------------------------------------------ 흐르는 물(세포 자동자)
  wake(x, y, z) { this.waterQ.set(x + ',' + y + ',' + z, [x, y, z]); }
  wakeAll(x, y, z) { this.wake(x, y, z); for (const [a, b, c] of N6) this.wake(x + a, y + b, z + c); }
  // 흐르는 물 한 칸이 남아 있을 수 있는지. 나보다 센 공급원이 없으면 바로 마른다(약한 물끼리 서로 붙들지 않게)
  keep(x, y, z, b) {
    let want = 0; const lv = b => b == WATER0 || b == WATERF ? 0 : b - WATER0;
    if (isWater(this.get(x, y + 1, z))) want = WATERF; else { let m = 9, src = 0; for (const [a, d] of N4) { const q = this.get(x + a, y, z + d); if (!isWater(q)) continue; if (q == WATER0) src++; if (q == WATERF && !OPAQUE[this.get(x + a, y - 1, z + d)]) continue; m = Math.min(m, lv(q)); } const u = this.get(x, y - 1, z); if (src > 1 && (OPAQUE[u] || u == WATER0)) want = WATER0; else if (m < 7 && m < lv(b)) want = WATER0 + m + 1; }
    if (want != b) { this.set(x, y, z, want, false); this.wakeAll(x, y, z); if (!want) for (const [a, c, d] of N6) this.dryQ.set((x + a) + ',' + (y + c) + ',' + (z + d), [x + a, y + c, z + d]); }
    return want;
  }
  flow() {
    if (!this.waterQ.size) return; const l = []; for (const [k, v] of this.waterQ) { l.push(v); this.waterQ.delete(k); if (l.length > 260) break; } const open = b => b == 0 || KIND[b] == 5, lv = b => b == WATER0 || b == WATERF ? 0 : b - WATER0;
    for (const [x, y, z] of l) {
      const c = this.chunkAt(x, z); if (!c) continue; let b = this.get(x, y, z); if (!isWater(b)) continue;
      if (b != WATER0 && !(b = this.keep(x, y, z, b))) continue;
      const u = this.get(x, y - 1, z); if (open(u) || (isWater(u) && u != WATER0 && u != WATERF)) { this.set(x, y - 1, z, WATERF, false); this.wake(x, y - 1, z); if (b != WATER0) { this.fall(x, y - 1, z); continue; } } else if (isWater(u)) { if (b != WATER0) { this.fall(x, y, z); continue; } }
      const n = lv(b) + 1; if (n > 7) continue; // 가까운 낭떠러지가 있으면 그쪽으로만 흐른다(물줄기가 모인다)
      let bd = 9; const ds = N4.map(([a, d]) => { for (let k = 1; k < 5; k++) { const q = this.get(x + a * k, y, z + d * k); if (!open(q) && !(isWater(q) && q != WATER0)) return 9; const w = this.get(x + a * k, y - 1, z + d * k); if (open(w) || isWater(w)) { bd = Math.min(bd, k); return k; } } return 9; });
      for (let i = 0; i < 4; i++) { if (bd < 9 && ds[i] > bd) continue; const [a, d] = N4[i], q = this.get(x + a, y, z + d); if (open(q) || (isWater(q) && q != WATER0 && q != WATERF && lv(q) > n)) { if (!this.chunkAt(x + a, z + d)) { this.edgesPending.add([x, y, z]); continue; } this.set(x + a, y, z + d, WATER0 + n, false); this.wake(x + a, y, z + d); } }
    }
    for (let k = 0; k < 2 && this.dryQ.size; k++) { const l = [...this.dryQ.values()]; this.dryQ.clear(); for (const [x, y, z] of l) { const b = this.get(x, y, z); if (isWater(b) && b != WATER0) this.keep(x, y, z, b); } } // 마름은 흐름보다 세 배 빨리 번진다
    if (this.edgesPending.size > 0 && Math.random() < .05) { for (const p of this.edgesPending) this.wake(...p); this.edgesPending.clear(); }
  }
  fall(x, y, z) { let b = y; while (b > 1 && isWater(this.get(x, b - 1, z)) && this.get(x, b - 1, z) == WATERF) b--; const u = this.get(x, b - 1, z); if (u == WATER0 || OPAQUE[u]) this.falls.set(x + ',' + z, [x + .5, u == WATER0 ? b - .1 : b + .2, z + .5]); }
  // ------------------------------------------------------------ 충돌·광선
  solidBox(b) { const k = KIND[b]; if (k == 1 || k == 6) return FULL; if (k == 2) { const r = TRUNK_R[BLOCKS[b].sp]; return [.5 - r, 0, .5 - r, .5 + r, 1, .5 + r]; } return null; }
  pickBox(b) { const k = KIND[b]; if (k == 3) return [.3, .2, .3, .7, .8, .7]; if (k == 4) return FULL; if (k == 5) return b == B.STONES ? [.25, 0, .25, .75, .3, .75] : [.2, 0, .2, .8, .75, .8]; return this.solidBox(b); }
  hits(x0, y0, z0, x1, y1, z1) { for (let y = Math.floor(y0); y <= Math.floor(y1); y++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) { const s = this.solidBox(this.get(x, y, z)); if (s && x1 > x + s[0] && x0 < x + s[3] && y1 > y + s[1] && y0 < y + s[4] && z1 > z + s[2] && z0 < z + s[5]) return true; } return false; }
  ray(o, d, max, water) {
    let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]); const s = d.map(v => v > 0 ? 1 : -1), dt = d.map(v => Math.abs(1 / (v || 1e-9))), t = [0, 1, 2].map(i => ((d[i] > 0 ? Math.floor(o[i]) + 1 - o[i] : o[i] - Math.floor(o[i]))) * dt[i]); let c = 0;
    while (c < max) { const b = this.get(x, y, z); let bx = b ? (water && b == WATER0 ? FULL : this.pickBox(b)) : null; if (bx) { let a = -1e9, e = 1e9, ax = 0; const p = [x, y, z]; for (let i = 0; i < 3; i++) { let q = (p[i] + bx[i] - o[i]) / (d[i] || 1e-9), r = (p[i] + bx[i + 3] - o[i]) / (d[i] || 1e-9); if (q > r) [q, r] = [r, q]; if (q > a) { a = q; ax = i; } e = Math.min(e, r); } if (a <= e && e > 0 && a < max) { const n = [0, 0, 0]; n[ax] = -s[ax]; return { x, y, z, b, n, t: Math.max(a, 0), p: o.map((v, i) => v + d[i] * Math.max(a, 0)) }; } }
      if (t[0] < t[1] && t[0] < t[2]) { x += s[0]; c = t[0]; t[0] += dt[0]; } else if (t[1] < t[2]) { y += s[1]; c = t[1]; t[1] += dt[1]; } else { z += s[2]; c = t[2]; t[2] += dt[2]; } } return null;
  }
  ground(x, y, z) { x = Math.floor(x); z = Math.floor(z); for (let k = Math.min(H - 1, Math.floor(y)); k > 0; k--) if (OPAQUE[this.get(x, k, z)]) return k + 1; return 0; }
  skyAt(x, y, z) { x = Math.floor(x); z = Math.floor(z); let l = 15; for (let k = Math.floor(y); k < H; k++) { const b = this.get(x, k, z); if (OPAQUE[b]) { l = 0; break; } if (KIND[b] == 4) l -= 1.2; } if (l > 0) return Math.max(l, 3) / 15; let m = 0; for (const [a, d] of N4) for (let r = 1; r < 9; r++) { const q = this.get(x + a * r, Math.floor(y), z + d * r); if (OPAQUE[q]) break; let o = 1; for (let k = Math.floor(y); k < Math.min(H, y + 40); k++) if (OPAQUE[this.get(x + a * r, k, z + d * r)]) { o = 0; break; } if (o) { m = Math.max(m, 1 - r / 11); break; } } return m; }
  warmAt(x, y, z) { let w = 0; for (const l of this.lanterns.values()) for (const p of l) { const d = Math.abs(p[0] - x) + Math.abs(p[1] - y) + Math.abs(p[2] - z); w = Math.max(w, 1 - d / 15); } return w; }
}
const FULL = [0, 0, 0, 1, 1, 1], N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
