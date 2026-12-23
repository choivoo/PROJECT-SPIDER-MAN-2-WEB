import type { World } from '../engine/World';
import type { InputDevices } from '../input/InputDevices';
import type { Action } from '../input/InputState';
import { settingsStore } from '../core/profile';
import { ABILITIES } from '../abilities/AbilitySystem';
import { ICON } from './icons';

/** 왼손 조이스틱, 오른손 버튼 부채꼴, 빈 곳 드래그로 시점 회전. 멀티터치를 포인터 id 로 구분한다. */
export class TouchControls {
  private btn: Record<string, HTMLElement> = {}; private stickId = -1; private lookId = -1; private last = { x: 0, y: 0 }; private hero = '';
  constructor(readonly root: HTMLElement, private dev: InputDevices, private w: World) {
    // f = 전투 중에만, m = 평상시에만, top = 화면 위쪽 줄
    const B: [string, string, number, number, string][] = [['swing', '스윙', 18, 22, 'big'], ['jump', '점프', 112, 22, 'mid'], ['attack', '공격', 24, 118, 'mid'], ['dodge', '회피', 98, 96, 'mid'],
      ['zip', '집', 246, 30, 'm'], ['glide', '활공', 170, 88, 'm'], ['cling', '급강하', 104, 170, 'm sm'], ['parry', '패링', 184, 28, 'f'], ['heavy', '강타', 28, 192, 'f'], ['tether', '묶기', 94, 168, 'f'], ['pull', '당김', 168, 90, 'f'], ['switchHero', '교대', 180, 0, 'sm top'], ['finisher', '필살', 230, 0, 'sm top f'], ['heal', '회복', 280, 0, 'sm top f']];
    root.innerHTML = `<div class="look"></div><div class="stick"><i></i></div>${B.map(([a, t, x, y, c]) => `<button class="tb ${c}" data-a="${a}" style="--x:${x}px;--y:${y}px">${t}</button>`).join('')}${[0, 1, 2, 3, 4].map((i) => `<button class="tb sm f" data-a="${i < 4 ? 'ab' + (i + 1) : 'gadget'}" style="--x:${[158, 210, 262, 232, 284][i]}px;--y:${i < 3 ? 152 : 98}px"></button>`).join('')}<button class="tb sm" data-a="pause" style="right:calc(130px + env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));bottom:auto" aria-label="일시정지">II</button>`;
    root.querySelectorAll<HTMLElement>('.tb').forEach((b) => { const a = b.dataset.a as Action; this.btn[a] = b; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('dn'); dev.lastDevice = 'touch'; dev.fire(a); if (settingsStore.getState().vibration) navigator.vibrate?.(8); }); const up = () => { b.classList.remove('dn'); dev.state.release(a); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up); });
    const stick = root.querySelector<HTMLElement>('.stick')!, nub = stick.firstChild as HTMLElement, look = root.querySelector<HTMLElement>('.look')!;
    const mv = (e: PointerEvent) => { const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } nub.style.transform = `translate(${x * R * 0.62}px,${y * R * 0.62}px)`; const dead = l < 0.14; dev.touchMove.x = dead ? 0 : x; dev.touchMove.y = dead ? 0 : -y; };
    stick.addEventListener('pointerdown', (e) => { e.preventDefault(); this.stickId = e.pointerId; stick.setPointerCapture(e.pointerId); dev.lastDevice = 'touch'; mv(e); }); stick.addEventListener('pointermove', (e) => e.pointerId === this.stickId && mv(e)); const end = (e: PointerEvent) => { if (e.pointerId !== this.stickId) return; this.stickId = -1; nub.style.transform = ''; dev.touchMove.x = dev.touchMove.y = 0; }; stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    look.addEventListener('pointerdown', (e) => { if (this.lookId >= 0) return; this.lookId = e.pointerId; look.setPointerCapture(e.pointerId); this.last = { x: e.clientX, y: e.clientY }; }); look.addEventListener('pointermove', (e) => { if (e.pointerId !== this.lookId) return; dev.look((e.clientX - this.last.x) * 0.0062, (e.clientY - this.last.y) * 0.0052); this.last = { x: e.clientX, y: e.clientY }; }); const le = (e: PointerEvent) => { if (e.pointerId === this.lookId) this.lookId = -1; }; look.addEventListener('pointerup', le); look.addEventListener('pointercancel', le);
  }
  update() {
    const w = this.w, p = w.profile, fight = w.combat.inCombat; this.root.classList.toggle('fight', fight); this.root.classList.toggle('act', w.missions.wantsInteract);
    if (this.hero !== p.hero) { this.hero = p.hero; ABILITIES[p.hero].forEach((a, i) => { this.btn['ab' + (i + 1)].innerHTML = ICON[a.icon] + '<span class="cdn" hidden></span>'; this.btn['ab' + (i + 1)].setAttribute('aria-label', a.name); }); }
    ABILITIES[p.hero].forEach((a, i) => { const c = w.abilities.cd[a.id] ?? 0, e = this.btn['ab' + (i + 1)].querySelector<HTMLElement>('.cdn')!; e.hidden = c <= 0; const t = String(Math.ceil(c)); if (e.textContent !== t) e.textContent = t; });
    const g = p.hero === 'doha' ? w.combat.gadget : 'cloak', b = this.btn.gadget; if (b.dataset.g !== g) { b.dataset.g = g; b.innerHTML = ICON[g]; } b.classList.toggle('off', p.hero === 'doha' ? !w.combat.gadgets[w.combat.gadget] : w.abilities.cloakCd > 0);
    const pr = w.missions.wantsInteract ? '확인' : '패링'; if (this.btn.parry.textContent !== pr) this.btn.parry.textContent = pr; this.btn.parry.classList.toggle('dn', w.missions.wantsInteract); this.btn.finisher.classList.toggle('off', p.focus < 50); this.btn.heal.classList.toggle('off', p.focus < 25); this.btn.glide.classList.toggle('off', w.hero.grounded);
    this.btn.cling.textContent !== (w.hero.fsm.is('crawl') ? '떼기' : '급강하') && (this.btn.cling.textContent = w.hero.fsm.is('crawl') ? '떼기' : '급강하');
  }
}
