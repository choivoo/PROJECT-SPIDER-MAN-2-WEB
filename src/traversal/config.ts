/** 이동 튜닝 값. 단위는 m, s. */
export const MOVE = {
  gravity: 24, walk: 3.2, run: 8.5, sprint: 14, groundAccel: 60, airAccel: 14, jump: 10.5, maxSpeed: 72, terminal: 62,
  wallRun: 14, crawl: 5.2, zipSpeed: 62, zipRange: 95, launchFwd: 33, launchUp: 13, dashSpeed: 24,
  swing: { minHeight: 6, maxRope: 95, idealHeight: 30, clearance: 3.2, reel: 16, assist: 21, assistCap: 52, drag: 0.01, lateralKeep: 0.3, releaseUp: 4, releaseGain: 1.06, jumpUp: 10 },
  glide: { gravity: 13, lift: 0.0265, drag: 0.0052, turn: 1.9, minSpeed: 8 },
} as const;
