import { ACESFilmicToneMapping, PCFShadowMap, RenderPipeline, RenderTarget, Scene, SRGBColorSpace, WebGPURenderer } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { GameLoop, FIXED_DT } from '../core/GameLoop';
import { defaultSettings, newProfile, settingsStore, type Profile, type Quality } from '../core/profile';
import { World } from './World';
import { Views } from './Views';
import { CityView } from '../rendering/CityView';
import { SkySystem } from '../rendering/SkySystem';
import { CameraRig } from '../rendering/CameraRig';
import { Fx } from '../rendering/Fx';
import { env } from '../rendering/shaders';
import { StreetLife } from '../traffic/StreetLife';
import { AudioEngine } from '../audio/AudioEngine';
import { SaveManager } from '../save/SaveManager';
import { InputState, type Action } from '../input/InputState';
import { InputDevices } from '../input/InputDevices';
import { Hud } from '../ui/Hud';
import { TouchControls } from '../ui/TouchControls';
import { Menus } from '../ui/Menus';
import { drawCityMap } from '../ui/MapImage';
import { clamp } from '../core/math';
const T = TSL as any;

interface Preset { ratio: number; shadow: number; range: number; life: number; detail: number; post: boolean; fx: number }
export const PRESETS: Record<Exclude<Quality, 'auto'>, Preset> = {
  low: { ratio: 0.75, shadow: 0, range: 50, life: 0.35, detail: 0.5, post: false, fx: 0.5 }, medium: { ratio: 1, shadow: 1024, range: 60, life: 0.65, detail: 0.75, post: false, fx: 0.8 },
  high: { ratio: 1.5, shadow: 2048, range: 85, life: 1, detail: 1, post: true, fx: 1 }, ultra: { ratio: 2, shadow: 4096, range: 120, life: 1, detail: 1.5, post: true, fx: 1.3 },
};
const mobile = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;

export class Game {
  /** 검증용(?offscreen): 캔버스 표시가 안 되는 환경에서 WebGPU 결과를 픽셀로 읽기 위한 대상 */
  offscreen: RenderTarget | null = null;
  readonly scene = new Scene(); renderer!: WebGPURenderer; world!: World; views!: Views; rig!: CameraRig; hud!: Hud; menus!: Menus; saves!: SaveManager; audio = new AudioEngine(); loop!: GameLoop; mapImage!: HTMLCanvasElement; backendName = ''; playing = false; readonly input = new InputState(); private dev!: InputDevices; private touch!: TouchControls; private city!: CityView; private sky!: SkySystem; private life!: StreetLife; private fx = new Fx(); private pipe: RenderPipeline | null = null; private preset!: Preset; private hitstop = 0; private dyn = 1; private dynT = 0; private simDt = 0; private shotWanted = false; private hinted = 0;

