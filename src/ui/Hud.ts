import { Vector3, type PerspectiveCamera } from 'three/webgpu';
import type { World } from '../engine/World';
import { HEROES } from '../characters/heroes';
import { ABILITIES } from '../abilities/AbilitySystem';
import { GADGETS } from '../combat/CombatSystem';
import { DISTRICT_NAME, districtAtPos } from '../city/types';
import { settingsStore, xpForLevel } from '../core/profile';
import { clamp } from '../core/math';
import { ICON } from './icons';
import { MAP_HALF, MAP_PX, toMap } from './MapImage';

const COL: Record<string, string> = { main: '#f08a35', side: '#8fd6c4', goal: '#f08a35', crime: '#ff6b4a', scan: '#f3ead8', civilian: '#f3ead8', drone: '#ff6b4a', way: '#8fd6c4' };
class Pool { private el: HTMLElement[] = []; private n = 0; constructor(private host: HTMLElement, private cls: string) {} begin() { this.n = 0; } next(): HTMLElement { let e = this.el[this.n]; if (!e) { e = document.createElement('div'); e.className = this.cls; this.host.append(e); this.el.push(e); } this.n++; e.hidden = false; return e; } end() { for (let i = this.n; i < this.el.length; i++) this.el[i].hidden = true; } }

