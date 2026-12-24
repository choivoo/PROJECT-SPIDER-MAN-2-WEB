"""Expressions, spring bones, colliders, meta."""
import os
from rig import *


def finish(c, wd, stage):
    m = c.m; tn = c.base.target_names; ti = lambda s: next(i for i, n in enumerate(tn) if n.endswith(s))
    def grp(name, preset, binds): m.groups.append(dict(name=name, presetName=preset, isBinary=False, binds=[dict(mesh=0, index=ti(k), weight=w) for k, w in binds], materialValues=[]))
    grp('Neutral', 'neutral', [])
    for n, k in (('A', 'MTH_A'), ('I', 'MTH_I'), ('U', 'MTH_U'), ('E', 'MTH_E'), ('O', 'MTH_O')): grp(n, n.lower(), [(k, 100)])
    grp('Blink', 'blink', [('EYE_Close', 100)]); grp('Joy', 'joy', [('ALL_Joy', 100)]); grp('Angry', 'angry', [('ALL_Angry', 100)]); grp('Sorrow', 'sorrow', [('ALL_Sorrow', 100)]); grp('Fun', 'fun', [('ALL_Fun', 100)])
    grp('Blink_L', 'blink_l', [('EYE_Close_L', 100)]); grp('Blink_R', 'blink_r', [('EYE_Close_R', 100)]); grp('Surprised', 'unknown', [('ALL_Surprised', 100)])
    m.meta = dict(title='Crimson Lock', version='1.0', author='', contactInformation='', reference='Body/face base: AvatarSample_A (VRoid Project, pixiv Inc.)', allowedUserName='OnlyAuthor', violentUssageName='Disallow', sexualUssageName='Disallow', commercialUssageName='Disallow', otherPermissionUrl='', licenseName='Redistribution_Prohibited', otherLicenseUrl='')
    th = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'thumbnail.png')
    if os.path.exists(th): m.meta['texture'] = m.image(th)
    # colliders (local offsets in the work frame)
    b = lambda n: m.bones[n][1]; mid = lambda a, q, k: (b(q) - b(a)) * k
    m.coll['Head'] = ('J_Bip_C_Head', [((0, .095, .0), .098), ((0, .03, .02), .062)]); m.coll['Neck'] = ('J_Bip_C_Neck', [((0, .03, .0), .040)])
    m.coll['Chest'] = ('J_Bip_C_UpperChest', [((0, .02, -.02), .085), ((.05, .05, -.02), .06), ((-.05, .05, -.02), .06)]); m.coll['Spine'] = ('J_Bip_C_Spine', [((0, .06, -.02), .082)]); m.coll['Hips'] = ('J_Bip_C_Hips', [((.045, -.02, -.02), .078), ((-.045, -.02, -.02), .078)])
    for s in 'LR':
        m.coll[f'Thigh_{s}'] = (f'J_Bip_{s}_UpperLeg', [(mid(f'J_Bip_{s}_UpperLeg', f'J_Bip_{s}_LowerLeg', k), r) for k, r in ((.12, .056), (.35, .056), (.6, .054), (.85, .050))])
        m.coll[f'Shin_{s}'] = (f'J_Bip_{s}_LowerLeg', [(mid(f'J_Bip_{s}_LowerLeg', f'J_Bip_{s}_Foot', k), r) for k, r in ((.1, .052), (.35, .050), (.65, .042))])
        m.coll[f'Arm_{s}'] = (f'J_Bip_{s}_UpperArm', [(mid(f'J_Bip_{s}_UpperArm', f'J_Bip_{s}_LowerArm', k), .040) for k in (.2, .55, .9)]); m.coll[f'Fore_{s}'] = (f'J_Bip_{s}_LowerArm', [(mid(f'J_Bip_{s}_LowerArm', f'J_Bip_{s}_Hand', k), .034) for k in (.25, .6, .95)])
    for s, g in (('L', 1), ('R', -1)): m.coll[f'Lap_{s}'] = (f'J_Bip_{s}_UpperLeg', [((0, -d, 0), .066) for d in (.03, .08, .13, .18, .24)] + [((-.044 * g, -d, 0), .056) for d in (.08, .13, .19)])
    legsc = ['Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R']
    m.spring('skirt', [ch[0] for ch in c.skirtch], 1.9, .15, .55, .008, ['Lap_L', 'Lap_R']); m.spring('bust', ['J_Sec_L_Bust1', 'J_Sec_R_Bust1'], 2.5, 0, .5, 0, [])
    for f in getattr(c, 'springs', []): f(m, legsc)
