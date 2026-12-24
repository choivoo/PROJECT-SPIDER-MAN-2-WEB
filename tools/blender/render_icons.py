"""가방/손칸 아이콘: 구운 재질을 입힌 1m 큐브·잎·도구를 Cycles 로 렌더 → assets/icons/*.webp"""
import sys, os, json, base64; sys.path.insert(0, os.path.dirname(__file__))
from common import *
TEX = os.path.join(OUT, '512'); FOL = os.path.join(OUT, 'fol'); ICO = os.path.join(ROOT, 'assets', 'icons'); os.makedirs(ICO, exist_ok=True)
SZ = dict(gravel=2, rings=1, brick=1, giwa=1, lantern=1, bark_oak=1.2, bark_birch=1.2, bark_pine=1.2)
def base():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 192; s.render.threads_mode = 'FIXED'; s.render.threads = 4
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.62, .74, .95, 1); b.inputs[1].default_value = .75
    for rot, e, c in (((.75, .15, .55), 4.2, (1, .93, .82)), ((1.1, 0, -2.2), .8, (.7, .8, 1))): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.color = c; l.angle = .15; o = bpy.data.objects.new('l', l); o.rotation_euler = rot; s.collection.objects.link(o)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1.80; o = bpy.data.objects.new('c', c); o.location = (3, -3, 2.45); d = Vector((0, 0, 0)) - o.location; o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35; return s
from mathutils import Vector
def img(n, p, nc=False):
    t = n.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p, check_existing=True); t.interpolation = 'Cubic'
    if nc: t.image.colorspace_settings.name = 'Non-Color'
    return t
def mat(l, desat=False, emis=0):
    m = bpy.data.materials.new(l); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; a = img(n, f'{TEX}/{l}_a.webp'); k = img(n, f'{TEX}/{l}_n.jpg', True); c = a.outputs[0]
    if desat: h = n.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = .3; h.inputs['Value'].default_value = 1.2; n.links.new(c, h.inputs['Color']); c = h.outputs[0]
    n.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .8; sp = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(k.outputs[0], sp.inputs[0]); bp = n.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = .06; bp.inputs['Strength'].default_value = .7; n.links.new(sp.outputs[2], bp.inputs['Height']); n.links.new(bp.outputs[0], b.inputs['Normal'])
    if emis: n.links.new(c, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emis
    return m
def cube(top, side, desat=False, emis=0, glass=False):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; me = o.data; uv = me.uv_layers[0].data; 
    if glass: m = bpy.data.materials.new('g'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = .92; b.inputs['Roughness'].default_value = .02; b.inputs['Base Color'].default_value = (.8, .95, .92, 1); me.materials.append(m)
    else: me.materials.append(mat(side, desat, emis)); me.materials.append(mat(top, desat and top == side, emis))
    for p in me.polygons:
        n = p.normal; tp = abs(n.z) > .5; p.material_index = 0 if glass else int(tp); s = SZ.get(top if tp else side, 2)
        for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co; q = (v.x, v.y) if tp else (v.x if abs(n.y) > .5 else v.y, v.z); uv[li].uv = ((q[0] + .5) / s, (q[1] + .5) / s)
    b = o.modifiers.new('b', 'BEVEL'); b.width = .045; b.segments = 4; return o
def out(name): s = bpy.context.scene; p = f'{TMP}/ic_{name}.png'; s.render.filepath = p; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True); Image.open(p).resize((128, 128), Image.LANCZOS).save(f'{ICO}/{name}.webp', quality=88, method=6); os.remove(p); print('[icon]', name, flush=True)
C = {1: ('grass', 'soil'), 2: ('soil', 'soil'), 3: ('granite', 'granite'), 4: ('mossrock', 'mossrock'), 5: ('basalt', 'basalt'), 6: ('sand', 'sand'), 7: ('gravel', 'gravel'), 8: ('snow', 'snow'), 9: ('clay', 'clay'), 10: ('forest', 'soil'), 12: ('iron', 'iron'), 13: ('crystal', 'crystal'), 14: ('planks', 'planks'), 15: ('hewn', 'hewn'), 16: ('brick', 'brick'), 17: ('giwa', 'giwa'), 19: ('lantern', 'lantern'), 20: ('rings', 'bark_oak'), 21: ('rings', 'bark_birch'), 22: ('rings', 'bark_pine'), 23: ('rings', 'bark_oak')}
F = {32: 'oak', 33: 'birch', 34: 'pine', 35: 'maple', 36: 'fern', 37: 'reed', 38: 'daisy', 39: 'cosmos'}
def model(k, name):
    M = json.load(open(os.path.join(ROOT, 'assets/mesh/models.json')))[k]; g = lambda q, t: np.frombuffer(base64.b64decode(M[q]), t); V = g('p', '<i2').reshape(-1, 3) * M['s']; F_ = g('i', '<u2').reshape(-1, 3); L = g('m', 'u1').reshape(-1, 2)[:, 0]; A = g('c', 'u1').reshape(-1, 4) / 255.; lay = {16: (.36, .20, .095), 22: (.42, .31, .17), 5: (.075, .075, .08), 3: (.33, .31, .28)}; col = np.array([lay.get(int(l), (.5, .5, .5)) for l in L]) * A[:, 3:]
    V = np.stack([V[:, 0], -V[:, 2], V[:, 1]], -1); V = V - (V.max(0) + V.min(0)) / 2; V = V / np.abs(V).max() * (.80 if k != 'bucket' else .72); a = -.62 if k != 'bucket' else 0; R = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); c, s = math.cos(.785), math.sin(.785); V = (V @ R.T) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]); o = mesh(k, V, F_, col, V, mat_attr('m', .25, 14, .01)); out(name)
if __name__ == '__main__':
    for i, (t, s) in C.items(): base(); cube(t, s, i == 23, 1.6 if i == 19 else 0); out(str(i))
    base(); cube(None, None, glass=True); out('18')
    for i, f in F.items():
        base(); m = bpy.data.materials.new(f); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; t = img(n, f'{FOL}/{f}.webp'); n.links.new(t.outputs[0], b.inputs['Base Color']); n.links.new(t.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .6; cam = bpy.context.scene.camera
        for k in range(3 if i < 36 else 1): bpy.ops.mesh.primitive_plane_add(size=1.55); o = bpy.context.object; o.rotation_euler = cam.rotation_euler; o.rotation_euler.rotate_axis('Z', k * 2.1); o.rotation_euler.rotate_axis('X', .25 * (k - 1) if i < 36 else 0); o.location = Vector((.15, -.15, .12)) * (k - 1); o.data.materials.append(m)
        out(str(i))
    for i, k in ((200, 'axe'), (201, 'pick'), (202, 'spade'), (203, 'bucket')): base(); model(k, str(i))
    base(); M4 = bpy.ops.mesh.primitive_cylinder_add(radius=.50, depth=.02, vertices=48, location=(0, 0, .17)); o = bpy.context.object; m = bpy.data.materials.new('w'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.02, .22, .32, 1); b.inputs['Roughness'].default_value = .03; o.data.materials.append(m); model('bucket', '204')
