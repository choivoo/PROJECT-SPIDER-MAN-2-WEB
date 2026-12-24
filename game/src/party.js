// The people travelling together: loading, taking turns on the field, sharing energy, standing in for each other, and the numbers each one has.
import * as THREE from 'three';
import { Player } from './player.js';
import { CAST, WHO } from './cast.js';
import { WHITE, GOLD } from './vfx.js';
import { clamp } from './util.js';
export const MAX = 3, CD = .9;
export class Party {
  constructor(g) { this.g = g; this.ids = ['chae']; this.own = ['chae']; this.men = {}; this.buf = {}; this.got = {}; this.actors = []; this.cd = 0; this.sh = 0; this.chainT = 0; this.combo = 0; }
  // ---- files.  The first character is part of the start; the others arrive when somebody needs them
  bytes(who) { return this.buf[who] ??= fetch(CAST[who].glb).then(r => { if (!r.ok) throw new Error(who + ' ' + r.status); return r.arrayBuffer(); }).catch(e => { delete this.buf[who]; throw e; }); }
  load(who, slot = 'me') { const k = slot + ':' + who; return this.got[k] ??= this.bytes(who).then(b => this.g.vrm(slot === 'mate' && who === 'chae', b, who)).then(v => { const p = new Player(this.g, v, { remote: slot === 'mate', id: slot, who }); p.root.visible = false; p.vis = 0; this.g.outline(v); if (slot === 'me') { this.men[who] = p; this.tune(p); p.reset(); } return p; }).catch(e => { delete this.got[k]; throw e; }); }
  get list() { return this.ids.map(w => this.men[w]).filter(Boolean); }
  get alive() { return this.list.filter(p => !p.dead); }
  has(w) { return this.ids.includes(w); }
  // numbers from levels, equipment and shards; growth.js puts them together
  tune(p) { const s = this.g.growth?.stats(p.who) ?? { hp: p.def.hp, pow: p.def.atk ?? 1, armor: p.def.armor ?? 1 }, f = p.maxHp ? p.hp / p.maxHp : 1; p.maxHp0 = p.maxHp = s.hp; p.hp = p.dead ? 0 : Math.round(s.hp * f); p.pow = s.pow; p.armor = s.armor; p.X = s.x ?? {}; p.sk = s.sk ?? [1, 1, 1]; p.crit = s.crit; p.critD = s.critD; p.cdr = s.cdr; p.regen = s.regen; p.setK = s.set; }
  tuneAll() { for (const w in this.men) this.tune(this.men[w]); }
  // choose who travels.  Resolves when everybody's model is there
  async set(ids, lead) { ids = [...new Set(ids)].filter(w => CAST[w]).slice(0, MAX); if (!ids.length) ids = ['chae']; await Promise.all(ids.map(w => this.load(w))); this.ids = ids; const p = this.men[lead ?? ids[0]] ?? this.men[ids[0]]; if (this.g.me !== p) this.put(p); for (const w in this.men) if (this.men[w] !== p && !this.actors.includes(this.men[w])) this.away(this.men[w]); this.draw(); return p; }
  away(p) { p.root.visible = false; p.vis = 0; p.swapped = false; p.out_ = false; p.clip = null; p.name = null; }
  // take over the place of the one on the field, without any staging
  put(q) { const g = this.g, p = g.me; if (p === q) return q; if (p) { q.pos.copy(p.pos); q.yaw = p.yaw; q.vel.set(0, 0, 0); q.floor = p.floor; q.vy = p.vy; q.air = p.air; q.airN = 0; q.airD = p.airD; q.sp = p.sp; q.want = p.want; q.wantM = p.wantM; q.gazeAt = null; this.away(p); } q.vis = 1; q.root.visible = true; q.swapped = false; q.out_ = false; q.buf = null; q.clip = null; q.name = null; q.setFrom(.01); g.me = q; this.draw(); return q; }
  // scenes belong to the heroine
  lead(v) { const g = this.g; if (v) { this.was = g.me.who; const p = this.men.chae; for (const q of this.list) if (q.out_) this.away(q); if (p && g.me !== p) { if (p.dead) { p.dead = false; p.hp = Math.max(1, Math.round(p.maxHp * .3)); } this.put(p); p.stop(); } } else { const p = this.men[this.was]; if (p && p !== g.me && this.has(this.was) && !p.dead) this.put(p); this.was = null; } }
  // ---- the change itself
  ready(i) { const q = this.men[this.ids[i]]; return q && q !== this.g.me && !q.dead && (this.cd <= 0 || this.chainT > 0); }
  pick(i, o = {}) {
    const g = this.g, p = g.me, q = this.men[this.ids[i]]; if (!q || q === p || g.cutting || g.over) return false; if (q.dead) { g.hud.toast('쓰러져 있다'); return false; } const free = this.chainT > 0; if (this.cd > 0 && !free && !o.force) return false; if (!p.dead && !free && !p.can('swap') && !o.force) return false; if (g.climb?.on || p.swim || this.actors.includes(q)) return false;
    const T = g.target(p.pos), near = T && T.distanceTo(p.pos) < 11, act = p.clip && !p.dead && !p.clip.dash && !p.clip.loop && !['hit', 'hitB', 'hitL', 'hitR', 'land', 'jump', 'fall', 'glide', 'guard', 'guardHit', 'deflect', 'gbreak', 'down', 'roll'].includes(p.name), left = p.at(p.air ? 0 : -.75, 0, -.5);
    q.pos.copy(act && near ? left : p.pos); q.yaw = p.yaw; q.floor = p.floor; q.vy = p.air ? Math.max(p.vy, 1) : 0; q.air = p.air; q.airN = 0; q.airD = 1; q.sp = p.sp; q.want = p.want; q.wantM = p.wantM; q.buf = null; q.inv = Math.max(q.inv, .35); q.vis = 1; q.root.visible = true; q.out_ = q.swapped = false; q.clip = null; q.name = null; q.combo = p.combo; q.comboT = p.comboT; q.cur.set(q.def.ready ?? q.cur); q.out.set(q.cur);
    // whoever leaves finishes the blow first
    p.want = null; p.wantM = 0; p.buf = null; if (act) { p.out_ = true; p.swapped = true; p.outT = 2.4; } else { this.poof(p); this.away(p); if (p.dead) p.root.visible = false; }
    g.me = q; this.cd = CD; this.draw(); g.audio.play('swap'); g.net?.act({ a: 'who', w: q.who, y: +q.yaw.toFixed(3), p: q.pos.toArray().map(v => +v.toFixed(2)) }); g.vfx.sigil(q.at(0, 0, 0), 1.7, .5, q.col, q.def.gl); g.vfx.flare(q.at(0, 1.1, 0), 3.4, .25, q.col); g.vfx.sparks(q.at(0, 1, 0), 16, 6, q.def.spark ?? {});
    if (near && !q.air && q.M.swapIn) { const n = free ? ++this.combo : 0; q.chainK = n ? 1.6 + .5 * n : 1; q.begin('swapIn'); if (n) { g.hud.toast(n > 1 ? `연계 ${n}` : '연계'); g.slow(.16, .35); g.camc.punch(6); g.vfx.ring(q.at(0, 1, .8), 3.4, .4, GOLD, 'cam'); this.chainT = Math.max(this.chainT, 1.5); if (n >= this.alive.length + 1) this.chainT = 0; } } else if (q.air) q.play('fall', { silent: 1 }); return true;
  }
  poof(p) { const f = this.g.vfx, c = p.col; f.sigil(p.at(0, 0, 0), 1.2, .4, c, p.def.gl); f.sparks(p.at(0, 1, 0), 18, 4, { up: 1.2, ...(p.def.spark ?? {}) }); f.streak(p.at(0, .1, 0), p.at(0, 2.2, 0), .7, .28, c); }
  // an enemy that has lost its footing invites everybody in
  open(t = 4) { if (this.alive.length < 2) return; this.chainT = t; this.combo = 0; this.g.hud.toast(this.g.input.touch ? '동료를 눌러 연계' : '1 · 2 · 3으로 연계'); }
  cycle() { const n = this.ids.length; if (n < 2) return; const i = this.ids.indexOf(this.g.me.who); for (let k = 1; k < n; k++) if (this.ready((i + k) % n)) return this.pick((i + k) % n); }
  // ---- shared fortune
  gain(p, e) { for (const q of this.list) if (q !== p && !q.dead) { q.energy = Math.min(100, q.energy + e * .45 * (1 + (q.X?.en ?? 0))); } }
  heal(f, only) { for (const q of only ? [only] : this.alive) if (!q.dead) { const d = Math.round(q.maxHp * f); if (q.hp < q.maxHp) { q.hp = Math.min(q.maxHp, q.hp + d); if (q === this.g.me && f >= .03) this.g.hud.num(q.at(0, 1.7, 0), '+' + d.toLocaleString('ko'), 'g'); } } this.g.net?.send?.({ k: 'aid', h: f }); }
  shield(n) { this.sh = 8; for (const q of this.alive) q.shield = Math.max(q.shield ?? 0, n); this.g.vfx.dome(this.g.me.at(0, .1, 0), 1.6, .8, this.g.me.col); this.g.net?.send?.({ k: 'aid', s: n }); }
  revive(f) { for (const q of this.list) if (q.dead) { q.dead = false; q.hp = Math.round(q.maxHp * f); q.clip = null; q.name = null; } this.draw(); }
  restore() { this.revive(1); for (const q of this.list) { q.hp = q.maxHp; q.stam = 100; q.shield = 0; } }
  // the one on the field has fallen: somebody else steps in, if anybody still can
  fallen(p) { const next = this.ids.findIndex(w => this.men[w] && !this.men[w].dead && this.men[w] !== p); if (next < 0) return false; const g = this.g; g.hud.toast(`${p.def.name} 쓰러짐`); g.slow(.5, .3); g.wait(1.15, () => { if (g.me === p && p.dead && !g.over) { this.cd = 0; this.pick(next, { force: 1 }); g.me.inv = 1.6; } }); return true; }
  onResonance(R) { for (const q of this.alive) q.energy = Math.min(100, q.energy + 8); }
  onLeave(p) { this.poof(p); this.away(p); }
  // ---- everyone who is not under control
  update(dt, raw) {
    const g = this.g; this.cd = Math.max(0, this.cd - raw); if (this.chainT > 0 && (this.chainT -= raw) <= 0) this.combo = 0; if (this.sh > 0 && (this.sh -= dt) <= 0) for (const q of this.list) q.shield = 0;
    for (const q of this.list) { if (q === g.me) { if (q.regen && !q.dead) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * q.regen * dt); continue; } q.cdE = Math.max(0, q.cdE - dt); if (q.out_) { q.want = null; q.wantM = 0; q.update(dt); q.outT -= dt; if (q.dead) continue; if (!q.clip || q.clip.loop || q.t > (q.clip.cancel < 9 ? q.clip.cancel + .12 : q.clip.len) || q.outT < 0 || /^(land|fall|jump)$/.test(q.name)) this.onLeave(q); } else { q.stam = 100; q.inv = 0; } }
    for (const a of this.actors) this.act(a, dt);
  }
  late(dt) { for (const q of this.list) if (q !== this.g.me && q.out_) q.late(dt); for (const a of this.actors) if (a.root.visible) a.late(dt); }
  // ---- people of the party in scenes: they stand, walk, look and speak
  async actor(who, x, z, yaw = 0, y = 0) { const p = await this.load(who); if (!this.actors.includes(p)) this.actors.push(p); this.place(p, x, z, yaw, y); return p; }
  stand(who, x, z, yaw = 0, y = 0) { const p = this.men[who]; if (!p) return null; if (!this.actors.includes(p) && p !== this.g.me) this.actors.push(p); this.place(p, x, z, yaw, y); return p; }
  place(p, x, z, yaw, y) { p.dead = false; p.pos.set(x, y, z); p.floor = y; p.air = false; p.yaw = p.yaw0 = yaw; p.want = null; p.wantM = 0; p.sp = 0; p.clip = null; p.name = null; p.vis = 1; p.root.visible = true; p.out_ = false; p.walkTo = null; p.lookAt_ = null; p.vrm.scene.visible = true; p.cur.set(p.def.stand ?? p.cur); p.out.set(p.cur); p.blendT = 9; }
  act(p, dt) { if (p === this.g.me) return; if (p.walkTo) { const dx = p.walkTo.x - p.pos.x, dz = p.walkTo.z - p.pos.z, d = Math.hypot(dx, dz); if (d > .25) { p.want = Math.atan2(dx, dz); p.wantM = p.pace ?? .45; } else { p.walkTo = null; p.want = null; p.wantM = 0; } } else { p.want = null; p.wantM = 0; const L = p.lookAt_, a = L ? Math.atan2(L.x - p.pos.x, L.z - p.pos.z) : p.yaw0; let d = (a - p.yaw + Math.PI) % (2 * Math.PI); if (d < 0) d += 2 * Math.PI; d -= Math.PI; if (!p.clip) p.yaw += clamp(d, -4 * dt, 4 * dt); } p.sprint = false; p.update(dt); }
  dismiss(who) { this.actors = this.actors.filter(p => { if (who && p.who !== who) return true; if (p !== this.g.me) { p.vrm.look.mood = null; p.vrm.look.speak(null); p.gazeAt = null; this.away(p); } return false; }); }
  // ---- the strip of faces
  draw() { const el = document.querySelector('#party'); if (!el) return; el.hidden = this.ids.length < 2; if (el.dataset.k === this.ids.join()) return; el.dataset.k = this.ids.join(); el.replaceChildren(...this.ids.map((w, i) => { const b = document.createElement('button'), im = document.createElement('img'), k = document.createElement('kbd'), h = document.createElement('i'), r = document.createElement('em'); b.type = 'button'; b.dataset.i = i; b.setAttribute('aria-label', CAST[w].name + '(으)로 바꾸기'); im.src = `face-${w}.webp`; im.alt = ''; k.textContent = i + 1; b.style.setProperty('--c', CAST[w].tint); b.append(im, h, r, k); const go = e => { e.preventDefault(); e.stopPropagation(); if (this.g.input.enabled) this.pick(i); }; b.addEventListener('touchstart', go, { passive: false }); b.addEventListener('mousedown', go); return b; })); }
  hud() { const el = document.querySelector('#party'); if (!el || el.hidden) return; [...el.children].forEach((b, i) => { const q = this.men[this.ids[i]]; if (!q) return; const hp = Math.round(clamp(q.hp / q.maxHp) * 100), en = Math.round(q.energy), k = [hp, en, q === this.g.me, q.dead, this.chainT > 0 && q !== this.g.me && !q.dead, this.cd > 0].join(); if (b.dataset.v === k) return; b.dataset.v = k; b.style.setProperty('--h', hp + '%'); b.style.setProperty('--e', en + '%'); b.classList.toggle('on', q === this.g.me); b.classList.toggle('ko', q.dead); b.classList.toggle('full', en >= 100); b.classList.toggle('call', this.chainT > 0 && q !== this.g.me && !q.dead); b.classList.toggle('wait', this.cd > 0 && q !== this.g.me); }); }
}
export { WHO };
