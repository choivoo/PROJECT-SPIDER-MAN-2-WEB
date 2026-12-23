import type { World } from '../engine/World';
import type { HeroId } from '../characters/heroes';
import type { InputState } from '../input/InputState';
import type { Enemy } from '../enemies/Enemy';
import { V, clamp } from '../core/math';

export interface Ability { id: string; name: string; desc: string; cd: number; icon: string; cast: (w: World) => boolean }

const DOHA: Ability[] = [
  { id: 'heavyfist', name: '중량 타격', icon: 'fist', cd: 7, desc: '주먹 무게를 순간적으로 백 배로. 앞쪽 적을 날려 버린다.', cast: (w) => {
    const t = w.combat.nearest(12, w.hero.heading), h = w.hero; const dir = h.heading.clone(); let sp = 14;
    if (t) { dir.copy(t.pos).sub(h.pos).setY(0); sp = clamp((dir.length() - 1.3) / 0.24, 4, 36); dir.normalize(); }
    if (!h.startAction({ name: 'hammer', dur: 0.62, vel: dir.clone().multiplyScalar(sp), gravity: 0.3, cancelAt: 0.4 })) return false;
    h.yaw = Math.atan2(dir.x, dir.z);
    w.combat.after(0.3, () => { const at = h.pos.clone().addScaledVector(dir, 1.6); w.combat.blast(at, 3.4 * w.mods.radius, { dmg: 46 * w.mods.ability, knock: 20, launch: 6, stun: 1.6 }); w.bus.emit('fx', { kind: 'gravity', at, scale: 1.1 }); w.bus.emit('shake', { amount: 0.5 }); w.bus.emit('hitstop', { time: 0.09 }); });
    return true;
  } },
  { id: 'meteor', name: '유성 낙하', icon: 'meteor', cd: 11, desc: '치솟았다가 땅을 내리찍어 넓은 범위를 띄운다.', cast: (w) => {
    const h = w.hero;
    if (!h.startAction({ name: 'uppercut', dur: 0.34, vel: V(h.heading.x * 5, 15, h.heading.z * 5), gravity: 1, cancelAt: 9 })) return false;
    w.combat.iframe = 1.1;
    w.combat.after(0.33, () => { h.endAction(); h.startAction({ name: 'slam', dur: 1.6, vel: V(h.heading.x * 4, -42, h.heading.z * 4), gravity: 1, cancelAt: 9 });
      const land = () => { if (h.grounded || !h.fsm.is('action')) { w.combat.blast(h.pos, 8.5 * w.mods.radius, { dmg: 52 * w.mods.ability, knock: 7, launch: 11, stun: 1.6 }); w.bus.emit('fx', { kind: 'gravity', at: h.feet(), scale: 2.4 }); w.bus.emit('fx', { kind: 'land', at: h.feet(), scale: 2.2 }); w.bus.emit('shake', { amount: 0.9 }); w.bus.emit('sound', { id: 'slam' }); if (h.action) h.action.dur = h.action.t + 0.25; } else w.combat.after(0.02, land); };
      w.combat.after(0.05, land); });
    return true;
  } },
  { id: 'singularity', name: '특이점', icon: 'well', cd: 14, desc: '적을 한 점으로 끌어모은 뒤 터뜨린다.', cast: (w) => {
    const t = w.combat.nearest(18, w.hero.heading), at = (t ? t.pos : w.hero.pos.clone().addScaledVector(w.hero.heading, 6)).clone().add(V(0, 1.2, 0)), R = 10 * w.mods.radius;
    w.combat.animOverride = 'cast'; w.combat.after(0.4, () => { w.combat.animOverride = ''; });
    for (let i = 0; i < 8; i++) w.combat.after(i * 0.1, () => {
      w.bus.emit('fx', { kind: 'gravity', at, scale: 0.7 });
      for (const e of w.enemies) if (e.alive && !e.isBoss && e.pos.distanceTo(at) < R) { const d = at.clone().sub(e.pos); e.stunT = 0.6; if (e.state !== 'air') e.set('air'); e.grounded = false; e.vel.copy(d.multiplyScalar(5)); }
    });
    w.combat.after(0.85, () => { w.combat.blast(at, 5.5 * w.mods.radius, { dmg: 58 * w.mods.ability, knock: 12, launch: 7, stun: 1.6 }); w.bus.emit('fx', { kind: 'explode', at, scale: 1.4, color: 0xffa040 }); w.bus.emit('shake', { amount: 0.6 }); w.bus.emit('sound', { id: 'slam' }); });
    return true;
  } },
  { id: 'overload', name: '과중력', icon: 'surge', cd: 40, desc: '부서진 돌과 쇳조각이 몸을 감싼다. 피해 +70%, 받는 피해 -40%.', cast: (w) => {
    w.combat.surge = w.mods.surgeTime; w.bus.emit('fx', { kind: 'gravity', at: w.hero.pos.clone(), scale: 2 }); w.combat.blast(w.hero.pos, 5, { dmg: 10, knock: 10, launch: 3, stun: 1 }); w.bus.emit('shake', { amount: 0.4 }); return true;
  } },
];
const RAON: Ability[] = [
  { id: 'resonance', name: '공명권', icon: 'fist', cd: 6, desc: '모아 둔 소리를 주먹 끝에서 터뜨린다. 맞은 적은 오래 휘청인다.', cast: (w) => {
    const h = w.hero, t = w.combat.nearest(12, h.heading), dir = h.heading.clone(); let sp = 14;
    if (t) { dir.copy(t.pos).sub(h.pos).setY(0); sp = clamp((dir.length() - 1.2) / 0.18, 4, 40); dir.normalize(); }
    if (!h.startAction({ name: 'burstPalm', dur: 0.5, vel: dir.clone().multiplyScalar(sp), gravity: 0.3, cancelAt: 0.3 })) return false;
    h.yaw = Math.atan2(dir.x, dir.z);
    w.combat.after(0.22, () => { const at = h.pos.clone().addScaledVector(dir, 1.5); w.combat.blast(at, 3.1 * w.mods.radius, { dmg: 34 * w.mods.ability, knock: 9, launch: 3, stun: 2.6 }); w.bus.emit('fx', { kind: 'sonic', at, scale: 1.1 }); w.bus.emit('shake', { amount: 0.35 }); });
    return true;
  } },
  { id: 'phase', name: '위상 질주', icon: 'dash', cd: 6, desc: '음파를 타고 일직선으로 뚫고 지나가며 벤다.', cast: (w) => {
    const h = w.hero, dir = (h.wish.lengthSq() > 0.1 ? h.wish : h.heading).clone().normalize();
    if (!h.startAction({ name: 'phase', dur: 0.36, vel: dir.clone().multiplyScalar(52), gravity: 0, cancelAt: 0.25 })) return false;
    h.yaw = Math.atan2(dir.x, dir.z); w.combat.iframe = 0.45;
    const hit = new Set<Enemy>(), from = h.pos.clone();
    for (let i = 0; i < 9; i++) w.combat.after(i * 0.035, () => { for (const e of w.enemies) if (e.alive && !hit.has(e) && e.pos.distanceTo(h.pos) < 2.6 * w.mods.radius) { hit.add(e); e.takeHit({ dmg: 28 * w.mods.ability, from, knock: 6, launch: 5, stun: 1.2, kind: 'ability' }); w.combat.registerHit(4); w.bus.emit('fx', { kind: 'sonic', at: e.pos.clone(), scale: 0.6 }); } });
    w.combat.after(0.34, () => w.bus.emit('beam', { from, to: h.pos.clone(), color: 0xc8ff5a, life: 0.45, wave: 0.5 }));
    return true;
  } },
  { id: 'wavefront', name: '음파 파동', icon: 'wave', cd: 11, desc: '사방으로 퍼지는 저음. 주변 적을 밀어내고 기절시킨다.', cast: (w) => {
    if (!w.hero.startAction({ name: 'cast', dur: 0.5, vel: V(), gravity: 0.1, cancelAt: 0.3 })) return false;
    for (let i = 0; i < 3; i++) w.combat.after(0.15 + i * 0.13, () => { w.combat.blast(w.hero.pos, (5 + i * 2.2) * w.mods.radius, { dmg: 13 * w.mods.ability, knock: 7, launch: i === 2 ? 5 : 0, stun: 1.8 }); w.bus.emit('fx', { kind: 'sonic', at: w.hero.pos.clone(), scale: 1.4 + i * 0.6 }); w.bus.emit('shake', { amount: 0.25 }); });
    return true;
  } },
  { id: 'chain', name: '메아리 연쇄', icon: 'chain', cd: 9, desc: '소리가 적에서 적으로 튕기며 번진다.', cast: (w) => {
    let cur = w.combat.nearest(18, w.hero.heading); if (!cur) return false;
    const hit = new Set<Enemy>(); let from = w.hero.pos.clone();
    w.combat.animOverride = 'cast'; w.combat.after(0.35, () => { w.combat.animOverride = ''; });
    for (let i = 0; i < w.mods.chain + 1 && cur; i++) {
      const e: Enemy = cur; hit.add(e); const a = from.clone();
      w.combat.after(i * 0.11, () => { if (!e.alive) return; w.bus.emit('beam', { from: a, to: e.pos.clone(), color: 0xc8ff5a, life: 0.4, wave: 0.35 }); e.takeHit({ dmg: 27 * w.mods.ability, from: a, knock: 2, launch: 0, stun: 2, kind: 'ability' }); w.combat.registerHit(4); w.bus.emit('fx', { kind: 'sonic', at: e.pos.clone(), scale: 0.6 }); w.bus.emit('sound', { id: 'sonic', at: e.pos }); });
      from = e.pos.clone();
      cur = w.enemies.filter((o) => o.alive && !hit.has(o) && o.pos.distanceTo(e.pos) < 11).sort((p, q) => p.pos.distanceTo(e.pos) - q.pos.distanceTo(e.pos))[0] ?? null;
    }
    return true;
  } },
];
export const ABILITIES: Record<HeroId, Ability[]> = { doha: DOHA, raon: RAON };
export const CLOAK_CD = 22;

