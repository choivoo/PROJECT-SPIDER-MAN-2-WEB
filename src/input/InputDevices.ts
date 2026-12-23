import type { InputState, Action } from './InputState';
export const KEYMAP: Record<string, Action> = { Space: 'jump', ShiftLeft: 'swing', ShiftRight: 'swing', KeyE: 'zip', KeyG: 'glide', KeyC: 'cling', KeyV: 'heavy', KeyR: 'pull', KeyQ: 'dodge', KeyF: 'parry', KeyX: 'finisher', KeyH: 'heal', Digit1: 'ab1', Digit2: 'ab2', Digit3: 'ab3', Digit4: 'ab4', KeyT: 'gadget', KeyY: 'gadgetNext', Tab: 'switchHero', Escape: 'pause', KeyM: 'map', KeyP: 'photo', F3: 'debug' };
const PAD: Partial<Record<number, Action>> = { 0: 'jump', 1: 'dodge', 2: 'attack', 3: 'parry', 4: 'tether', 5: 'zip', 6: 'pull', 7: 'swing', 8: 'map', 9: 'pause', 10: 'glide', 11: 'finisher', 12: 'heal', 13: 'cling', 14: 'switchHero', 15: 'gadget' };
/** LB(4)를 누른 채 A/B/X/Y 를 누르면 능력 1~4, RB+Y 는 강공격 */
const PAD_COMBO: Partial<Record<number, Action>> = { 0: 'ab1', 1: 'ab2', 2: 'ab3', 3: 'ab4' };

/** 키보드·마우스·게임패드를 InputState 로 모은다. 터치는 TouchControls 가 같은 InputState 에 쓴다. */
export class InputDevices {
  lookX = 0; lookY = 0; manual = 0; lastDevice: 'kbm' | 'pad' | 'touch' = 'kbm'; enabled = false; private keys = new Set<string>(); private padPrev: boolean[] = []; private dragging = false; touchMove = { x: 0, y: 0 };
  constructor(readonly state: InputState, private canvas: HTMLElement, private onUi: (a: Action) => void) {
    addEventListener('keydown', (e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; const a = KEYMAP[e.code]; if (a && (this.enabled || a === 'debug')) e.preventDefault(); if (e.repeat) return; this.lastDevice = 'kbm'; this.keys.add(e.code); if (a) this.fire(a); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); const a = KEYMAP[e.code]; if (a) state.release(a); }); addEventListener('blur', () => { this.keys.clear(); state.clear(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => { if (!this.enabled) return; this.lastDevice = 'kbm'; if (document.pointerLockElement !== canvas) { this.dragging = true; try { void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); } catch { /* 샌드박스에서는 드래그 회전 사용 */ } if (!document.pointerLockElement && e.button === 0 && !this.lockTried) { this.lockTried = true; return; } } this.fire(e.button === 0 ? 'attack' : e.button === 2 ? 'tether' : 'finisher'); });
    addEventListener('mouseup', (e) => { this.dragging = false; state.release(e.button === 0 ? 'attack' : e.button === 2 ? 'tether' : 'finisher'); });
    addEventListener('mousemove', (e) => { if (this.enabled && (document.pointerLockElement === canvas || this.dragging)) { this.look(e.movementX * 0.0026, e.movementY * 0.0026); } });
  }
  private lockTried = false;
  look(x: number, y: number) { this.lookX += x; this.lookY += y; this.manual = 0.25; }
  fire(a: Action) { if (a === 'pause' || a === 'map' || a === 'photo' || a === 'debug') { this.onUi(a); return; } if (this.enabled) this.state.press(a); }
  poll(dt: number) {
    this.manual = Math.max(0, this.manual - dt); const k = (c: string) => (this.keys.has(c) ? 1 : 0); let x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), y = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (this.touchMove.x || this.touchMove.y) { x = this.touchMove.x; y = this.touchMove.y; }
    const p = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].find((g) => g?.connected) : null;
    if (p) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), ax = dz(p.axes[0] ?? 0), ay = dz(p.axes[1] ?? 0), rx = dz(p.axes[2] ?? 0), ry = dz(p.axes[3] ?? 0); if (ax || ay) { x = ax; y = -ay; this.lastDevice = 'pad'; } if (rx || ry) this.look(rx * Math.abs(rx) * dt * 3.4, ry * Math.abs(ry) * dt * 2.4);
      p.buttons.forEach((b, i) => { const on = b.pressed || b.value > 0.4, was = this.padPrev[i]; const combo = this.padPrev[4] && PAD_COMBO[i], a = combo || (this.padPrev[5] && i === 3 ? 'heavy' : PAD[i]); if (a && on && !was) { this.lastDevice = 'pad'; this.fire(a); } if (!on && was) { if (PAD[i]) this.state.release(PAD[i]!); if (PAD_COMBO[i]) this.state.release(PAD_COMBO[i]!); } this.padPrev[i] = on; });
    }
    this.state.moveX = this.enabled ? x : 0; this.state.moveY = this.enabled ? y : 0;
  }
  takeLook() { const r = [this.lookX, this.lookY]; this.lookX = this.lookY = 0; return r; }
  setEnabled(v: boolean) { this.enabled = v; if (!v) { this.state.clear(); this.keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); } }
}
