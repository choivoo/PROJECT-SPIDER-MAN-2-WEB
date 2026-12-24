import { clamp } from './util';

export interface PadState { mx: number; my: number; fire: boolean; focus: boolean; bomb: boolean; charge: boolean; hyper: boolean }
type Act = 'up' | 'down' | 'left' | 'right' | 'fire' | 'bomb' | 'charge' | 'hyper' | 'focus';

const SOLO: Record<Act, string[]> = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  fire: ['KeyZ', 'Space', 'KeyJ'], bomb: ['KeyX', 'KeyK'], charge: ['KeyC', 'KeyL'], hyper: ['KeyV', 'KeyI'], focus: ['ShiftLeft', 'ShiftRight'],
};
const COOP: Record<Act, string[]>[] = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyF'], bomb: ['KeyG'], charge: ['KeyH'], hyper: ['KeyT'], focus: ['ShiftLeft'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['KeyK', 'Numpad1'], bomb: ['KeyL', 'Numpad2'], charge: ['Semicolon', 'Numpad3'], hyper: ['KeyO', 'Numpad5'], focus: ['ShiftRight', 'Numpad0'] },
];

export class Input {
  keys = new Set<string>(); private hit = new Set<string>();
  isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  /** 화면 픽셀 단위 누적 드래그 (터치) */
  dragX = 0; dragY = 0; touching = false;
  mouseX = 0; mouseY = 0; mouseDown = false; mouseMoved = false;
  private moveId = -1; private lx = 0; private ly = 0;
  private btn = { bomb: false, charge: false, hyper: false };
  private padPrev: boolean[][] = [];
  onAnyKey: ((code: string) => boolean | void) | null = null;
  onGesture: (() => void) | null = null;
  playing = false;

  constructor(private el: HTMLElement) {
    addEventListener('keydown', e => {
      this.onGesture?.();
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      if (!e.repeat) { this.keys.add(e.code); this.hit.add(e.code); }
      const used = this.onAnyKey?.(e.code);
      if (used || (this.playing && /Arrow|Space|Shift|Tab/.test(e.code))) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; this.touching = false; this.moveId = -1; });
    addEventListener('pointerdown', () => this.onGesture?.(), { capture: true });
    addEventListener('touchend', () => this.onGesture?.(), { capture: true, passive: true });
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { if (e.button === 0) this.mouseDown = true; if (e.button === 2) this.btn.bomb = true; if (e.button === 1) { this.btn.charge = true; e.preventDefault(); } return; }
      this.isTouch = true;
      if (this.moveId < 0) { this.moveId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY; this.touching = true; el.setPointerCapture?.(e.pointerId); }
      e.preventDefault();
    });
    addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { this.mouseX = e.clientX; this.mouseY = e.clientY; this.mouseMoved = true; return; }
      if (e.pointerId !== this.moveId) return;
      this.dragX += e.clientX - this.lx; this.dragY += e.clientY - this.ly; this.lx = e.clientX; this.ly = e.clientY;
    });
    const up = (e: PointerEvent) => { if (e.pointerType === 'mouse') { if (e.button === 0) this.mouseDown = false; return; } if (e.pointerId === this.moveId) { this.moveId = -1; this.touching = false; } };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('dblclick', e => e.preventDefault());
  }
  press(b: 'bomb' | 'charge' | 'hyper') { this.btn[b] = true; }
  pressed(...codes: string[]) { return codes.some(c => this.hit.has(c)); }

  private pads() { try { return Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected); } catch { return []; } }

  /** 플레이어 i 의 조작 상태. 게임 프레임마다 한 번 호출 */
  read(i: number, coop: boolean): PadState {
    const m = coop ? COOP[i] : SOLO; const on = (a: Act) => m[a].some(k => this.keys.has(k)); const hit = (a: Act) => m[a].some(k => this.hit.has(k));
    const s: PadState = {
      mx: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), my: (on('up') ? 1 : 0) - (on('down') ? 1 : 0),
      fire: on('fire'), focus: on('focus'), bomb: hit('bomb'), charge: hit('charge'), hyper: hit('hyper'),
    };
    if (i === 0) {
      if (this.btn.bomb) s.bomb = true; if (this.btn.charge) s.charge = true; if (this.btn.hyper) s.hyper = true;
      if (this.touching || this.mouseDown) s.fire = true;
    }
    const pads = this.pads(); const gp = coop ? (pads.length >= 2 ? pads[i] : i === 1 ? pads[0] : undefined) : pads[0];
    if (gp) {
      const dz = (v: number) => (Math.abs(v) < .18 ? 0 : v); const b = (n: number) => !!gp.buttons[n]?.pressed;
      s.mx += dz(gp.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); s.my += -dz(gp.axes[1] ?? 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
      const prev = this.padPrev[i] ?? []; const h = (n: number) => b(n) && !prev[n];
      if (b(0) || b(7)) s.fire = true; if (b(4) || b(6)) s.focus = true;
      if (h(1)) s.bomb = true; if (h(2)) s.charge = true; if (h(3) || h(5)) s.hyper = true;
      this.padPrev[i] = gp.buttons.map(x => x.pressed);
    }
    const l = Math.hypot(s.mx, s.my); if (l > 1) { s.mx /= l; s.my /= l; }
    s.mx = clamp(s.mx, -1, 1); s.my = clamp(s.my, -1, 1);
    return s;
  }
  private menuPrev: boolean[] = [];
  /** 메뉴용 게임패드 입력을 키 코드로 변환 */
  menuPad(): string[] {
    const gp = this.pads()[0]; if (!gp) return [];
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0, b = (n: number) => !!gp.buttons[n]?.pressed;
    const now = [b(12) || ay < -.6, b(13) || ay > .6, b(14) || ax < -.6, b(15) || ax > .6, b(0), b(1), b(9)];
    const codes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Pause'];
    const out = codes.filter((_, i) => now[i] && !this.menuPrev[i]); this.menuPrev = now; return out;
  }
  endFrame() { this.hit.clear(); this.btn.bomb = this.btn.charge = this.btn.hyper = false; this.dragX = this.dragY = 0; this.mouseMoved = false; }
}
