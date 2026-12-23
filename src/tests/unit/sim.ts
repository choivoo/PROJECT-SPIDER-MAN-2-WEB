import { World } from '../../engine/World';
import { InputState } from '../../input/InputState';
import { newProfile } from '../../core/profile';
import { V } from '../../core/math';
import type { AimInfo } from '../../characters/HeroController';

export class Sim {
  input = new InputState(); yaw = 0; pitch = 0; log: string[] = [];
  constructor(readonly w: World) { w.bus.on('state', (s) => this.log.push(s.to)); }
  static async create(pos: [number, number, number] = [0, 2, 200]) { const p = newProfile(); p.pos = pos; return new Sim(await World.create(p)); }
  aim(): AimInfo {
    const dir = V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    return { yaw: this.yaw, pitch: this.pitch, dir, eye: this.w.hero.pos.clone().addScaledVector(dir, -4).add(V(0, 1.4, 0)) };
  }
  run(sec: number, each?: (t: number) => void | boolean, dt = 1 / 60) {
    for (let t = 0; t < sec; t += dt) { if (each?.(t) === true) return true; this.w.step(dt, this.input, this.aim()); this.input.endStep(); }
    return false;
  }
  tap(a: Parameters<InputState['press']>[0]) { this.input.press(a); this.run(1 / 60); this.input.release(a); }
}
