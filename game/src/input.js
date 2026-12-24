// Keyboard + mouse, touch (stick, look area, buttons) and gamepad, merged into one state.
import { clamp } from './util.js';
const KEYS = { KeyE: 'e', KeyR: 'r', Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'heavy', KeyJ: 'attack', KeyK: 'dash', Tab: 'lock', KeyF: 'act', KeyC: 'guard', Digit1: 'p1', Digit2: 'p2', Digit3: 'p3' };
export class Input {
  constructor(el) {
    this.el = el; this.keys = {}; this.down = {}; this.src = {}; this.pressed = {}; this.lx = 0; this.ly = 0; this.mx = 0; this.my = 0; this.zoom = 0; this.touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window && navigator.maxTouchPoints > 1 && innerWidth < 1100; this.stick = { x: 0, y: 0, id: null }; this.enabled = false; this.sens = 1; this.pad = {}; this.onMode = () => {};
    addEventListener('keydown', e => { if (!this.enabled) return; if (['Tab', 'Space'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys[e.code] = 1; if (KEYS[e.code]) this.set(KEYS[e.code], 'k', true); this.mode(false); });
    addEventListener('keyup', e => { this.keys[e.code] = 0; if (KEYS[e.code]) this.set(KEYS[e.code], 'k', false); }); addEventListener('blur', () => this.clear());
    el.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('mousedown', e => { if (!this.enabled || this.tJust && performance.now() - this.tJust < 800) return; this.mode(false); if (document.pointerLockElement !== el) { try { el.requestPointerLock?.()?.catch?.(() => {}); } catch {} } const a = ['attack', 'lock', 'dash'][e.button]; if (a) this.set(a, 'm', true); });
    addEventListener('mouseup', e => { const a = ['attack', 'lock', 'dash'][e.button]; if (a) this.set(a, 'm', false); }); addEventListener('mousemove', e => { if (this.enabled && (document.pointerLockElement === el || (e.buttons && !this.touch))) { this.lx += e.movementX * .0023 * this.sens; this.ly += e.movementY * .0020 * this.sens; } });
    addEventListener('wheel', e => { if (this.enabled) this.zoom += Math.sign(e.deltaY); }, { passive: true });
  }
  mode(t) { if (this.touch !== t) { this.touch = t; this.onMode(t); } }
  set(a, s, v) { const k = this.src[a] ??= {}; if (v && !this.down[a]) this.pressed[a] = true; k[s] = v; this.down[a] = Object.values(k).some(Boolean); }
  clear() { this.keys = {}; this.src = {}; this.down = {}; this.pressed = {}; this.stick.x = this.stick.y = 0; }
  bindTouch(ui) {
    const zone = ui.querySelector('#stickZone'), base = ui.querySelector('#stick'), knob = base.firstElementChild, R = 52; let look = null; const mark = () => { this.tJust = performance.now(); this.mode(true); };
    const mv = t => { let dx = t.clientX - this.stick.x0, dy = t.clientY - this.stick.y0; const l = Math.hypot(dx, dy), k = Math.min(1, l / R); if (l > 0) { dx *= k * R / l; dy *= k * R / l; } this.stick.x = l ? dx / R : 0; this.stick.y = l ? -dy / R : 0; knob.style.transform = `translate(${dx}px,${dy}px)`; };
    zone.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); mark(); if (this.stick.id !== null) return; const t = e.changedTouches[0]; this.stick.id = t.identifier; this.stick.x0 = t.clientX; this.stick.y0 = t.clientY; base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px'; base.classList.add('on'); mv(t); }, { passive: false });
    const el = this.el; el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); mark(); if (!look) { const t = e.changedTouches[0]; look = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: false });
    addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (t.identifier === this.stick.id) mv(t); if (look && t.identifier === look.id && this.enabled) { this.lx += (t.clientX - look.x) * .0062 * this.sens; this.ly += (t.clientY - look.y) * .0048 * this.sens; look.x = t.clientX; look.y = t.clientY; } } }, { passive: true });
    const end = e => { for (const t of e.changedTouches) { if (t.identifier === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; } if (look && t.identifier === look.id) look = null; } }; addEventListener('touchend', end); addEventListener('touchcancel', end);
    ui.querySelectorAll('[data-act]').forEach(b => { const a = b.dataset.act; let id = null, x = 0, y = 0; b.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); mark(); const t = e.changedTouches[0]; id = t.identifier; x = t.clientX; y = t.clientY; b.classList.add('on'); if (this.enabled) this.set(a, 't', true); }, { passive: false });
      b.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === id && this.enabled) { this.lx += (t.clientX - x) * .0050 * this.sens; this.ly += (t.clientY - y) * .0036 * this.sens; x = t.clientX; y = t.clientY; } }, { passive: true }); const up = e => { b.classList.remove('on'); this.set(a, 't', false); id = null; }; b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
      b.addEventListener('mousedown', e => { e.stopPropagation(); this.enabled && this.set(a, 't', true); }); b.addEventListener('mouseup', () => this.set(a, 't', false)); });
  }
  poll(dt) {
    const k = this.keys; let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } x += this.stick.x; y += this.stick.y;
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === 'standard') : null; if (g && this.enabled) { const d = v => Math.abs(v) < .16 ? 0 : v; x += d(g.axes[0]); y -= d(g.axes[1]); this.lx += d(g.axes[2]) * dt * 3.1 * this.sens; this.ly += d(g.axes[3]) * dt * 2 * this.sens; [['attack', 2], ['heavy', 3], ['jump', 0], ['dash', 1], ['e', 5], ['guard', 4], ['r', 7], ['lock', 11], ['dash', 6], ['act', 12], ['p1', 14], ['p2', 13], ['p3', 15]].forEach(([a, b], i) => { const v = g.buttons[b]?.pressed; if (v !== this.pad[i]) { this.pad[i] = v; this.set(a, 'g' + i, v); } }); }
    this.mx = clamp(x, -1, 1); this.my = clamp(y, -1, 1); if (!this.enabled) this.mx = this.my = 0;
  }
  flush() { this.pressed = {}; this.lx = this.ly = 0; this.zoom = 0; }
}
