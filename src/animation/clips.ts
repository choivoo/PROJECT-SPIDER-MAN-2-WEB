import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { BONES, HIP_Y, buildSkeleton, type BoneName } from '../characters/HumanoidBuilder';

type T3 = [number, number, number];
/**
 * 포즈 표기(도 단위). a*=팔 [앞으로, 옆으로, 비틀기], e*=팔꿈치 굽힘, h*=손목, l*=다리 [앞, 옆, 비틀기], k*=무릎 굽힘, f*=발끝 내림.
 * hip/sp/ch/hd = [숙임, 돌림(왼쪽+), 옆기울임]. y=골반 높이 보정(m).
 */
export interface Pose { hip?: T3; sp?: T3; ch?: T3; hd?: T3; aL?: T3; aR?: T3; eL?: number; eR?: number; lL?: T3; lR?: T3; kL?: number; kR?: number; fL?: number; fR?: number; y?: number; z?: number }
const D = Math.PI / 180, z3: T3 = [0, 0, 0];

export function poseQuats(p: Pose): Record<BoneName, Quaternion> {
  const e = (r: T3, o: 'YXZ' | 'XZY' = 'YXZ') => new Quaternion().setFromEuler(new Euler(r[0] * D, r[1] * D, r[2] * D, o));
  const arm = (a: T3, s: number) => e([-a[0], a[2] * s, a[1] * s], 'XZY');
  const sh = (a: T3, s: number) => e([0, 0, s * (Math.max(0, a[0] - 70) * 0.16 + Math.max(0, a[1] - 40) * 0.22)]);
  const aL = p.aL ?? [0, 8, 0], aR = p.aR ?? [0, 8, 0];
  return {
    hips: e(p.hip ?? z3), spine: e(p.sp ?? z3), chest: e(p.ch ?? z3), neck: e((p.hd ?? z3).map((v) => v * 0.4) as T3), head: e((p.hd ?? z3).map((v) => v * 0.6) as T3),
    shL: sh(aL, 1), uaL: arm(aL, 1), laL: e([-(p.eL ?? 12), 0, 0]), haL: new Quaternion(), shR: sh(aR, -1), uaR: arm(aR, -1), laR: e([-(p.eR ?? 12), 0, 0]), haR: new Quaternion(),
    ulL: arm(p.lL ?? [0, 3, 0], 1), llL: e([p.kL ?? 4, 0, 0]), ftL: e([p.fL ?? 0, 0, 0]), ulR: arm(p.lR ?? [0, 3, 0], -1), llR: e([p.kR ?? 4, 0, 0]), ftR: e([p.fR ?? 0, 0, 0]),
  };
}
const flip = (t?: T3): T3 | undefined => t && [t[0], -t[1], -t[2]];
export const mirror = (p: Pose): Pose => ({ hip: flip(p.hip), sp: flip(p.sp), ch: flip(p.ch), hd: flip(p.hd), aL: p.aR, aR: p.aL, eL: p.eR, eR: p.eL, lL: p.lR, lR: p.lL, kL: p.kR, kR: p.kL, fL: p.fR, fR: p.fL, y: p.y, z: p.z });

const rig = buildSkeleton();
/** 발이 지면에 닿도록 골반 높이를 순운동학으로 계산한다. */
function groundedHip(q: Record<BoneName, Quaternion>): number {
  for (const n of BONES) rig.bones[n].quaternion.copy(q[n]);
  rig.root.position.set(0, HIP_Y, 0); rig.root.updateMatrixWorld(true);
  let low = Infinity; const v = new Vector3();
  for (const f of ['ftL', 'ftR'] as const) for (const o of [[0, -0.078, 0.17], [0, -0.078, -0.07]] as T3[]) low = Math.min(low, v.set(...o).applyMatrix4(rig.bones[f].matrixWorld).y);
  return HIP_Y - low;
}
type Key = [number, Pose];
function clip(name: string, dur: number, keys: Key[], o: { ground?: boolean; loop?: boolean } = {}): AnimationClip {
  const ks = o.loop ? [...keys, [1, keys[0][1]] as Key] : keys;
  const times = ks.map((k) => k[0] * dur), qs = ks.map((k) => poseQuats(k[1]));
  const tracks = BONES.map((b) => {
    const v: number[] = []; let prev: Quaternion | null = null;
    for (const q of qs) { const c = q[b].clone(); if (prev && prev.dot(c) < 0) c.set(-c.x, -c.y, -c.z, -c.w); prev = c; v.push(c.x, c.y, c.z, c.w); }
    return new QuaternionKeyframeTrack(`${b}.quaternion`, times, v);
  });
  const p: number[] = []; ks.forEach((k, i) => p.push(0, (o.ground ? groundedHip(qs[i]) : HIP_Y) + (k[1].y ?? 0), k[1].z ?? 0));
  return new AnimationClip(name, dur, [...tracks, new VectorKeyframeTrack('hips.position', times, p)]);
}
/** 반주기 포즈를 좌우 반전해 완전한 보행 주기를 만든다. */
const cycle = (name: string, dur: number, half: Pose[], ground = true) => { const all = [...half, ...half.map(mirror)]; return clip(name, dur, all.map((p, i) => [i / all.length, p]), { loop: true, ground }); };

