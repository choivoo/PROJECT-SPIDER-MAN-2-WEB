import * as THREE from 'three';
import { AudioEngine } from './core/audio';
import { Input } from './core/input';
import { persist, save, today, type ScoreRow } from './core/save';
import { damp } from './core/util';
import { bossRush, endless, guard, story, type Flow } from './game/director';
import { SHIPS, type ShipId } from './game/ships';
import { World, type RunCfg } from './game/world';
import { makeBackdrop, type Backdrop } from './render/backdrops';
import { env, node } from './render/batch';
import { Gfx, H, W, type Quality } from './render/gfx';
import { defineModels } from './render/models';
import { K } from './render/sprites';
import { UI } from './ui/ui';

/** 화면 표시나 소리에서 난 오류가 게임 진행까지 멈추지 않도록 감싼다 */
function safe<T extends object>(o: T): T {
  const c = new Map<PropertyKey, unknown>();
  return new Proxy(o, { get(t, k) { const v = Reflect.get(t, k); if (typeof v !== 'function') return v; let f = c.get(k); if (!f) c.set(k, (f = (...a: unknown[]) => { try { return v.apply(t, a); } catch (e) { console.error(e); } })); return f; } });
}
const DOWN: Record<Quality, Quality> = { high: 'mid', mid: 'low', low: 'min', min: 'min' };

