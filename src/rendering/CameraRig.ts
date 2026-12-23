import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { World } from '../engine/World';
import { UP, V, clamp, damp, dampAngle } from '../core/math';

/** 속도 반응 시야각, 벽 충돌 회피, 흔들림, 컷신·포토 모드를 가진 3인칭 카메라 */
export class CameraRig {
  readonly cam = new PerspectiveCamera(62, 1, 0.08, 4200); yaw = 0; pitch = -0.12; private dist = 5; private focus = V(); private shake = 0; private t = 0; private roll = 0; private idle = 0; baseFov = 62; shakeScale = 1;
  photo: { pos: Vector3; yaw: number; pitch: number; fov: number; roll: number } | null = null; private snap = true; orbit = 0; menu = true;
  constructor(private w: World) { this.focus.copy(w.hero.view); }
  addShake(a: number) { this.shake = Math.min(1.2, Math.max(this.shake, a)); }
  look(dx: number, dy: number) { if (dx || dy) this.idle = 0; if (this.photo) { this.photo.yaw -= dx; this.photo.pitch = clamp(this.photo.pitch - dy, -1.5, 1.5); return; } this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.25, 1.15); }
  reset() { this.snap = true; this.yaw = this.w.hero.yaw; this.pitch = -0.1; }
  aim() { const c = Math.cos(this.pitch); return { yaw: this.yaw, pitch: this.pitch, eye: this.cam.position, dir: V(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c) }; }
  update(dt: number, manual: boolean) {
    this.t += dt; const w = this.w, h = w.hero, cam = this.cam; this.idle += dt; let fov = this.baseFov;
    if (this.menu) { // 메인 메뉴: 도심을 천천히 선회
      this.orbit += dt * 0.035; const c = V(-20, 0, 330), r = 235; cam.position.set(c.x + Math.sin(this.orbit) * r, 92 + Math.sin(this.orbit * 1.7) * 18, c.z + Math.cos(this.orbit) * r); cam.up.copy(UP); cam.lookAt(c.x, 62, c.z); this.setFov(50); this.snap = true; return;
    }
    if (this.photo) { const p = this.photo, c = Math.cos(p.pitch); cam.position.copy(p.pos); cam.up.set(Math.sin(p.roll) * Math.cos(p.yaw), Math.cos(p.roll), -Math.sin(p.roll) * Math.sin(p.yaw)); cam.lookAt(p.pos.x + Math.sin(p.yaw) * c, p.pos.y + Math.sin(p.pitch), p.pos.z + Math.cos(p.yaw) * c); this.setFov(p.fov); return; }
    const cine = w.missions.cine;
    if (cine) {
      const a = 0.6 + cine.t * 0.05, at = cine.at; const p = V(at.x + Math.sin(a) * cine.dist, at.y + cine.height, at.z + Math.cos(a) * cine.dist); const look = V(at.x, at.y + 2.5, at.z);
      const d = p.clone().sub(look), L = d.length(), hit = w.physics.raycast(look, d.normalize(), L); if (hit) p.copy(look).addScaledVector(d, Math.max(3, hit.dist - 0.5));
      cam.position.copy(p); cam.up.copy(UP); cam.lookAt(look); this.setFov(44); this.snap = true; return;
    }
    const sp = h.speed, fast = h.fsm.is('swing', 'glide', 'air', 'zip'), combat = w.combat.inCombat && !fast;
    // 이동 중 손을 떼면 진행 방향으로 부드럽게 따라간다
    if (!manual && this.idle > 0.7 && !combat && Math.hypot(h.vel.x, h.vel.z) > 5) { const target = Math.atan2(h.vel.x, h.vel.z), off = Math.abs(Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))); if (off < 2.3) this.yaw = dampAngle(this.yaw, target, fast ? 1.5 : 0.9, dt); this.pitch = damp(this.pitch, fast ? clamp(-0.1 + h.vel.y * 0.006, -0.42, 0.14) : -0.14, 1.1, dt); }
    const focus = h.view.clone().add(V(0, h.fsm.is('crawl') ? 0.3 : 0.72, 0)); if (this.snap) this.focus.copy(focus);
    const lag = fast ? 13 : 16; this.focus.x = damp(this.focus.x, focus.x, lag, dt); this.focus.z = damp(this.focus.z, focus.z, lag, dt); this.focus.y = damp(this.focus.y, focus.y, h.grounded ? 9 : lag, dt);
    const want = combat ? 5.6 : fast ? 5.2 + clamp(sp / 60, 0, 1) * 2.1 : h.fsm.is('crawl', 'wallrun') ? 4.9 : 4.1; const dir = this.aim().dir.clone().negate();
    const right = V().crossVectors(UP, dir).normalize(), pivot = this.focus.clone().addScaledVector(right, combat ? 0.1 : 0.42); if (h.fsm.is('crawl', 'wallrun')) pivot.addScaledVector(h.surface, 0.5);
    let d = want; const hit = w.physics.raycast(pivot, dir, want + 0.35); if (hit) d = Math.max(0.7, hit.dist - 0.35);
    this.dist = this.snap ? d : d < this.dist ? damp(this.dist, d, 26, dt) : damp(this.dist, d, 3.5, dt); if (hit) this.dist = Math.min(this.dist, d + 0.2);
    cam.position.copy(pivot).addScaledVector(dir, this.dist);
    this.shake = Math.max(0, this.shake - dt * 1.9); const s = this.shake ** 2 * 0.32 * this.shakeScale, buzz = fast ? clamp((sp - 32) / 40, 0, 1) * 0.012 * this.shakeScale : 0;
    cam.position.x += Math.sin(this.t * 71) * s + Math.sin(this.t * 43) * buzz; cam.position.y += Math.sin(this.t * 89) * s + Math.sin(this.t * 37) * buzz;
    const lat = h.fsm.is('swing', 'glide') ? clamp((h.vel.x * right.x + h.vel.z * right.z) / 40, -1, 1) * 0.16 + (h.fsm.is('glide') ? -h.bank * 0.12 : 0) : 0; this.roll = damp(this.roll, lat * this.shakeScale, 4, dt);
    cam.up.copy(UP).addScaledVector(right, this.roll).normalize(); cam.lookAt(pivot.clone().addScaledVector(dir, -6));
    if (fast) fov += clamp((sp - 14) / 45, 0, 1) * 17; if (w.combat.slowmo > 0) fov -= 6; this.setFov(this.snap ? fov : damp(cam.fov, fov, 5, dt)); this.snap = false;
  }
  private setFov(f: number) { if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } }
}