export class Hud {
  waypoint: Vector3 | null = null; private q: Record<string, HTMLElement> = {}; private marks: Pool; private hps: Pool; private warns: Pool; private ctx: CanvasRenderingContext2D; private lastDistrict = ''; private cache: Record<string, string> = {}; private flashT = 0; debug = false; hintT = 0; device = 'kbm';
  constructor(readonly root: HTMLElement, private w: World, private map: HTMLCanvasElement, onSkip: () => void) {
    root.innerHTML = `<div class="lines"></div><div class="vig"></div><div class="layer"></div><div class="ret"></div><div class="noanchor">걸 곳이 없다</div><div class="obj"><b></b><span></span><div class="time"></div></div><div class="boss" hidden><b></b><div class="hp"><i class="cur"></i></div></div><div class="district"></div><canvas class="mini" width="296" height="296"></canvas><div class="clock"></div><div class="combo"></div><div class="toasts" role="status"></div><div class="prompt" hidden></div><div class="hint" hidden></div><div class="me"><div class="face"></div><div class="bars"><div class="nm"><b></b><span></span></div><div class="hp"><i class="lag"></i><i class="cur"></i></div><div class="focus"><i></i><i></i><i></i><i></i></div></div></div><div class="abs"></div><div class="flashp"></div><div class="bars2"></div><div class="sub"></div><button class="skip">대사 넘기기</button><div class="dbg" hidden></div>`;
    for (const k of ['lines', 'vig', 'layer', 'ret', 'noanchor', 'obj', 'boss', 'district', 'mini', 'clock', 'combo', 'toasts', 'prompt', 'hint', 'me', 'abs', 'flashp', 'sub', 'skip', 'dbg']) this.q[k] = root.querySelector('.' + k)!;
    this.q.skip.onclick = onSkip; this.marks = new Pool(this.q.layer, 'mk'); this.hps = new Pool(this.q.layer, 'ehp'); this.warns = new Pool(this.q.layer, 'warn'); this.ctx = (this.q.mini as HTMLCanvasElement).getContext('2d')!;
    const b = w.bus; b.on('toast', (t) => this.toast(t.text, t.tone)); b.on('dialog', (d) => { this.q.sub.replaceChildren(); if (d) { const s = document.createElement('span'), n = document.createElement('b'); n.textContent = d.who; s.append(n, d.text); this.q.sub.append(s); } }); b.on('cinematic', (c) => root.classList.toggle('cine', c.active));
    b.on('heroSwitch', () => { this.flashT = settingsStore.getState().flashes ? 0.35 : 0; }); b.on('missionDone', (m) => this.toast(`완료: ${w.missions.byId(m.id)?.name ?? m.id}  +${m.xp} 경험치`, 'good')); b.on('missionFail', (m) => this.toast(m.reason, 'bad')); b.on('levelUp', (l) => this.toast(`레벨 ${l.level} 달성. 기술 점수 +2`, 'good')); b.on('save', (s) => s.reason !== '자동 저장' && this.toast(`${s.reason} 저장됨`));
  }
  toast(text: string, tone = 'info') { const t = document.createElement('div'); t.className = 'toast ' + tone; t.textContent = text; this.q.toasts.append(t); while (this.q.toasts.children.length > 3) this.q.toasts.firstChild!.remove(); setTimeout(() => t.remove(), 2600); }
  hint(html: string, time = 9) { this.q.hint.textContent = html; this.q.hint.hidden = false; this.hintT = time; }
  private set(k: string, el: Element, v: string, html = false) { if (this.cache[k] === v) return; this.cache[k] = v; if (html) el.innerHTML = v; else el.textContent = v; }
  private project(p: Vector3, cam: PerspectiveCamera, W: number, H: number) { const v = p.clone().project(cam), behind = v.z > 1; return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind }; }
  damage(at: Vector3, n: number, crit: boolean, cam: PerspectiveCamera) { if (n <= 0) return; const s = this.project(at, cam, innerWidth, innerHeight); if (s.behind) return; const e = document.createElement('div'); e.className = 'dmg' + (crit ? ' crit' : ''); e.textContent = String(n); e.style.transform = `translate(${s.x + (Math.random() - 0.5) * 30}px,${s.y}px)`; this.q.layer.append(e); setTimeout(() => e.remove(), 720); }

  update(dt: number, cam: PerspectiveCamera, info: string) {
    const w = this.w, p = w.profile, h = w.hero, H = HEROES[p.hero], q = this.q, m = w.missions, W = innerWidth, Hh = innerHeight, set = settingsStore.getState();
    this.root.style.setProperty('--sub', String(set.subtitle)); this.root.classList.toggle('istouch', this.device === 'touch');
    // 상태 패널
    this.set('face', q.me.querySelector('.face')!, ICON[p.hero], true); this.set('nm', q.me.querySelector('.nm b')!, H.code); this.set('lv', q.me.querySelector('.nm span')!, `레벨 ${p.level}  ${Math.floor(p.xp / xpForLevel(p.level) * 100)}%`);
    const r = clamp(p.hp[p.hero] / w.maxHp, 0, 1); q.me.querySelectorAll<HTMLElement>('.hp i').forEach((e) => (e.style.transform = `scaleX(${r})`)); q.me.querySelector('.hp')!.classList.toggle('low', r < 0.3); q.me.querySelectorAll<HTMLElement>('.focus i').forEach((e, i) => e.style.setProperty('--v', String(clamp(p.focus / 25 - i, 0, 1))));
    // 능력
    const abs = ABILITIES[p.hero].map((a, i) => { const c = w.abilities.cd[a.id] ?? 0, on = a.id === 'overload' && w.combat.surge > 0; return `<div class="ab ${c <= 0 ? 'ready' : ''} ${on ? 'on' : ''}">${ICON[a.icon]}<div class="cd" style="transform:scaleY(${(c / (a.cd * w.mods.cooldown)).toFixed(2)})"></div><small>${i + 1}</small></div>`; });
    if (p.hero === 'doha') abs.push(`<div class="ab ${w.combat.gadgets[w.combat.gadget] ? 'ready' : ''}" title="${GADGETS[w.combat.gadget].name}">${ICON[w.combat.gadget]}<small>T</small><em>${w.combat.gadgets[w.combat.gadget]}</em></div>`); else abs.push(`<div class="ab ${w.abilities.cloakCd <= 0 ? 'ready' : ''} ${w.combat.cloak > 0 ? 'on' : ''}">${ICON.cloak}<div class="cd" style="transform:scaleY(${(w.abilities.cloakCd / 22).toFixed(2)})"></div><small>T</small></div>`);
    this.set('abs', q.abs, abs.join(''), true);
    // 목표
    const goal = this.nearestGoal(); this.set('ob', q.obj.querySelector('b')!, m.active?.name ?? ''); this.set('ot', q.obj.querySelector('span')!, m.active ? m.objective : goal ? goal.label : ''); this.set('tm', q.obj.querySelector('.time')!, m.limit > 0 ? m.limit.toFixed(1) : '');
    q.prompt.hidden = !m.prompt; if (m.prompt) { this.set('pr', q.prompt, `<kbd>F</kbd>${m.prompt}<i style="transform:scaleX(${m.progress.toFixed(2)})"></i>`, true); }
    const boss = w.enemies.find((e) => e.isBoss && e.alive); q.boss.hidden = !boss; if (boss) { this.set('bn', q.boss.querySelector('b')!, `갠트리  ${boss.phase}단계`); (q.boss.querySelector('.cur') as HTMLElement).style.transform = `scaleX(${boss.hp / boss.maxHp})`; }
    const c = w.combat.hitCount; q.combo.style.opacity = c > 2 ? '1' : '0'; if (c > 2) this.set('cb', q.combo, `${c}<span>연속 타격</span>`, true);
    const d = districtAtPos(h.pos.x, h.pos.z); if (d && d !== this.lastDistrict && !m.active) { this.lastDistrict = d; q.district.textContent = DISTRICT_NAME[d]; q.district.classList.add('on'); setTimeout(() => q.district.classList.remove('on'), 2200); }
    this.set('ck', q.clock, `${String(Math.floor(p.time)).padStart(2, '0')}:${String(Math.floor(p.time % 1 * 60)).padStart(2, '0')} · ${Math.round(h.speed * 3.6)} km/h`);
    q.vig.style.opacity = String(set.flashes ? clamp(w.combat.hurtT * 1.6 + (r < 0.3 ? 0.35 : 0), 0, 0.8) : r < 0.3 ? 0.25 : 0); q.lines.style.opacity = String(set.flashes ? clamp((h.speed - 34) / 45, 0, 0.55) : 0); q.noanchor.style.opacity = h.anchorMissing > 0 && !h.grounded ? '0.9' : '0'; this.flashT = Math.max(0, this.flashT - dt); q.flashp.style.opacity = String(this.flashT * 1.6);
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) q.hint.hidden = true;
    // 월드 마커
    this.marks.begin(); const put = (at: Vector3, icon: string, dy: number, clampEdge: boolean) => { const s = this.project(at.clone().setY(at.y + dy), cam, W, Hh), dist = at.distanceTo(h.pos); let { x, y } = s; if (s.behind || x < 40 || x > W - 40 || y < 50 || y > Hh - 60) { if (!clampEdge) return; if (s.behind) { x = W - x; y = Hh - 60; } x = clamp(x, 40, W - 40); y = clamp(y, 60, Hh - 90); } const e = this.marks.next(), t = `${ICON[icon]}${Math.round(dist)}m`; if (e.dataset.t !== t) { e.dataset.t = t; e.innerHTML = t; } e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; };
    for (const k of m.markers()) if (m.active || k.kind !== 'side' || k.at.distanceTo(h.pos) < 260) put(k.at, k.kind, k.kind === 'drone' ? 1.6 : 3.4, m.active !== null || k.kind === 'main' || k.kind === 'crime'); if (this.waypoint) { put(this.waypoint, 'way', 4, true); if (Math.hypot(this.waypoint.x - h.pos.x, this.waypoint.z - h.pos.z) < 18) this.waypoint = null; }
    if (h.zipPreview && !w.combat.inCombat && !h.fsm.is('zip')) { const s = this.project(h.zipPreview.point, cam, W, Hh); if (!s.behind) { const e = this.marks.next(); if (e.dataset.t !== 'zip') { e.dataset.t = 'zip'; e.innerHTML = ICON.zip; } e.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`; } } this.marks.end();
    this.hps.begin(); this.warns.begin();
    for (const e of w.enemies) { if (!e.alive || e.pos.distanceTo(h.pos) > 50) continue; const s = this.project(e.pos.clone().setY(e.pos.y + e.half + e.radius + 0.35), cam, W, Hh); if (s.behind) continue; if (!e.isBoss && e.hp < e.maxHp) { const b = this.hps.next(); b.classList.toggle('sh', e.shield > 0); if (!b.firstChild) b.innerHTML = '<i></i>'; (b.firstChild as HTMLElement).style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`; b.style.transform = `translate(${s.x - 29}px,${s.y}px)`; } if (e.threat < 5) { const n = this.warns.next(); n.classList.toggle('now', e.threat < 0.26); n.style.transform = `translate(${s.x}px,${s.y - 26}px) scale(${0.45 + Math.min(1, e.threat) * 1.1})`; } }
    this.hps.end(); this.warns.end(); this.minimap(); q.dbg.hidden = !this.debug; if (this.debug) q.dbg.textContent = info;
  }
  private nearestGoal() { const m = this.w.missions.markers().filter((k) => k.kind === 'main')[0]; const d = m?.id ? this.w.missions.byId(m.id) : null; return d && m ? { label: `다음 임무: ${d.name} (${Math.round(m.at.distanceTo(this.w.hero.pos))}m)` } : null; }
  camYaw = 0;
  private minimap() {
    const g = this.ctx, S = 296, h = this.w.hero.pos, z = 1.05, k = MAP_PX / (MAP_HALF * 2); g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip(); g.fillStyle = '#12494d'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); g.rotate(Math.PI + this.camYaw); g.scale(z / k, z / k); g.drawImage(this.map, -toMap(h.x), -toMap(h.z)); g.restore();
    const a = Math.PI + this.camYaw, dot = (at: { x: number; z: number }, col: string, r: number, edge: boolean) => { let dx = (at.x - h.x) * z, dz = (at.z - h.z) * z; const L = Math.hypot(dx, dz), M = S / 2 - 16; if (L > M) { if (!edge) return; dx *= M / L; dz *= M / L; } const x = S / 2 + dx * Math.cos(a) - dz * Math.sin(a), y = S / 2 + dx * Math.sin(a) + dz * Math.cos(a); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0a2627'; g.stroke(); };
    for (const m of this.w.missions.markers()) dot(m.at, COL[m.kind], 11, m.kind !== 'side'); if (this.waypoint) dot(this.waypoint, COL.way, 10, true); for (const e of this.w.enemies) if (e.alive) dot(e.pos, '#ff6b4a', 7, false);
    const f = this.w.hero.yaw, hx = Math.sin(f) * Math.cos(a) - Math.cos(f) * Math.sin(a), hy = Math.sin(f) * Math.sin(a) + Math.cos(f) * Math.cos(a); g.beginPath(); g.moveTo(S / 2 + hx * 17, S / 2 + hy * 17); g.lineTo(S / 2 - hx * 10 - hy * 11, S / 2 - hy * 10 + hx * 11); g.lineTo(S / 2 - hx * 10 + hy * 11, S / 2 - hy * 10 - hx * 11); g.fillStyle = '#f3ead8'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0a2627'; g.stroke();
  }
}
