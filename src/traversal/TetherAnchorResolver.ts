import { Vector3 } from 'three';
import type { PhysicsWorld, RayHit } from '../physics/PhysicsWorld';
import { DEG, UP } from '../core/math';
import { MOVE } from './config';

export interface AnchorCandidate { point: Vector3; score: number; side: number }
const ELEV = [28, 42, 56, 70], AZIM = [18, 38, 60, 85, 0];

/** 진행 방향 부채꼴로 레이를 쏘아 실제 건물 표면 위의 최적 앵커를 고른다. */
export class TetherAnchorResolver {
  lastSide = 1;
  lastRays: { from: Vector3; to: Vector3; ok: boolean }[] = [];
  constructor(private physics: PhysicsWorld) {}

  static isValid(hit: RayHit, pos: Vector3): boolean {
    return !!hit.solid?.anchor && hit.point.y - pos.y >= MOVE.swing.minHeight && hit.normal.y > -0.6 && hit.dist > 6;
  }

  find(pos: Vector3, heading: Vector3, speed: number): AnchorCandidate | null {
    this.lastRays.length = 0;
    const base = Math.atan2(heading.x, heading.z);
    let best: AnchorCandidate | null = null;
    for (const e of ELEV) for (const a of AZIM) for (const side of a ? [1, -1] : [1]) {
      const yaw = base + a * side * DEG, c = Math.cos(e * DEG);
      const dir = new Vector3(Math.sin(yaw) * c, Math.sin(e * DEG), Math.cos(yaw) * c);
      const hit = this.physics.raycast(pos, dir, MOVE.swing.maxRope);
      const ok = !!hit && TetherAnchorResolver.isValid(hit, pos);
      this.lastRays.push({ from: pos.clone(), to: hit?.point ?? pos.clone().addScaledVector(dir, 40), ok });
      if (!ok || !hit) continue;
      const height = hit.point.y - pos.y;
      const fwd = (hit.point.x - pos.x) * heading.x + (hit.point.z - pos.z) * heading.z;
      const ideal = MOVE.swing.idealHeight + speed * 0.15;
      let score = 0;
      score -= Math.abs(height - ideal) / ideal * 1.4;          // 적절한 높이
      score -= Math.max(0, 8 + speed * 0.35 - fwd) * 0.035;      // 앞쪽에 있을수록 호가 길다
      score -= Math.max(0, hit.dist - 60) * 0.02;
      score -= a === 0 ? 0.5 : 0;                               // 정면 벽은 충돌하기 쉽다
      score += side === -this.lastSide && a ? 0.25 : 0;          // 좌우 손을 번갈아
      if (!best || score > best.score) best = { point: hit.point, score, side: a ? side : -this.lastSide };
    }
    return best;
  }

  /** 테더 집: 조준선이 닿은 건물의 가장 가까운 모서리(없으면 벽면)를 찾는다. */
  findZipPoint(eye: Vector3, dir: Vector3, from: Vector3): { point: Vector3; perch: boolean; normal: Vector3 } | null {
    for (const drop of [0, -5, -11, -18]) {
      const d = dir.clone().applyAxisAngle(new Vector3().crossVectors(dir, UP).normalize(), drop * DEG).normalize();
      const hit = this.physics.raycast(eye, d, MOVE.zipRange + 10);
      if (!hit?.solid || (!hit.solid.anchor && hit.normal.y < 0.7)) continue;
      const s = hit.solid, top = s.y + s.h / 2;
      let point: Vector3, perch = true, normal = hit.normal.clone();
      if (hit.normal.y > 0.7) { point = hit.point.clone().add(new Vector3(0, 0.9, 0)); }
      else if (top - hit.point.y < 26) {
        point = new Vector3(hit.point.x - hit.normal.x * 0.45, top + 0.95, hit.point.z - hit.normal.z * 0.45);
        const roof = this.physics.raycast(new Vector3(point.x, top + 6, point.z), new Vector3(0, -1, 0), 8);
        if (roof) point.y = roof.point.y + 0.92;
      } else { point = hit.point.clone().addScaledVector(hit.normal, 0.45); perch = false; }
      const dist = point.distanceTo(from);
      if (dist < 5 || dist > MOVE.zipRange) continue;
      const los = point.clone().sub(from).normalize();
      const block = this.physics.raycast(from, los, dist - 1.6);
      if (block && block.point.distanceTo(point) > 3.5) continue;
      return { point, perch, normal };
    }
    return null;
  }
}
