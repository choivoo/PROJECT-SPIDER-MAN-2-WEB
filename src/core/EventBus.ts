import type { Vector3 } from 'three';
import type { HeroId } from '../characters/heroes';

export type FxKind = 'hit' | 'heavy' | 'dust' | 'splash' | 'gravity' | 'sonic' | 'spark' | 'ring' | 'land' | 'bind' | 'parry' | 'perfect' | 'shield' | 'heal' | 'explode';

export interface GameEvents {
  fx: { kind: FxKind; at: Vector3; scale?: number; color?: number };
  beam: { from: Vector3; to: Vector3; color: number; life: number; wave?: number };
  sound: { id: string; at?: Vector3; gain?: number };
  shake: { amount: number };
  hitstop: { time: number };
  toast: { text: string; tone?: 'info' | 'good' | 'bad' };
  damage: { at: Vector3; amount: number; crit?: boolean };
  heroHit: { amount: number };
  heroDown: Record<string, never>;
  heroSwitch: { to: HeroId };
  enemyDown: { type: string; at: Vector3 };
  dialog: { who: string; text: string; time: number } | null;
  cinematic: { active: boolean };
  missionStart: { id: string };
  missionStep: { id: string; step: number };
  missionDone: { id: string; xp: number };
  missionFail: { id: string; reason: string };
  levelUp: { level: number };
  save: { reason: string };
  state: { from: string; to: string };
}

type Handler<T> = (p: T) => void;

export class EventBus {
  private map = new Map<keyof GameEvents, Set<Handler<any>>>();
  on<K extends keyof GameEvents>(k: K, h: Handler<GameEvents[K]>): () => void {
    let s = this.map.get(k);
    if (!s) this.map.set(k, (s = new Set()));
    s.add(h);
    return () => s!.delete(h);
  }
  emit<K extends keyof GameEvents>(k: K, p: GameEvents[K]) {
    this.map.get(k)?.forEach((h) => h(p));
  }
}