class App {
  gfx: Gfx; audio = new AudioEngine(); input: Input; ui: UI; world: World | null = null; private bd: Backdrop | null = null; private last = 0; private t = 0; private paused = false; private asked = false; private cfg: RunCfg | null = null; private done = false; private ended = false;
  private pv = { id: 'p38' as ShipId, node: new THREE.Object3D(), tint: new THREE.Color(), show: true, far: true, k: 0, spin: 0 }; private frames: number[] = []; private span = 0; private avg = 16; private good = 0; private ups = 1; private auto: Quality = 'high'; private wake: { release(): Promise<void> } | null = null;
  constructor() {
    const cv = document.getElementById('game') as HTMLCanvasElement; this.gfx = new Gfx(cv); defineModels(this.gfx.models); this.input = new Input(cv); const coarse = this.input.isTouch; this.auto = coarse && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ? 'mid' : 'high'; if (this.gfx.software) this.auto = 'min';
    this.ui = new UI({ audio: this.audio, touch: () => this.input.isTouch, soft: () => this.gfx.software, start: c => this.start(c), resume: () => this.resume(), quit: () => this.quit(), restart: () => { const c = this.cfg; if (c) { this.close(); this.start({ ...c, seed: c.mode === 'daily' ? c.seed : (Math.random() * 1e9) | 0 }); } }, preview: (id, p, show, far) => { if (this.pv.id !== id || !this.pv.node.userData.model) { this.pv.id = id; this.pv.node.userData.model = 's_' + id; this.pv.k = 0; } this.pv.tint.set(SHIPS[id].paint[p] ?? SHIPS[id].paint[0]); this.pv.show = show; this.pv.far = !!far; }, quality: () => this.applyOpt(), press: b => this.input.press(b), pause: () => this.pause() });
    this.pv.node.rotation.order = 'ZYX'; this.pv.node.userData.model = 's_' + save.lastShip; this.pv.id = save.lastShip; this.pv.tint.set(SHIPS[save.lastShip].paint[save.paint[save.lastShip] ?? 0]); this.applyOpt(); this.menuBg(); addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.input.onGesture = () => this.audio.unlock(); this.input.onAnyKey = c => this.key(c); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); persist(); } }); addEventListener('blur', () => { if (!import.meta.env.DEV) this.pause(); }); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
    const b = document.getElementById('boot')!; b.style.opacity = '0'; setTimeout(() => b.remove(), 600); requestAnimationFrame(t => { this.last = t; this.frame(t); });
  }
  private applyOpt() { const q: Quality = save.opt.quality === 'auto' ? this.auto : save.opt.quality; if (q !== this.gfx.quality || this.gfx.w <= 1) this.gfx.setQuality(q); this.gfx.shakeMul = save.opt.shake; this.gfx.crt = save.opt.crt ? 1 : 0; this.resize(); }
  private resize() { const g = this.gfx; g.resize(); const l = g.project(-W / 2 - .4, -H / 2 + 4).x * g.w, r = g.project(W / 2 + .4, -H / 2 + 4).x * g.w; this.ui.layout(g.wide, Math.round(l), Math.round(r)); }
  private menuBg() { this.bd?.dispose(); this.bd = makeBackdrop('city', this.gfx); this.gfx.scene.add(this.bd.group); this.gfx.fadeT = 1; this.gfx.warpT = 0; this.gfx.hole.s = 0; this.gfx.desat = 0; this.gfx.invert = 0; this.gfx.zoomT = 1; this.gfx.roll = 0; }
  private key(c: string): boolean { if (this.world && !this.ui.cur && !this.done) { if (c === 'Escape' || c === 'KeyP' || c === 'Pause') { this.pause(); return true; } return false; } if (this.paused && this.ui.cur === 'pause' && c === 'KeyP') { this.resume(); return true; } return this.ui.key(c); }

  start(c: RunCfg) {
    this.cfg = c; this.bd?.dispose(); this.bd = null; this.gfx.fx.clear(); this.done = this.ended = this.paused = this.asked = false; this.gfx.fade = 0; const w = new World(this.gfx, safe(this.audio), safe(this.ui), c); this.world = w; if (c.mode === 'daily' || c.mode === 'endless') w.continues = 0; if (c.mode === 'boss') w.continues = 1; save.stats.runs++; this.ui.finishCb = () => this.finish(true); this.ui.begin(w); this.input.playing = true;
    const flow: Flow = { stageResult: (_w, r, d) => this.ui.stageResult(r, d), pickMod: (ww, o, d) => this.ui.pickMod(ww, o, d), ending: (ww, d) => this.ui.ending(ww, () => { ww.clearing = true; d(); }), finish: (_w, win) => this.finish(win), unlock: id => this.ui.unlock(id) };
    const F = safe(flow); w.run(guard(w, () => c.mode === 'story' ? story(w, F) : c.mode === 'boss' ? bossRush(w, F) : endless(w, F))); (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then(l => (this.wake = l)).catch(() => {});
    if (this.input.isTouch) { const o = screen.orientation as ScreenOrientation & { lock?: (s: string) => Promise<void> }; if (document.fullscreenElement) o?.lock?.('portrait').catch(() => {}); }
  }
  pause() { if (!this.world || this.paused || this.done || this.ui.cur) return; this.paused = true; this.ui.r_pause(); this.ui.show('pause'); this.audio.play('uiBack', .5); }
  resume() { this.paused = false; this.ui.hide(); this.audio.unlock(); }
  private close() { this.world?.dispose(); this.world = null; this.ui.end(); this.input.playing = false; this.paused = false; this.gfx.hole.s = 0; this.gfx.desat = 0; this.gfx.invert = 0; this.gfx.warpT = 0; this.wake?.release().catch(() => {}); this.wake = null; persist(); }
  quit() { if (this.world && !this.done) this.settle(false); this.close(); this.menuBg(); this.audio.music('title'); this.ui.go('menu'); }
  /** 통계·크레딧·순위 정산 */
  private settle(win: boolean) {
    const w = this.world!, c = this.cfg!; if (this.ended) return null; this.ended = true; const S = save.stats; S.kills += w.st.kills; S.graze += w.st.graze; S.bombs += w.st.bombs; S.time += w.st.time; S.medals += w.st.medals; S.maxCombo = Math.max(S.maxCombo, w.maxCombo); const mul = c.mode === 'daily' ? this.ui.daily().mul : 1; if (c.mode === 'daily') w.score = Math.round(w.score * mul); const cr = Math.round((w.score / 2600 + w.credits) * (1 + (save.up.credit ?? 0) * .1) * (win ? 1.25 : 1)); save.credits += cr;
    const best = w.score > (save.best[c.mode] ?? 0); if (best) save.best[c.mode] = w.score; if (c.mode === 'daily') { if (save.daily.date !== today()) save.daily = { date: today(), best: 0 }; save.daily.best = Math.max(save.daily.best, w.score); } const row: ScoreRow = { name: save.initials, score: Math.floor(w.score), stage: w.stage, ship: c.ships[0], mode: c.mode, diff: c.diff, date: Date.now() }; save.scores.push(row); save.scores.sort((a, b) => b.score - a.score); save.scores.length = Math.min(10, save.scores.length);
    const U = (i: string, k: boolean) => k && this.ui.unlock(i); U('combo100', w.maxCombo >= 100); U('combo300', w.maxCombo >= 200); U('graze1000', S.graze >= 1000); U('kill1000', S.kills >= 1000); U('kill10000', S.kills >= 10000); U('score1m', w.score >= 1e6); U('score5m', w.score >= 1e7); persist(); return { cr, best, row, top: save.scores.includes(row) && w.score > 0 };
  }
  finish(win: boolean) { const w = this.world; if (!w || this.done) return; this.done = true; const r = this.settle(win); if (!r) return; this.audio.music(win ? 'clear' : 'over', 1); this.ui.over({ win, w, credits: r.cr, row: r.row, top: r.top, best: r.best, again: () => { const c = this.cfg!; this.close(); this.start({ ...c, seed: c.mode === 'daily' ? c.seed : (Math.random() * 1e9) | 0 }); } }); }
  private overCheck(w: World) { if (!w.over || this.asked || this.done) return; this.asked = true; setTimeout(() => { if (this.world !== w || this.done) return; if (w.continues > 0) this.ui.continueAsk(w.continues, () => { w.continues--; w.revive(); this.asked = false; this.ui.hide(); }, () => this.finish(false)); else this.finish(false); }, 1300); }

  step(dt: number) {
    const w = this.world!, g = this.gfx, I = this.input; const pads = w.players.map((_, i) => { const s = I.read(i, w.cfg.coop); if (save.opt.autofire || I.isTouch) s.fire = true; return s; }); const k = g.unitsPerPx() * save.opt.sens; const m = save.opt.mouse && !I.isTouch && !w.cfg.coop ? g.screenToPlane(I.mouseX, I.mouseY) : null; w.update(dt, pads, { x: I.dragX * k, y: -I.dragY * k }, m); this.audio.intensity(w.boss ? (w.boss.boss?.phase ?? 0) * .4 : Math.min(1, w.ebn / 90)); this.overCheck(w);
  }
  private frame(t: number) {
    requestAnimationFrame(x => this.frame(x)); const ms = t - this.last; this.last = t; this.measure(ms); if (ms < 3000) this.avg += (ms - this.avg) * .15;
    // 잠깐 끊긴 프레임은 느리게 넘기고, 기기가 계속 느리면 게임 시간이 실제 시간을 따라가게 한다
    const real = Math.max(.001, Math.min(ms, Math.min(250, Math.max(50, this.avg * 1.4))) / 1000); const g = this.gfx; for (const c of this.input.menuPad()) this.key(c);
    if (this.world) { const w = this.world; if (!this.paused) { const n = Math.ceil(real / .026); for (let i = 0; i < n; i++) { this.step(real / n); if (i === 0) { this.input.endFrame(); } } this.ui.update(w, real, Math.max(save.best[w.cfg.mode] ?? 0, save.scores[0]?.score ?? 0)); g.update(real * w.ts, real); } if (this.world === w) { w.draw(); g.render(r => w.bd?.pre?.(r)); } } else { this.menu(real); }
    this.input.endFrame();
  }
  /** 메뉴 배경: 도시 위를 나는 선택 기체 */
  private menu(dt: number) {
    const g = this.gfx, p = this.pv; this.t += dt; g.fx.update(dt); g.camXT = Math.sin(this.t * .22) * 3; g.orbitT = .16 + Math.sin(this.t * .15) * .06; this.bd!.update(dt, this.t, this.t * 7, .25 + Math.sin(this.t * .05) * .2); g.update(dt, dt); env.uCam.value.copy(g.camera.position); env.uTime.value = this.t; const u = g.under; u.begin(); g.over.begin(); g.text.begin(); g.models.begin(); this.bd!.draw?.(g.models); p.k = damp(p.k, p.show ? 1 : 0, 6, dt); p.spin += dt;
    if (p.k > .02) { const S = SHIPS[p.id], far = p.far, wd = g.wide, title = this.ui.cur === 'title'; const at = g.ray(wd && !title ? (far ? .42 : .34) : 0, title ? -.08 : far ? (wd ? 0 : .06) : wd ? .02 : .36, 14); const sc = (wd ? 3.4 : far ? 2.9 : 2.5) * p.k; p.node.position.copy(at); p.node.position.y += Math.sin(this.t * 1.3) * .25; p.node.rotation.set(-.5 + Math.sin(this.t * .7) * .08, far ? Math.sin(this.t * .8) * .45 : Math.sin(p.spin * .9) * .75, far ? Math.sin(this.t * .5) * .1 : Math.sin(p.spin * .6) * .5); p.node.scale.setScalar(sc); g.models.addTree(p.node, { tint: p.tint, dissolve: 1 - p.k > .5 ? 1 - p.k : 0 }); const c = S.col; const v = new THREE.Vector3(); for (const [ex, ey, es] of S.jets) { v.set(ex, ey - es * .9, 0).applyMatrix4(p.node.matrixWorld); u.add(K.FLAME, v.x, v.y, v.z, Math.PI / 2 + p.node.rotation.z, es * sc * (1.05 + Math.sin(this.t * 55) * .1), es * sc * .62, c[0], c[1], c[2], p.k, 1); } }
    u.end(); g.over.end(); g.text.end(); g.models.end(); g.render(r => this.bd?.pre?.(r));
  }
  /** 자동 품질: 심하게 느리면 1~2초 안에, 조금 느리면 90프레임을 보고 낮춘다 */
  private measure(ms: number) {
    if (save.opt.quality !== 'auto' || document.hidden || ms > 3000) return; this.frames.push(ms); this.span += ms; const n = this.frames.length; if (n < 90 && (n < 5 || this.span < 1200)) return;
    const s = [...this.frames].sort((a, b) => a - b)[n >> 1]; if (n < 90 && s <= 45) return; this.frames.length = 0; this.span = 0;
    let q = this.auto; if (s > 45) q = s > 200 || q === 'low' ? 'min' : s > 90 ? 'low' : DOWN[q]; else if (s > 24 && q !== 'low') q = DOWN[q];
    this.good = s < 18 ? this.good + 1 : 0; if (this.good >= 4 && this.ups > 0 && !this.gfx.software && (q === 'min' || q === 'low')) { this.ups--; this.good = 0; q = q === 'min' ? 'low' : 'mid'; } // 시작할 때 잠깐 느렸던 기기는 한 번 되돌려 본다
    if (q !== this.auto) { this.auto = q; this.applyOpt(); }
  }
}
/** 무료 호스팅 배지(오른쪽 아래 고정)가 붙으면 버튼이 겹치지 않도록 그 높이만큼 비운다 */
function watchBadge() { const f = () => { const e = document.getElementById('nl-badge-frame'); document.documentElement.style.setProperty('--bdg', e ? '58px' : '0px'); }; f(); new MutationObserver(f).observe(document.body, { childList: true }); }
async function boot() {
  watchBadge();
  const f = document.fonts; try { await Promise.race([Promise.all([f.load('40px "Saira Stencil One"', '1945PBHSC'), f.load('40px "Black Han Sans"', '네온 서울'), f.load('700 40px Galmuri11', '0123ABC'), f.load('12px Galmuri11', '출격')]), new Promise(r => setTimeout(r, 4000))]); } catch { /* 글꼴 없이 진행 */ }
  try { const a = new App(); if (import.meta.env.DEV || location.hash === '#debug') (window as unknown as { app: App }).app = a; } catch (e) { console.error(e); const b = document.getElementById('boot'); if (b) b.textContent = '이 브라우저에서는 WebGL2를 사용할 수 없어 게임을 시작하지 못했습니다. 최신 크롬, 사파리, 엣지에서 다시 열어 주세요.'; return; }
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
boot();
