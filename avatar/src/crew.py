"""Builds a companion.  usage: python crew.py <base.vrm> <work dir> <out.vrm> <chae|yurian|ria|kaela|theon|serein>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from p_crew import *
import p_vrm
CLOSED = (-180, 180)


def start(base, wd, S):
    T = f'{wd}/tex'; os.makedirs(T, exist_ok=True); os.makedirs(f'{wd}/base', exist_ok=True); c = Ctx(base); m = c.m; g = c.base.g; c.texdir = T
    for i, im in enumerate(g.j['images']): open(f'{wd}/base/{i:02d}_{im["name"]}.png', 'wb').write(g.bv(im['bufferView']))
    tf = f'{T}/.face_tag'
    if os.path.exists(tf): os.remove(tf)
    ft = p_body.face_textures(c, f'{wd}/base', T); p_body.calm_eyes(c, S.get('lid', .06), S.get('browk', .40)); p_eyes.paint(c, T); k = Kit(c, T, S); k.eyes()
    for n, z in (('face', 1024), ('eyeline', 1024), ('brow', 512)): im = Image.open(f'{T}/{n}.png'); im.resize((z, z * im.size[1] // im.size[0]), Image.LANCZOS).save(f'{T}/{n}.png')
    skin = dict(shade=(.95, .77, .73), shift=-.05, toony=.92, gi=.25); m.face_prims = []; F = c.base.face; V = F['V']
    ey = S.get('eye', 0.)      # outer eye corners up (sharp) or down (gentle)
    if ey:
        x = np.abs(V[:, 0]); w = smooth(.030, .066, x) * smooth(1.365, 1.385, V[:, 1]) * (1 - smooth(1.425, 1.450, V[:, 1])) * (1 - smooth(.090, .102, x)) * (V[:, 2] > .035); V[:, 1] += ey * w
    spec = [('EyeWhite', dict(tex=ft['white'], mode='blend', shade=(.92, .84, .88), gi=.3, queue=2970)), ('EyeIris', dict(tex=ft['iris'], mode='blend', shade=(.95, .9, .92), gi=.4, queue=2972)), ('Highlight', dict(tex=ft['hl'], mode='blend', shade=(1, 1, 1), gi=.6, queue=2974)),
            ('Face_00_SKIN', dict(tex=ft['face'], outline=.045, ocolor=(.45, .16, .15), **skin)), ('Mouth', dict(tex=ft['mouth'], mode='cutout', **skin)), ('Brow', dict(tex=ft['brow'], mode='blend', shade=(.85, .8, .85), queue=2980)), ('Eyeline', dict(tex=ft['eyeline'], mode='blend', shade=(.9, .85, .88), queue=2976))]
    for q, kw in spec:
        nm = 'Face_' + q.replace('Face_00_SKIN', 'Skin'); m.material(nm, **kw)
        for n, f in F['prims']:
            if q in n: m.face_prims.append((nm, f))
    p_body.body_skin(c, T); k.hair_paint(); return k


def common(k, boots=True, shaft=.40, shaft_off=None, stock='stock'):
    """stockings, shoes (from the first avatar) and a boot shaft"""
    c, m = k.c, k.m
    class L:
        def uv(s, n): return k.A.uv(dict(stock=stock, strap='strap', boot='boot').get(n, 'plain'))
    p_body.legs(c, L(), 'Cloth_Main'); drop = ('thigh', 'trim', 'shoebuckle') + (() if boots else ('shoestrap',)); m.parts = [p for p in m.parts if not p['name'].startswith(drop)]
    if shaft: k.leg('shaft', shaft, .120, shaft_off or (lambda v: np.interp(v, [0, .12, .8, 1], [.013, .008, .006, .007])), 'boot'); k.leg('shaftrim', shaft + .004, shaft - .018, .0155, 'trim', nv=4)
    k.layer('fore', lambda q: (abs(q[..., 0]).min(1) > .225) & (abs(q[..., 0]).max(1) < .54) & (q[..., 1].min(1) > 1.05), 0., 'light', mat='Skin_Body')
    B = lambda q: q[..., 1]; k.layer('shorts', lambda q: (B(q).min(1) > .70) & (B(q).max(1) < .94) & (abs(q[..., 0]).max(1) < .21), .0024, 'dark')


def hands(k, off=.0013, cell='dark'): k.layer('gloves', lambda q: np.ones(len(q), bool), off, cell, ('hands',))


def upper(k, cell='light', y0=1.09, neck=1.262, x1=.24, off=.0032, nm='blouse'):
    """shoulders, chest top and upper arms"""
    k.layer(nm, lambda q: (q[..., 1].min(1) > y0) & (abs(q[..., 0]).max(1) < x1) & ((q[..., 1].max(1) < neck) | (abs(q[..., 0]).min(1) > .08)), off, cell, uv=lambda V: np.c_[np.clip(V[:, 0] / .5 + .5, 0, 1), np.clip((1.27 - V[:, 1]) / .2, 0, 1)])


def yurian(k):
    """Clock maker: ash-blue asymmetric bob with one long braided lock, navy tail coat with brass gears, half cape on one shoulder."""
    def motif(k, A):
        for cell, n, col in (('skirt', 1, '#c9a35c'), ('main', 1, '#4a5f94')):
            q = View(A, *CELLS[cell])
            for cx, cy, r, t in ((.5, .74, .13, 14), (.70, .87, .07, 9), (.30, .88, .06, 9)):
                g, h = gear2d(1, t, .16, .45); q.line([(cx + x * r, cy + y * r) for x, y in g], 4, col, .85, closed=True); q.line([(cx + x * r, cy + y * r) for x, y in h], 4, col, .85, closed=True)
                for a in range(12): z = a * np.pi / 6; q.line([(cx + np.cos(z) * r * .62, cy + np.sin(z) * r * .62), (cx + np.cos(z) * r * .8, cy + np.sin(z) * r * .8)], 3, col, .7)
    k.cloth(dict(main=['#2b3d72', '#22315f', '#1a2549'], second=['#f4f2ee', '#e6e6ec', '#ccd0de'], skirt=['#22315f', '#1c2850', '#161f40'], dark=['#1b1f30', '#14172a'], light=['#f6f4f0', '#dfe2ec'], accent=['#2fb9c4', '#1a7f96'], trim=['#e6c988', '#b08a48'], sleeve=['#24346a', '#1b274f'], stock=['#2a2f48', '#1c2036'], boot=['#4a3a3a', '#34282b', '#241c20'], strap=['#7a5a3a', '#4e3824'], plain=['#8d93a8', '#6c7288']), dict(main=('#c9a35c', 7), skirt=('#c9a35c', 9), second=('#b9bfd2', 4)), motif)
    k.gold(['#f3dca4', '#d6b06a', '#b08a48', '#7d5c2c']); k.glow('#6ff2ff')
    common(k, shaft=.46); hands(k, cell='dark'); upper(k, 'light')
    k.band('vest', *CLOSED, 1.150, .895, lambda v: .006 + .003 * v, 'accent'); k.band('waist', *CLOSED, .985, .935, .0115, 'strap', nv=5)
    # coat: open front, tails behind to the knee
    k.band('coat', 24, 336, lambda d: 1.182 - .02 * abs(np.cos(np.radians(d))), .90, lambda v: .0125 + .004 * v, 'main', th=.0045)
    k.skirt('tails', 38, 322, .915, lambda d: .46 + .24 * smooth(120, 46, min(d, 360 - d)), .42, 'skirt', chains=8, joints=4, off=.014, nu=73, nv=20)
    k.layer('coatsh', lambda q: (q[..., 1].min(1) > 1.150) & ((abs(q[..., 0]).min(1) > .052) | (q[..., 2].max(1) < -.01)) & (abs(q[..., 0]).max(1) < .24) & (q[..., 1].max(1) < 1.262), .0088, 'main')
    k.sleeve('sleeve', .165, .455, lambda v: .008 + .004 * v, 'sleeve'); k.sleeve('cuff', .415, .478, lambda v: .017 + .006 * v, 'trim', nv=5, th=.004); k.sleeve('shirtcuff', .45, .492, .010, 'light', nv=4)
    k.collar('collar', 1.232, 1.292, .070, .094, 'main', 34, 326, th=.004); k.collar('shirtc', 1.236, 1.268, .056, .062, 'light', 14, 346)
    k.cape('halfcape', 20, 178, 1.252, 1.03, .205, 'main', chains=5, nu=37, long=lambda d: .10 * smooth(60, 170, d))
    # cravat with the first gear
    for i, (dx, l, w) in enumerate(((0, .085, .026), (-.016, .066, .018), (.017, .070, .018))): p = np.array([[dx * q, 1.236 - l * q, .066 + .030 * q + .004 * (i == 0)] for q in np.linspace(0, 1, 7)]); V, F, U = lock(p, lambda t: w * (.35 + .75 * t), .004, (0, 0, 1)); k.prop(f'cravat{i}', V, F, k.uvc('light', len(V)), (0, 0, 0), CHEST, 'Cloth_Main')
    V, F, U = gear(.0165, 10, .006); k.prop('brooch', V, F, U, (0, 1.232, .080), CHEST, crisp=40); V, F, U = ball(.0062); k.prop('broochg', V, F, U, (0, 1.232, .083), CHEST, 'Glow')
    # watch chain, belt clocks and a big back gear
    P = [k.c.T(d, y, .018) for d, y in ((-30, .985), (-18, .955), (-4, .948), (12, .962), (26, .985))]; V, F, U = tube(curve(P, 24), .0022, (0, 0, 1), 6); k.prop('chain', V, F, U, (0, 0, 0), 'J_Bip_C_Spine')
    for sg, d in ((1, 62), (-1, 62)):
        p = k.c.T(sg * d, .935, .026); z = p - k.c.T(sg * d, .935, 0); V, F, U = gear(.026, 14, .006, .14, .55); k.prop(f'beltgear{sg}', V, F, U, p, HIPS, R=basis(z), crisp=40)
        V, F, U = torus(.011, .0022); k.prop(f'beltring{sg}', V, F, U, p + z * .1, HIPS, 'Glow', R=basis(z))
    p = k.c.T(180, 1.06, .030); V, F, U = gear(.052, 18, .007, .13, .62); k.prop('backgear', V, F, U, p, 'J_Bip_C_Chest', R=basis((0, 0, -1)), crisp=40); V, F, U = torus(.030, .0026); k.prop('backring', V, F, U, p - [0, 0, .004], 'J_Bip_C_Chest', 'Glow', R=basis((0, 0, -1)))
    # hair
    k.scalp(side=1.425, nape=1.332)
    B = lambda n, p, w, i, **o: k.lk(n, p, w, .0075, i, 'bang', front=True, **o)
    B('b1', [(-26, 1.560, .003), (8, 1.535, .012), (20, 1.490, .016), (30, 1.446, .014)], .024, 0); B('b2', [(-30, 1.560, .003), (-6, 1.538, .014), (4, 1.490, .018), (9, 1.447, .015)], .024, 1); B('b3', [(-34, 1.560, .003), (-20, 1.535, .013), (-16, 1.488, .017), (-12, 1.441, .014)], .022, 2); B('b4', [(-40, 1.560, .003), (-36, 1.530, .012), (-34, 1.480, .015), (-30, 1.420, .012)], .021, 3); B('b5', [(-20, 1.560, .003), (26, 1.530, .012), (42, 1.480, .015), (50, 1.420, .012)], .022, 2); B('b6', [(-30, 1.562, .004), (-10, 1.542, .018), (-3, 1.505, .022), (2, 1.468, .020)], .010, 1)
    for sg in (1, -1): k.lk(f's1{sg}', [(sg * 30, 1.555, .003), (sg * 58, 1.51, .014), (sg * 66, 1.43, .016), (sg * 62, 1.345 if sg > 0 else 1.36, .010)], .025, .010, 1, chain=2, stiff=2.2, q0=.5); k.lk(f's2{sg}', [(sg * 60, 1.550, .003), (sg * 82, 1.50, .015), (sg * 86, 1.42, .018), (sg * 80, 1.325, .010)], .028, .011, 2); k.lk(f's3{sg}', [(sg * 90, 1.550, .003), (sg * 106, 1.50, .015), (sg * 108, 1.42, .018), (sg * 104, 1.318, .012)], .029, .011, 3)
    for j, a in enumerate((-180, -156, -132, -112, 112, 132, 156)): k.lk(f'bk{j}', [(a, 1.552, .003), (a, 1.50, .015), (a * 1.0, 1.41, .022), (a * .98, 1.312, .016)], .036, .012, j)
    for j, a in enumerate((-140, -100, 100, 140, 180)): k.lk(f'bn{j}', [(a, 1.50, .010), (a, 1.42, .015), (a, 1.36, .012), (a, 1.300, .004)], .030, .010, j + 1)
    # the braided lock on the right side with small brass rings
    p = curve([k.shell((-64, 1.43, .022)), [-.108, 1.33, .034], [-.104, 1.22, .070], [-.092, 1.12, .094], [-.086, 1.05, .100]], 40); ch = k.m.chain('H_braid', HEAD, [p[i] for i in (4, 14, 24, 34, 39)]); t = np.linspace(0, 1, 40); k.springs.setdefault(('hair', 1.6, .08, .42, .02, 'body'), []).append(ch[0]); K_ = p * 0
    for j in range(3):
        z = t * 30 + j * 2.094; q = p + np.c_[np.sin(z), 0 * z, np.sin(2 * z) * .5] * .0085; V, F, U = lock(q, lambda t: np.interp(t, [0, .1, .9, 1], [.006, .0105, .008, .001]), .006, (0, .1, 1), sec=6); tv = np.tile(t, 40)[:len(V)]; k.m.add(f'hair_braid{j}', 'Hair', V, F, rect(U, k.HA.uv('tail')), k.c.chainw(np.interp(tv, (0, .1, .35, .6, .85, 1), (-.5, 0, 1, 2, 3, 4)), ch[:4], HEAD))
    for q in (.30, .86): i = int(q * 39); V, F, U = torus(.0125, .0032, 18, 6); R = basis(p[i + 1] - p[i - 1], (0, 0, 1)); V = place(V, p[i], R); k.m.add(f'bring{i}', 'Gold', V, F, U, k.c.chainw(np.full(len(V), np.interp(q, (0, .1, .35, .6, .85, 1), (-.5, 0, 1, 2, 3, 4))), ch[:4], HEAD))
    # hair pin: gear with two clock hands
    p = k.shell((52, 1.512, .026)); R = basis(p - C0 - [0, .02, 0]); V, F, U = gear(.021, 12, .005); k.prop('pin', V, F, U, p, HEAD, R=R, crisp=40); V, F, U = torus(.012, .0016); k.prop('pinr', V, F, U, p + R[:, 2] * .004, HEAD, 'Glow', R=R)
    for a, l in ((.5, .040), (2.2, .052)): V, F, U = extrude([(-.0022, -.004), (.0022, -.004), (.0032, l * .7), (0, l), (-.0032, l * .7)], .003); Z = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); k.prop(f'hand{a}', V, F, U, p + R[:, 2] * .005, HEAD, R=R @ Z, crisp=40)
    V, F, U = torus(.021, .0016, 26, 6); q = np.array([-.036, 1.404, .114]); k.prop('monocle', V, F, U, q, HEAD); V, F, U = tube(curve([q + [-.021, 0, 0], [-.074, 1.385, .090], [-.094, 1.40, .03]], 14), .0010, (0, 0, 1), 5); k.prop('mchain', V, F, U, (0, 0, 0), HEAD)


def ria(k):
    """Keeper of the forgotten forest: long mint-tipped fair hair, twig crown, leaf mantle, short layered skirt."""
    def motif(k, A):
        for cell, col in (('skirt', '#d9c27a'), ('main', '#7fae7a')):
            q = View(A, *CELLS[cell])
            for x in np.arange(.08, 1, .14):
                q.line([(x, .93), (x + .02, .80), (x - .01, .66)], 4, col, .9)
                for y, s in ((.86, 1), (.80, -1), (.74, 1), (.69, -1)): q.poly([(x, y), (x + s * .04, y - .035), (x + s * .055, y - .075), (x + s * .015, y - .045)], col, .8, 1)
    k.cloth(dict(main=['#3f7a55', '#2f6146', '#234a38'], second=['#fbf6e6', '#efe8d2', '#d9d2b8'], skirt=['#f7f1df', '#e4ead0', '#a9cfa8'], dark=['#3a2e26', '#271e1a'], light=['#fbf7ea', '#e6dfc8'], accent=['#d98a4a', '#a55d2c'], trim=['#d8bb72', '#a08040'], sleeve=['#fbf6e6', '#d5e6c8'], stock=['#4a3b30', '#33271f'], boot=['#8a6440', '#694a2f', '#4a3322'], strap=['#a87f50', '#6e4e2f'], plain=['#8fae7f', '#6a8a60']), dict(main=('#d8bb72', 6), skirt=('#d8bb72', 6), sleeve=('#7fae7a', 5)), motif)
    k.gold(['#f7e5b0', '#dcc07c', '#b09250', '#75602f']); k.glow('#8dffb4')
    common(k, shaft=.36, shaft_off=lambda v: np.interp(v, [0, .15, .8, 1], [.018, .010, .007, .007])); upper(k, 'light', x1=.15)
    top = lambda d: 1.170 - .012 * np.cos(np.radians(d) * 2); k.band('bodice', *CLOSED, top, .90, .0065, 'second'); k.band('corset', *CLOSED, lambda d: 1.075 - .028 * np.cos(np.radians(d)), lambda d: .905 - .03 * np.cos(np.radians(d)) ** 2, .0105, 'main'); k.band('belt', *CLOSED, .945, .918, .0155, 'strap', nv=4)
    for y in (1.045, 1.012, .979):
        for sg in (1, -1): V, F, U = tube(curve([k.c.T(sg * -10, y, .013), k.c.T(0, y - .013, .0155), k.c.T(sg * 10, y - .026, .013)], 8), .0018, (0, 0, 1), 5); k.prop(f'lace{y}{sg}', V, F, U, (0, 0, 0), 'J_Bip_C_Spine')
    k.skirt('under', *CLOSED, .925, .66, .42, 'skirt', pleat=16, amp=.018, chains=8, joints=2, nu=97, off=.008)
    for i, d in enumerate(np.linspace(-150, 180, 8)):      # big leaves over the skirt
        w = 21; k.skirt(f'petal{i}', d - w, d + w, .930, lambda q, d=d: .655 + .085 * min(1, abs(q - d) / 21) ** 1.4 - (.05 if i % 2 else 0), .46, 'main', chains=2, joints=2, nu=9, nv=12, off=.016)
    k.sleeve('puff', .115, .215, lambda v: .006 + .030 * np.sin(np.pi * np.clip(v, 0, 1)), 'light', nv=12); k.sleeve('bell', .245, .500, lambda v: .004 + .026 * v ** 2, 'sleeve', sag=lambda v: .085 * v ** 2.2); k.sleeve('bellband', .235, .262, .008, 'trim', nv=4)
    k.cape('mantle', -168, 168, 1.250, 1.085, .175, 'main', chains=7, scallop=9); k.cape('mantle2', -150, 150, 1.256, 1.155, .150, 'plain', chains=5, scallop=11)
    for i, a in enumerate((-34, -14, 14, 34)): V, F, U = leaf(.050, .015); k.prop(f'neckleaf{i}', V, F, k.uvc('main', len(V)), (np.sin(np.radians(a)) * .05, 1.245, .058), CHEST, 'Cloth_Main', R=basis((np.sin(np.radians(a)), .3, 1), (np.sin(np.radians(a)) * 1.2, -1, .3)))
    V, F, U = gem(.012, .018, .010); k.prop('amber', V, F, U, (0, 1.236, .078), CHEST, 'Glow', crisp=20); V, F, U = torus(.0165, .0026, 22, 6); k.prop('amberr', V, F, U, (0, 1.236, .078), CHEST)
    # hair: parted fringe, long loose waves
    k.scalp(crown=(0, 1.562, .01)); B = lambda n, p, w, i, **o: k.lk(n, p, w, .0075, i, 'bang', front=True, **o)
    for sg in (1, -1):
        B(f'b1{sg}', [(sg * 2, 1.562, .003), (sg * 12, 1.540, .014), (sg * 26, 1.490, .019), (sg * 44, 1.425, .014)], .023, 0); B(f'b2{sg}', [(sg * 1, 1.562, .003), (sg * 7, 1.538, .014), (sg * 13, 1.490, .018), (sg * 22, 1.440, .014)], .019, 1); B(f'b3{sg}', [(sg * 6, 1.562, .003), (sg * 26, 1.535, .013), (sg * 46, 1.480, .017), (sg * 58, 1.400, .012)], .022, 2)
        k.lk(f'side{sg}', [(sg * 30, 1.555, .003), (sg * 62, 1.500, .017), (sg * 66, 1.40, .018), [sg * .098, 1.29, .062], [sg * .104, 1.16, .086], [sg * .092, 1.03, .098]], .022, .011, 2, chain=4, curl=.010 * sg, n=26)
        k.lk(f'sideb{sg}', [(sg * 60, 1.552, .003), (sg * 86, 1.490, .018), (sg * 90, 1.39, .020), [sg * .120, 1.27, .010], [sg * .150, 1.12, .012], [sg * .142, .98, .030]], .028, .013, 1, chain=4, curl=.012 * sg, n=26)
        k.lk(f'ear{sg}', [(sg * 80, 1.545, .004), (sg * 100, 1.48, .018), (sg * 102, 1.38, .018), (sg * 96, 1.315, .010)], .026, .011, 3)
    V, F, U = [], [], []
    for j, a in enumerate(np.linspace(105, 255, 9)):
        r = np.radians(a); s, co = np.sin(r), np.cos(r); L = (.62, .54, .60, .50, .56, .52, .62, .55, .60)[j]; k.lk(f'back{j}', [(a if a <= 180 else a - 360, 1.550, .004), (a if a <= 180 else a - 360, 1.48, .018), (a if a <= 180 else a - 360, 1.37, .022), [s * .125, 1.25, -.045 + co * .075], [s * .165, 1.02, -.06 + co * .105], [s * .185, .82, -.065 + co * .125], [s * .165, L, -.07 + co * .135]], .044, .017, j, chain=5, curl=.013 * (1 if j % 2 else -1), n=32, up=(s, 0, co))
    # twig crown
    for sg in (1, -1):
        base = curve([k.shell((sg * 4, 1.548, .016)), k.shell((sg * 40, 1.530, .020)), k.shell((sg * 80, 1.505, .022)), k.shell((sg * 118, 1.480, .022))], 22); V, F, U = tube(base, lambda t: .0050 - .0026 * t, (0, 1, 0), 6); k.prop(f'twig{sg}', V, F, k.uvc('boot', len(V)), (0, 0, 0), HEAD, 'Cloth_Main')
        for i, (q, l, dx) in enumerate(((.42, .085, .55), (.55, .060, .2), (.72, .070, .8), (.26, .048, .3))):
            b = base[int(q * 21)]; tip = b + np.array([sg * dx * l, l * .92, -.35 * l]); p = curve([b, (b + tip) / 2 + [sg * .010, -.004, 0], tip], 9); V, F, U = tube(p, lambda t: .0038 * (1 - .8 * t), (0, 0, 1), 6); k.prop(f'tw{sg}{i}', V, F, k.uvc('boot', len(V)), (0, 0, 0), HEAD, 'Cloth_Main'); V, F, U = leaf(.036, .011); k.prop(f'tl{sg}{i}', V, F, k.uvc('main' if i % 2 else 'plain', len(V)), p[5], HEAD, 'Cloth_Main', R=basis((sg * .3, .2, 1), (sg * (.9 - .5 * i % 2), .7, .1)))
        p = k.shell((sg * 64, 1.508, .032))
        for i in range(5): z = i * 2 * np.pi / 5; R = basis(p - C0); V, F, U = leaf(.023, .010, .35); Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]]); k.prop(f'fl{sg}{i}', V, F, k.uvc('second', len(V)), p, HEAD, 'Cloth_Main', R=R @ Z)
        V, F, U = ball(.0066); k.prop(f'flc{sg}', V, F, U, p + (p - C0) * .06, HEAD, 'Glow')


def kaela(k):
    """Guard of the deep: straight ink hair in a high tail, scale armour, one great pauldron, split long skirt."""
    def motif(k, A):
        for cell, col in (('skirt', '#5fc9d8'), ('main', '#2f7f92')):
            q = View(A, *CELLS[cell])
            for row in range(5 if cell == 'skirt' else 12):
                y = 1 - .06 - row * .055
                for i in range(12): cx = (i + (row % 2) * .5) / 11; q.line([(cx + np.cos(z) * .045, y + np.sin(z) * .04) for z in np.linspace(np.pi, 2 * np.pi, 9)], 3, col, .8 - .12 * row if cell == 'skirt' else .55)
    k.cloth(dict(main=['#1f5568', '#173f54', '#102c40'], second=['#dfe9ee', '#c2d2dc', '#93a9ba'], skirt=['#123448', '#12405a', '#1b6f86'], dark=['#141c26', '#0d131b'], light=['#e4edf2', '#aebfcc'], accent=['#37c6d8', '#1b8199'], trim=['#d5e2ea', '#8fa3b4'], sleeve=['#16293a', '#0f1d2b'], stock=['#17222f', '#101924'], boot=['#8296a8', '#5d7084', '#394857'], strap=['#2a3b4a', '#17232e'], plain=['#7f94a6', '#55687a']), dict(main=('#a9c3d2', 5), skirt=('#a9c3d2', 7), second=('#5d7084', 6)), motif)
    k.gold(['#f2f8fb', '#c6d5df', '#8ea2b3', '#55687a'], '#e8f6ff'); k.glow('#4fe6ff')
    common(k, shaft=.60, shaft_off=lambda v: np.interp(v, [0, .1, .28, .34, .4, .8, 1], [.016, .014, .012, .019, .012, .008, .008])); hands(k); upper(k, 'dark', neck=1.275)
    k.band('suit', *CLOSED, 1.170, .88, .0045, 'main'); k.band('plate', -78, 78, lambda d: 1.180 - .012 * abs(d) / 78, lambda d: 1.030 - .05 * np.cos(np.radians(d)), .0125, 'second', th=.006); k.band('plateb', 100, 260, 1.170, lambda d: 1.02 + .05 * np.cos(np.radians(d)), .012, 'second', th=.006)
    for i, (y, o) in enumerate(((.985, .013), (.952, .016), (.919, .020))): k.band(f'fauld{i}', *CLOSED, y, y - .040, o, 'plain' if i % 2 else 'second', nv=5, th=.004)
    k.skirt('long', 58, 302, .905, lambda d: .30 + .16 * smooth(110, 60, min(d, 360 - d)), .36, 'skirt', chains=8, joints=5, off=.016, nu=73, nv=24); k.skirt('tab', -20, 20, .905, .52, .24, 'skirt', chains=2, joints=4, nu=11, off=.016)
    for sg in (1, -1): k.skirt(f'tasset{sg}', sg * 50 - 22, sg * 50 + 22, .905, .735, .55, 'second', chains=2, joints=1, nu=11, nv=8, off=.024, th=.006, stiff=3.)
    k.sleeve('arm', .16, .30, .0035, 'sleeve'); k.sleeve('vam', .285, .485, lambda v: .010 + .005 * np.sin(v * 3.1), 'second', th=.005); k.sleeve('vamt', .465, .492, .019, 'trim', nv=4, th=.004); k.sleeve('vamt2', .280, .303, .019, 'trim', nv=4, th=.004)
    # pauldrons: a layered one on the left, a small one on the right
    arm = k.m.bones['J_Bip_L_UpperArm'][1]
    for i, (s, dx, dy, tilt) in enumerate(((1.0, .010, .022, .1), (1.14, .034, .008, .45), (1.22, .058, -.014, .85))):
        P = dome(.062 * s, .050, .062 * s); P = np.concatenate([P, P[::-1] * [1, 1, 1]])[:17]; a = np.linspace(-np.pi, np.pi, 25); b = np.linspace(.02, 1.45, 8); P = np.array([[[np.sin(x) * np.sin(y) * .064 * s, np.cos(y) * .046 * s, np.cos(x) * np.sin(y) * .066 * s] for y in b] for x in a]); P[-1] = P[0]
        c_, s_ = np.cos(tilt), np.sin(tilt); R = np.array([[c_, s_, 0], [-s_, c_, 0], [0, 0, 1.]]); V, F, U, N = sheet(P @ R.T + arm + [dx, dy, .004], .005, k.A.uv('second' if i != 1 else 'plain'), closed=True); k.m.add(f'pauld{i}', 'Cloth_Main', V, F, U, k.c.W(V, only=('_L_UpperArm', '_L_Shoulder')), N)
        if i == 0: k.one('pauldR', 'Cloth_Main', V, F, U, k.c.W(V, only=('_L_UpperArm', '_L_Shoulder')), N, -1)
    for i, (l, a) in enumerate(((.13, .9), (.105, .45), (.08, .05))):      # fin blades on the great pauldron
        d = nrm(np.array([np.cos(a), np.sin(a) + .25, -.55])); V, F, U = extrude([(-.014, 0), (.014, 0), (.018, l * .45), (.004, l), (-.010, l * .55)], .0035, bevel=.001); k.prop(f'fin{i}', V, F, U, arm + [.016 + .014 * i, .060 - .012 * i, -.016], 'J_Bip_L_UpperArm', R=basis(np.cross(d, [0, 0, 1.]) + [0, 0, .2], d), crisp=30)
    k.collar('gorget', 1.226, 1.300, .062, .074, 'second', 24, 336, th=.004); V, F, U = gem(.015, .022, .012); k.prop('core', V, F, U, k.c.T(0, 1.125, .022), CHEST, 'Glow', crisp=20); V, F, U = torus(.022, .0032, 24, 6, sy=1.35); k.prop('corer', V, F, U, k.c.T(0, 1.125, .020), CHEST)
    # hair: straight fringe, high tail
    k.scalp(front=1.515, crown=(0, 1.535, -.105)); 
    for j, a in enumerate((-46, -33, -20, -7, 7, 20, 33, 46)): k.lk(f'b{j}', [(a * .35, 1.560, .003), (a * .85, 1.538, .014), (a, 1.490, .019), (a * 1.02, 1.436 - .010 * (j % 2) + .008 * (abs(a) < 10), .014)], .0175, .0075, j, 'bang', front=True, prof=((0, .2, .7, .95, 1), (.6, 1, 1, .75, .35)))
    for sg in (1, -1):
        k.lk(f'hime{sg}', [(sg * 34, 1.555, .003), (sg * 58, 1.515, .015), (sg * 62, 1.43, .017), (sg * 58, 1.345, .012), [sg * .078, 1.285, .070]], .021, .010, 1, chain=2, q0=.55, stiff=2.4, prof=((0, .2, .7, .97, 1), (.6, 1, 1, .85, .6))); k.lk(f'pull{sg}', [(sg * 62, 1.505, .010), (sg * 100, 1.520, .016), (sg * 150, 1.535, .018)], .030, .010, 2)
    k.lk('pull0', [(180, 1.36, .012), (180, 1.44, .018), (180, 1.525, .020)], .050, .010, 0); [k.lk(f'pulln{sg}', [(sg * 128, 1.37, .010), (sg * 140, 1.44, .018), (sg * 165, 1.525, .020)], .040, .010, 1) for sg in (1, -1)]
    root = np.array([0, 1.545, -.140]); V, F, U = torus(.024, .008, 20, 8); k.prop('tie', V, F, U, root, HEAD, R=basis((0, .55, -1)))
    for j, (a, r, L) in enumerate(((180, .02, .56), (150, .05, .62), (210, .05, .62), (120, .055, .74), (240, .055, .74), (180, .065, .50), (95, .035, .86), (265, .035, .86))): s, co = np.sin(np.radians(a)), np.cos(np.radians(a)); k.lk(f'tail{j}', [[*(root + [s * .006, 0, .012])], [*(root + [s * .02, .026, -.035 + co * .015])], [s * r, 1.42, -.215 + co * r], [s * r * 1.5, 1.18, -.235 + co * r * 1.3], [s * r * 1.7, .92, -.225 + co * r * 1.4], [s * r * 1.2, L, -.21 + co * r]], .034, .017, j, chain=5, n=30, up=(s, 0, co - .3), safe=False, q0=.16, prof=((0, .1, .3, .75, 1), (.35, .7, 1, .85, 0)))
    for sg in (1, -1):      # fin ears
        b = np.array([sg * .100, 1.435, -.004])
        for i, (l, a) in enumerate(((.105, .75), (.085, .35), (.060, -.05))): d = nrm(np.array([sg * np.cos(a), np.sin(a), -.75])); V, F, U = extrude([(-.009, 0), (.009, 0), (.012, l * .5), (.001, l), (-.007, l * .5)], .0028); k.prop(f'ear{sg}{i}', V, F, U, b, HEAD, R=basis(np.cross(d, [0, .3, 1.]), d), crisp=30)
        V, F, U = ball(.012, sq=1.2); k.prop(f'earb{sg}', V, F, U, b + [sg * .004, 0, .004], HEAD, 'Glow')


def theon(k):
    """Runaway of the machine city: short wild hair, goggles, boxy hooded jacket, work trousers, heavy boots."""
    def motif(k, A):
        for cell, col in (('main', '#ffb52e'), ('second', '#3a4250')):
            q = View(A, *CELLS[cell])
            for y0, x0 in ((.62, .1), (.72, .16), (.82, .08)):
                q.line([(x0, y0), (x0 + .16, y0), (x0 + .22, y0 + .05), (x0 + .5, y0 + .05), (x0 + .56, y0), (.92, y0)], 5, col, .9); q.ell(x0, y0, .013, .013, col); q.ell(.92, y0, .013, .013, col)
        q = View(A, *CELLS['trim']); [q.poly([(x, 0), (x + .13, 0), (x - .12, 1), (x - .25, 1)], '#20242c') for x in np.arange(0, 1.5, .26)]
    k.cloth(dict(main=['#eceef0', '#d6dade', '#b3bac2'], second=['#f0a02a', '#d9861c', '#a86012'], skirt=['#3a4250', '#2b323e'], dark=['#262b35', '#191d25'], light=['#f4f5f6', '#cfd4da'], accent=['#f0a02a', '#c8761a'], trim=['#ffc23a', '#f0a01e'], sleeve=['#e6e9ec', '#bfc6cd'], stock=['#2b303a', '#1d2129'], boot=['#5a4a40', '#3f342e', '#2a2320'], strap=['#2b323e', '#171b22'], plain=['#6d7683', '#4b535f']), dict(main=('#3a4250', 6), sleeve=('#f0a02a', 5)), motif)
    k.gold(['#e8edf2', '#a9b4c0', '#6f7b89', '#3c4550'], '#ffffff'); k.glow('#ffe14a')
    common(k, shaft=.37, shaft_off=lambda v: np.interp(v, [0, .15, .8, 1], [.024, .017, .013, .012])); hands(k); upper(k, 'dark', neck=1.29)
    k.band('tee', *CLOSED, 1.17, .88, .006, 'dark', bulge=.004); k.leg('pants', .765, .345, lambda v: np.interp(v, [0, .2, .75, 1], [.006, .015, .026, .016]), 'skirt', nv=26); k.band('pantw', *CLOSED, .925, .752, lambda v: .010 + .010 * v ** 1.5, 'skirt', nv=10); k.band('belt', *CLOSED, .930, .898, .017, 'strap', nv=4)
    k.layer('pantseat', lambda q: (q[..., 1].min(1) > .69) & (q[..., 1].max(1) < .86) & (abs(q[..., 0]).max(1) < .2), .011, 'skirt')
    # boxy jacket, open, wide shoulders
    k.band('jacket', 26, 334, 1.175, .950, lambda v: .022 + .016 * np.sin(np.pi * v * .8), 'main', th=.005, bulge=.004); k.band('jackhem', 25, 335, .965, .925, .024, 'trim', nv=5, th=.006); k.layer('jacksh', lambda q: (q[..., 1].min(1) > 1.140) & ((abs(q[..., 0]).min(1) > .046) | (q[..., 2].max(1) < -.01)) & (abs(q[..., 0]).max(1) < .24) & (q[..., 1].max(1) < 1.262), lambda V: .010 + .010 * smooth(.05, .12, abs(V[:, 0])), 'main')
    k.sleeve('jslv', .135, .335, lambda v: .019 + .013 * np.sin(np.pi * v), 'sleeve', th=.004); k.sleeve('jcuff', .315, .350, .021, 'trim', nv=4, th=.005); k.sleeve('under', .33, .50, .003, 'dark')
    k.m.parts = [p for p in k.m.parts if not p['name'].startswith(('heel', 'shoestrap', 'sole'))]; an = k.m.bones['J_Bip_L_Foot'][1]      # flat work soles
    a = np.linspace(0, 2 * np.pi, 37)[:-1]; V, F, U = extrude([(np.sin(z) * (.040 if np.cos(z) > 0 else .034), np.cos(z) * .098) for z in a], .040, bevel=.004); V = V[:, [0, 2, 1]] * [1, 1, 1]; y_ = V[:, 1]; z_ = V[:, 2]; V[:, 1] = np.where(y_ > 0, np.interp(z_, [-.08, -.02, .03, .1], [.066, .054, .022, .016]), .0) ; F = F[:, ::-1]; V, F, U, N = split_flat(V + [an[0], 0, .022], F, U, 40); k.c.add2('worksole', 'Cloth_Main', V, F, k.uvc('dark', len(V)), p_body.shoe_w(k.c, V), N)
    # hood lying on the back
    dg = np.linspace(62, 298, 37); v = np.linspace(0, 1, 12); P = np.array([[[np.sin(np.radians(d)) * (.066 + .058 * np.sin(q * 2.6)) * 1.15, 1.262 + .034 * np.sin(q * 3.1) - .110 * q ** 1.6 * (.4 + .6 * np.clip(-np.cos(np.radians(d)), 0, 1)), -.014 + np.cos(np.radians(d)) * (.060 + .074 * np.sin(q * 2.4))] for q in v] for d in dg]); V, F, U, N = sheet(P, .007, k.A.uv('second')); k.m.add('hood', 'Cloth_Main', V, F, U, k.c.W(V, only=('UpperChest', 'Neck')), N)
    k.collar('jcol', 1.225, 1.275, .070, .094, 'second', 32, 328, th=.005)
    for sg in (1, -1):
        V, F, U = extrude([(-.019, -.024), (.019, -.024), (.019, .024), (-.019, .024)], .016, bevel=.003); p = k.c.T(sg * 74, .865, .034); k.prop(f'pouch{sg}', V, F, k.uvc('strap', len(V)), p, HIPS, 'Cloth_Main', R=basis(p - k.c.T(sg * 74, .865, 0)), crisp=30)
        q = k.m.bones['J_Bip_L_LowerLeg'][1] * [sg, 1, 1] + [0, .004, .062]; V, F, U = extrude([(-.030, .028), (.030, .028), (.034, 0), (.022, -.038), (-.022, -.038), (-.034, 0)], .012, bevel=.004); k.prop(f'knee{sg}', V, F, U, q, f'J_Bip_{"L" if sg > 0 else "R"}_LowerLeg', crisp=30); V, F, U = extrude([(-.014, .004), (.014, .004), (.010, -.004), (-.010, -.004)], .005); k.prop(f'kneeg{sg}', V, F, U, q + [0, 0, .007], f'J_Bip_{"L" if sg > 0 else "R"}_LowerLeg', 'Glow', crisp=30)
        s = 'L' if sg > 0 else 'R'; V, F, U = lathe([(.0, -.004), (.026, -.004), (.029, .004), (.024, .014), (.012, .018), (0, .018)], 18); p = k.m.bones[f'J_Bip_{s}_UpperArm'][1] + [sg * .040, .054, 0]; k.prop(f'coil{sg}', V, F, U, p, f'J_Bip_{s}_UpperArm'); V, F, U = torus(.019, .003, 20, 6); k.prop(f'coilg{sg}', V, F, U, p + [0, .013, 0], f'J_Bip_{s}_UpperArm', 'Glow', R=basis((0, 1, 0), (0, 0, 1)))
    V, F, U = extrude([(-.042, .050), (.042, .050), (.050, .030), (.050, -.045), (.030, -.062), (-.030, -.062), (-.050, -.045), (-.050, .030)], .034, bevel=.006); p = k.c.T(180, 1.085, .052); k.prop('pack', V, F, U, p, 'J_Bip_C_Chest', R=basis((0, 0, -1)), crisp=30)
    for x in (-.022, .022): V, F, U = lathe([(0, -.032), (.010, -.032), (.010, .032), (0, .032)], 12); k.prop(f'cell{x}', V, F, U, p + [x, -.004, -.022], 'J_Bip_C_Chest', 'Glow')
    # hair: short, spiky, one bright streak
    k.scalp(side=1.440, nape=1.345); B = lambda n, p, w, i, **o: k.lk(n, p, w, .010, i, 'bang', front=True, **o); S_ = ((0, .2, .5, .8, 1), (.7, 1, .95, .5, 0))
    for j, (a0, a1, y, o) in enumerate(((-12, -44, 1.434, .022), (-8, -26, 1.424, .024), (-4, -10, 1.436, .026), (2, 6, 1.420, .026), (8, 22, 1.432, .024), (14, 40, 1.424, .022), (-20, -58, 1.418, .018), (20, 56, 1.412, .018))): B(f'b{j}', [(a0, 1.560, .004), (a0 + (a1 - a0) * .5, 1.545, .024), (a1, 1.492, o + .006), (a1 * 1.08, y, o - .006)], .0205, j, prof=S_)
    for j, a in enumerate(np.arange(-168, 180, 24)):
        if abs(a) < 60: continue
        aa = abs(a); lift = .040 if j % 2 else .026; k.lk(f'sp{j}', [(a, 1.556, .004), (a, 1.525, .022), (a, 1.465, .028), (a + 5 * np.sign(a), 1.405 - .018 * (j % 3), .020 + lift * .75)], .032, .014, j, prof=S_); k.lk(f'sq{j}', [(a + 10, 1.515, .001), (a + 10, 1.44, .024), (a + 12, 1.372, .020), (a + 13, 1.318 + .010 * (j % 2), .020)], .027, .012, j + 1, prof=S_)
    for j, (a, l) in enumerate(((-150, .050), (150, .058), (180, .066), (-60, .040), (70, .046), (10, .034), (-110, .05), (110, .044))): r = np.radians(a); b = k.shell((a, 1.545, .006)); d = np.array([np.sin(r) * .75, .62, np.cos(r) * .75]); k.lk(f'up{j}', [[*b], [*(b + d * l * .55 + [0, .014, 0])], [*(b + d * l * 1.6)]], .015, .009, j, prof=((0, .3, .7, 1), (.9, 1, .55, 0)), safe=False, n=10)
    # goggles pushed up on the head
    P = np.array([k.shell((a, 1.532 - .020 * (1 - np.cos(np.radians(a))) / 2, .034)) for a in np.linspace(0, 360, 49)[:-1] - 0]); P = np.array([k.shell(((a + 180) % 360 - 180, 1.530 - .045 * (1 - np.cos(np.radians(a))) / 2, .018)) for a in np.linspace(0, 360, 49)[:-1]]); V, F, U = tube(P, .0065, (0, 1, 0), 6, closed=True); k.prop('gstrap', V, F, k.uvc('strap', len(V)), (0, 0, 0), HEAD, 'Cloth_Main')
    for sg in (1, -1): p = k.shell((sg * 17, 1.532, .042)); R = basis(p - C0 + [0, .02, 0]); V, F, U = lathe([(.0, -.008), (.030, -.008), (.030, .006), (.025, .012), (.021, .008), (0, .008)], 22); k.prop(f'gog{sg}', V, F, U, p, HEAD, R=R @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]).T); V, F, U = lathe([(0, 0), (.021, 0), (.014, .004), (0, .006)], 20); k.prop(f'lens{sg}', V, F, U, p + R[:, 2] * .008, HEAD, 'Glow', R=R @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]]).T)


def serein(k):
    """Bearer of the last light: floor-long pale hair, white and gold robe, crystal halo."""
    def motif(k, A):
        for cell, col in (('skirt', '#d8b45c'), ('main', '#d8b45c'), ('sleeve', '#d8b45c')):
            q = View(A, *CELLS[cell])
            for x in np.arange(.125, 1, .25): 
                for s, w in ((1, 5), (.6, 3)): q.line([(x, .60 + .13 * (1 - s)), (x + .07 * s, .78), (x, .93 - .10 * (1 - s)), (x - .07 * s, .78)], w, col, .9, closed=True)
                q.line([(x - .125, .95), (x, .80), (x + .125, .95)], 3, col, .6)
    k.cloth(dict(main=['#fdfcfb', '#f1eef6', '#d8d2e8'], second=['#8f7fc4', '#7464ac', '#574a88'], skirt=['#fdfcfb', '#f3effa', '#cfc4ea'], dark=['#4a3f70', '#352d54'], light=['#ffffff', '#e8e3f2'], accent=['#b9a4ea', '#8f78cc'], trim=['#f0d68c', '#c09a48'], sleeve=['#fdfcfb', '#d9cff0'], stock=['#f3f0f8', '#d6cfe6'], boot=['#f6f3fa', '#dcd5ea', '#b9b0d0'], strap=['#e6c878', '#b48e42'], plain=['#cfc6e2', '#a89dc6']), dict(main=('#d8b45c', 6), skirt=('#d8b45c', -8), sleeve=('#d8b45c', 6)), motif)
    k.gold(['#fff0bc', '#e9c878', '#c09a48', '#86672a']); k.glow('#fff0a8')
    common(k, shaft=.33); upper(k, 'light', x1=.17, neck=1.275)
    k.band('robe', *CLOSED, 1.175, .90, .006, 'main'); k.band('sash', *CLOSED, lambda d: 1.055 - .015 * np.cos(np.radians(d)), lambda d: .925 - .03 * np.cos(np.radians(d)), .0105, 'second'); k.band('sasht', *CLOSED, lambda d: 1.062 - .015 * np.cos(np.radians(d)), lambda d: 1.048 - .015 * np.cos(np.radians(d)), .014, 'trim', nv=4)
    k.skirt('gown', *CLOSED, .925, lambda d: .20 - .07 * (1 - np.cos(np.radians(d))) / 2 + .14 * np.clip(np.cos(np.radians(d)), 0, 1) ** 2, .36, 'skirt', pleat=14, amp=.026, chains=9, joints=5, nu=113, nv=26, off=.009, uvrep=2); k.skirt('over', 42, 318, .935, lambda d: .40 + .22 * smooth(110, 44, min(d, 360 - d)), .50, 'second', chains=8, joints=4, off=.020, nu=73, nv=18); k.skirt('stole', -13, 13, .930, .42, .42, 'main', chains=2, joints=4, nu=9, off=.026)
    k.sleeve('wide', .170, .505, lambda v: .008 + .036 * v ** 1.6, 'sleeve', nv=20, sag=lambda v: .240 * v ** 2.1); k.sleeve('widet', .160, .192, .014, 'trim', nv=4); k.sleeve('inner', .30, .505, .003, 'second')
    k.cape('stolet', -160, 160, 1.254, 1.10, .180, 'main', chains=7); k.collar('col', 1.232, 1.276, .056, .064, 'trim', 8, 352)
    p = k.c.T(0, 1.135, .030); V, F, U = gem(.016, .030, .014); k.prop('heart', V, F, U, p, CHEST, 'Glow', crisp=20)
    for a in range(8): z = a * np.pi / 4; V, F, U = gem(.004, .016 if a % 2 else .024, .004); Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]]); k.prop(f'ray{a}', V, F, U, p + Z @ np.array([0, .034, -.004]), CHEST, R=Z, crisp=20)
    # hair: soft fringe and very long waves
    k.scalp(crown=(0, 1.562, .0)); B = lambda n, p, w, i, **o: k.lk(n, p, w, .0075, i, 'bang', front=True, **o)
    for j, (a0, a1, y) in enumerate(((-3, -8, 1.430), (3, 9, 1.426), (-6, -22, 1.434), (6, 24, 1.436), (-10, -38, 1.424), (10, 40, 1.420), (-14, -54, 1.398), (14, 55, 1.394))): B(f'b{j}', [(a0, 1.562, .003), ((a0 + a1) / 2, 1.540, .015), (a1, 1.488, .020), (a1 * 1.05, y, .014)], .0195, j)
    for sg in (1, -1):
        k.lk(f'side{sg}', [(sg * 32, 1.555, .003), (sg * 62, 1.505, .017), (sg * 66, 1.41, .019), [sg * .096, 1.30, .064], [sg * .108, 1.12, .092], [sg * .098, .92, .112], [sg * .112, .76, .120]], .023, .011, 2, chain=5, curl=.011 * sg, n=30)
        k.lk(f'sideb{sg}', [(sg * 60, 1.552, .003), (sg * 88, 1.490, .019), (sg * 92, 1.39, .021), [sg * .130, 1.26, .0], [sg * .175, 1.04, .0], [sg * .195, .82, .02], [sg * .180, .62, .03]], .032, .014, 1, chain=5, curl=.014 * sg, n=30)
    for j, a in enumerate(np.linspace(98, 262, 11)):
        r = np.radians(a); s, co = np.sin(r), np.cos(r); L = (.40, .30, .36, .24, .28, .20, .28, .24, .36, .30, .40)[j]; q = a if a <= 180 else a - 360; k.lk(f'back{j}', [(q, 1.552, .004), (q, 1.48, .019), (q, 1.37, .024), [s * .135, 1.24, -.045 + co * .080], [s * .195, .98, -.07 + co * .115], [s * .235, .70, -.09 + co * .150], [s * .250, .48, -.10 + co * .175], [s * .225, L, -.105 + co * .19]], .046, .018, j, chain=6, curl=.018 * (1 if j % 2 else -1), n=38, up=(s, 0, co))
    # halo: broken gold ring with crystals, floating behind the head
    hc = np.array([0, 1.505, -.175])
    for i, (a0, a1) in enumerate(((.12, 1.30), (1.84, 3.02), (3.40, 4.45), (4.98, 6.03))): a = np.linspace(a0, a1, 24); V, F, U = tube(np.c_[np.cos(a) * .150, np.sin(a) * .150, 0 * a], lambda t: .0052 * np.sin(np.pi * np.clip(t, .06, .94)), (0, 0, 1), 6); k.prop(f'halo{i}', V, F, U, hc, HEAD)
    V, F, U = torus(.112, .0016, 48, 5); k.prop('halor', V, F, U, hc, HEAD, 'Glow')
    for i in range(7): z = np.pi / 2 + (i - 3) * .42; l = (.050, .062, .074, .100, .074, .062, .050)[i]; V, F, U = gem(.0085, l * .5, .0075); Z = np.array([[np.sin(z), np.cos(z), 0], [-np.cos(z), np.sin(z), 0], [0, 0, 1]]); k.prop(f'shard{i}', V, F, U, hc + [np.cos(z) * .186, np.sin(z) * .186, 0], HEAD, 'Glow' if i % 2 else 'Gold', R=Z, crisp=20)
    for sg in (1, -1):
        p = k.shell((sg * 58, 1.515, .030)); R = basis(p - C0)
        for i in range(3): z = (i - 1) * .55 - sg * .5; Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]]); V, F, U = gem(.0075, .030, .006); k.prop(f'orn{sg}{i}', V, F, U, p + R @ Z @ np.array([0, .024, 0]), HEAD, R=R @ Z, crisp=20)
        V, F, U = ball(.0075); k.prop(f'orb{sg}', V, F, U, p, HEAD, 'Glow')


def chae(k):
    """The heroine, a travelling locksmith: rose hair tied into two key-ring loops, ivory half coat, teal culottes, a padlock at the back and keys at the hip."""
    def motif(k, A):
        for cell, n, col in (('main', 3, '#d98a5c'), ('second', 3, '#e7b98a'), ('skirt', 4, '#e7b98a')):
            q = View(A, *CELLS[cell])
            for i in range(n):
                cx = (i + .5) / n; cy = .80; q.ell(cx, cy - .045, .026, .026, col, .9, 1); q.poly([(cx - .012, cy - .035), (cx + .012, cy - .035), (cx + .024, cy + .05), (cx - .024, cy + .05)], col, .9, 1)
                q.line([(cx - .10, cy + .09), (cx - .03, cy + .09), (cx - .03, cy + .065), (cx + .03, cy + .065), (cx + .03, cy + .09), (cx + .10, cy + .09)], 4, col, .85)
    k.cloth(dict(main=['#f8f0e4', '#ecdccb', '#cfb5a2'], second=['#1f6a68', '#165152', '#0e3a3d'], skirt=['#1d6362', '#144a4c', '#0c3236'], dark=['#2c2230', '#1d1722'], light=['#fbf5ec', '#e2d2c4'], accent=['#e8607f', '#b43a5c'], trim=['#e0a070', '#a8653c'], sleeve=['#f5ebdd', '#e3c9b6'], stock=['#33283a', '#221a28'], boot=['#8f4a34', '#6b3526', '#48231a'], strap=['#a8663f', '#6d3f28'], plain=['#d8a9a0', '#a87c78']), dict(main=('#d98a5c', 8), second=('#e7b98a', 6), skirt=('#e7b98a', 7), sleeve=('#d98a5c', 6)), motif)
    k.gold(['#ffe0c2', '#e2a274', '#b06a42', '#6b3a24']); k.glow('#ff5f92')
    common(k, shaft=.33, shaft_off=lambda v: np.interp(v, [0, .12, .8, 1], [.020, .011, .008, .009])); hands(k, cell='dark'); upper(k, 'dark', x1=.20, neck=1.272)
    k.band('vest', *CLOSED, 1.165, .90, lambda v: .006 + .002 * v, 'second'); k.band('waist', *CLOSED, .985, .925, .0125, 'strap', nv=5); k.band('waistt', *CLOSED, .992, .980, .0145, 'trim', nv=4)
    k.leg('culotte', .770, .575, lambda v: np.interp(v, [0, .3, 1], [.008, .022, .042]), 'skirt', nv=18); k.band('culw', *CLOSED, .930, .755, lambda v: .010 + .016 * v ** 1.4, 'skirt', nv=10); k.layer('culseat', lambda q: (q[..., 1].min(1) > .69) & (q[..., 1].max(1) < .86) & (abs(q[..., 0]).max(1) < .2), .012, 'second')
    k.leg('garter', .545, .520, .0075, 'accent', nv=4)
    # cropped coat with one long tail on the left
    k.band('coat', 16, 344, lambda d: 1.182 - .02 * abs(np.cos(np.radians(d))), lambda d: 1.000 + .035 * np.cos(np.radians(d)), lambda v: .0125 + .013 * v ** 2, 'main', th=.0045); k.layer('coatsh', lambda q: (q[..., 1].min(1) > 1.150) & ((abs(q[..., 0]).min(1) > .040) | (q[..., 2].max(1) < -.01)) & (abs(q[..., 0]).max(1) < .24) & (q[..., 1].max(1) < 1.262), .0088, 'main')
    k.skirt('tail', 62, 236, .985, lambda d: .34 + .30 * smooth(70, 190, d), .40, 'main', chains=7, joints=5, off=.018, nu=65, nv=22); k.skirt('sash', -62, -22, .975, .52, .34, 'accent', chains=3, joints=4, nu=13, off=.018)
    k.sleeve('slv', .150, .330, lambda v: .008 + .020 * np.sin(np.pi * np.clip(v, 0, 1) * .8), 'sleeve', nv=14, th=.004); k.sleeve('slvt', .312, .338, .020, 'trim', nv=4, th=.004); k.sleeve('fore2', .33, .49, .003, 'dark'); k.sleeve('brace', .400, .470, .008, 'boot', nv=6, th=.004)
    k.cape('capelet', -172, -8, 1.256, 1.070, .195, 'second', chains=5, nu=37, long=lambda d: .06 * smooth(-60, -150, d)); k.collar('collar', 1.230, 1.300, .064, .086, 'second', 26, 334, th=.004); k.collar('collart', 1.292, 1.303, .083, .088, 'trim', 26, 334, th=.005)
    # keyhole brooch, ribbon
    p = np.array([0, 1.222, .080]); V, F, U = torus(.0165, .0035, 22, 6); k.prop('broo', V, F, U, p, CHEST); V, F, U = ball(.0062); k.prop('brok', V, F, U, p + [0, .003, .002], CHEST, 'Glow'); V, F, U = extrude([(-.0022, 0), (.0022, 0), (.0048, -.012), (-.0048, -.012)], .003); k.prop('brok2', V, F, U, p + [0, .001, .003], CHEST, 'Glow', crisp=30)
    for i, sg in enumerate((1, -1)): q = np.array([[sg * .016 * t * 2.4, 1.206 - .085 * t, .080 + .022 * t] for t in np.linspace(0, 1, 7)]); V, F, U = lock(q, lambda t: .008 + .010 * t, .003, (0, 0, 1)); k.prop(f'rib{sg}', V, F, k.uvc('accent', len(V)), (0, 0, 0), CHEST, 'Cloth_Main')
    # a key: bow, shaft and two teeth, standing on its tip
    def key(nm, pos, bone, R, s=1., gl=False):
        V, F, U = torus(.0150, .0036, 20, 6); k.prop(nm + 'a', V * s, F, U, pos + R @ np.array([0, .034 * s, 0]), bone, R=R); V, F, U = extrude([(-.0028, -.042), (.0028, -.042), (.0028, .020), (-.0028, .020)], .005); k.prop(nm + 'b', V * s, F, U, pos, bone, R=R, crisp=30)
        for j, (y, l) in enumerate(((-.040, .015), (-.026, .010))): V, F, U = extrude([(0, 0), (l, 0), (l, .008), (0, .008)], .004); k.prop(f'{nm}t{j}', V * s, F, U, pos + R @ np.array([0, y * s, 0]), bone, 'Glow' if gl and j == 0 else 'Gold', R=R, crisp=30)
    # ring of keys on the right hip
    o = k.c.T(-70, .930, .034); Rh = basis(o - k.c.T(-70, .930, 0)); V, F, U = torus(.030, .0030, 26, 6); k.prop('hring', V, F, U, o - [0, .026, 0], HIPS, R=Rh)
    for i, a in enumerate((-.5, -.12, .26, .6)): Z = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); key(f'hk{i}', o + Rh @ (Z @ np.array([0, -.088, .004 * (i - 1.5)])) - [0, .008, 0], HIPS, Rh @ Z, .9 + .12 * (i % 2), i == 2)
    # padlock on the back of the belt
    o = k.c.T(180, .945, .032); Rb = basis((0, 0, -1)); V, F, U = extrude([(-.034, -.026), (.034, -.026), (.038, .008), (.026, .024), (-.026, .024), (-.038, .008)], .022, bevel=.004); k.prop('lockb', V, F, U, o, HIPS, R=Rb, crisp=30); a = np.linspace(0, np.pi, 16); V, F, U = tube(np.c_[np.cos(a) * .021, .020 + np.sin(a) * .030, 0 * a], .0052, (0, 0, 1), 8); k.prop('locks', V, F, U, o, HIPS, R=Rb); V, F, U = ball(.007); k.prop('lockk', V, F, U, o + [0, .002, -.014], HIPS, 'Glow')
    # hair: fringe swept from a low left parting, chin locks, nape bob
    k.scalp(side=1.420, nape=1.332); B = lambda n, p, w, i, **o: k.lk(n, p, w, .0078, i, 'bang', front=True, **o)
    B('b1', [(22, 1.560, .004), (2, 1.545, .017), (-18, 1.500, .022), (-34, 1.446, .015)], .024, 0); B('b2', [(20, 1.561, .004), (10, 1.545, .017), (-3, 1.500, .021), (-14, 1.440, .015)], .023, 1); B('b3', [(24, 1.560, .004), (22, 1.542, .016), (12, 1.495, .020), (4, 1.443, .015)], .021, 2); B('b4', [(26, 1.560, .004), (34, 1.538, .014), (34, 1.490, .018), (26, 1.438, .014)], .020, 3); B('b5', [(24, 1.560, .003), (-10, 1.538, .015), (-38, 1.490, .019), (-52, 1.412, .013)], .023, 1); B('b6', [(30, 1.560, .003), (46, 1.530, .013), (50, 1.480, .016), (48, 1.408, .012)], .021, 2)
    k.lk('ahoge', [(18, 1.562, .003), (6, 1.590, .030), (-16, 1.592, .040), (-30, 1.572, .034)], .010, .006, 1, prof=((0, .3, .7, 1), (.5, 1, .8, 0)), safe=False)
    for sg in (1, -1):
        k.lk(f'side{sg}', [(sg * 34, 1.555, .003), (sg * 62, 1.505, .016), (sg * 68, 1.42, .018), (sg * 60, 1.330, .012), [sg * .072, 1.262, .066]], .023, .010, 1, chain=2, q0=.55, stiff=2.1); k.lk(f'ear{sg}', [(sg * 58, 1.550, .003), (sg * 86, 1.500, .016), (sg * 92, 1.42, .018), (sg * 88, 1.330, .010)], .028, .011, 2)
        # the loop: out behind the ear, round and back in, held by a copper ring
        z = np.linspace(-.35, 2 * np.pi - .55, 26); c0 = np.array([sg * .150, 1.350, -.045]); P_ = np.c_[c0[0] - sg * np.cos(z) * .050, c0[1] + np.sin(z) * .082 - .004, c0[2] - np.cos(z) * .010 + .012 * np.sin(z)]; P_[:4] = P_[:4] * .8 + np.array([sg * .092, 1.405, -.040]) * .2
        k.lk(f'loop{sg}', [[*q] for q in P_[::3]] + [[*P_[-1]]], .019, .013, 0, n=34, up=(0, 0, 1), safe=False, prof=((0, .1, .5, .9, 1), (.75, 1, 1, .95, .7))); q = np.array([sg * .101, 1.392, -.043]); V, F, U = torus(.0185, .0060, 20, 8); k.prop(f'ring{sg}', V, F, U, q, HEAD, R=basis((sg, .25, -.2)))
        k.lk(f'rib{sg}', [[*q], [sg * .118, 1.330, -.050], [sg * .124, 1.215, -.040], [sg * .112, 1.080, -.026]], .017, .009, 3, chain=3, q0=.2, up=(sg, 0, 0), safe=False); V, F, U = gem(.0085, .017, .0085); k.prop(f'drop{sg}', V, F, U, q + [sg * .010, -.030, .012], HEAD, 'Glow', crisp=20)
    for j, a in enumerate((-180, -154, -128, -108, 108, 128, 154)): k.lk(f'bk{j}', [(a, 1.552, .003), (a, 1.50, .016), (a, 1.41, .022), (a * .98, 1.318 - .008 * (j % 2), .017)], .036, .012, j)
    for j, a in enumerate((-142, -110, 110, 142, 180)): k.lk(f'bn{j}', [(a, 1.50, .010), (a, 1.42, .015), (a, 1.35, .012), (a, 1.288, .005)], .029, .010, j + 1)
    # one great key through the hair
    p = k.shell((-128, 1.512, .034)); d = nrm(np.array([-.75, .55, .30])); f = nrm(np.array([-.35, .15, -1.])); key('pin', p, HEAD, basis(f, d), 1.75, True)


SPEC = dict(
    chae=dict(f=chae, title='Chaewoon', seed=21, hair=('#8a3350', '#e58aa0', '#ffe3e0'), tip='#ffc9a8', ink='#3a1626', iris=['#0c3b3c', '#13706c', '#25a795', '#7fe3c4', '#e6fff0'], pupil='key', lid=.04, browk=.25, eye=.0008, shade=(.70, .60, .66)),
    yurian=dict(f=yurian, title='Yurian', seed=11, hair=('#5a6d92', '#a9bcd8', '#eef6ff'), tip='#7fd0dc', ink='#1c2338', iris=['#0f3a4a', '#17697c', '#2fb3bd', '#7fe6df', '#d9fff4'], pupil='clock', lid=.10, eye=.0010),
    ria=dict(f=ria, title='Ria', seed=5, hair=('#b98a4c', '#f0d594', '#fff8dc'), tip='#8fdcb0', ink='#4a2c1c', iris=['#1e4a2a', '#2f7d3c', '#63b84a', '#b6e06a', '#f4ffb8'], pupil='round', lid=.0, browk=.0, eye=-.0045, shade=(.66, .66, .62)),
    kaela=dict(f=kaela, title='Kaela', seed=8, hair=('#0e1b2c', '#1f3f5c', '#5fb0cc'), tip='#2a9ab4', ink='#0c1420', iris=['#0b2350', '#1546a0', '#2b86e0', '#6fd0ff', '#dff8ff'], pupil='slit', lid=.14, browk=.55, eye=.0030, shade=(.55, .60, .74)),
    theon=dict(f=theon, title='Theon', seed=2, hair=('#8f3d14', '#ee8434', '#ffd58a'), tip='#fff0c0', ink='#3a1a10', iris=['#6a3a00', '#c07a00', '#f0b41c', '#ffe25a', '#fffbd0'], pupil='gear', lid=.02, browk=.50, eye=.0020, shade=(.64, .60, .66)),
    serein=dict(f=serein, title='Serein', seed=4, hair=('#a99ac8', '#e9e2f6', '#ffffff'), tip='#ffe9b0', ink='#453a62', iris=['#6a4a10', '#b88420', '#f0c040', '#ffe88a', '#ffffff'], pupil='star', lid=.08, browk=-.1, eye=-.0025, shade=(.74, .68, .84)))


def main(base, wd, out, who):
    S = SPEC[who]; k = start(base, wd, S); S['f'](k); k.finish(); c = k.c; c.skirtch = []; p_vrm.finish(c, wd, 9); m = c.m; m.springs = [s for s in m.springs if s['roots']]; m.meta['title'] = S['title']; m.meta.pop('texture', None); print(who, m.export(out))


if __name__ == '__main__': main(*sys.argv[1:5])