export type AnimStyle = 'doha' | 'raon' | 'foe';
export const ONE_SHOTS = new Set(['jabR', 'hookL', 'kick', 'hammer', 'airJab', 'airKick', 'airHammer', 'uppercut', 'slam', 'finisher', 'finisherB', 'snap', 'snapL', 'spinKick', 'flipKick', 'burstPalm', 'airSnap', 'airSpin', 'riseKick', 'phase', 'cast', 'dodge', 'parry', 'hit', 'shootTether', 'shoot', 'land', 'bossSwing', 'bossSlam', 'windup', 'bossWind', 'bossSlamWind', 'downed', 'launch']);

export function buildClips(style: AnimStyle): Map<string, AnimationClip> {
  const out = new Map<string, AnimationClip>(), add = (c: AnimationClip) => out.set(c.name, c);
  const r = style === 'raon', foe = style === 'foe';
  const guard: Pose = r ? { hip: [4, -25, 0], sp: [6, 5, 0], ch: [4, 10, 0], hd: [-4, 12, 0], aL: [38, 18, 0], eL: 78, aR: [18, 26, 0], eR: 95, lL: [24, 8, 0], kL: 30, fL: 4, lR: [-16, 12, -10], kR: 30, fR: -12 }
    : { hip: [6, -32, 0], sp: [8, 6, 0], ch: [6, 8, 0], hd: [-6, 20, 0], aL: [50, 14, 0], eL: 98, aR: [32, 18, 0], eR: 112, lL: [30, 10, 0], kL: 38, fL: 6, lR: [-20, 14, -12], kR: 34, fR: -14 };
  // ── 대기: 도하는 무게 중심이 낮고, 라온은 박자를 탄다 ──
  if (r) add(clip('idle', 1.9, [[0, { hip: [0, 8, 3], sp: [2, -4, -4], ch: [0, -6, -3], hd: [2, 6, 3], aL: [2, 12, 0], eL: 24, aR: [-8, 22, 0], eR: 72, lL: [4, 6, 0], kL: 6, lR: [2, 10, -14], kR: 16, fR: -8 }], [0.5, { hip: [2, 6, 5], sp: [4, -4, -6], ch: [3, -6, -4], hd: [7, 6, 5], aL: [5, 14, 0], eL: 30, aR: [-6, 24, 0], eR: 76, lL: [7, 6, 0], kL: 12, fL: 0, lR: [6, 10, -14], kR: 24, fR: -10 }]], { loop: true, ground: true }));
  else add(clip('idle', 3.4, [[0, { hip: [0, -6, 0], sp: [3, 2, 0], ch: [2, 4, 0], hd: [0, 0, 0], aL: [3, 13, 0], eL: 20, aR: [0, 14, 0], eR: 24, lL: [5, 9, 6], kL: 7, lR: [-4, 9, -10], kR: 6 }], [0.5, { hip: [0, -6, 0], sp: [4, 2, 0], ch: [6, 4, 0], hd: [-4, 3, 0], aL: [5, 15, 0], eL: 24, aR: [2, 16, 0], eR: 28, lL: [6, 9, 6], kL: 9, lR: [-3, 9, -10], kR: 8 }]], { loop: true, ground: true }));
  add(clip('guard', 1.1, [[0, guard], [0.5, { ...guard, sp: [guard.sp![0] + 3, guard.sp![1], 0], kL: guard.kL! + 6, kR: guard.kR! + 6 }]], { loop: true, ground: true }));
  add(clip('alert', 0.8, [[0, { ...guard, hd: [-10, 0, 0], aR: [110, 20, 0], eR: 50 }], [0.5, { ...guard, hd: [-14, 0, 0], aR: [120, 24, 0], eR: 40 }]], { loop: true, ground: true }));
  add(cycle('walk', r ? 0.98 : 1.06, [
    { hip: [2, 6, 0], sp: [2, -5, 0], ch: [1, -7, 0], aL: [-18, 7, 0], eL: 14, aR: [20, 7, 0], eR: 24, lL: [24, 2, 0], kL: 4, fL: -14, lR: [-20, 2, 0], kR: 12, fR: 14 },
    { hip: [3, 3, 2], sp: [3, -3, -1], ch: [1, -4, 0], aL: [-8, 7, 0], eL: 14, aR: [9, 7, 0], eR: 20, lL: [12, 2, 0], kL: 14, fL: 2, lR: [-10, 2, 0], kR: 48, fR: 20 },
    { hip: [2, 0, 1], sp: [2, 0, 0], ch: [1, 0, 0], aL: [4, 7, 0], eL: 16, aR: [-3, 7, 0], eR: 16, lL: [-2, 2, 0], kL: 4, fL: 0, lR: [16, 2, 0], kR: 52, fR: 4 },
  ]));
  add(cycle('guardWalk', 0.8, [guard, { ...guard, lL: [34, 14, 0], kL: 46, lR: [-8, 14, -12], kR: 26 }]));
  const runArm = r ? 78 : 92, lean = r ? 13 : 9;
  const run = (n: string, dur: number, a: number, l: number, bounce: number) => cycle(n, dur, [
    { hip: [l, 9 * a, 0], sp: [l * 0.4, -9 * a, 0], ch: [2, -12 * a, 0], hd: [-l * 0.9, 6 * a, 0], aL: [-48 * a, 12, 0], eL: runArm, aR: [42 * a, 8, 10], eR: runArm + 8, lL: [44 * a, 0, 0], kL: 22, fL: -8, lR: [-26 * a, 0, 0], kR: 42, fR: 26 },
    { hip: [l + 2, 6 * a, 2], sp: [l * 0.4, -5 * a, -1], ch: [3, -7 * a, 0], hd: [-l * 0.9, 3 * a, 0], aL: [-24 * a, 12, 0], eL: runArm, aR: [20 * a, 8, 10], eR: runArm, lL: [22 * a, 0, 0], kL: 38, fL: 4, lR: [-20 * a, 0, 0], kR: 96 * a, fR: 30 },
    { hip: [l, 0, 1], sp: [l * 0.4, 0, 0], ch: [2, 2, 0], hd: [-l * 0.9, 0, 0], aL: [8 * a, 12, 0], eL: runArm, aR: [-12 * a, 10, 0], eR: runArm, lL: [-6 * a, 0, 0], kL: 18, fL: 14, lR: [26 * a, 0, 0], kR: 108 * a, fR: 10 },
    { hip: [l - 1, -6 * a, 0], sp: [l * 0.4, 6 * a, 0], ch: [2, 9 * a, 0], hd: [-l * 0.9, -4 * a, 0], aL: [30 * a, 10, 5], eL: runArm, aR: [-34 * a, 12, 0], eR: runArm, lL: [-28 * a, 0, 0], kL: 14, fL: 34, lR: [52 * a, 0, 0], kR: 78, fR: 0, y: bounce },
  ]);
  add(run('run', r ? 0.62 : 0.68, 0.92, lean, 0.05)); add(run('sprint', r ? 0.5 : 0.54, 1.18, lean + 13, 0.09));
  // ── 공중 ──
  add(clip('jump', 0.7, [[0, { hip: [6, 0, 0], sp: [4, 0, 0], aL: [60, 24, 0], eL: 50, aR: [130, 14, 0], eR: 20, lL: [62, 4, 0], kL: 84, fL: 20, lR: [-14, 4, 0], kR: 16, fR: 38 }], [1, { hip: [2, 0, 0], sp: [-2, 0, 0], ch: [-4, 0, 0], aL: [20, 62, 0], eL: 40, aR: [40, 66, 0], eR: 40, lL: [48, 8, 0], kL: 70, fL: 26, lR: [8, 8, 0], kR: 40, fR: 34 }]]));
  add(clip('fall', 1.3, [[0, { hip: [8, 0, 0], sp: [-4, 0, 0], ch: [-6, 0, 0], hd: [12, 0, 0], aL: [10, 88, 0], eL: 28, aR: [10, 88, 0], eR: 28, lL: [36, 16, 0], kL: 48, fL: 24, lR: [8, 18, 0], kR: 34, fR: 28 }], [0.5, { hip: [8, 0, 3], sp: [-4, 0, 0], ch: [-6, 0, 0], hd: [12, 0, 0], aL: [2, 100, 0], eL: 34, aR: [18, 80, 0], eR: 34, lL: [28, 18, 0], kL: 42, fL: 24, lR: [16, 16, 0], kR: 44, fR: 28 }]], { loop: true }));
  add(clip('dive', 0.9, [[0, { ch: [-10, 0, 0], hd: [-22, 0, 0], aL: [-14, 12, 0], eL: 6, aR: [-14, 12, 0], eR: 6, lL: [-4, 2, 0], kL: 8, fL: 48, lR: [-10, 2, 0], kR: 16, fR: 48 }], [0.5, { ch: [-12, 0, 0], hd: [-24, 0, 0], aL: [-18, 16, 0], eL: 10, aR: [-18, 16, 0], eR: 10, lL: [-10, 2, 0], kL: 16, fL: 48, lR: [-4, 2, 0], kR: 8, fR: 48 }]], { loop: true }));
  add(clip('tuck', 0.8, [[0, { hip: [20, 0, 0], sp: [26, 0, 0], ch: [22, 0, 0], hd: [26, 0, 0], aL: [70, 6, 0], eL: 96, aR: [70, 6, 0], eR: 96, lL: [118, 6, 0], kL: 122, fL: 20, lR: [112, 6, 0], kR: 118, fR: 20 }]], { loop: true }));
  add(clip('spread', 0.8, [[0, { ch: [-14, 0, 0], hd: [-8, 0, 0], aL: [30, 118, 0], eL: 10, aR: [-30, 70, 0], eR: 16, lL: [54, 14, 0], kL: 74, fL: 40, lR: [-34, 10, 0], kR: 22, fR: 48 }]], { loop: true }));
  // ── 스윙: 왼손/오른손 × 하강/상승. 라온은 다리를 더 넓게 쓴다 ──
  const hold = (side: 1 | -1, p: Pose, n: string) => add(clip(n, 1.2, [[0, side > 0 ? p : mirror(p)], [0.5, side > 0 ? { ...p, kR: (p.kR ?? 0) + 8, sp: [(p.sp?.[0] ?? 0) + 3, p.sp?.[1] ?? 0, 3] } : mirror({ ...p, kR: (p.kR ?? 0) + 8, sp: [(p.sp?.[0] ?? 0) + 3, p.sp?.[1] ?? 0, 3] })]], { loop: true }));
  for (const s of [1, -1] as const) {
    const n = s > 0 ? 'L' : 'R';
    hold(s, r ? { hip: [-6, 16, 0], sp: [-8, 0, 0], ch: [-8, 10, 0], hd: [6, -8, 0], aL: [172, 6, 0], eL: 10, aR: [-28, 48, 0], eR: 22, lL: [36, 6, 0], kL: 84, fL: 34, lR: [-34, 6, 0], kR: 26, fR: 46 }
      : { hip: [-4, 10, 0], sp: [-6, 0, 0], ch: [-6, 6, 0], hd: [8, -4, 0], aL: [174, 4, 0], eL: 6, aR: [150, 10, 0], eR: 44, lL: [22, 4, 0], kL: 40, fL: 34, lR: [4, 6, 0], kR: 58, fR: 38 }, `swingDown${n}`);
    hold(s, r ? { hip: [10, -22, 0], sp: [8, -8, 0], ch: [0, -10, 0], hd: [0, 22, 0], aL: [160, 20, 0], eL: 16, aR: [70, 74, 0], eR: 12, lL: [96, 8, 0], kL: 40, fL: 30, lR: [30, 14, 0], kR: 88, fR: 36 }
      : { hip: [14, -12, 0], sp: [12, -4, 0], ch: [4, -6, 0], hd: [2, 12, 0], aL: [164, 12, 0], eL: 18, aR: [20, 54, 0], eR: 40, lL: [82, 6, 0], kL: 62, fL: 28, lR: [66, 10, 0], kR: 40, fR: 28 }, `swingUp${n}`);
  }
  // ── 벽 ──
  add(run('wallrun', r ? 0.46 : 0.52, 1.1, 20, 0.05));
  const cr: Pose = { hip: [0, 6, 6], sp: [-6, 0, 4], ch: [-4, 0, 4], hd: [-26, 0, 0], aL: [152, 34, 0], eL: 30, aR: [84, 62, 0], eR: 96, lL: [52, 46, 0], kL: 70, fL: 30, lR: [18, 34, 0], kR: 48, fR: 40, z: 0.12 };
  add(clip('crawl', 0.72, [[0, cr], [0.25, { ...cr, hip: [0, 0, 0], sp: [-6, 0, 0], aL: [120, 46, 0], eL: 66, aR: [118, 50, 0], eR: 70, lL: [36, 40, 0], kL: 60, lR: [36, 42, 0], kR: 64 }], [0.5, mirror(cr)], [0.75, { ...cr, hip: [0, 0, 0], sp: [-6, 0, 0], aL: [118, 50, 0], eL: 70, aR: [120, 46, 0], eR: 66, lL: [36, 42, 0], kL: 64, lR: [36, 40, 0], kR: 60 }]], { loop: true }));
  add(clip('cling', 2, [[0, { ...cr, aL: [130, 46, 0], eL: 62, aR: [104, 56, 0], eR: 82 }], [0.5, { ...cr, sp: [-9, 0, 4], hd: [-30, 14, 0], aL: [130, 46, 0], eL: 66, aR: [104, 56, 0], eR: 86 }]], { loop: true }));
  add(clip('perch', 2.2, [[0, { hip: [34, 0, 0], sp: [18, 0, 0], ch: [6, 0, 0], hd: [-40, 0, 0], aL: [58, 10, 0], eL: 16, aR: [30, 26, 0], eR: 60, lL: [116, 26, 0], kL: 134, fL: -8, lR: [104, 34, 0], kR: 128, fR: -4 }], [0.5, { hip: [36, 0, 0], sp: [20, 0, 0], ch: [8, 6, 0], hd: [-42, 14, 0], aL: [60, 10, 0], eL: 18, aR: [32, 26, 0], eR: 62, lL: [118, 26, 0], kL: 136, fL: -8, lR: [106, 34, 0], kR: 130, fR: -4 }]], { loop: true, ground: true }));
  add(clip('zip', 0.5, [[0, { ch: [-6, 0, 0], hd: [-30, 0, 0], aL: [172, 6, 0], eL: 8, aR: [160, 10, 0], eR: 26, lL: [30, 4, 0], kL: 70, fL: 40, lR: [-12, 4, 0], kR: 14, fR: 48 }]], { loop: true }));
  add(clip('glide', 1.6, [[0, { ch: [-14, 0, 0], hd: [-46, 0, 0], aL: [6, 84, 0], eL: 10, aR: [6, 84, 0], eR: 10, lL: [-8, 10, 0], kL: 10, fL: 44, lR: [-8, 10, 0], kR: 10, fR: 44 }], [0.5, { ch: [-17, 0, 0], hd: [-48, 0, 0], aL: [2, 88, 0], eL: 14, aR: [2, 88, 0], eR: 14, lL: [-12, 11, 0], kL: 16, fL: 44, lR: [-5, 11, 0], kR: 6, fR: 44 }]], { loop: true }));
  add(clip('land', 0.42, [[0, { hip: [26, 0, 0], sp: [18, 0, 0], ch: [6, 0, 0], hd: [-26, 0, 0], aL: [34, 40, 0], eL: 30, aR: [64, 6, 0], eR: 10, lL: [98, 12, 0], kL: 112, fL: 0, lR: [28, 20, 0], kR: 104, fR: -30 }], [1, { ...guard, aL: [10, 14, 0], eL: 30, aR: [8, 14, 0], eR: 30 }]], { ground: true }));
  // ── 공격 (예비동작 → 타격 → 회수) ──
  const atk = (n: string, d: number, k: Key[], ground = true) => add(clip(n, d, [...k, [1, guard]], { ground }));
  atk('jabR', 0.4, [[0, { ...guard, ch: [4, -26, 0], aR: [-14, 26, 0], eR: 124 }], [0.36, { hip: [10, 18, 0], sp: [8, 14, 0], ch: [6, 24, 0], hd: [0, -30, 0], aR: [94, 4, 0], eR: 4, aL: [18, 26, 0], eL: 112, lL: [34, 6, 0], kL: 42, lR: [-34, 10, 0], kR: 14, fR: 24 }], [0.55, { hip: [10, 18, 0], sp: [8, 14, 0], ch: [6, 24, 0], hd: [0, -30, 0], aR: [90, 4, 0], eR: 12, aL: [18, 26, 0], eL: 112, lL: [34, 6, 0], kL: 42, lR: [-34, 10, 0], kR: 14, fR: 24 }]]);
  atk('hookL', 0.42, [[0, { ...guard, ch: [4, 34, 0], aL: [40, 80, 0], eL: 70 }], [0.38, { hip: [8, -34, 0], sp: [6, -16, 0], ch: [6, -34, 0], hd: [0, 40, 0], aL: [86, 34, 0], eL: 66, aR: [30, 18, 0], eR: 118, lL: [20, 10, -14], kL: 36, fL: 14, lR: [-14, 14, 0], kR: 30 }]]);
  atk('kick', 0.5, [[0, { ...guard, lR: [44, 10, 0], kR: 100 }], [0.4, { hip: [-18, 40, -14], sp: [-6, 6, 0], ch: [4, -10, 0], hd: [10, -24, 0], aL: [30, 40, 0], eL: 80, aR: [-20, 50, 0], eR: 50, lL: [-4, 6, 0], kL: 18, lR: [98, 12, 0], kR: 4, fR: 14 }], [0.6, { hip: [-14, 36, -10], sp: [-4, 6, 0], ch: [4, -8, 0], hd: [8, -20, 0], aL: [30, 40, 0], eL: 80, aR: [-16, 50, 0], eR: 56, lL: [-2, 6, 0], kL: 20, lR: [84, 12, 0], kR: 40, fR: 14 }]]);
  atk('hammer', 0.68, [[0, { ...guard, aR: [70, 30, 0], eR: 90 }], [0.3, { hip: [-8, -44, 0], sp: [-10, -20, 0], ch: [-10, -26, 0], hd: [10, 60, 0], aR: [176, 26, 0], eR: 70, aL: [70, 14, 0], eL: 30, lL: [44, 6, 0], kL: 40, lR: [-20, 14, 0], kR: 40, fR: -10 }], [0.5, { hip: [28, 28, 0], sp: [24, 16, 0], ch: [14, 24, 0], hd: [-34, -30, 0], aR: [70, -4, 0], eR: 6, aL: [-34, 34, 0], eL: 60, lL: [58, 8, 0], kL: 70, lR: [-40, 12, 0], kR: 26, fR: 36 }], [0.72, { hip: [28, 28, 0], sp: [24, 16, 0], ch: [14, 24, 0], hd: [-34, -30, 0], aR: [58, -4, 0], eR: 8, aL: [-34, 34, 0], eL: 60, lL: [58, 8, 0], kL: 70, lR: [-40, 12, 0], kR: 26, fR: 36 }]]);
  atk('uppercut', 0.6, [[0, { ...guard, hip: [26, -30, 0], aR: [-30, 20, 0], eR: 96, lL: [64, 10, 0], kL: 84, lR: [20, 14, 0], kR: 78, fR: -20 }], [0.4, { hip: [-10, 24, 0], sp: [-14, 10, 0], ch: [-12, 20, 0], hd: [-10, -16, 0], aR: [168, 4, 0], eR: 24, aL: [-16, 24, 0], eL: 84, lL: [10, 6, 0], kL: 10, fL: 20, lR: [-16, 8, 0], kR: 10, fR: 34 }]]);
  atk('snap', 0.28, [[0, { ...guard, aR: [30, 30, 0], eR: 130 }], [0.35, { ...guard, hip: [8, 10, 0], ch: [4, 26, 0], hd: [0, -20, 0], aR: [92, 0, 0], eR: 2 }]]);
  atk('snapL', 0.28, [[0, { ...guard, aL: [30, 30, 0], eL: 130 }], [0.35, { ...guard, hip: [8, -40, 0], ch: [4, -26, 0], hd: [0, 40, 0], aL: [94, 0, 0], eL: 2 }]]);
  atk('spinKick', 0.4, [[0, { ...guard, hip: [6, -90, 0] }], [0.3, { hip: [-14, 60, -20], hd: [0, -30, 0], aL: [20, 70, 0], eL: 40, aR: [-10, 70, 0], eR: 40, lL: [0, 4, 0], kL: 26, lR: [70, 50, 0], kR: 6, fR: 20 }], [0.62, { hip: [-14, 179, -16], hd: [0, -20, 0], aL: [40, 60, 0], eL: 50, aR: [10, 60, 0], eR: 50, lL: [4, 4, 0], kL: 30, lR: [60, 60, 0], kR: 10, fR: 20 }], [0.85, { ...guard, hip: [6, -90, 0] }]]);
  atk('flipKick', 0.42, [[0, { ...guard }], [0.4, { hip: [-52, 0, 0], sp: [-10, 0, 0], ch: [-8, 0, 0], hd: [34, 0, 0], aL: [-40, 40, 0], eL: 10, aR: [-40, 40, 0], eR: 10, lL: [20, 4, 0], kL: 60, lR: [112, 4, 0], kR: 0, fR: 30, y: 0.25 }]]);
  atk('burstPalm', 0.55, [[0, { ...guard, aR: [10, 40, 0], eR: 120, aL: [10, 40, 0], eL: 120 }], [0.25, { hip: [-4, 0, 0], sp: [-8, 0, 0], ch: [-12, 0, 0], aL: [-24, 44, 0], eL: 116, aR: [-24, 44, 0], eR: 116, lL: [36, 8, 0], kL: 50, lR: [-14, 10, 0], kR: 44, fR: -8 }], [0.44, { hip: [16, 0, 0], sp: [14, 0, 0], ch: [8, 0, 0], hd: [-24, 0, 0], aL: [86, -4, 0], eL: 4, aR: [86, -4, 0], eR: 4, lL: [52, 8, 0], kL: 56, lR: [-40, 10, 0], kR: 12, fR: 36 }], [0.7, { hip: [16, 0, 0], sp: [14, 0, 0], ch: [8, 0, 0], hd: [-24, 0, 0], aL: [82, -4, 0], eL: 8, aR: [82, -4, 0], eR: 8, lL: [52, 8, 0], kL: 56, lR: [-40, 10, 0], kR: 12, fR: 36 }]]);
  atk('riseKick', 0.5, [[0, { ...guard, hip: [22, 0, 0], kL: 80, kR: 80, lL: [60, 8, 0], lR: [40, 8, 0] }], [0.4, { hip: [-34, 20, 0], sp: [-8, 0, 0], hd: [24, 0, 0], aL: [-24, 50, 0], eL: 30, aR: [-24, 50, 0], eR: 30, lL: [-8, 4, 0], kL: 6, fL: 30, lR: [138, 4, 0], kR: 4, fR: 30, y: 0.1 }]]);
  const air: Pose = { hip: [10, 0, 0], sp: [6, 0, 0], aL: [40, 30, 0], eL: 90, aR: [40, 30, 0], eR: 90, lL: [60, 8, 0], kL: 90, fL: 30, lR: [20, 8, 0], kR: 70, fR: 34 };
  const airAtk = (n: string, d: number, hitAt: number, p: Pose, w: Pose = air) => add(clip(n, d, [[0, w], [hitAt, p], [hitAt + 0.2, p], [1, air]]));
  airAtk('airJab', 0.36, 0.34, { ...air, ch: [6, 30, 0], aR: [92, 0, 0], eR: 4, lR: [-10, 8, 0] }); airAtk('airSnap', 0.28, 0.34, { ...air, ch: [6, 30, 0], aR: [92, 0, 0], eR: 2 });
  airAtk('airKick', 0.38, 0.36, { hip: [-24, 0, 0], sp: [4, 0, 0], hd: [14, 0, 0], aL: [-20, 60, 0], eL: 40, aR: [-20, 60, 0], eR: 40, lL: [60, 6, 0], kL: 110, lR: [104, 0, 0], kR: 2, fR: 20 });
  add(clip('airSpin', 0.38, [[0, { ...air, hip: [0, -60, 0] }], [0.32, { ...air, hip: [-10, 80, 0], lR: [80, 40, 0], kR: 4 }], [0.64, { ...air, hip: [-10, 200, 0], lR: [80, 40, 0], kR: 4 }], [1, { ...air, hip: [0, 300, 0] }]]));
  const over: Pose = { hip: [-16, 0, 0], sp: [-14, 0, 0], ch: [-12, 0, 0], aL: [172, 10, 0], eL: 50, aR: [172, 10, 0], eR: 50, lL: [20, 6, 0], kL: 100, lR: [10, 6, 0], kR: 110, fL: 30, fR: 30 }, down: Pose = { hip: [30, 0, 0], sp: [26, 0, 0], ch: [14, 0, 0], hd: [-30, 0, 0], aL: [60, 4, 0], eL: 6, aR: [60, 4, 0], eR: 6, lL: [50, 10, 0], kL: 90, lR: [40, 10, 0], kR: 96, fL: 20, fR: 20 };
  airAtk('airHammer', 0.58, 0.46, down, over);
  add(clip('slam', 0.5, [[0, over], [0.5, { ...over, aL: [180, 6, 0], aR: [180, 6, 0] }], [1, down]]));
  add(clip('finisher', 1.25, [[0, guard], [0.2, { ...guard, ch: [4, -30, 0], aR: [-14, 26, 0], eR: 124 }], [0.28, { hip: [10, 18, 0], sp: [8, 14, 0], ch: [6, 24, 0], hd: [0, -30, 0], aR: [94, 4, 0], eR: 4, aL: [18, 26, 0], eL: 112, lL: [34, 6, 0], kL: 42, lR: [-34, 10, 0], kR: 14 }], [0.5, { hip: [8, -34, 0], sp: [6, -16, 0], ch: [6, -34, 0], hd: [0, 40, 0], aL: [86, 34, 0], eL: 66, aR: [30, 18, 0], eR: 118, lL: [20, 10, 0], kL: 36, lR: [-14, 14, 0], kR: 30 }], [0.64, over], [0.74, down], [0.88, down], [1, guard]], { ground: true }));
  add(clip('finisherB', 1.15, [[0, guard], [0.17, { ...guard, ch: [4, 26, 0], aR: [92, 0, 0], eR: 2 }], [0.35, { hip: [-14, 120, -16], aL: [40, 60, 0], aR: [10, 60, 0], lL: [4, 4, 0], kL: 30, lR: [70, 50, 0], kR: 6 }], [0.52, { hip: [-34, 180, 0], hd: [24, 0, 0], aL: [-24, 50, 0], aR: [-24, 50, 0], lL: [-8, 4, 0], kL: 6, lR: [138, 4, 0], kR: 4, y: 0.2 }], [0.66, { hip: [-4, 300, 0], ch: [-12, 0, 0], aL: [-24, 44, 0], eL: 116, aR: [-24, 44, 0], eR: 116, lL: [36, 8, 0], kL: 50, lR: [-14, 10, 0], kR: 44 }], [0.77, { hip: [16, 360, 0], sp: [14, 0, 0], hd: [-24, 0, 0], aL: [86, -4, 0], eL: 4, aR: [86, -4, 0], eR: 4, lL: [52, 8, 0], kL: 56, lR: [-40, 10, 0], kR: 12 }], [1, guard]], { ground: true }));
  add(clip('phase', 0.36, [[0, { hip: [38, 0, 0], sp: [14, 0, 0], hd: [-44, 0, 0], aL: [-50, 20, 0], eL: 10, aR: [96, 0, 0], eR: 6, lL: [64, 4, 0], kL: 60, lR: [-46, 4, 0], kR: 10, fR: 40 }], [1, { hip: [30, 0, 0], sp: [14, 0, 0], hd: [-40, 0, 0], aL: [-60, 24, 0], eL: 10, aR: [80, 40, 0], eR: 6, lL: [54, 4, 0], kL: 50, lR: [-36, 4, 0], kR: 20, fR: 40 }]]));
  add(clip('cast', 0.5, [[0, { ...guard, aL: [60, 10, 0], eL: 120, aR: [60, 10, 0], eR: 120 }], [0.35, { hip: [-4, 0, 0], ch: [-14, 0, 0], hd: [-6, 0, 0], aL: [40, 96, 0], eL: 8, aR: [40, 96, 0], eR: 8, lL: [30, 14, 0], kL: 44, lR: [-6, 16, 0], kR: 36 }], [1, guard]], { ground: true }));
  add(clip('dodge', 0.44, [[0, { hip: [20, 0, 0], sp: [14, 0, 0], aL: [50, 20, 0], eL: 80, aR: [50, 20, 0], eR: 80, lL: [60, 6, 0], kL: 80, lR: [-20, 6, 0], kR: 30 }], [0.3, { hip: [120, 0, 0], sp: [34, 0, 0], ch: [24, 0, 0], hd: [34, 0, 0], aL: [90, 10, 0], eL: 90, aR: [90, 10, 0], eR: 90, lL: [110, 6, 0], kL: 118, lR: [104, 6, 0], kR: 116, y: -0.35 }], [0.6, { hip: [260, 0, 0], sp: [34, 0, 0], ch: [24, 0, 0], hd: [34, 0, 0], aL: [90, 10, 0], eL: 90, aR: [90, 10, 0], eR: 90, lL: [110, 6, 0], kL: 118, lR: [104, 6, 0], kR: 116, y: -0.4 }], [1, { ...guard, hip: [366, -20, 0], lL: [70, 8, 0], kL: 90, lR: [10, 10, 0], kR: 80, y: -0.18 }]]));
  atk('parry', 0.32, [[0, { ...guard, aL: [90, -10, 0], eL: 110, aR: [90, -10, 0], eR: 110 }], [0.3, { ...guard, ch: [-6, 24, 0], aL: [96, 40, 0], eL: 70, aR: [80, -10, 0], eR: 100 }]]);
  atk('hit', 0.32, [[0, { ...guard, sp: [-14, 0, 0], ch: [-16, 20, 0], hd: [-20, 14, 0], aL: [20, 50, 0], eL: 60, aR: [10, 50, 0], eR: 60 }], [0.4, { ...guard, sp: [16, 0, 0], ch: [14, -14, 0], hd: [18, 0, 0], aL: [30, 30, 0], eL: 80, aR: [30, 30, 0], eR: 80 }]]);
  atk('shootTether', 0.24, [[0, { ...guard, aR: [96, 6, 0], eR: 2, ch: [0, 22, 0] }], [0.5, { ...guard, aR: [92, 6, 0], eR: 6, ch: [0, 20, 0] }]]);
  // ── 적 전용 ──
  if (foe) {
    const aim: Pose = { ...guard, aR: [88, -4, 0], eR: 6, aL: [80, -22, 0], eL: 44, ch: [2, 8, 0], hd: [0, 14, 0] };
    add(clip('aim', 1, [[0, aim]], { loop: true, ground: true })); add(clip('shoot', 0.3, [[0, aim], [0.2, { ...aim, aR: [112, -4, 0], sp: [-6, 0, 0] }], [1, aim]], { ground: true }));
    add(clip('windup', 0.6, [[0, guard], [0.7, { ...guard, hip: [-4, -50, 0], ch: [-4, -30, 0], hd: [0, 60, 0], aR: [30, 70, 0], eR: 110 }], [1, { ...guard, hip: [-6, -54, 0], ch: [-6, -32, 0], hd: [0, 64, 0], aR: [20, 78, 0], eR: 116 }]], { ground: true }));
    add(clip('block', 0.8, [[0, { ...guard, aL: [84, -6, 0], eL: 86, aR: [80, -10, 0], eR: 110, kL: 50, kR: 46 }]], { loop: true, ground: true }));
    const st: Pose = { hip: [10, 0, 6], sp: [20, 0, 8], ch: [10, 0, 0], hd: [26, 0, 10], aL: [14, 14, 0], eL: 26, aR: [18, 14, 0], eR: 20, lL: [18, 14, 0], kL: 34, lR: [-6, 14, 0], kR: 36 };
    add(clip('stun', 1.4, [[0, st], [0.5, { ...mirror(st), hd: [30, 0, -14] }]], { loop: true, ground: true }));
    add(clip('bound', 0.7, [[0, { hip: [4, 0, 4], sp: [10, 0, 0], ch: [6, 10, 0], hd: [14, 0, 0], aL: [16, -6, 0], eL: 60, aR: [16, -6, 0], eR: 60, lL: [2, -3, 0], kL: 10, lR: [2, -3, 0], kR: 10 }], [0.5, { hip: [4, 0, -4], sp: [14, 0, 0], ch: [6, -14, 0], hd: [10, 10, 0], aL: [16, -6, 0], eL: 64, aR: [16, -6, 0], eR: 64, lL: [6, -3, 0], kL: 18, lR: [6, -3, 0], kR: 18 }]], { loop: true, ground: true }));
    add(clip('float', 1.8, [[0, { hip: [-30, 0, 10], aL: [50, 80, 0], eL: 30, aR: [30, 90, 0], eR: 40, lL: [50, 14, 0], kL: 50, lR: [20, 20, 0], kR: 70 }], [0.5, { hip: [-44, 20, -10], aL: [70, 70, 0], eL: 40, aR: [50, 80, 0], eR: 20, lL: [30, 14, 0], kL: 70, lR: [50, 20, 0], kR: 40 }]], { loop: true }));
    add(clip('bossWind', 0.8, [[0, guard], [0.8, { ...guard, hip: [-8, -60, 0], sp: [-8, -20, 0], ch: [-6, -30, 0], hd: [0, 80, 0], aR: [60, 100, 0], eR: 30, aL: [70, 10, 0], eL: 30 }]], { ground: true }));
    add(clip('bossSwing', 0.6, [[0, { ...guard, hip: [-8, -60, 0], ch: [-6, -40, 0], aR: [60, 100, 0], eR: 30 }], [0.28, { hip: [20, 50, 0], sp: [14, 20, 0], ch: [8, 30, 0], hd: [-14, -50, 0], aR: [78, -20, 0], eR: 6, aL: [-20, 40, 0], eL: 50, lL: [50, 10, 0], kL: 60, lR: [-34, 12, 0], kR: 24 }], [1, guard]], { ground: true }));
    add(clip('bossSlamWind', 0.8, [[0, guard], [0.8, { hip: [-10, 0, 0], sp: [-14, 0, 0], ch: [-12, 0, 0], hd: [10, 0, 0], aR: [178, 10, 0], eR: 30, aL: [170, 0, 0], eL: 40, lL: [20, 14, 0], kL: 30, lR: [-10, 14, 0], kR: 26 }]], { ground: true }));
    add(clip('bossSlam', 0.6, [[0, over], [0.25, { ...down, lL: [70, 16, 0], kL: 90, lR: [10, 16, 0], kR: 80 }], [0.7, { ...down, lL: [70, 16, 0], kL: 90, lR: [10, 16, 0], kR: 80 }], [1, guard]], { ground: true }));
    add(cycle('bossCharge', 0.5, [{ hip: [34, 8, 0], sp: [10, -8, 0], hd: [-40, 0, 0], aL: [40, 30, 0], eL: 90, aR: [-30, 30, 0], eR: 60, lL: [56, 4, 0], kL: 50, lR: [-30, 4, 0], kR: 40, fR: 30 }, { hip: [36, 0, 0], sp: [10, 0, 0], hd: [-42, 0, 0], aL: [10, 30, 0], eL: 90, aR: [0, 30, 0], eR: 70, lL: [10, 4, 0], kL: 40, lR: [20, 4, 0], kR: 100 }]));
  }
  add(clip('downed', 0.6, [[0, { hip: [-40, 0, 0], ch: [-8, 0, 0], hd: [20, 0, 0], aL: [40, 70, 0], eL: 30, aR: [50, 70, 0], eR: 30, lL: [60, 8, 0], kL: 50, lR: [40, 8, 0], kR: 70, y: -0.3 }], [0.6, { hip: [-88, 0, 0], hd: [-8, 20, 0], aL: [-10, 74, 0], eL: 20, aR: [-6, 60, 0], eR: 50, lL: [8, 12, 0], kL: 26, lR: [-2, 14, 0], kR: 6, y: -0.83 }], [1, { hip: [-90, 0, 0], hd: [-6, 24, 0], aL: [-12, 74, 0], eL: 20, aR: [-10, 60, 0], eR: 46, lL: [4, 12, 0], kL: 18, lR: [-2, 14, 0], kR: 4, y: -0.85 }]]));
  return out;
}
