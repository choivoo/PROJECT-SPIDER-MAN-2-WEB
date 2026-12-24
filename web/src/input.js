// 키보드 + 터치 입력을 게임이 쓰는 하나의 값으로
import { clamp } from './wave.js';

const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const REACH = 52;                                                  // 스틱을 끝까지 미는 거리(px)

export class Input {
  constructor({ onAction, stick, knob, zone, buttons }) {
    this.keys = new Set(); this.held = new Set();
    this.touch = { x: 0, y: 0, boost: false, brake: false };
    this.jump = false;
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (k) { this.keys.add(k); e.preventDefault(); return; }
      if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
      const onButton = e.target instanceof HTMLButtonElement;
      const action = { Space: 'jump', Enter: 'confirm', KeyP: 'pause', Escape: 'pause', KeyR: 'restart', KeyC: 'camera', KeyM: 'sound' }[e.code];
      if (!action || (onButton && (e.code === 'Space' || e.code === 'Enter'))) return;
      e.preventDefault();
      onAction(action);
    });
    addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) { this.keys.delete(k); this.held.delete(k); } });
    addEventListener('blur', () => this.clear());

    // 왼쪽 화면: 손가락을 댄 자리가 스틱의 중심이 됩니다
    let id = null, ox = 0, oy = 0;
    const show = (x, y, dx, dy) => {
      stick.style.transform = `translate(${x}px, ${y}px)`;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null) return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      zone.setPointerCapture(id);
      stick.classList.add('on'); show(ox, oy, 0, 0);
      e.preventDefault();
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > REACH * 1.5) {                                       // 너무 멀리 끌면 중심이 따라옵니다
        const k = 1 - REACH * 1.5 / d;
        ox += dx * k; oy += dy * k; dx = e.clientX - ox; dy = e.clientY - oy;
      }
      const dead = v => (Math.abs(v) < .14 ? 0 : clamp((v - Math.sign(v) * .14) / .86, -1, 1));
      this.touch.x = dead(dx / REACH); this.touch.y = dead(-dy / REACH);
      const m = Math.min(1, REACH / Math.max(d, 1));
      show(ox, oy, dx * m, dy * m);
    });
    const end = e => {
      if (e && e.pointerId !== id) return;
      id = null; this.touch.x = this.touch.y = 0; stick.classList.remove('on');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);

    this.releases = [end];                                         // 화면이 바뀔 때 누르고 있던 손가락을 모두 놓은 것으로

    for (const [name, el] of Object.entries(buttons)) {
      const set = on => {
        el.classList.toggle('down', on);
        if (name === 'jump') { if (on) onAction('jump'); } else this.touch[name] = on;
      };
      el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); set(true); e.preventDefault(); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => set(false));
      this.releases.push(() => set(false));
    }
  }

  clear() { this.keys.clear(); this.held.clear(); for (const release of this.releases) release(); this.jump = false; }

  read(air) {
    const k = this.keys, t = this.touch;
    // 부스트를 누른 채 점프했을 때 저절로 돌지 않도록, 이륙 뒤에 새로 누른 키만 스핀으로 칩니다
    if (!air) { this.held.clear(); for (const d of ['left', 'right']) if (k.has(d)) this.held.add(d); }
    const fresh = d => k.has(d) && !this.held.has(d);
    const out = {
      steer: t.y || k.has('up') - k.has('down'),
      boost: t.boost || k.has('right'), brake: t.brake || k.has('left'),
      spin: air ? t.x || fresh('right') - fresh('left') : 0,
      jump: this.jump,
    };
    this.jump = false;
    return out;
  }
}
