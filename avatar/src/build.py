"""Builds the VRM.  usage: python build.py <base.vrm> <sheet.png|webp> <workdir> <out.vrm> [stage]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from rig import *; from paint import *; from geo import *; import motifs, p_body, p_eyes


def main(base, sheet, wd, out, stage=9):
    os.makedirs(f'{wd}/tex', exist_ok=True); os.makedirs(f'{wd}/base', exist_ok=True); T = f'{wd}/tex'
    if not os.path.exists(f'{wd}/motifs/lion.png'): motifs.run(sheet, f'{wd}/motifs')
    mot = {f[:-4]: load_mask(f'{wd}/motifs/{f}') for f in os.listdir(f'{wd}/motifs')}
    c = Ctx(base); m = c.m; g = c.base.g
    for i, im in enumerate(g.j['images']): open(f'{wd}/base/{i:02d}_{im["name"]}.png', 'wb').write(g.bv(im['bufferView']))
    c.texdir = T; ft = p_body.face_textures(c, f'{wd}/base', T); skin = dict(shade=(.95, .77, .73), shift=-.05, toony=.92, gi=.25)
    p_body.calm_eyes(c); p_eyes.paint(c, T)
    m.face_prims = []      # the eye parts draw after the fringe (material HairFront, queue 2960), so hair never covers them
    spec = [('EyeWhite', dict(tex=ft['white'], mode='blend', shade=(.92, .84, .88), gi=.3, queue=2970)), ('EyeIris', dict(tex=ft['iris'], mode='blend', shade=(.95, .9, .92), gi=.4, queue=2972)), ('Highlight', dict(tex=ft['hl'], mode='blend', shade=(1, 1, 1), gi=.6, queue=2974)),
            ('Face_00_SKIN', dict(tex=ft['face'], outline=.045, ocolor=(.45, .16, .15), **skin)), ('Mouth', dict(tex=ft['mouth'], mode='cutout', **skin)), ('Brow', dict(tex=ft['brow'], mode='blend', shade=(.85, .8, .85), queue=2980)), ('Eyeline', dict(tex=ft['eyeline'], mode='blend', shade=(.9, .85, .88), queue=2976))]
    for k, kw in spec:
        nm = 'Face_' + k.replace('Face_00_SKIN', 'Skin'); m.material(nm, **kw)
        for n, F in c.base.face['prims']:
            if k in n: m.face_prims.append((nm, F))
    p_body.body_skin(c, T)
    cloth = dict(shade=(.62, .56, .64), shift=-.02, toony=.93, outline=.07, ocolor=(.03, .02, .04), gi=.18, rim=(.10, .09, .12), rimpow=4.)
    p_body.gold_textures(T); m.material('Gold', f'{T}/metal.png', shade=(.66, .50, .42), shift=.02, toony=.9, outline=.05, ocolor=(.16, .09, .05), matcap=f'{T}/matcap_gold.png', gi=.2)
    L = p_body.paint_limb(c, T, mot); m.material('Cloth_Limb', f'{T}/limb.png', **cloth); p_body.legs(c, L, 'Cloth_Limb')
    # geometry first (the painter projects sheet motifs through it), rects are fixed inside paint_dress
    D = Atlas(8); D.w = D.h = 2048; D.rects = dict(bodice=(0, 0, 2048, 900), panel=(0, 920, 900, 2048), pleat=(920, 920, 1400, 2048), under=(1420, 920, 2048, 1400), band=(1420, 1420, 2048, 1560), black=(1420, 1720, 1560, 1860))
    m.material('Cloth_Dress', f'{T}/dress.png', **cloth); p_body.dress(c, D, mot); p_body.paint_dress(c, T, mot)
    if stage >= 2: import p_coat; p_coat.build(c, T, mot, cloth)
    if stage >= 3: import p_hair; p_hair.build(c, T, mot)
    if stage >= 4: import p_acc; p_acc.build(c, T, mot, cloth)
    import p_vrm; p_vrm.finish(c, wd, stage)
    print(m.export(out))


if __name__ == '__main__': main(*sys.argv[1:5], *(int(a) for a in sys.argv[5:6]))
