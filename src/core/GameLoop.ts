/** 고정 60Hz 시뮬레이션 + 가변 렌더. 프레임이 밀리면 최대 MAX_STEPS 까지만 따라잡아 폭주를 막는다. */
export const FIXED_DT = 1 / 60;
const MAX_STEPS = 5;

export class GameLoop {
  timeScale = 1;
  fpsCap = 0;
  fps = 60;
  private acc = 0;
  private last = 0;
  private lastRender = 0;
  private raf = 0;
  constructor(private fixed: (dt: number) => void, private render: (dt: number, alpha: number) => void, private onError: (e: unknown) => void) {}

  /** 테스트 가능한 순수 진행 함수. 실행한 고정 스텝 수를 돌려준다. */
  advance(realDt: number): number {
    this.acc += Math.min(realDt, 0.25) * this.timeScale;
    let n = 0;
    while (this.acc >= FIXED_DT && n < MAX_STEPS) { this.fixed(FIXED_DT); this.acc -= FIXED_DT; n++; }
    if (n === MAX_STEPS) this.acc = Math.min(this.acc, FIXED_DT);
    return n;
  }
  get alpha() { return Math.min(1, this.acc / FIXED_DT); }

  start() {
    this.last = this.lastRender = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      if (this.fpsCap && now - this.lastRender < 1000 / this.fpsCap - 1.5) return;
      const dt = (now - this.last) / 1000;
      this.last = now; this.lastRender = now;
      if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05;
      try { this.advance(dt); this.render(Math.min(dt, 0.1), this.alpha); }
      catch (e) { this.stop(); this.onError(e); }
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.raf); }
}
