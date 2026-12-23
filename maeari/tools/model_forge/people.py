"""Original human cast: normal adult/teen proportions, rigged, with drawn faces."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from forge import Group, face_patch, write_glb
S = lambda t, p=0: np.sin(2*np.pi*(t+p))
ease = lambda t: t*t*(3-2*t)
def keys(t, ks):
    """piecewise smooth interpolation: ks=[(t,value)...]"""
    for (a, x), (b, y) in zip(ks, ks[1:]):
        if t <= b: return np.array(x, float)+(np.array(y, float)-np.array(x, float))*ease((t-a)/max(b-a, 1e-6))
    return np.array(ks[-1][1], float)

BONES = {'root': (None, (0, 0, 0)), 'hips': ('root', (0, .92, 0)), 'spine': ('hips', (0, 1.04, 0)), 'chest': ('spine', (0, 1.2, 0)),
         'neck': ('chest', (0, 1.4, -.01)), 'head': ('neck', (0, 1.47, 0)), 'cape': ('chest', (0, 1.34, -.1)), 'cape2': ('cape', (0, 1.05, -.16)),
         'hairb': ('head', (0, 1.52, -.09))}
for s, t in ((1, 'L'), (-1, 'R')):
    BONES.update({f'arm{t}': ('chest', (.165*s, 1.355, -.01)), f'fore{t}': (f'arm{t}', (.265*s, 1.125, -.015)), f'hand{t}': (f'fore{t}', (.345*s, .9, .01)),
                  f'leg{t}': ('hips', (.085*s, .89, 0)), f'shin{t}': (f'leg{t}', (.095*s, .49, .005)), f'foot{t}': (f'shin{t}', (.1*s, .09, -.02))})

def face_png(path, iris, brow, skin='#d98f7a', closed=False, old=False):
    N = 1024; im = Image.new('RGBA', (N, N), (70, 45, 45, 0)); d = ImageDraw.Draw(im)
    for sx in (-1, 1):
        X = lambda x: N/2+sx*x*N; cx, cy = .205, .47
        def poly(pts, fill): d.polygon([(X(x), y*N) for x, y in pts], fill=fill)
        def ell(x, y, rx, ry, fill): d.ellipse([min(X(x-rx), X(x+rx)), (y-ry)*N, max(X(x-rx), X(x+rx)), (y+ry)*N], fill=fill)
        ang = np.linspace(0, 2*np.pi, 60)
        if closed:
            d.line([(X(cx+.085*np.cos(a)), (cy+.02+.03*np.sin(a))*N) for a in np.linspace(.1, np.pi-.1, 24)], fill=(60, 38, 42, 255), width=15)
        else:
            white = [(cx+.092*np.cos(a), cy+(.062 if np.sin(a) > 0 else .078)*np.sin(a)) for a in ang]
            mask = Image.new('L', (N, N), 0); ImageDraw.Draw(mask).polygon([(X(x), y*N) for x, y in white], fill=255)
            eye = Image.new('RGBA', (N, N), (250, 248, 246, 255)); e = ImageDraw.Draw(eye)
            def ee(x, y, rx, ry, c): e.ellipse([min(X(x-rx), X(x+rx)), (y-ry)*N, max(X(x-rx), X(x+rx)), (y+ry)*N], fill=c)
            r, g, b = [int(iris[i:i+2], 16) for i in (1, 3, 5)]
            e.rectangle([0, (cy-.08)*N, N, (cy-.035)*N], fill=(214, 210, 222, 255))
            for i in range(26):
                k = i/25; ee(cx-.004, cy+.022*k, .056*(1-.55*k), .076*(1-.5*k), tuple(int(c*(.38+.85*k)) if c*(.38+.85*k) < 255 else 255 for c in (r, g, b))+(255,))
            ee(cx-.004, cy, .024, .034, (24, 18, 30, 255))
            e.ellipse([X(cx)-.040*N, (cy-.056)*N, X(cx)-.008*N, (cy-.018)*N], fill=(255, 255, 255, 255))
            e.ellipse([X(cx)+.014*N, (cy+.024)*N, X(cx)+.030*N, (cy+.042)*N], fill=(255, 255, 255, 230))
            im.paste(eye, (0, 0), mask)
            up = [(cx+.098*np.cos(a), cy-.082*np.sin(a)) for a in np.linspace(.12, np.pi-.05, 30)]
            for i in range(len(up)-1):
                d.line([(X(up[i][0]), up[i][1]*N), (X(up[i+1][0]), up[i+1][1]*N)], fill=(48, 32, 40, 255), width=int(24-11*i/29))
            poly([(cx+.085, cy-.03), (cx+.125, cy-.052), (cx+.095, cy+.004)], (48, 32, 40, 255))
            d.line([(X(cx+.055*np.cos(a)), (cy+.066*np.sin(a)+.002)*N) for a in np.linspace(.4, np.pi-.6, 14)], fill=(150, 92, 88, 255), width=6)
        bc = tuple(int(brow[i:i+2], 16) for i in (1, 3, 5))+(255,)
        poly([(cx-.095, cy-.142), (cx+.02, cy-.168), (cx+.115, cy-.142), (cx+.02, cy-.150), (cx-.095, cy-.122)], bc)
        bl = Image.new('RGBA', (N, N), (232, 120, 105, 0)); ImageDraw.Draw(bl).ellipse([X(cx+.04)-.07*N, .585*N, X(cx+.04)+.07*N, .645*N], fill=(232, 120, 105, 95))
        im.alpha_composite(bl.filter(ImageFilter.GaussianBlur(22)))
        if old: d.line([(X(.12), .64*N), (X(.165), .70*N)], fill=(150, 95, 80, 170), width=6)
    d.line([(N*(.5+.062*np.cos(a)), N*(.752+.018*np.sin(a))) for a in np.linspace(.15, np.pi-.15, 24)], fill=(142, 66, 62, 255), width=10)
    im.resize((512, 512), Image.LANCZOS).save(path)

def wrap(g, y, off=.004, n=28, a0=0., a1=2*np.pi):
    """points around the cloth surface at height y, so trims sit on the garment"""
    from forge import group_sdf
    A = np.linspace(a0, a1, n+1); R = np.full(n+1, .34); D = np.stack([np.sin(A), np.zeros(n+1), np.cos(A)], 1)
    for _ in range(40): R -= np.clip(group_sdf(g, D*R[:, None]+[0, y, 0]), -.03, .03)*.8
    return D*(R+off)[:, None]+[0, y, 0]
def build(o):
    sk, h1, h2, coat, coat2, trim, pants, boots = (o[k] for k in ('skin', 'hair', 'hair2', 'coat', 'coat2', 'trim', 'pants', 'boots'))
    w = o.get('w', 1.0); G = []
    head = Group('skin', sk, k=.03, res=.0055, mat='skin')
    head.ell((0, 1.565, -.004), (.077, .092, .09), 'head').ell((0, 1.515, .02), (.058, .058, .062), 'head').ell((0, 1.476, .05), (.021, .017, .021), 'head')
    head.cap((0, 1.40, -.012), (0, 1.5, -.012), .037, .036, 'neck')
    clean = Group('f', sk, k=.03); clean.parts = list(head.parts)
    head.ell((0, 1.523, .083), (.007, .012, .011), 'head')
    for s in (1, -1): head.ell((.077*s, 1.54, -.008), (.012, .026, .018), 'head')
    G.append(head)
    hands = Group('hands', sk, k=.012, res=.0055, mat='skin')
    for s, t in ((1, 'L'), (-1, 'R')):
        b = f'hand{t}'; hands.cap((.33*s, .945, .003), (.35*s, .885, .012), .021, .024, b)
        for i, dz in enumerate((-.02, -.006, .008, .021)): hands.chain([(.352*s, .875, .012+dz), (.361*s, .838, .018+dz), (.352*s, .806, .024+dz)], [.0105, .0095, .008], b)
        hands.chain([(.338*s, .90, .03), (.330*s, .868, .052), (.332*s, .845, .058)], [.011, .01, .008], b)
    G.append(hands)
    # --- clothing ---
    leg = Group('pants', pants, k=.03, res=.01)
    for s, t in ((1, 'L'), (-1, 'R')):
        leg.cap((.08*s, .90, 0), (.093*s, .5, .008), .083*w, .058, f'leg{t}').cap((.093*s, .5, .008), (.099*s, .2, -.012), .057, .05, f'shin{t}')
    leg.ell((0, .92, 0), (.135*w, .09, .1), 'hips'); G.append(leg)
    bt = Group('boots', boots, k=.025, res=.009)
    for s, t in ((1, 'L'), (-1, 'R')):
        bt.cap((.099*s, .27, -.012), (.1*s, .09, -.018), .058, .046, f'shin{t}').cap((.1*s, .055, -.03), (.104*s, .045, .1), .047, .04, f'foot{t}')
    G.append(bt)
    cf = Group('cuffs', trim, k=.01, res=.008)
    for s, t in ((1, 'L'), (-1, 'R')):
        cf.tor((.099*s, .275, -.012), .055, .012, f'shin{t}').tor((.332*s, .935, .002), .028, .011, f'fore{t}', (0, 0, 18*s))
    cf.tor((0, 1.413, -.012), .054, .015, 'chest', (12, 0, 0)); G.append(cf)
    body = Group('coat', coat, coat2, k=.05, res=.01)
    body.ell((0, 1.24, -.004), (.142*w, .15, .098), 'chest').cap((-.125, 1.345, -.01), (.125, 1.345, -.01), .058, bone='chest').ell((0, 1.07, 0), (.118*w, .13, .09), 'spine')
    hem = o.get('hem', .80)
    body.chain([(0, 1.0, 0), (0, .9, 0)], [.115*w, .135*w], 'hips')
    n = 20
    for i in range(n):
        a = 2*np.pi*(i+.5)/n; x, z = np.sin(a), np.cos(a)
        if o.get('open') and abs(x) < .2 and z > 0: continue
        body.cap((x*.085*w, .97, z*.06), (x*(.145+.10*(.9-hem))*w, hem, z*(.115+.10*(.9-hem))), .046, .02, 'hips' if abs(z) > .5 and hem > .75 else ('legL' if x > 0 else 'legR') if hem < .75 else 'hips')
    G.append(body)
    sl = Group('sleeve', o.get('sleeve', coat), k=.03, res=.009)
    for s, t in ((1, 'L'), (-1, 'R')):
        sl.cap((.15*s, 1.352, -.01), (.262*s, 1.13, -.014), .054, .044, f'arm{t}').cap((.262*s, 1.13, -.014), (.328*s, .945, .002), .045, .038+o.get('bell', 0), f'fore{t}')
    G.append(sl)
    belt = Group('belt', o.get('belt', '#5b3c2c'), k=.008, res=.008); P = wrap(body, .985, .003)
    for q, r in zip(P, P[1:]): belt.cap(q, r, .015, bone='hips')
    bz = P[0][2]
    det = Group('detail', trim, k=.003, res=.0075)
    for q, r in zip(*(lambda H: (H, H[1:]))(wrap(body, max(hem+.012, .5), .0, 40))):
        if np.linalg.norm(q-r) < .09: det.cap(q, r, .008, bone='hips' if hem > .75 else 'legL' if q[0] > 0 else 'legR')
    if not o.get('plain'):
        L = [wrap(body, y, .001, 2, .30 if y > 1.3 else .16, .5)[0] for y in np.linspace(1.375, hem+.03, 14)]
        for q, r in zip(L, L[1:]): det.cap(q, r, .0075, bone='chest' if q[1] > 1.13 else 'spine' if q[1] > 1.0 else 'hips')
        for q in L[1:6:2]: det.ell(q+np.array([-.022, 0, .003]), .010, 'chest')
    G.append(det)
    belt.ell((.13*w, .93, .05), (.034, .045, .03), 'hips'); G.append(belt)
    metal = Group('metal', '#e9c46a', k=.004, res=.005, mat='metal')
    # tuning fork worn at the hip: the tool of the tuners
    metal.cap((-.142*w, .95, .055), (-.15*w, .87, .06), .007, bone='hips').chain([(-.15*w-.016, .79, .06), (-.15*w-.016, .855, .06), (-.15*w, .872, .06), (-.15*w+.016, .855, .06), (-.15*w+.016, .79, .06)], [.006]*5, 'hips')
    metal.ell((0, .985, bz+.012), (.02, .018, .009), 'hips'); G.append(metal)
    if o.get('scarf'):
        sc = Group('scarf', o['scarf'], o.get('scarf2'), k=.03, res=.009)
        for i in range(16):
            a, b = 2*np.pi*i/16, 2*np.pi*(i+1)/16; e = lambda q: (np.sin(q)*.075, 1.405+.022*np.cos(q+2.6), np.cos(q)*.068-.004)
            sc.cap(e(a), e(b), .034, bone='chest')
        sc.chain([(.05, 1.39, -.07), (.075, 1.24, -.135), (.085, 1.07, -.165), (.07, .93, -.19)], [.03, .036, .042, .03], ['cape', 'cape', 'cape2']); G.append(sc)
    if o.get('mantle'):
        mt = Group('mantle', o['mantle'], o.get('mantle2'), k=.03, res=.011)
        for i in range(26):
            a = 2*np.pi*i/26; x, z = np.sin(a), np.cos(a); e = 1.235-.05*(z < -.3)
            mt.chain([(x*.07, 1.405, z*.06-.01), (x*.185, 1.352, z*.105-.01), (x*.235, e, z*.145-.012)], [.024, .024, .015], 'chest')
        G.append(mt)
    if o.get('cape'):
        cp = Group('cape', o['cape'], o.get('cape2'), k=.035, res=.012)
        for i in range(22):
            a = np.radians(80+200*i/21); x, z = np.sin(a), np.cos(a)
            cp.chain([(x*.12, 1.36, z*.08-.01), (x*.2, 1.12, z*.15-.02), (x*.25, .84, z*.21-.03), (x*.27, .60, z*.24-.04)], [.034, .024, .021, .016], ['cape', 'cape2', 'cape2'])
        G.append(cp)
    # --- hair ---
    hr = Group('hair', h1, h2, k=.02, res=.0065, mat='hair')
    hr.ell((0, 1.592, -.022), (.089, .083, .092), 'head')
    if o.get('bald'): hr.parts = []; hr.ell((0, 1.53, -.055), (.086, .045, .055), 'head')
    st = o['style']; B = 'head'
    if not o.get('bald'):
        bang = {'short': [(-.066, 1.548), (-.045, 1.556), (-.018, 1.562), (.012, 1.552), (.04, 1.562), (.066, 1.545)], 'side': [(-.07, 1.52), (-.052, 1.548), (-.022, 1.575), (.02, 1.582), (.052, 1.56), (.072, 1.52)],
                'long': [(-.07, 1.50), (-.045, 1.553), (-.015, 1.558), (.015, 1.558), (.045, 1.553), (.07, 1.50)]}.get(st, [(-.066, 1.55), (-.03, 1.566), (.01, 1.56), (.05, 1.558)])
        for x, y in bang:
            hr.chain([(x*.35, 1.662, .015), (x*.85, 1.622, .072), (x*1.06, y, .097-abs(x)*.55)], [.02, .022, .004], B)
        for s in (1, -1): hr.chain([(.06*s, 1.62, .02), (.085*s, 1.57, .012), (.082*s, 1.50 if st != 'long' else 1.42, .022)], [.024, .018, .004], B)
    if st == 'short':
        for x, y, z in [(-.05, 1.70, -.02), (.0, 1.715, -.03), (.055, 1.695, -.03), (-.075, 1.665, -.075), (.08, 1.66, -.07), (0, 1.67, -.125), (-.05, 1.53, -.115), (0, 1.505, -.115), (.05, 1.53, -.115), (-.085, 1.60, -.09), (.085, 1.60, -.09)]:
            hr.cap((x*.6, 1.6+(y-1.6)*.55, -.02+(z+.02)*.6), (x*1.12, y, z*1.05), .032, .004, B)
    elif st == 'side':
        for i in range(7):
            x = -.066+.022*i; hr.chain([(x, 1.6, -.075), (x*1.15, 1.51, -.1), (x*1.05, 1.43+.012*(i % 2), -.092)], [.028, .024, .005], ['head', 'hairb'])
    elif st == 'long':
        for i in range(8):
            x = -.077+.022*i; hr.chain([(x, 1.6, -.07), (x*1.2, 1.46, -.1), (x*1.25, 1.28, -.125), (x*.9, 1.12+.02*(i % 3), -.125)], [.028, .026, .022, .004], ['head', 'hairb', 'hairb'])
    elif st == 'bun':
        hr.ell((0, 1.655, -.105), (.044, .042, .042), B)
        for i in range(5): hr.cap(((i-2)*.03, 1.56, -.08), ((i-2)*.02, 1.49, -.095), .026, .008, B)
    elif st == 'tail':
        hr.chain([(0, 1.62, -.1), (.02, 1.60, -.17), (.03, 1.45, -.2), (.015, 1.30, -.185)], [.028, .034, .028, .004], ['head', 'hairb', 'hairb'])
    if o.get('beard'):
        for i in range(7):
            x = (i-3)*.017; hr.chain([(x, 1.487, .062-abs(x)*.6), (x*.8, 1.44, .066-abs(x)*.4), (x*.4, 1.385+abs(x), .058)], [.013, .014, .004], B)
    G.append(hr)
    if o.get('hat'):
        ht = Group('hat', o['hat'], k=.02, res=.009)
        ht.ell((0, 1.655, -.02), (.10, .065, .105), 'head').ell((0, 1.625, -.015), (.19, .012, .19), 'head', (6, 0, 0)); G.append(ht)
    bi = {b: i for i, b in enumerate(BONES)}
    from forge import mesh_group
    for g in G:
        if g.name in ("pants", "coat", "sleeve", "scarf", "cape", "boots", "hair", "cuffs"): g.res *= 1.3
    M = [mesh_group(g, bi) for g in G]
    M.append(face_patch(clean, 'head', (-.082, .082, 1.445, 1.609), .16, bi, 'face_'+o['id']))
    return M

DOWN = 21  # brings arms from the modelling pose to the sides
def base(**k):
    p = {'armL': (0, 0, -DOWN), 'armR': (0, 0, DOWN), 'foreL': (-14, 0, 0), 'foreR': (-14, 0, 0)}
    for b, v in k.items(): p[b] = tuple(np.array(p.get(b, (0, 0, 0)))+np.array(v))
    return p
def idle(t):
    s = S(t); return base(chest=(1.2*s, 0, 0), head=(-1*s, 2*S(t, .1), 0), armL=(2, 0, .9*s), armR=(2, 0, -.9*s), cape=(3+1.5*S(t, .2), 0, 0), cape2=(2*S(t, .3), 0, 0), hairb=(1.5*S(t, .3), 0, 0)), {'hips': (0, .004*s, 0)}
def gait(A, K, lean, bob, arm, elbow):
    def f(t):
        s = S(t); r = base(hips=(lean*.4, 5*s, 2*s), chest=(lean*.6, -9*s, 0), head=(-lean*.7, 4*s, 0),
            legL=(-A*s-lean*.4, 0, 0), legR=(A*s-lean*.4, 0, 0), shinL=(6+K*max(0, S(t, .27)), 0, 0), shinR=(6+K*max(0, S(t, .77)), 0, 0),
            footL=(-8*S(t, .1), 0, 0), footR=(8*S(t, .1), 0, 0), armL=(arm*s, 0, 0), armR=(-arm*s, 0, 0), foreL=(-elbow, 0, 0), foreR=(-elbow, 0, 0),
            cape=(8+lean*1.6+3*S(2*t), 0, 3*s), cape2=(6+lean+5*S(2*t, .2), 0, 0), hairb=(5+lean*.8+5*S(2*t, .15), 0, 0))
        return r, {'hips': (0, bob*(abs(S(t))-.75), 0)}
    return f
def cast(t):
    u = keys(t, [(0, 0), (.3, 1), (.7, 1), (1, 0)]); return base(armR=(-105*u, 0, 6*u), foreR=(-22*u, 0, 0), chest=(-5*u, -16*u, 0), head=(-3*u, 12*u, 0), armL=(18*u, 0, 0), legL=(-9*u, 0, 0), legR=(9*u, 0, 0), cape=(12*u+3, 0, 0)), {'hips': (0, -.015*u, 0)}
def joy(t):
    u = keys(t, [(0, 0), (.25, 1), (.75, 1), (1, 0)]); b = abs(S(t*1.5))*u
    return base(armL=(-150*u, 0, -8*u), armR=(-150*u, 0, 8*u), foreL=(-24*u, 0, 0), foreR=(-24*u, 0, 0), head=(-9*u, 0, 0), chest=(-6*u, 0, 0), shinL=(16*b, 0, 0), shinR=(16*b, 0, 0)), {'hips': (0, .06*b, 0)}
def talk(t):
    u = .5-.5*np.cos(2*np.pi*t); return base(armR=(-32*u, 0, 6*u), foreR=(-62*u, 18*u, 0), head=(3*S(2*t), 3*S(t), 0), chest=(1.5*S(t), 0, 0)), {}
CLIPS = {'idle-loop': (3.2, idle), 'walk-loop': (1.0, gait(27, 42, 3, .035, 24, 8)), 'run-loop': (.64, gait(47, 82, 13, .07, 46, 58)), 'cast': (1.2, cast), 'joy': (1.6, joy), 'talk-loop': (2.4, talk)}

D = dict(skin='#f6d3bd', boots='#4a3a3a', trim='#f1e6d0', pants='#3d4457')
CAST = {
 'naru_a': dict(D, hair='#3f5f6d', hair2='#233743', style='short', coat='#f2ead9', coat2='#d9cdb8', sleeve='#2f7f86', pants='#2f4252', trim='#e8a33d', scarf='#e8a33d', scarf2='#c9622f', boots='#6b4632', open=1, mantle='#2f7f86', mantle2='#1f5a68', iris='#2f9a94', brow='#2b434f'),
 'naru_b': dict(D, hair='#8a4b3a', hair2='#5a2b28', style='tail', coat='#2f6f78', coat2='#1f4c59', sleeve='#f2ead9', pants='#4b4250', trim='#e8a33d', scarf='#f0c25c', scarf2='#d9803f', boots='#5b3a30', w=.93, mantle='#f2ead9', mantle2='#d8c9ae', iris='#b8772f', brow='#5a2f28'),
 'haewon': dict(D, skin='#e9bb9b', hair='#ddd6e2', hair2='#a9a0bb', style='long', coat='#4a4470', coat2='#2f2b50', sleeve='#6a5f96', trim='#dcc37c', pants='#2c2a40', cape='#6b6198', cape2='#3c3566', hem=.46, mantle='#5a508c', mantle2='#463d74', w=.95, iris='#7a62c0', brow='#8c84a0', bell=.012),
 'dodam': dict(D, skin='#dba37c', hair='#2f2a33', hair2='#191620', style='side', coat='#c4502f', coat2='#943722', sleeve='#e9dcc4', pants='#4d4a3b', trim='#f3e2b0', boots='#3b3130', open=1, iris='#b5512c', brow='#231e26'),
 'elder': dict(D, skin='#e2b595', hair='#eeeae4', hair2='#c6bfb8', style='none', bald=1, beard=1, coat='#6f7d55', coat2='#4b573a', trim='#d8cfa6', hem=.40, pants='#4a4435', iris='#6b6048', brow='#ddd6cc', closed=1, old=1, w=1.05),
 'mira': dict(D, hair='#7a5a34', hair2='#513a21', style='bun', coat='#d98f8a', coat2='#b46666', sleeve='#f3e7da', trim='#fff3df', hem=.45, pants='#5d4a4a', iris='#6f8a3c', brow='#5b4228', w=.96),
 'fisher': dict(D, skin='#c98f68', hair='#4d3a2c', hair2='#33261d', style='short', hat='#d8b46c', coat='#4c7ea0', coat2='#315a78', sleeve='#dfe7e6', pants='#6d6250', trim='#e6dcc0', iris='#456a86', brow='#3a2b20', w=1.08),
 'child': dict(D, hair='#c08a3e', hair2='#8f6128', style='short', coat='#7fae6a', coat2='#5a8a4e', sleeve='#fff2d6', pants='#5b4a3d', trim='#e87a5d', iris='#8a5a2c', brow='#8a5e28'),
 'keeper': dict(D, skin='#eac3a6', hair='#5a6e8c', hair2='#38475f', style='tail', coat='#dfe3ea', coat2='#aab4c6', sleeve='#5f7ba3', pants='#38425a', trim='#7fd0d8', hem=.55, iris='#3c78b8', brow='#3d4c66', w=.95),
}
def make(name, out):
    o = dict(CAST[name], id=name); M = build(o)
    face_png(f'{out}/../textures/face_{name}.png', o['iris'], o['brow'], closed=o.get('closed', False), old=o.get('old', False))
    return write_glb(f'{out}/people/{name}.glb', M, BONES, CLIPS)