export class AbilitySystem {
  cd: Record<string, number> = {};
  cloakCd = 0;
  constructor(private w: World) {}
  step(dt: number) { for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); this.cloakCd = Math.max(0, this.cloakCd - dt); }
  input(input: InputState) {
    const w = this.w; if (w.hero.fsm.is('down')) return;
    (['ab1', 'ab2', 'ab3', 'ab4'] as const).forEach((k, i) => { if (input.pressed[k]) this.cast(i); });
    // 라온은 도구 버튼이 굴절 은신이 된다
    if (w.profile.hero === 'raon' && input.pressed.gadget) {
      input.pressed.gadget = false;
      if (this.cloakCd > 0) { w.bus.emit('toast', { text: `굴절 은신 재사용까지 ${Math.ceil(this.cloakCd)}초`, tone: 'bad' }); return; }
      this.cloakCd = CLOAK_CD * w.mods.cooldown; w.combat.cloak = w.mods.cloakTime; w.bus.emit('sound', { id: 'cloak' }); w.bus.emit('fx', { kind: 'sonic', at: w.hero.pos.clone(), scale: 0.8 });
    }
  }
  cast(i: number): boolean {
    const w = this.w, a = ABILITIES[w.profile.hero][i];
    if ((this.cd[a.id] ?? 0) > 0) return false;
    if (!a.cast(w)) return false;
    this.cd[a.id] = a.cd * w.mods.cooldown;
    w.bus.emit('sound', { id: w.profile.hero === 'doha' ? 'gravity' : 'sonic' });
    return true;
  }
}
