import type { Sfx } from '../game/types';
import { save } from './save';
import { SONGS, type Song } from './songs';
import { clamp, lerp, TAU } from './util';

const SR = 44100, NOTE: Record<string, number> = { c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11 };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const parseChord = (c: string) => { const m = /^([A-G][#b]?)(m?)$/.exec(c)!; const r = NOTE[m[1].toLowerCase()]; return { root: r, notes: [r, r + (m[2] ? 3 : 4), r + 7] }; };
const parseLine = (s: string) => { let t = 0; const o: { t: number; n: number; l: number }[] = []; for (const k of s.split(/\s+/)) { const [n, l] = k.split('.'); const len = +l; if (n !== '-') { const m = /^([a-g][#b]?)(\d)$/.exec(n)!; o.push({ t, n: NOTE[m[1]] + (+m[2] + 1) * 12, l: len }); } t += len; } return o; };

/* ───── 효과음: 샘플을 직접 계산해 버퍼로 굽는다 ───── */
type Gen = (t: number, i: number) => number;
const env = (t: number, a: number, d: number, p = 2) => (t < a ? t / a : Math.pow(clamp(1 - (t - a) / d), p));
const saw = (p: number) => 2 * (p - Math.floor(p + .5)), sq = (p: number) => (p % 1 < .5 ? 1 : -1), sin = (p: number) => Math.sin(p * TAU);
function lpNoise() { let y = 0; return (c: number) => (y += (Math.random() * 2 - 1 - y) * c); }
function sweep(f0: number, f1: number, dur: number) { let p = 0; return (t: number) => (p += lerp(f0, f1, clamp(t / dur)) / SR); }
function expSweep(f0: number, f1: number, dur: number) { let p = 0; return (t: number) => (p += f0 * Math.pow(f1 / f0, clamp(t / dur)) / SR); }
const SFX: Record<string, () => [number, Gen]> = {
  shot: () => { const p = expSweep(1500, 280, .06), n = lpNoise(); return [.075, t => (sq(p(t)) * .3 + n(.5) * .5) * env(t, .001, .07, 2.4)]; },
  beam: () => { const p = sweep(320, 260, .1); return [.12, t => (saw(p(t)) * .4 + sin(p(t) * 2) * .4) * env(t, .01, .11, 1.4)]; },
  missile: () => { const n = lpNoise(); return [.32, t => n(.08 + t * .5) * 1.5 * env(t, .03, .28, 1.6)]; },
  flame: () => { const n = lpNoise(); return [.34, t => n(.09 + Math.sin(t * 90) * .02) * 1.9 * env(t, .03, .3, 1.3)]; },
  cannon: () => { const p = expSweep(260, 48, .16), n = lpNoise(); return [.26, t => (sin(p(t)) * .9 + n(.3) * .7 * env(t, .001, .06)) * env(t, .001, .25, 2)]; },
  hit: () => { const p = expSweep(2400, 900, .03), n = lpNoise(); return [.045, t => (sin(p(t)) * .4 + n(.8) * .5) * env(t, .001, .044, 2)]; },
  hitBig: () => { const p = expSweep(900, 320, .05), n = lpNoise(); return [.07, t => (sq(p(t)) * .22 + n(.5) * .6) * env(t, .001, .068, 2)]; },
  boomS: () => { const n = lpNoise(), p = expSweep(190, 42, .2); return [.38, t => (n(.32 * Math.exp(-t * 7) + .03) * 1.7 + sin(p(t)) * .5) * env(t, .002, .37, 2.2)]; },
  boomM: () => { const n = lpNoise(), p = expSweep(140, 34, .35); return [.75, t => (n(.26 * Math.exp(-t * 5) + .02) * 2.2 + sin(p(t)) * .8) * env(t, .002, .74, 2.2)]; },
  boomL: () => { const n = lpNoise(), m = lpNoise(), p = expSweep(110, 26, .7); return [1.6, t => Math.tanh((n(.22 * Math.exp(-t * 3) + .015) * 3 + m(.6) * .4 * env(t, .001, .12) + sin(p(t)) * 1.1) * env(t, .003, 1.55, 2.2) * 1.4)]; },
  bossDie: () => { const n = lpNoise(), p = expSweep(420, 24, 2.4); return [3.2, t => Math.tanh((n(.12 + .1 * Math.sin(t * 23)) * 2.2 + saw(p(t)) * .5) * env(t, .02, 3.1, 1.3) * 1.3)]; },
  bomb: () => { const n = lpNoise(), p = expSweep(90, 700, .5), q = expSweep(200, 28, 1.4); return [2.2, t => Math.tanh(t < .5 ? saw(p(t)) * .35 * (t / .5) + n(.3) * t : (n(.24 * Math.exp(-(t - .5) * 2) + .02) * 3 + sin(q(t - .5)) * 1.2) * env(t - .5, .003, 1.7, 1.8) * 1.4)]; },
  die: () => { const n = lpNoise(), p = expSweep(880, 40, .9); return [1.2, t => Math.tanh((sq(p(t)) * .4 + n(.25) * 1.4) * env(t, .002, 1.15, 1.5))]; },
  charge: () => { const p = expSweep(160, 1500, .9), q = expSweep(161.5, 1512, .9); return [.95, t => (saw(p(t)) + saw(q(t))) * .22 * clamp(t * 1.6) * (t > .88 ? (0.95 - t) / .07 : 1)]; },
  chargeFire: () => { const p = expSweep(1200, 90, .4), n = lpNoise(); return [.7, t => Math.tanh((saw(p(t)) * .6 + n(.3) * 1.2 * env(t, .001, .2)) * env(t, .002, .68, 1.8) * 1.3)]; },
  laser: () => { const p = sweep(120, 104, .8), q = sweep(361, 330, .8), n = lpNoise(); return [.85, t => (saw(p(t)) * .5 + saw(q(t)) * .3 + n(.5) * .4) * env(t, .01, .83, 1.1) * (1 + sin(t * 40) * .2) * .8]; },
  zap: () => { const n = lpNoise(); let g = 0; return [.35, (t, i) => { if (i % 190 === 0) g = Math.random() < .6 ? 1 : .1; return (n(.75) * 1.3 + sq(t * (900 + g * 1400)) * .3) * g * env(t, .001, .34, 1.4); }]; },
  wave: () => { const p = expSweep(420, 1500, .3); return [.42, t => (sin(p(t)) * .5 + sin(p(t) * 1.5) * .3) * env(t, .05, .36, 1.6)]; },
  medal: () => [.13, t => (sin(t * (t < .035 ? 1760 : 2637)) * .55 + sin(t * 5274) * .15) * env(t, .001, .128, 1.8)],
  medalGold: () => [.42, t => { const f = t < .05 ? 1760 : t < .1 ? 2217 : t < .15 ? 2637 : 3520; return (sin(t * f) * .5 + sin(t * f * 2) * .2) * env(t, .001, .41, 1.5); }],
  power: () => [.45, t => { const f = [523, 659, 784, 1047, 1319][Math.min(4, Math.floor(t / .055))]; return (sq(t * f) * .22 + sin(t * f) * .4) * env(t, .002, .44, 1.3); }],
  oneup: () => [.8, t => { const f = [659, 784, 1319, 1047, 1175, 1568][Math.min(5, Math.floor(t / .09))]; return (sq(t * f) * .24 + sin(t * f) * .4) * env(t, .002, .78, 1.1); }],
  shield: () => { const p = expSweep(300, 900, .4); return [.6, t => (sin(p(t)) * .4 + sin(p(t) * 2.01) * .25) * env(t, .08, .5, 1.5)]; },
  shieldBreak: () => { const n = lpNoise(); return [.55, t => (sin(t * 2900) * .25 + sin(t * 3870) * .2 + sin(t * 5130) * .15 + n(.7) * .6 * env(t, .001, .1)) * env(t, .001, .54, 2.4)]; },
  hyper: () => { const p = expSweep(110, 880, .7), q = expSweep(165, 1320, .7), n = lpNoise(); return [1.4, t => Math.tanh((saw(p(t)) * .4 + saw(q(t)) * .3 + n(.4) * t * .5) * env(t, .3, 1.1, 1.5) * 1.4)]; },
  graze: () => { const n = lpNoise(); return [.05, t => (n(.95) * .5 + sin(t * 4200) * .3) * env(t, .001, .048, 1.8)]; },
  combo: () => [.4, t => (sin(t * (t < .08 ? 1047 : 1568)) * .5 + sin(t * 3136) * .15) * env(t, .002, .39, 1.6)],
  siren: () => [2.7, t => { const f = 520 + 260 * sin(t * .78 - .25); return (saw(t * f * .5) * .2 + sq(t * 392 * (t % .9 < .45 ? 1 : .75)) * .18) * env(t % .9, .02, .9, .35) * (t > 2.5 ? (2.7 - t) / .2 : 1); }],
  alarm: () => [.62, t => sq(t * 880) * .3 * (t % .2 < .12 ? 1 : 0)],
  transform: () => { const n = lpNoise(), p = expSweep(60, 240, 1.1); return [1.3, t => Math.tanh((saw(p(t)) * .5 + n(.4) * (t % .14 < .03 ? 2 : .1)) * env(t, .05, 1.24, .9) * 1.2)]; },
  timestop: () => { const p = expSweep(900, 60, 1); return [1.3, t => (sin(p(t)) * .5 + (t % .25 < .02 ? .7 * sin(t * 3000) : 0)) * env(t, .01, 1.28, 1.1)]; },
  warp: () => { const n = lpNoise(), p = expSweep(60, 1100, 1.3); return [1.9, t => (n(.04 + t * .3) * 1.6 + saw(p(t)) * .18) * (t < 1.3 ? t / 1.3 : (1.9 - t) / .6)]; },
  ui: () => [.06, t => (sq(t * 1320) * .2 + sin(t * 1320) * .3) * env(t, .001, .058, 1.5)],
  uiOk: () => [.2, t => (sq(t * (t < .06 ? 880 : 1320)) * .2 + sin(t * (t < .06 ? 880 : 1320)) * .3) * env(t, .001, .198, 1.4)],
  uiBack: () => [.14, t => (sq(t * (t < .05 ? 880 : 587)) * .2) * env(t, .001, .138, 1.4)],
  tick: () => [.05, t => sin(t * 1000) * .5 * env(t, .001, .048, 2)],
};
const DRUM: Record<string, () => [number, Gen]> = {
  kick: () => { const p = expSweep(170, 44, .09); return [.28, t => Math.tanh(sin(p(t)) * 1.6 * env(t, .001, .27, 1.8))]; },
  snare: () => { const n = lpNoise(), p = expSweep(260, 160, .08); return [.26, t => (n(.85) * .75 + sin(p(t)) * .5 * env(t, .001, .09)) * env(t, .001, .25, 2.2)]; },
  gate: () => { const n = lpNoise(), p = expSweep(230, 150, .1); return [.34, t => (n(.6) * .95 * (t < .2 ? 1 : clamp(1 - (t - .2) / .05)) * .8 + sin(p(t)) * .5 * env(t, .001, .12))]; },
  hat: () => { let l = 0; return [.05, t => { const w = Math.random() * 2 - 1, o = w - l; l = w; return o * .5 * env(t, .001, .048, 2.2); }]; },
  ohat: () => { let l = 0; return [.2, t => { const w = Math.random() * 2 - 1, o = w - l; l = w; return o * .42 * env(t, .001, .19, 1.6); }]; },
  tom: () => { const p = expSweep(210, 80, .2); return [.3, t => sin(p(t)) * .9 * env(t, .001, .29, 1.8)]; },
  crash: () => { let l = 0; return [1.5, t => { const w = Math.random() * 2 - 1, o = w - l * .7; l = w; return o * .4 * env(t, .001, 1.48, 2.6); }]; },
};

export class AudioEngine implements Sfx {
  ctx: AudioContext | null = null; private master!: GainNode; private mus!: GainNode; private duckG!: GainNode; private fx!: GainNode; private rev!: ConvolverNode; private dly!: DelayNode; private buf = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private live = 0;
  private song: Song | null = null; private id: string | null = null; private want: string | null = null; private step = 0; private next = 0; private fade!: GainNode; private lines = new Map<string, ReturnType<typeof parseLine>>(); private inten = 0; private leadF = 0;
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!AC) return; const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .18; this.master = c.createGain(); this.master.gain.value = .9; this.master.connect(comp); comp.connect(c.destination);
    this.mus = c.createGain(); this.duckG = c.createGain(); this.fx = c.createGain(); this.mus.connect(this.duckG); this.duckG.connect(this.master); this.fx.connect(this.master); this.fade = c.createGain(); this.fade.connect(this.mus);
    this.rev = c.createConvolver(); const L = SR * 1.7, ir = c.createBuffer(2, L, SR); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < L; i++) { y += (Math.random() * 2 - 1 - y) * .5; d[i] = y * Math.pow(1 - i / L, 2.8); } } this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .5; this.rev.connect(rg); rg.connect(this.mus);
    this.dly = c.createDelay(1); this.dly.delayTime.value = .3; const fb = c.createGain(); fb.gain.value = .34; const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 2600; this.dly.connect(df); df.connect(fb); fb.connect(this.dly); const dg = c.createGain(); dg.gain.value = .42; df.connect(dg); dg.connect(this.mus);
    const bake = (k: string, g: () => [number, Gen]) => { const [d, f] = g(), n = Math.floor(d * SR), b = c.createBuffer(1, n, SR), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = clamp(f(i / SR, i), -1, 1); this.buf.set(k, b); }; const jobs: [string, () => [number, Gen]][] = [...Object.entries(DRUM).map(([k, g]) => ['d_' + k, g] as [string, () => [number, Gen]]), ...Object.entries(SFX).sort((a, b) => (a[0].startsWith('ui') ? -1 : b[0].startsWith('ui') ? 1 : 0))];
    const work = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 9) { const [k, g] = jobs.shift()!; bake(k, g); } if (jobs.length) setTimeout(work, 4); }; work(); // 첫 터치에서 멈칫하지 않도록 나눠서 굽는다
    this.volumes(); setInterval(() => this.tick(), 30); document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); }); if (c.state === 'suspended') c.resume(); if (this.want) { const w = this.want; this.want = null; this.music(w, 0); }
  }
  volumes() { if (!this.ctx) return; this.mus.gain.value = save.opt.music * .5; this.fx.gain.value = save.opt.sfx * .75; }
  vibrate(ms: number | number[]) { if (save.opt.vibrate) try { navigator.vibrate?.(ms); } catch { /* 미지원 */ } }
  play(name: string, vol = .8, rate = 1, x = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || save.opt.sfx <= 0) return; const b = this.buf.get(name); if (!b) return; const now = c.currentTime, l = this.last.get(name) ?? 0; const gap = b.duration < .15 ? .03 : .055; if (now - l < gap || this.live > 34) return; this.last.set(name, now);
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = c.createGain(); g.gain.value = vol; s.connect(g); if (x && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(x / 9, -1, 1) * .6; g.connect(p); p.connect(this.fx); } else g.connect(this.fx); this.live++; s.onended = () => { this.live--; g.disconnect(); }; s.start();
  }
  duck(sec: number) { const c = this.ctx; if (!c) return; const g = this.duckG.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(.25, t, .05); g.setTargetAtTime(1, t + sec, .5); }
  intensity(v: number) { this.inten = v; }
  music(id: string | null, fade = .5) {
    if (!this.ctx) { this.want = id; return; } if (id === this.id) return; const c = this.ctx, t = c.currentTime; this.id = id; const old = this.fade; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + Math.max(.05, fade)); setTimeout(() => old.disconnect(), fade * 1000 + 400);
    this.fade = c.createGain(); this.fade.connect(this.mus); this.song = id ? SONGS[id] ?? null : null; this.step = 0; this.leadF = 0; this.next = t + Math.max(.06, fade * .5); if (this.song) this.dly.delayTime.setTargetAtTime(60 / this.song.bpm * .75, t, .05);
  }
  private tick() { const c = this.ctx; if (!c || !this.song || c.state !== 'running') return; const st = 60 / this.song.bpm / 4; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05; while (this.next < c.currentTime + .16) { this.at(this.song, this.step, this.next, st); this.next += st; this.step++; } }
  private drum(n: string, t: number, v: number) { const c = this.ctx!, bf = this.buf.get('d_' + n); if (!bf) return; const s = c.createBufferSource(); s.buffer = bf; const g = c.createGain(); g.gain.value = v; s.connect(g); g.connect(this.fade); if (n === 'gate' || n === 'snare') { const r = c.createGain(); r.gain.value = .22; g.connect(r); r.connect(this.rev); } s.start(t); }
  private osc(type: OscillatorType, f: number, t: number, d: number, det = 0) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(t + d); return o; }
  private voice(t: number, d: number, v: number, a: number, r: number, cut: number, cutE: number, q: number, sends: [number, number], oscs: OscillatorNode[]) { const c = this.ctx!, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cutE, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, cut), t + Math.min(d, .25)); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - r)); g.gain.linearRampToValueAtTime(0, t + d); oscs.forEach(o => o.connect(f)); f.connect(g); g.connect(this.fade); if (sends[0]) { const s = c.createGain(); s.gain.value = sends[0]; g.connect(s); s.connect(this.rev); } if (sends[1]) { const s = c.createGain(); s.gain.value = sends[1]; g.connect(s); s.connect(this.dly); } }
  private at(s: Song, step: number, t: number, st: number) {
    const form = s.form, sec = Math.floor(step / 128), ch = form[sec % form.length], pos = step % 128, bar = Math.floor(pos / 16), b = pos % 16; const chord = parseChord((ch === 'B' && s.prog2 ? s.prog2 : s.prog)[bar % 8]); const R = 36 + (chord.root > 6 ? chord.root - 12 : chord.root), brk = ch === 'b', intro = ch === 'i'; const hot = this.inten > .5;
    // 드럼
    const D = s.drum; if (D !== 'none') { const fill = bar === 7 && b >= 8; const K = { synth: b % 4 === 0, rock: b === 0 || b === 6 || b === 8 || (bar % 2 === 1 && b === 14), half: b === 0 || b === 10, dnb: b === 0 || b === 10 || (bar % 2 === 1 && b === 6), soft: b === 0 || b === 8 }[D]; const SN = { synth: b === 4 || b === 12, rock: b === 4 || b === 12, half: b === 8, dnb: b === 4 || b === 12, soft: b === 4 || b === 12 }[D]; const soft = D === 'soft' || D === 'half' ? .55 : 1;
      if (K && !(brk && bar < 4)) this.drum('kick', t, .85 * soft); if (SN && !(intro && bar < 4) && !(brk && bar < 6)) this.drum(D === 'synth' || D === 'half' ? 'gate' : 'snare', t, (D === 'synth' ? .5 : .55) * soft); if (D === 'dnb' && (b === 7 || b === 9 || b === 15) && !brk) this.drum('snare', t, .16); if ((b % 2 === 0 || hot) && !(brk && bar < 4)) this.drum(b % 4 === 2 ? 'ohat' : 'hat', t, (b % 4 === 2 ? .2 : .24) * soft); if (fill && b % 2 === 0 && D !== 'soft') this.drum('tom', t, .5); if (pos === 0 && !intro && sec > 0) this.drum('crash', t, .4); }
    // 베이스
    const bp = { oct: b % 2 === 0 ? (b % 4 === 2 ? 12 : 0) : -1, drive: b % 4 === 3 ? 12 : 0, pulse: b % 4 === 0 || b % 4 === 2 ? 0 : -1, long: b === 0 ? 0 : -1, gallop: b % 4 === 1 ? -1 : b % 8 === 6 ? 12 : 0 }[s.bass]; if (bp >= 0 && !(brk && bar < 4)) { const d = s.bass === 'long' ? st * 15 : st * .92 * (s.bass === 'pulse' ? 1.7 : 1), f = hz(R + bp); this.voice(t, d, s.bass === 'long' ? .2 : .25, .005, .03, 260, s.bass === 'long' ? 420 : 1300 + this.inten * 700, 5, [0, 0], [this.osc('sawtooth', f, t, d), this.osc('square', f * .5, t, d)]); }
    // 패드
    if (b === 0) { const d = st * 16.4; for (const n of chord.notes) { const m = 60 + ((n - 0) % 12) - (n % 12 > 8 ? 12 : 0); const f = hz(m); this.voice(t, d, .028 * s.pad, .25, .35, brk ? 2200 : 1150, 500, .6, [.5, 0], [this.osc('sawtooth', f, t, d, -9), this.osc('sawtooth', f, t, d, 9)]); } }
    // 아르페지오
    if (s.arp !== 'none') { const N = chord.notes, seq = { up: [0, 1, 2, 3, 2, 1], wave: [0, 1, 2, 3, 4, 3, 2, 1], broken: [0, 2, 1, 3, 2, 4, 3, 5], fast: [0, 1, 2, 3, 4, 5, 3, 2], none: [0] }[s.arp]; const every = s.arp === 'fast' || s.arp === 'broken' ? 1 : 2; if (b % every === 0) { const k = seq[Math.floor(pos / every) % seq.length], m = 60 + N[k % 3] + 12 * Math.floor(k / 3); const d = st * every * .8; this.voice(t, d, (every === 1 ? .032 : .045) * (ch === 'A' || ch === 'B' ? .8 : 1.35), .003, .04, 1400, 4200, 2, [.25, .4], [this.osc(s.arp === 'wave' ? 'triangle' : 'square', hz(m), t, d)]); } }
    // 주선율
    if (ch === 'A' || ch === 'B') { const key = s.bpm + ch; let ln = this.lines.get(key); if (!ln) { ln = parseLine(ch === 'A' ? s.A : s.B ?? s.A); this.lines.set(key, ln); } const n = ln.find(q => q.t === pos); if (n) { const d = n.l * st * .96 + .02, f = hz(n.n), T = s.lead; const os: OscillatorNode[] = T === 'bell' ? [this.osc('sine', f, t, d + .3), this.osc('triangle', f * 2, t, d + .3), this.osc('sine', f * 3.01, t, d * .5)] : T === 'square' ? [this.osc('square', f, t, d, -5), this.osc('square', f, t, d, 6)] : T === 'soft' ? [this.osc('triangle', f, t, d), this.osc('sawtooth', f, t, d, 7)] : [this.osc('sawtooth', f, t, d, -10), this.osc('sawtooth', f, t, d, 10), this.osc('square', f * (T === 'brass' ? .5 : 1), t, d)];
        if (this.leadF && T !== 'bell') for (const o of os) { const r = o.frequency.value; o.frequency.setValueAtTime(r * this.leadF / f, t); o.frequency.exponentialRampToValueAtTime(r, t + .035); } if (n.l >= 6 && T !== 'bell') { const lfo = this.osc('sine', 5.6, t + .18, d), lg = this.ctx!.createGain(); lg.gain.value = f * .011; lfo.connect(lg); os.forEach(o => lg.connect(o.frequency)); } this.leadF = f; this.voice(t, T === 'bell' ? d + .3 : d, { saw: .062, brass: .062, square: .05, bell: .12, soft: .085 }[T], T === 'bell' ? .003 : .012, T === 'bell' ? d * .8 : .05, T === 'soft' ? 1800 : 3000, T === 'brass' ? 1200 : 5200, 1, [.35, .4], os); } }
  }
}
