"""Blender batch converter for outside models you are licensed to use.
  pip install bpy   (or: blender -b -P convert.py -- args)
  python3 convert.py in.(glb|gltf|fbx|obj|dae) out.glb [--height 1.2] [--max-tris 40000]
Normalises scale and origin, cleans the mesh, reports rig/material/animation state, exports GLB."""
import sys, os, json
import bpy
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv and sys.argv[0].endswith('blender') else sys.argv[1:]
opt = lambda n, d: float(a[a.index(n)+1]) if n in a else d
src, dst = a[0], a[1]; bpy.ops.wm.read_factory_settings(use_empty=True); ext = os.path.splitext(src)[1].lower()
imp = {'.glb': lambda: bpy.ops.import_scene.gltf(filepath=src), '.gltf': lambda: bpy.ops.import_scene.gltf(filepath=src), '.fbx': lambda: bpy.ops.import_scene.fbx(filepath=src), '.obj': lambda: bpy.ops.wm.obj_import(filepath=src)}
if ext == '.dae' and hasattr(bpy.ops.wm, 'collada_import'): imp['.dae'] = lambda: bpy.ops.wm.collada_import(filepath=src)
if ext not in imp: sys.exit(f'{ext} is not supported by Blender {bpy.app.version_string}; convert it to glTF first')
imp[ext](); bpy.context.view_layer.update(); M = [o for o in bpy.data.objects if o.type == 'MESH' and not (o.name.startswith('Icosphere') and not o.data.materials)]
if not M: sys.exit('no mesh in file')
P = [o.matrix_world @ Vector(c) for o in M for c in o.bound_box]; lo = Vector(min(p[i] for p in P) for i in range(3)); hi = Vector(max(p[i] for p in P) for i in range(3))
k = opt('--height', hi.z-lo.z)/max(hi.z-lo.z, 1e-6); fix = Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x+hi.x)/2, -(lo.y+hi.y)/2, -lo.z))
holder = bpy.data.objects.new('Model', None); bpy.context.scene.collection.objects.link(holder); holder.matrix_world = fix
for o in [o for o in bpy.data.objects if o.parent is None and o is not holder]: o.parent = holder
for o in M: o.data.validate(clean_customdata=False)
tris = sum(len(p.vertices)-2 for o in M for p in o.data.polygons); lim = opt('--max-tris', 40000)
if tris > lim:
    for o in M: d = o.modifiers.new('fit', 'DECIMATE'); d.ratio = lim/tris
rigs = [o for o in bpy.data.objects if o.type == 'ARMATURE']; loose = sum(1 for o in M if rigs for v in o.data.vertices if not v.groups)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_apply=True, export_force_sampling=False, export_animation_mode='ACTIONS')
import struct
raw = open(dst, 'rb').read(); g = json.loads(raw[20:20+struct.unpack('<I', raw[12:16])[0]]); out = sum(g['accessors'][p['indices']]['count']//3 for m in g['meshes'] for p in m['primitives'])
print(json.dumps(dict(meshes=len(M), triangles_in=tris, triangles_out=out, clips_out=len(g.get('animations', [])), scale=round(k, 4), materials=len({m.name for o in M for m in o.data.materials if m}), without_uv=[o.name for o in M if not o.data.uv_layers], bones=sum(len(r.data.bones) for r in rigs), unweighted_vertices=loose, animations=[x.name for x in bpy.data.actions]), ensure_ascii=False))
