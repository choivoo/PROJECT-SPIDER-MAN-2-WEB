"""블렌더 게임(giant_wave_game.py)에서 웹판에 필요한 것을 뽑아냅니다.

  blender -b --python web/tools/export_from_blender.py      (또는 bpy 모듈이 있는 python)

  public/models.glb        서퍼, 보드, 링, 장애물, 섬
  src/shapes.json          파도 단면 데이터
  tests/fixtures.json      블렌더판과 웹판이 같은지 확인하는 기준값
"""
import json
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
sys.path.insert(0, os.path.dirname(WEB))
sys.dont_write_bytecode = True
import giant_wave_game as gw  # noqa: E402

# ---- 모델 ----
view = gw.View(gw.WaveField())
scene = bpy.data.scenes.new("Export")
rename = {"Board": "board", "SurferBody": "surfer", "Ring": "ring", "Buoy": "buoy", "Log": "log", "Shark": "shark",
          "Cliff1": "island1", "Cliff2": "island2", "Cliff3": "island3", "Cliff4": "island4"}
for mesh in list(bpy.data.meshes):
    name = rename.get(mesh.name.removeprefix(gw.PREFIX))
    if name:
        scene.collection.objects.link(bpy.data.objects.new(name, mesh))
    for m in mesh.materials:                                   # 웹에서는 안개/노드를 직접 처리하므로 색만 남김
        if m and name:
            p = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            out = next(n for n in m.node_tree.nodes if n.type == "OUTPUT_MATERIAL")
            m.node_tree.links.new(p.outputs[0], out.inputs[0])
            m.name = m.name.removeprefix(gw.PREFIX)
if bpy.context.window:
    bpy.context.window.scene = scene
with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
    bpy.ops.export_scene.gltf(filepath=os.path.join(WEB, "public", "models.glb"), export_format="GLB",
                              use_active_scene=True, export_yup=False, export_animations=False,
                              export_texcoords=False, export_attributes=False)

# ---- 파도 데이터 ----
json.dump({"keys": [[n, q] for n, q in gw.KEY_Q], "shapes": gw.SHAPES, "foam": gw.FOAM, "glow": gw.GLOW,
           "rough": gw.ROUGH, "shade": gw.SHADE}, open(os.path.join(WEB, "src", "shapes.json"), "w"), separators=(",", ":"))

# ---- 기준값 ----
fx = {"surface": [], "smax": [], "run": []}
f = view.field
g = gw.Game(f)
g.start()
for H in (15, 40, 90):
    for q in (-3, -.9, -.2, .4, 1.1, 2.3, 4, 9):
        for s in (.1, .45, .8):
            g.height, g.t, g.curl = H, 7.3, 1234.5
            x = g.curl + q * H
            p = view.surface(g, np.array([x]), np.array([s]))[0]
            fx["surface"].append([H, g.t, g.curl, float(x), s, *map(float, p)])
for q in np.linspace(-3, 12, 31):
    fx["smax"].append([float(q), f.smax(float(q))])

g = gw.Game(f)
g.start()
g._spawn = lambda: setattr(g, "next_x", 1e9)                   # 무작위 요소 없이 순수 물리만 비교
g.rush_in = 1e9
script = [(0, 1, "down"), (1, 2, "up"), (2, 3, "down"), (3, 4, "right"), (4, 5.5, "up"), (5.5, 6.5, "down"), (6.5, 9, "left"),
          (9, 12, "right"), (12, 14, "up"), (14, 15, "down"), (15, 40, "")]
fx["script"], fx["jumps"] = script, [2.0, 10.0]
for i in range(60 * 26):
    t = i / 60
    keys = {k for a, b, k in script if a <= t < b and k}
    g.step(1 / 60, keys, any(abs(t - j) < 1e-6 for j in fx["jumps"]))
    if i % 60 == 59:
        fx["run"].append([g.mode, g.x, g.curl, g.s, g.th, g.v, g.h, g.energy, g.score, g.height])
json.dump(fx, open(os.path.join(WEB, "tests", "fixtures.json"), "w"), separators=(",", ":"))
print("EXPORTED", len(fx["surface"]), len(fx["run"]), g.mode, g.t)
