import type { Vector3 } from 'three';
import { MOVE } from './config';
import { clamp } from '../core/math';

export interface GlideInput { turn: number; pitch: number; updraft: number }
/** 양력(속도에 수직)·항력(속도 반대)으로 활공을 적분한다. pitch>0 이면 기수를 숙여 가속한다. */
export function stepGlide(vel: Vector3, i: GlideInput, dt: number): number {
  const g = MOVE.glide;
  let flat = Math.hypot(vel.x, vel.z);
  let yaw = Math.atan2(vel.x, vel.z);
  yaw -= i.turn * g.turn * dt * clamp(18 / Math.max(flat, 9), 0.5, 1.3);
  const v = Math.max(1, Math.hypot(flat, vel.y));
  const cl = g.lift * clamp(1 - i.pitch * 0.75, 0.2, 1.7), cd = g.drag * (1 + Math.max(0, -i.pitch) * 1.6 - Math.max(0, i.pitch) * 0.6 + Math.abs(i.turn) * 0.25);
  const L = Math.min(cl * v * v, g.gravity * 2.4), D = cd * v * v;
  // 수직면에서 속도에 수직인 단위벡터 = (-vy, flat)/v
  flat += (-vel.y / v * L - flat / v * D) * dt;
  let vy = vel.y + (flat / v * L - vel.y / v * D - g.gravity + i.updraft) * dt;
  vy -= vy * 0.55 * dt; // 장주기 진동 감쇠
  flat = clamp(flat, g.minSpeed, 58);
  vel.set(Math.sin(yaw) * flat, clamp(vy, -46, 26), Math.cos(yaw) * flat);
  return yaw;
}