  async boot(canvas: HTMLCanvasElement, progress: (k: number, msg: string) => Promise<void>, onError: (e: unknown) => void) {
    const q = new URLSearchParams(location.search);
    await progress(0.08, '저장 데이터 확인'); this.saves = await SaveManager.open(); settingsStore.setState({ ...defaultSettings(), ...(await this.saves.loadSettings()) }); if (q.get('quality')) settingsStore.setState({ quality: q.get('quality') as Quality });
    await progress(0.16, '그래픽 장치 준비'); await this.initRenderer(canvas, q.has('webgl') || settingsStore.getState().renderer === 'webgl');
    // 장치가 끊기면 진행을 저장하고, 다음 실행부터 WebGL2 를 쓴다
    this.renderer.onDeviceLost = (i) => { if (i?.reason === 'destroyed') return; const st = { ...settingsStore.getState(), renderer: 'webgl' as const }; settingsStore.setState(st); void this.saves.saveSettings(st); if (this.playing) void this.autosave(); this.loop?.stop(); onError(new Error('그래픽 장치 연결이 끊겼습니다. 다시 불러오면 호환 모드로 시작합니다.')); };
    if (q.has('offscreen')) { this.offscreen = new RenderTarget(innerWidth, innerHeight); this.renderer.setRenderTarget(this.offscreen); }
    await progress(0.3, '물리와 도시 생성'); this.world = await World.create(newProfile(), Number(q.get('seed')) || 7319);
    await progress(0.55, '도시 그리기'); this.city = new CityView(this.world.city); this.sky = new SkySystem(this.scene); this.life = new StreetLife(150, 90); this.scene.add(this.city.group, this.life.group, this.fx.group);
    await progress(0.7, '캐릭터 리깅과 동작 생성'); this.views = new Views(this.scene, this.world, this.fx); this.views.refreshSuits(); this.rig = new CameraRig(this.world); this.mapImage = drawCityMap(this.world.city);
    const $ = (i: string) => document.getElementById(i)!; this.hud = new Hud($('hud'), this.world, this.mapImage, () => this.world.missions.skipLine()); this.menus = new Menus($('menu'), this); this.dev = new InputDevices(this.input, canvas, (a) => this.uiAction(a)); this.touch = new TouchControls($('touch'), this.dev, this.world); if (mobile()) this.dev.lastDevice = 'touch';
    addEventListener('pointerdown', (e) => { this.audio.unlock(); if (e.pointerType === 'touch') this.dev.lastDevice = 'touch'; }, true); addEventListener('keydown', () => this.audio.unlock(), true); addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing) { void this.autosave(); this.pause(); } }); addEventListener('pagehide', () => { if (this.playing) void this.autosave(); });
    this.wire(); this.applyQuality(); let sq = settingsStore.getState().quality; settingsStore.subscribe((s) => { void this.saves.saveSettings(s); if (s.quality !== sq) { sq = s.quality; this.applyQuality(); } this.applySettings(); }); this.applySettings();
    await progress(0.85, '셰이더 준비'); this.loop = new GameLoop((dt) => this.fixed(dt), (dt, a) => this.render(dt, a), onError); this.applySettings(); this.render(0.016, 1); await progress(1, '준비 완료'); this.loop.start(); await this.menus.title();
  }
  private async initRenderer(canvas: HTMLCanvasElement, forceWebGL: boolean) {
    const make = async (gl: boolean) => { const r = new WebGPURenderer({ canvas, antialias: !mobile(), forceWebGL: gl, powerPreference: 'high-performance' }); await r.init(); return r; };
    try { this.renderer = await make(forceWebGL || !('gpu' in navigator)); } catch (e) { if (forceWebGL) throw e; console.warn('WebGPU 초기화 실패, WebGL2 로 전환', e); this.renderer = await make(true); }
    this.backendName = (this.renderer.backend as any).isWebGPUBackend ? 'WebGPU' : 'WebGL2'; this.renderer.toneMapping = ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05; this.renderer.outputColorSpace = SRGBColorSpace; this.renderer.shadowMap.type = PCFShadowMap;
  }
  private applySettings() { const s = settingsStore.getState(); this.rig.baseFov = s.fov; this.rig.shakeScale = s.shake; this.audio.setVolumes(s.master, s.music, s.sfx); if (this.loop) this.loop.fpsCap = s.fpsCap; }
  private applyQuality() {
    const s = settingsStore.getState().quality, q = s === 'auto' ? (mobile() ? 'medium' : 'high') : s, p = (this.preset = PRESETS[q]); this.dyn = 1; this.renderer.shadowMap.enabled = p.shadow > 0; this.sky.shadowRange = p.range; this.sky.setShadow(p.shadow); this.city.detailScale = p.detail; this.life.setDensity(p.life); this.fx.density = p.fx;
    this.pipe?.dispose(); this.pipe = null; if (p.post) { const pipe = new RenderPipeline(this.renderer), sp = T.pass(this.scene, this.rig.cam), c = sp.getTextureNode('output'), b = bloom(c, 0.32, 0.5, 1.0); const vig = T.smoothstep(0.95, 0.35, T.length(T.screenUV.sub(0.5))).mul(0.22).add(0.78); pipe.outputNode = c.add(b).mul(vig); this.pipe = pipe; } this.resize();
  }
  private resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.preset.ratio) * this.dyn); this.renderer.setSize(w, h, false); this.rig.cam.aspect = w / h; this.rig.cam.updateProjectionMatrix(); }
  private wire() {
    const b = this.world.bus; b.on('fx', (f) => this.fx.play(f.kind, f.at, f.scale, f.color, this.rig.cam)); b.on('beam', (e) => this.fx.beam(e.from, e.to, e.color, e.life, e.wave)); b.on('sound', (s) => this.audio.play(s.id, s.at, s.gain)); b.on('shake', (s) => this.rig.addShake(s.amount)); b.on('hitstop', (h) => { this.hitstop = Math.max(this.hitstop, h.time); }); b.on('damage', (d) => this.hud.damage(d.at, d.amount, !!d.crit, this.rig.cam)); b.on('save', () => void this.autosave()); b.on('heroSwitch', () => this.rig.addShake(0.3)); b.on('heroHit', () => { if (settingsStore.getState().vibration && this.dev.lastDevice === 'touch') navigator.vibrate?.(30); });
  }
  // ── 흐름 ──
  newGame() { const p = newProfile(); void this.saves.save('auto', p); this.startWith(p); this.hinted = 1; }
  startWith(p: Profile) { this.world.load(structuredClone(p)); this.views.refreshSuits(); this.menus.close(); this.rig.menu = false; this.rig.reset(); this.play(true); this.hinted = p.playtime < 5 ? 1 : 0; }
  resume() { this.menus.close(); this.play(true); }
  pause(tab: 'map' | 'settings' = 'map') { if (!this.playing) return; this.play(false); this.menus.open(tab); }
  toTitle() { this.play(false); this.rig.menu = true; this.hud.root.hidden = true; void this.menus.title(); }
  private play(v: boolean) { this.playing = v; this.dev.setEnabled(v); this.hud.root.hidden = !v; document.getElementById('touch')!.hidden = !(v && this.dev.lastDevice === 'touch'); }
  autosave() { return this.saves.save('auto', this.world.profile); }
  fullscreen() { const d = document as any; try { void (d.fullscreenElement ? d.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => this.hud.toast('이 브라우저에서는 전체 화면을 쓸 수 없다')); } catch { /* 미지원 */ } }
  refreshSuits() { this.views.refreshSuits(); }
  private uiAction(a: Action) {
    if (a === 'debug') { this.hud.debug = this.views.showDebug = !this.hud.debug; return; } if (this.rig.menu) { if (this.menus.screen === 'pause') this.menus.back(); return; }
    if (a === 'photo' && this.playing && !this.world.missions.cine) { const c = this.rig.cam.position; this.rig.photo = { pos: c.clone(), yaw: this.rig.yaw, pitch: this.rig.pitch, fov: 50, roll: 0 }; this.play(false); this.dev.enabled = true; if (this.dev.lastDevice === 'touch') document.getElementById('touch')!.hidden = false; this.menus.photo(); return; }
    if (this.menus.screen === 'pause' || this.menus.screen === 'photo') this.menus.back(); else this.pause('map');
  }
  exitPhoto() { this.rig.photo = null; this.input.clear(); this.resume(); }
  capture() { this.shotWanted = true; }

  // ── 매 스텝 ──
  private fixed(dt: number) { if (!this.playing) return; this.world.step(dt, this.input, this.rig.aim()); this.input.endStep(); this.simDt += dt; }
  private render(dt: number, alpha: number) {
    const w = this.world, s = settingsStore.getState(); this.hitstop -= dt; w.combat.slowmo = Math.max(0, w.combat.slowmo - (this.playing ? dt : 0)); this.loop.timeScale = this.hitstop > 0 ? 0.04 : w.combat.slowmo > 0 ? 0.35 : 1;
    this.dev.poll(dt); const [lx, ly] = this.dev.takeLook(); this.rig.look(lx * s.sens, ly * s.sens * (s.invertY ? -1 : 1));
    if (this.rig.photo) { const p = this.rig.photo, sp = 9 * dt; p.pos.x += (Math.sin(p.yaw) * this.input.moveY - Math.cos(p.yaw) * this.input.moveX) * sp; p.pos.z += (Math.cos(p.yaw) * this.input.moveY + Math.sin(p.yaw) * this.input.moveX) * sp; p.pos.y = Math.max(-2, p.pos.y + ((this.input.held.jump ? 1 : 0) - (this.input.held.cling ? 1 : 0)) * sp); const d = p.pos.distanceTo(w.hero.pos); if (d > 40) p.pos.lerp(w.hero.pos, (d - 40) / d); }
    w.hero.interpolate(this.playing ? alpha : 1); this.rig.update(dt, this.dev.manual > 0); const cam = this.rig.cam, frozen = !this.playing; cam.updateMatrixWorld();
    this.views.update(dt, cam, frozen ? 0 : this.simDt); this.simDt = 0; this.fx.update(frozen && !this.rig.menu ? 0 : dt, cam); const focus = this.rig.menu ? cam.position : w.hero.view; this.city.update(focus); this.life.update(frozen && !this.rig.menu ? 0 : dt, focus, w.missions.arena());
    this.sky.update(this.rig.menu ? 17.7 : w.profile.time, dt, focus, cam.position, s.weather); this.audio.listener = w.hero.pos; this.audio.update(frozen ? 0 : w.hero.speed, env.wet.value, w.combat.inCombat, dt);
    if (this.playing) { this.hud.device = this.dev.lastDevice; this.hud.camYaw = this.rig.yaw; const t = document.getElementById('touch')!; t.hidden = this.dev.lastDevice !== 'touch' || !!w.missions.cine; if (!t.hidden) this.touch.update(); this.hud.update(dt, cam, this.hud.debug ? this.info() : ''); this.tutorial(); }
    if (this.pipe) this.pipe.render(); else this.renderer.render(this.scene, cam);
    if (this.shotWanted) { this.shotWanted = false; this.menus.shot(this.renderer.domElement.toDataURL('image/png')); } this.adapt(dt);
  }
  /** 자동 품질: 프레임이 낮으면 내부 해상도를 단계적으로 낮추고 여유가 생기면 되돌린다. */
  private adapt(dt: number) { if (settingsStore.getState().quality !== 'auto' || !this.playing || (this.dynT += dt) < 2) return; this.dynT = 0; const f = this.loop.fps, cap = settingsStore.getState().fpsCap || 60, old = this.dyn; if (f < cap * 0.72) this.dyn = clamp(this.dyn - 0.12, 0.5, 1); else if (f > cap * 0.94) this.dyn = clamp(this.dyn + 0.05, 0.5, 1); if (old !== this.dyn) this.resize(); }
  private tutorial() {
    if (!this.hinted || this.world.missions.cine || this.hud.hintT > 0) return; const t = this.dev.lastDevice === 'touch', h = this.world.hero, st = this.world.profile.stats; const show = (s: string) => this.hud.hint(s, 7);
    if (this.hinted === 1) { show(t ? '왼쪽 스틱으로 이동하고 빈 곳을 끌어 둘러본다' : 'WASD 로 이동, 마우스로 둘러본다'); this.hinted = 2; } else if (this.hinted === 2 && st.swings < 4) show(t ? '점프한 뒤 스윙 버튼을 누르고 있으면 건물에 줄을 건다' : 'Space 로 뛰고, 공중에서 Shift 를 누르고 있으면 스윙한다'); else if (this.hinted === 2) { this.hinted = 3; show(t ? '조준점이 뜨면 집 버튼으로 옥상까지 날아간다' : '조준 표시가 뜨면 E 로 날아가고, 닿자마자 Space 로 튀어 오른다'); } else if (this.hinted === 3 && h.pos.y > 30) { this.hinted = 4; show(t ? '높은 곳에서는 활공 버튼으로 날개를 편다' : '높은 곳에서는 G 로 날개를 편다'); } else if (this.hinted === 4) this.hinted = 0;
  }
  info() { const w = this.world, h = w.hero, r = this.renderer.info; return `FPS ${this.loop.fps.toFixed(0)}  ${this.backendName}  해상도 x${(this.renderer.getPixelRatio()).toFixed(2)}\n드로우 ${r.render.drawCalls}  삼각형 ${(r.render.triangles / 1000).toFixed(0)}k  지오메트리 ${r.memory.geometries}\n상태 ${h.fsm.state} (${h.fsm.previous})  속도 ${h.speed.toFixed(1)}  지면 ${h.grounded}\n위치 ${h.pos.x.toFixed(1)}, ${h.pos.y.toFixed(1)}, ${h.pos.z.toFixed(1)}\n로프 ${h.swing.active ? `${h.swing.length.toFixed(1)}m 장력 ${h.swing.tension.toFixed(0)}` : '-'}\n적 ${w.enemies.map((e) => `${e.type}:${e.state}`).join(' ') || '-'}\n임무 ${w.missions.active ? `${w.missions.active.id}#${w.missions.step}` : '-'}`; }
  /** 자동 테스트용: 렌더링 없이 시뮬레이션만 진행 */
  advance(sec: number, each?: () => void) { for (let t = 0; t < sec; t += FIXED_DT) { each?.(); this.world.combat.slowmo = 0; this.world.step(FIXED_DT, this.input, this.rig.aim()); this.input.endStep(); } }
}
