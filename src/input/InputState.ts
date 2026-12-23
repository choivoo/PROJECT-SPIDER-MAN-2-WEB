export const ACTIONS = ['jump', 'swing', 'zip', 'glide', 'cling', 'attack', 'heavy', 'tether', 'pull', 'dodge', 'parry', 'finisher', 'heal',
  'ab1', 'ab2', 'ab3', 'ab4', 'gadget', 'gadgetNext', 'switchHero', 'pause', 'map', 'photo', 'debug'] as const;
export type Action = (typeof ACTIONS)[number];

/** 한 고정 스텝에 소비되는 입력 스냅샷. 장치(키보드/패드/터치/테스트)와 무관하다. */
export class InputState {
  moveX = 0; moveY = 0;
  held = {} as Record<Action, boolean>;
  pressed = {} as Record<Action, boolean>;
  constructor() { for (const a of ACTIONS) { this.held[a] = false; this.pressed[a] = false; } }
  press(a: Action) { this.pressed[a] = true; this.held[a] = true; }
  release(a: Action) { this.held[a] = false; }
  /** 고정 스텝이 끝나면 엣지 입력만 지운다. */
  endStep() { for (const a of ACTIONS) this.pressed[a] = false; }
  clear() { this.moveX = this.moveY = 0; for (const a of ACTIONS) this.held[a] = this.pressed[a] = false; }
}
