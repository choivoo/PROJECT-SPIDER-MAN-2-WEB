/** 코드로 만든 캐릭터(리깅·애니메이션 포함), 차량, 소품을 GLB 로 내보낸다. 사용: npm run assets:export */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Group, Mesh, MeshStandardMaterial, SkinnedMesh, type AnimationClip, type Object3D } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildBody, buildSkeleton, paint, type BodyStyle } from '../../src/characters/HumanoidBuilder';
import { buildClips } from '../../src/animation/clips';
import { carGeometry, detailGeometry } from '../../src/rendering/geo';
import { HEROES } from '../../src/characters/heroes';

// GLTFExporter 가 쓰는 브라우저 FileReader 의 최소 구현
(globalThis as any).FileReader ??= class { result: unknown = null; onloadend: (() => void) | null = null; readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } readAsDataURL(b: Blob) { void b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); } };
const out = new URL('../../exports/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const save = async (name: string, o: Object3D, animations: AnimationClip[] = []) => { const b = (await new GLTFExporter().parseAsync(o, { binary: true, animations, onlyVisible: false })) as ArrayBuffer; writeFileSync(`${out}${name}.glb`, Buffer.from(b)); console.log(`${name}.glb  ${(b.byteLength / 1024).toFixed(0)} kB  클립 ${animations.length}`); };

for (const id of ['doha', 'raon', 'brawler', 'boss', 'civilian'] as BodyStyle[]) {
  const geo = buildBody(id); if (id === 'doha' || id === 'raon') paint(geo, HEROES[id].suits[0].colors as number[]);
  const { root, skeleton } = buildSkeleton(), mesh = new SkinnedMesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); mesh.name = id; mesh.add(root); mesh.bind(skeleton);
  const g = new Group(); g.add(mesh); await save(id, g, [...buildClips(id === 'doha' || id === 'raon' ? id : 'foe').values()]);
}
const mat = new MeshStandardMaterial({ vertexColors: true });
for (const k of ['car', 'van', 'bus'] as const) await save(k, new Mesh(carGeometry(k), mat));
for (const [k, f] of Object.entries(detailGeometry)) await save(`prop-${k}`, new Mesh(f(), mat));
