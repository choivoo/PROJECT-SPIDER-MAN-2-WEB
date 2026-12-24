// The screen side of the story: talk box with choices, auto, skip and log; subtitles; fades; quest line, marker, prompts, enemy bars.
import * as THREE from 'three';
import { clamp } from './util.js';
const $ = s => document.querySelector(s), _v = new THREE.Vector3(), CPS = 26;
export const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
export class Talk {
  constructor(g) {
    this.g = g; this.el = $('#talk'); this.log = []; this.auto = false; this.on = false; this.fadeV = 0; this.fadeTo = 0; this.fadeK = 2; this.bars = Array.from({ length: 6 }, () => { const b = mk('div'); b.append(mk('i')); $('#fbars').append(b); return b; }); this.opts = [];
    this.el.addEventListener('click', e => { if (!e.target.closest('button')) this.tap = 1; }); $('#tAuto').addEventListener('click', () => this.setAuto(!this.auto)); $('#tSkip').addEventListener('click', () => { this.skip = 1; }); $('#cSkip').addEventListener('click', () => { this.cutSkip = 1; }); $('#tLog').addEventListener('click', () => this.showLog(true)); $('#lClose').addEventListener('click', () => this.showLog(false));
    addEventListener('keydown', e => { if (!this.on || e.repeat) return; if (!$('#log').hidden) { if (['Escape', 'KeyL'].includes(e.code)) this.showLog(false); return; } if (this.opts.length) { const n = +e.key; if (n >= 1 && n <= this.opts.length) this.pick(n - 1); if (['ArrowDown', 'ArrowUp'].includes(e.code)) { this.sel = (this.sel + (e.code === 'ArrowDown' ? 1 : this.opts.length - 1)) % this.opts.length; this.opts[this.sel].focus(); } if (['Enter', 'KeyF'].includes(e.code)) this.pick(this.sel); e.preventDefault(); return; } if (['Space', 'Enter', 'KeyF', 'KeyE'].includes(e.code)) { this.tap = 1; e.preventDefault(); } if (e.code === 'KeyT') this.setAuto(!this.auto); if (e.code === 'KeyL') this.showLog(true); });
  }
  setAuto(v) { this.auto = v; $('#tAuto').classList.toggle('on', v); $('#tAuto').setAttribute('aria-pressed', v); }
  showLog(v) { $('#log').hidden = !v; if (v) { $('#logL').replaceChildren(...this.log.slice(-80).map(([w, t]) => { const d = mk('p'); d.append(mk('b', '', w), mk('span', '', t)); return d; })); $('#logL').scrollTop = 1e6; } }
  open() { this.on = true; this.el.hidden = false; this.skip = this.tap = 0; } close() { this.on = false; this.el.hidden = true; this.choices([]); this.g.me.vrm.look.speak(null); }
  line(who, text) { $('#tName').textContent = who; this.text = text; this.t = 0; this.n = -1; this.tap = 0; this.full = text.length / CPS; this.hold = .95 + text.length * .050; this.log.push([who, text]); if (this.log.length > 400) this.log.shift(); this.el.classList.remove('done'); }
  // true when the reader has moved on
  tick(raw) { if (!$('#log').hidden) return false; this.t += raw; const n = Math.min(this.text.length, Math.floor(this.t * CPS) + 1); if (this.tap) { this.tap = 0; if (n < this.text.length) this.t = this.full; else return true; } if (n !== this.n) { this.n = n; $('#tText').textContent = this.text.slice(0, n); if (n % 3 === 1) this.g.audio.play('type'); if (n === this.text.length) this.el.classList.add('done'); } return this.skip || this.auto && this.t > this.full + this.hold; }
  choices(L) { this.opts = L.map((t, i) => { const b = mk('button', '', t); b.type = 'button'; b.addEventListener('click', () => this.pick(i)); return b; }); this.sel = 0; this.got = null; $('#tOpt').replaceChildren(...this.opts); this.opts[0]?.focus?.({ preventScroll: true }); }
  pick(i) { if (this.opts[i]) { this.got = i; this.g.audio.play('ui'); } }
  sub(t, who) { const e = $('#sub'); if (this.subT === t) return; this.subT = t; e.replaceChildren(); if (t) { if (who) e.append(mk('b', '', who)); e.append(mk('span', '', t)); this.log.push([who || '—', t]); } }
  fade(v, sec = .6) { this.fadeTo = v; this.fadeK = sec > 0 ? 1 / sec : 1e4; if (sec <= 0) { this.fadeV = v; $('#fade').style.opacity = v; } }
  area(t, s) { $('#toast').classList.remove('on'); const e = $('#area'); e.firstElementChild.textContent = t; e.lastElementChild.textContent = s ?? ''; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  quest(t, s) { this.qa = t; this.qb = s; this.put('q', t + s, () => { $('#quest').hidden = !t; $('#quest b').textContent = t; $('#quest span').textContent = s ?? ''; }); }
  tip(t) { this.put('tip', t, () => { $('#tip').hidden = !t; $('#tip').textContent = t; $('#tip').classList.remove('old'); clearTimeout(this.tipT); if (t) this.tipT = setTimeout(() => $('#tip').classList.add('old'), 9000); }); }
  prompt(t) { this.put('p', t, () => { $('#act').hidden = !t; $('#act span').textContent = t || ''; }); }
  put(k, v, f) { this.c ??= {}; if (this.c[k] !== v) { this.c[k] = v; f(); } }
  place(p) { const v = _v.copy(p).project(this.g.cam), z = v.z > 1; return [(z ? -v.x : v.x) * .5 + .5, .5 - (z ? -v.y : v.y) * .5, z]; }
  mark(p, d) { const m = $('#mark'); this.put('m', !!p, () => m.hidden = !p); if (!p) return; let [x, y, z] = this.place(p); if (z || x < .06 || x > .94 || y < .12 || y > .82) { const a = Math.atan2(y - .5, x - .5) , k = 1 / Math.max(Math.abs(Math.cos(a)) / .43, Math.abs(Math.sin(a)) / .33); x = .5 + Math.cos(a) * k; y = .5 + Math.sin(a) * k; } m.style.transform = `translate(${(x * innerWidth).toFixed(1)}px,${(y * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; this.put('md', Math.round(d), () => m.lastElementChild.textContent = Math.round(d) + 'm'); }
  update(raw, foes, bar) {
    if (Math.abs(this.fadeV - this.fadeTo) > .001) { const s = raw * this.fadeK; this.fadeV += clamp(this.fadeTo - this.fadeV, -s, s); $('#fade').style.opacity = this.fadeV; } let i = 0;
    for (const f of foes) { if (i >= 6) break; if (f.dead || !f.aware || f === bar || !f.root.visible) continue; const [x, y, z] = this.place(f.at(0, 2.95, 0)); if (z) continue; const b = this.bars[i++]; b.style.display = 'block'; b.style.transform = `translate(${(x * innerWidth).toFixed(1)}px,${(y * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; b.firstChild.style.transform = `scaleX(${clamp(f.hp / f.maxHp).toFixed(3)})`; b.classList.toggle('t', f === this.g.tgt); } for (; i < 6; i++) if (this.bars[i].style.display !== 'none') this.bars[i].style.display = 'none';
  }
}
