import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { Solid } from '../city/types';

const G_STATIC = 0x0001, G_ACTOR = 0x0002, G_PROP = 0x0004;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;

export interface RayHit { point: Vector3; normal: Vector3; dist: number; solid: Solid | null }
export interface MoveResult { moved: Vector3; grounded: boolean; normals: Vector3[] }
export interface Prop { body: RAPIER.RigidBody; size: number; thrown: number; dead: boolean }

/** Rapier 래퍼: 정적 도시 충돌체, 캡슐 캐릭터 이동, 레이캐스트, 던질 수 있는 동적 소품. */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly props: Prop[] = [];
  private kcc: RAPIER.KinematicCharacterController;
  private solids = new Map<number, Solid>();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.kcc = this.world.createCharacterController(0.02);
    this.kcc.setSlideEnabled(true);
    this.kcc.enableAutostep(0.45, 0.2, false);
    this.kcc.setMaxSlopeClimbAngle(50 * Math.PI / 180);
  }
  static async create() { await RAPIER.init(); return new PhysicsWorld(); }

  addSolid(s: Solid) {
    const d = s.shape === 'cyl'
      ? RAPIER.ColliderDesc.cylinder(s.h / 2, s.w / 2)
      : RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2);
    d.setTranslation(s.x, s.y, s.z).setCollisionGroups(groups(G_STATIC, 0xffff));
    if (s.rot) d.setRotation({ x: 0, y: Math.sin(s.rot / 2), z: 0, w: Math.cos(s.rot / 2) });
    this.solids.set(this.world.createCollider(d).handle, s);
  }

  createActor(radius: number, half: number, pos: Vector3): RAPIER.Collider {
    const c = this.world.createCollider(RAPIER.ColliderDesc.capsule(half, radius).setCollisionGroups(groups(G_ACTOR, G_STATIC)));
    c.setTranslation(pos);
    return c;
  }
  removeActor(c: RAPIER.Collider) { this.world.removeCollider(c, false); }

  move(c: RAPIER.Collider, delta: Vector3, snap: boolean): MoveResult {
    if (snap) this.kcc.enableSnapToGround(0.35); else this.kcc.disableSnapToGround();
    this.kcc.computeColliderMovement(c, delta, undefined, groups(G_ACTOR, G_STATIC));
    const m = this.kcc.computedMovement();
    const p = c.translation();
    c.setTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    const normals: Vector3[] = [];
    for (let i = 0; i < this.kcc.numComputedCollisions(); i++) {
      const n = this.kcc.computedCollision(i)?.normal1;
      if (n) normals.push(new Vector3(n.x, n.y, n.z));
    }
    return { moved: new Vector3(m.x, m.y, m.z), grounded: this.kcc.computedGrounded(), normals };
  }

  raycast(o: Vector3, dir: Vector3, max: number): RayHit | null {
    this.ray.origin = o; this.ray.dir = dir;
    const h = this.world.castRayAndGetNormal(this.ray, max, true, undefined, groups(0xffff, G_STATIC));
    if (!h) return null;
    return {
      point: new Vector3(o.x + dir.x * h.timeOfImpact, o.y + dir.y * h.timeOfImpact, o.z + dir.z * h.timeOfImpact),
      normal: new Vector3(h.normal.x, h.normal.y, h.normal.z), dist: h.timeOfImpact,
      solid: this.solids.get(h.collider.handle) ?? null,
    };
  }
  groundY(p: Vector3, max = 200): number | null {
    const h = this.raycast(p, new Vector3(0, -1, 0), max);
    return h ? h.point.y : null;
  }

  spawnProp(at: Vector3, size = 0.9): Prop {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2).setDensity(0.5)
      .setCollisionGroups(groups(G_PROP, G_STATIC | G_PROP)), body);
    const p = { body, size, thrown: 0, dead: false };
    this.props.push(p);
    return p;
  }
  clearProps() { for (const p of this.props) this.world.removeRigidBody(p.body); this.props.length = 0; }

  step(dt: number) { this.world.timestep = dt; this.world.step(); }
  dispose() { this.world.free(); }
}
