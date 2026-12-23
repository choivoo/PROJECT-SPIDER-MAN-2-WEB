import { Vector3 } from 'three';
import { MOVE } from './config';
import { clamp } from '../core/math';

export interface SwingBody { pos: Vector3; vel: Vector3 }

/**
 * 구속 기반 진자.
 * 매 스텝: 중력 → 접선 방향 보조 가속 → 적분 → 로프가 팽팽하면 바깥쪽 속도 성분을 제거하고 구면으로 투영.
 * 화면에 보이는 줄은 실제 벽면 앵커(anchor)에 붙지만, 물리 축(pivot)은 진행 방향 기준 좌우 편차를 줄인
 * 지점에 둔다. 덕분에 옆 건물에 줄을 걸어도 벽으로 빨려 들지 않고 길을 따라 흔들린다.
 */
export class TetherSwingController {
  active = false;
  readonly anchor = new Vector3();
  readonly pivot = new Vector3();
  length = 0; targetLength = 0; time = 0; side = 1; taut = false;
  /** 로프 장력에 비례하는 값(N/kg). HUD·카메라·사운드용 */
  tension = 0;

  attach(anchor: Vector3, body: SwingBody, heading: Vector3, side: number, groundY: number) {
    const c = MOVE.swing;
    this.active = true; this.time = 0; this.side = side; this.taut = false;
    this.anchor.copy(anchor);
    const rel = anchor.clone().sub(body.pos);
    const f = rel.x * heading.x + rel.z * heading.z;
    const lx = rel.x - heading.x * f, lz = rel.z - heading.z * f;
    const fwd = clamp(f, 4 + body.vel.length() * 0.22, 46);
    this.pivot.set(body.pos.x + heading.x * fwd + lx * c.lateralKeep, anchor.y, body.pos.z + heading.z * fwd + lz * c.lateralKeep);
    this.length = this.pivot.distanceTo(body.pos);
    // 최저점이 지면 위 여유 높이를 지키도록 로프를 감아 들인다.
    this.targetLength = Math.max(7, Math.min(this.length, this.pivot.y - groundY - c.clearance));
  }

  /** @returns 이번 스텝에 이동할 변위 */
  step(b: SwingBody, wish: Vector3, dt: number, assist = 1): Vector3 {
    const c = MOVE.swing, start = b.pos.clone();
    this.time += dt;
    if (this.length > this.targetLength) this.length = Math.max(this.targetLength, this.length - c.reel * dt);
    b.vel.y -= MOVE.gravity * dt;

    const radial = b.pos.clone().sub(this.pivot).normalize();
    const speed = b.vel.length();
    if (assist > 0 && wish.lengthSq() > 0.01) {
      const t = wish.clone().addScaledVector(radial, -wish.dot(radial));
      const falling = b.vel.y < 0 ? 1 : 0.45; // 내려갈 때 밀어야 힘을 받는다
      const room = clamp(1 - speed / c.assistCap, 0, 1);
      b.vel.addScaledVector(t, c.assist * assist * falling * room * dt);
      // 진행 방향 틀기: 속력은 유지한 채 수평 방향만 회전
      const flat = Math.hypot(b.vel.x, b.vel.z);
      if (flat > 4) {
        const k = 1.5 * dt;
        b.vel.x += (wish.x * flat - b.vel.x) * k; b.vel.z += (wish.z * flat - b.vel.z) * k;
      }
    }
    b.vel.multiplyScalar(1 - c.drag * assist * dt * speed * 0.1);

    const next = b.pos.clone().addScaledVector(b.vel, dt);
    const off = next.clone().sub(this.pivot), dist = off.length();
    this.taut = dist >= this.length - 1e-3;
    this.tension = 0;
    if (this.taut) {
      off.multiplyScalar(1 / dist);
      const out = b.vel.dot(off);
      if (out > 0) { b.vel.addScaledVector(off, -out); this.tension = out / dt; }
      next.copy(this.pivot).addScaledVector(off, this.length);
    }
    if (b.vel.length() > MOVE.maxSpeed) b.vel.setLength(MOVE.maxSpeed);
    return next.sub(start);
  }

  /** 앵커를 지나 앞쪽 정점에 도달했는가 (자동 연속 스윙용) */
  pastApex(b: SwingBody, heading: Vector3): boolean {
    const ahead = (b.pos.x - this.pivot.x) * heading.x + (b.pos.z - this.pivot.z) * heading.z;
    const angle = Math.atan2(ahead, Math.max(0.1, this.pivot.y - b.pos.y));
    return this.time > 0.45 && ahead > 2 && b.vel.y > -1 && (angle > 0.8 || b.vel.y < 0.5 || (angle > 0.5 && b.vel.length() < 21));
  }

  release(b: SwingBody, jump: boolean) {
    const c = MOVE.swing;
    this.active = false;
    if (jump) { b.vel.y = Math.max(b.vel.y, 0) + c.jumpUp; }
    else if (b.vel.y > 0) { b.vel.multiplyScalar(c.releaseGain); b.vel.y += c.releaseUp; }
    if (b.vel.length() > MOVE.maxSpeed) b.vel.setLength(MOVE.maxSpeed);
  }
}
