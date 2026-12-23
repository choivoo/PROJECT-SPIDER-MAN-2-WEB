/** exports/*.glb 를 직접 해석해 구조·예산·수치를 검사하고, 저장소에 외부 자산이 섞이지 않았는지 확인한다. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('../../', import.meta.url).pathname, dir = join(root, 'exports'), errors: string[] = [];
const BUDGET = { verts: 40000, kB: 2500 };
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.glb')) : [];
if (!files.length) errors.push('exports/ 에 GLB 가 없다. npm run assets:export 를 먼저 실행한다.');
for (const f of files) {
  const b = readFileSync(join(dir, f)), bad = (m: string) => errors.push(`${f}: ${m}`);
  if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length) { bad('GLB 헤더가 잘못됐다'); continue; }
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(20 + jl + 8); let verts = 0;
  for (const m of j.meshes ?? []) for (const p of m.primitives) {
    const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), st = v.byteStride ?? 12; verts += a.count;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) if (!Number.isFinite(bin.readFloatLE(off + i * st + k * 4))) { bad('좌표에 NaN 이 있다'); i = a.count; break; }
    if (p.attributes.NORMAL === undefined) bad('법선이 없다');
  }
  for (const s of j.skins ?? []) if (s.joints.length !== 19) bad(`관절 수 ${s.joints.length}, 19 여야 한다`);
  if (verts > BUDGET.verts) bad(`정점 ${verts}개로 예산 초과`); if (b.length / 1024 > BUDGET.kB) bad(`${(b.length / 1024).toFixed(0)} kB 로 예산 초과`);
  if ((j.images ?? []).length) bad('외부 이미지가 포함됐다');
  console.log(`확인 ${f}  정점 ${verts}  관절 ${j.skins?.[0]?.joints.length ?? 0}  클립 ${j.animations?.length ?? 0}`);
}
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return ['node_modules', '.git', 'dist', 'dist-single', 'exports', 'test-output'].includes(n) ? [] : statSync(p).isDirectory() ? walk(p) : [p]; });
for (const p of walk(root)) if (/\.(glb|gltf|fbx|obj|png|jpe?g|webp|ktx2|mp3|ogg|wav|ttf|woff2?)$/i.test(p)) errors.push(`출처를 확인해야 하는 바이너리 자산: ${p.slice(root.length)}`);
if (errors.length) { console.error('\n문제:\n' + errors.join('\n')); process.exit(1); }
console.log(`\nGLB ${files.length}개 통과, 저장소에 외부 바이너리 자산 없음`);
