import type { EventBus } from '../core/EventBus';

export type TraversalState = 'ground' | 'air' | 'swing' | 'wallrun' | 'crawl' | 'glide' | 'zip' | 'perch' | 'action' | 'dodge' | 'down';

/** 허용된 전이만 통과시키는 이동 상태 머신 */
const NEXT: Record<TraversalState, TraversalState[]> = {
  ground: ['air', 'swing', 'wallrun', 'crawl', 'zip', 'action', 'dodge', 'down', 'glide'],
  air: ['ground', 'swing', 'wallrun', 'crawl', 'glide', 'zip', 'action', 'dodge', 'down', 'perch'],
  swing: ['air', 'ground', 'wallrun', 'crawl', 'zip', 'glide', 'action', 'dodge', 'down'],
  wallrun: ['air', 'ground', 'crawl', 'swing', 'zip', 'down', 'glide'],
  crawl: ['air', 'ground', 'wallrun', 'zip', 'swing', 'down'],
  glide: ['air', 'ground', 'swing', 'wallrun', 'crawl', 'zip', 'action', 'down', 'dodge'],
  zip: ['air', 'perch', 'crawl', 'ground', 'down'],
  perch: ['air', 'ground', 'zip', 'swing', 'action', 'dodge', 'down', 'glide'],
  action: ['ground', 'air', 'dodge', 'swing', 'zip', 'down', 'action'],
  dodge: ['ground', 'air', 'action', 'swing', 'zip', 'down', 'wallrun'],
  down: ['ground', 'air'],
};

export class TraversalStateMachine {
  state: TraversalState = 'air';
  previous: TraversalState = 'air';
  time = 0;
  constructor(private bus?: EventBus) {}
  can(to: TraversalState) { return NEXT[this.state].includes(to); }
  set(to: TraversalState): boolean {
    if (to === this.state) return true;
    if (!this.can(to)) return false;
    this.previous = this.state; this.state = to; this.time = 0;
    this.bus?.emit('state', { from: this.previous, to });
    return true;
  }
  is(...s: TraversalState[]) { return s.includes(this.state); }
}
