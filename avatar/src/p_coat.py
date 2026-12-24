"""Sleeveless coat (yoke, collar, lapels, tails), detached sleeves, belts."""
import numpy as np
from scipy.ndimage import gaussian_filter
from rig import *; from paint import *; from geo import *
from p_body import sidx, square_ring, fix_out, GOLD_UV
import p_body

RECTS = dict(yoke=(0, 0, 1000, 900), tail=(1020, 0, 2048, 1400), short=(0, 920, 480, 2048), lining=(500, 920, 1000, 2048), lapelL=(1020, 1420, 1590, 1725), lapelR=(1020, 1735, 1590, 2040), collar=(1600, 1420, 2048, 1700), collarL=(1600, 1710, 2048, 1990))


def build(c, T, mot, cloth):
    m = c.m; mat = 'Cloth_Coat'; m.material(mat, f'{T}/coat.png', **cloth); A = Atlas(2048, '#2a282f'); A.rects = dict(RECTS); uv = A.uv; c.C = A; G = {}
    body = lambda V: c.W(V, drop=('Arm', 'Hand', 'Bust'))
    # ---- back yoke
    nu, nv = 27, 18; s = np.linspace(-1, 1, nu); v = np.linspace(0, 1, nv); P = np.zeros((nu, nv, 3))
    for i, q in enumerate(s):
        xa = lambda y: np.interp(y, [1.084, 1.12, 1.17, 1.22, 1.25], [.1165, .115, .112, .105, .090]); yt = np.interp(abs(q), [0, .35, .7, 1], [1.292, 1.284, 1.256, 1.228]); yb = 1.084 - .004 * abs(q); y = yb + (yt - yb) * v; x = q * xa(y)
        for j in range(nv):
            r = c.trunk.far([[x[j], y[j], -1.]], [[0, 0, 1.]], 'near')[0]; z = -1 + r if r == r else np.nan
            P[i, j] = (x[j], y[j], z)
    z = P[..., 2]; 
    for i in range(nu):
        bad = np.isnan(z[i]) | (z[i] > -.012); z[i, bad] = np.interp(v[bad], v[~bad], z[i, ~bad]) + .010 * np.clip(v[bad] - v[~bad].max(), 0, 1) * 8
    z = np.minimum(z, -.045 - .020 * (1 - np.abs(s[:, None]) ** 2) * (1 - v[None]) - .008 * (1 - v[None])); P[..., 2] = gaussian_filter(z, 1.3, mode='nearest') - .011
    V, F, U, N = sheet(P, .004, uv('yoke'), uv('lining'), flip=False); s0 = N[:nu * nv][:, 2].mean()
    if s0 > 0: V, F, U, N = sheet(P, .004, uv('yoke'), uv('lining'), flip=True)
    m.add('yoke', mat, V, F, U, body(V), N); G['yoke'] = P
    # ---- collar (one piece round the neck) and lapels
    inn = [(0, 1.318, -.052), (.022, 1.314, -.047), (.037, 1.302, -.026), (.046, 1.284, .002), (.062, 1.252, .037), (.080, 1.217, .062)]; out = [(0, 1.272, -.092), (.045, 1.273, -.089), (.088, 1.267, -.060), (.114, 1.254, -.016), (.128, 1.243, .012), (.137, 1.229, .030)]
    f = lambda L: [(-x, y, z) for x, y, z in L[:0:-1]] + L
    for nm, sg in (('collarR', -1), ('collarL', 1)):
        P = ruled([(x * sg, y, z) for x, y, z in inn], [(x * sg, y, z) for x, y, z in out], 22, 7); t = np.linspace(0, 1, 7); P[..., 1] += .007 * np.sin(np.pi * t)[None] ; P[:, :, 2] += .004 * np.sin(np.pi * t)[None] * np.linspace(-1, 1, 22)[:, None]
        G[nm] = P; V, F, U, N = sheet(P, .004, uv('collarL' if sg > 0 else 'collar'), uv('lining'), flip=sg < 0); chk = N[:154][:, 1].mean()
        if chk < 0: V, F, U, N = sheet(P, .004, uv('collarL' if sg > 0 else 'collar'), uv('lining'), flip=sg > 0)
        m.add(nm, mat, V, F, U, body(V), N)
    li = [(.082, 1.2195, .066), (.0975, 1.17, .083), (.105, 1.11, .092), (.108, 1.06, .082), (.108, 1.036, .068)]; lo = [(.147, 1.198, .046), (.143, 1.165, .046), (.137, 1.12, .047), (.128, 1.07, .047), (.1105, 1.034, .060)]
    for nm, sg in (('lapelR', -1), ('lapelL', 1)):
        P = ruled([(x * sg, y, z) for x, y, z in li], [(x * sg, y, z) for x, y, z in lo], 20, 6); P[..., 2] += .006 * np.sin(np.pi * np.linspace(0, 1, 6))[None]; G[nm] = P
        V, F, U, N = sheet(P, .004, uv(nm), uv('lining'))
        if N[:120][:, 2].mean() < 0: V, F, U, N = sheet(P, .004, uv(nm), uv('lining'), flip=True)
        m.add(nm, mat, V, F, U, body(V), N)
    # hanging side of the coat: dark outside, the red lining shows between lapel and corset
    P = ruled([(.106, 1.075, .064), (.121, 1.075, .024), (.122, 1.075, -.020), (.080, 1.075, -.062)], [(.095, .925, .066), (.112, .925, .032), (.113, .925, -.015), (.070, .925, -.056)], 18, 9); fl = gridN(P)[..., 0].mean() < 0; pl = uv('short'); pl = (pl[0] * .4 + pl[2] * .6, pl[1] * .8 + pl[3] * .2, pl[0] * .35 + pl[2] * .65, pl[1] * .75 + pl[3] * .25)
    V, F, U, N = sheet(P, .003, pl, uv('lining'), flip=fl); c.add2('coatside', mat, V, F, U, body(V), N)
    # side strip under the arm, joins yoke and lapel; red inside
    e = G['yoke'][-1]; a = [e[j] for j in (6, 4, 3, 1, 0)]; b = [(.128, 1.125, .036), (.127, 1.105, .038), (.125, 1.085, .040), (.122, 1.06, .044), (.110, 1.036, .056)]; P = ruled(a, b, 12, 7); t = np.linspace(0, 1, 7); P[..., 0] += .012 * np.sin(np.pi * t)[None]
    V, F, U, N = sheet(P, .003, uv('short'), uv('lining'))
    if N[:84][:, 0].mean() < 0: V, F, U, N = sheet(P, .003, uv('short'), uv('lining'), flip=True)
    U = np.where((N[:, :1] > -9) & (np.arange(len(U))[:, None] < 84), rect(np.tile([[.5, .2]], (len(U), 1)), uv('short')), U); c.add2('vestside', mat, V, F, U, body(V), N)
    # ---- long tails: one swept surface per side, front edge -> centre back
    top = lambda d, y, o: tuple(c.T(d, y, o))
    ctrl = [[top(43, .926, .018), (.174, .77, .038), (.232, .60, -.010), (.268, .352, -.075)],
            [top(66, .945, .015), (.206, .77, -.004), (.288, .61, -.060), (.330, .485, -.120)],
            [top(100, .965, .010), (.205, .78, -.070), (.275, .62, -.135), (.305, .500, -.185)],
            [top(125, .985, .008), (.172, .78, -.125), (.215, .60, -.180), (.236, .455, -.205)],
            [top(145, .990, .008), (.125, .78, -.140), (.155, .58, -.178), (.168, .352, -.192)],
            [top(160, .990, .008), (.080, .80, -.134), (.108, .68, -.158), (.120, .575, -.166)]]
    nu, nv = 46, 26; P = net(ctrl, nu, nv); u = np.linspace(0, 1, nu); v = np.linspace(0, 1, nv); n = gridN(P); n = n if n[nu // 3, nv // 2, 0] > 0 else -n
    P += n * (np.sin(u * np.pi * 7.0)[:, None] * .010 * smooth(.15, .9, v)[None] * np.sin(np.pi * np.clip(u * 1.02, 0, 1))[:, None] ** .5)[..., None]; G['tail'] = P
    ch = [m.chain(f'Tail_{k}_L', 'J_Bip_C_Hips', [P[int(round(sc * (nu - 1))), int(round(q * (nv - 1)))] for q in (.10, .34, .58, .80, 1.0)]) for k, sc in enumerate((0, .27, .55, .82))]
    for q in ch:
        for bn in q: pr, ps = m.bones[bn]; m.bone(swap(bn[:-0 or None]) if False else mirror_name(bn), mirror_name(pr), ps * [-1, 1, 1])
    fl = n[nu // 3, nv // 2, 0] * gridN(P)[nu // 3, nv // 2, 0] < 0; V, F, U, N = sheet(P, .004, uv('tail'), uv('lining'), flip=fl); gi = sidx(nu, nv); us, vs = np.repeat(u, nv)[gi], np.tile(v, nu)[gi]
    S = np.interp(us, (0, .27, .55, .82), (0, 1, 2, 3)); JW = c.netw(S, (vs - .10) / .24, [q[:4] for q in ch], 'J_Bip_C_Hips'); add_m(c, 'tail', mat, V, F, U, JW, N)
    c.tailP = P; c.tailch = ch
    # ---- short pointed back panels with red slit lining
    ctrl = [[(.002, 1.005, -.118), (.002, .915, -.136), (.026, .76, -.176), (.055, .600, -.196)], [(.045, 1.005, -.115), (.050, .915, -.133), (.075, .78, -.170), (.094, .643, -.190)], [(.088, 1.005, -.098), (.098, .915, -.112), (.116, .80, -.150), (.131, .688, -.172)]]
    yk = [min(c.T(d, 1.0, .009)[2] for d in (180, 160)), 0]; dz = yk[0] + .115; ctrl = [[(x, y - .004 * (w > .9), z + dz * w) for (x, y, z), w in zip(q, (1, .7, .25, 0))] for q in ctrl]
    nu, nv = 15, 18; P = net(ctrl, nu, nv); G['short'] = P; fl = gridN(P)[..., 2].mean() > 0; V, F, U, N = sheet(P, .004, uv('short'), uv('lining'), flip=fl); b = m.chain('BackPanel_L', 'J_Bip_C_Hips', [P[nu // 2, int(q * (nv - 1))] for q in (.12, .42, .72, 1.)])
    for bn in b: pr, ps = m.bones[bn]; m.bone(mirror_name(bn), mirror_name(pr), ps * [-1, 1, 1])
    vs = np.tile(np.linspace(0, 1, nv), nu)[sidx(nu, nv)]; add_m(c, 'backpanel', mat, V, F, U, c.chainw((vs - .12) / .295, b[:3], 'J_Bip_C_Hips'), N)
    # red facing along the slit: narrow strip just behind the inner edge
    E = P[0] + [0, 0, .003]; Q = np.stack([E + np.array([-.013, .000, .003]) * w for w in (0, .5, 1)], 0) + np.linspace(0, 1, nv)[None, :, None] * np.array([0, -.004, 0]); Q[..., 0] = np.maximum(Q[..., 0], .001); fl = gridN(Q)[..., 2].mean() > 0; ln = uv('lining'); V, F, U, N = sheet(Q, .002, (ln[0] * .52 + ln[2] * .48, ln[1], ln[0] * .5 + ln[2] * .5, ln[3]), flip=fl); vs = np.tile(np.linspace(0, 1, nv), 3)[sidx(3, nv)]; add_m(c, 'slitred', mat, V, F, U, c.chainw((vs - .12) / .295, b[:3], 'J_Bip_C_Hips'), N)
    # ---- belts
    D = c.D; bt = D.uv('belt')
    def belt(nm, pts, h, off, mirror=True, n=40):
        d = np.linspace(0, 1, n); q = np.array(pts, float); t = np.linspace(0, 1, len(q)); dg, yy = CubicSpline(t, q)(d).T; P = np.array([[c.T(a, y + e * h, off + .002 * (1 - (2 * k / 4 - 1) ** 2)) for k, e in enumerate(np.linspace(.5, -.5, 5))] for a, y in zip(dg, yy)]); fl = ((gridN(P) * (P - [0, 0, c.ZC]))[..., [0, 2]].sum()) < 0
        V, F, U, N = sheet(P, .0035, bt, flip=fl); JW = c.W(V, drop=('Arm', 'Hand', 'Bust', 'Leg')); (c.add2 if mirror else m.add)(nm, 'Cloth_Dress', V, F, U, JW, N) if not mirror else c.add2(nm, 'Cloth_Dress', V, F, U, JW, N)
    belt('beltback', [(94, 1.000), (137, 1.004), (180, 1.004), (223, 1.004), (266, 1.000)], .027, .0175, False); belt('belt1', [(33, .981), (60, .986), (88, .998), (112, 1.002)], .020, .010); belt('belt2', [(29, .951), (58, .932), (92, .908), (125, .900)], .024, .016)
    # brooch tab
    tab = np.array([[c.T(31.5 + 8.2 * a_ - 7.5 * b_, .9690 + .031 * a_ + .0060 * b_, .0165) for a_ in np.linspace(1, -1, 7)] for b_ in np.linspace(1, -1, 5)]); fl = gridN(tab)[..., 2].mean() < 0; V, F, U, N = sheet(tab, .005, D.uv('belt'), flip=fl); c.add2('beltab', 'Cloth_Dress', V, F, U, c.W(V, drop=('Arm', 'Hand', 'Bust', 'Leg')), N)
    sleeves(c, mat, cloth); paint(c, T, mot, G)
    sp = lambda m_, lg: (m_.spring('coat', [q[0] for q in ch] + [mirror_name(q[0]) for q in ch], 1.5, .05, .42, .015, lg), m_.spring('backpanel', [b[0], mirror_name(b[0])], 1.1, .2, .45, .012, ['Thigh_L', 'Thigh_R']), m_.spring('sleeve', [q[0] for q in c.slch] + [mirror_name(q[0]) for q in c.slch], .9, .18, .42, .01, ['Fore_L', 'Fore_R']))
    c.springs = getattr(c, 'springs', []) + [sp]


def mirror_name(b):
    if b is None: return None
    s = swap(b); 
    if s != b: return s
    if '_L_' in b or b.endswith('_L'): return b[:-1] + 'R'
    return b


def add_m(c, name, mat, V, F, U, JW, N, uvR=None, mesh='Body'):
    c.m.add(name + '_L', mat, V, F, U, JW, N, mesh); J = np.vectorize(mirror_name, otypes=[object])(JW[0]); f = np.array([-1, 1, 1.]); c.m.add(name + '_R', mat, V * f, np.asarray(F)[:, ::-1], U if uvR is None else uvR, (J, JW[1]), None if N is None else N * f, mesh)


def mbones(c, names):
    for bn in names: pr, ps = c.m.bones[bn]; c.m.bone(mirror_name(bn), mirror_name(pr), ps * [-1, 1, 1])


def sleeves(c, mat, cloth):
    """Detached sleeves in the arm frame (T-pose, arm along +X; +Y is the outer side once the arm hangs)."""
    m = c.m; L = c.L; sh, el, hd = [m.bones[f'J_Bip_L_{b}'][1] for b in ('UpperArm', 'LowerArm', 'Hand')]
    xs = [sh[0], el[0], hd[0], hd[0] + .05]; axis = lambda x: np.stack([x, np.interp(x, xs, [sh[1], el[1], hd[1], hd[1]]) + .0, np.interp(x, xs, [sh[2] + .002, el[2], hd[2] - .004, hd[2] - .002])], -1)
    nT = 33; a = np.linspace(-np.pi, np.pi, nT)   # 0 = +Y (outer), + towards +Z (front)
    X0 = np.linspace(.17, .595, 60); rad = np.zeros((nT, 60)); D = np.stack([0 * a, np.cos(a), np.sin(a)], 1)
    for j, x in enumerate(X0): r = c.armL.far(np.tile(axis(np.array(x)), (nT, 1)), D); rad[:, j] = np.where(np.isnan(r), np.nanmedian(r), r)
    rad = np.minimum(rad, .046); rad = gaussian_filter(rad, (1, 1.2), mode=('wrap', 'nearest')); rad[-1] = rad[0]
    from scipy.ndimage import map_coordinates
    def R(ai, x): sh_ = np.broadcast(ai, x).shape; return map_coordinates(rad, [(np.broadcast_to(ai, sh_).ravel() + np.pi) / (2 * np.pi) * (nT - 1), (np.broadcast_to(x, sh_).ravel() - .17) / (.425) * 59], order=1, mode='nearest').reshape(sh_)
    pt = lambda ai, x, r: axis(x) + np.stack([0 * r, np.cos(ai) * r, np.sin(ai) * r], -1); c.armpt = lambda deg, x, o: pt(np.radians(deg), np.array(float(x)), np.array(R(np.radians(deg), np.array([x]))[0] + o))
    aw = lambda V: c.W(V, drop=('Index', 'Middle', 'Ring', 'Little', 'Thumb', 'Chest', 'Shoulder', 'Bust'))
    def tubeish(nm, xfn, rfn, rc, th=.003, nx=10, w=aw):
        t = np.linspace(0, 1, nx); x = xfn(a[:, None], t[None]); r = rfn(a[:, None], x, t[None]); P = pt(a[:, None], x, r); P[-1] = P[0]; V, F, U, N = sheet(P, th, L.uv(rc), closed=True)
        q = P.reshape(-1, 3) - axis(P.reshape(-1, 3)[:, 0])
        if (N[:nT * nx] * q).sum() < 0: V, F, U, N = sheet(P, th, L.uv(rc), closed=True, flip=True)
        c.add2(nm, 'Cloth_Limb', V, F, U, w(V), N); return P
    tubeish('inner', lambda A, t: .300 + t * (.253 + .040 * np.exp(-(A / .55) ** 2) - .0) * np.ones_like(A), lambda A, x, t: R(A, x) + .0022 + .0030 * np.clip((x - .51) / .04, 0, 1), 'inner', .0015, 26, lambda V: c.W(V, drop=('Index', 'Middle', 'Ring', 'Little', 'Thumb', 'Chest', 'Shoulder')))
    tubeish('cuff', lambda A, t: .200 + .012 * np.exp(-((np.abs(A) - .9) / .5) ** 2) * 0 - .006 * np.exp(-((np.abs(A) - .75) / .35) ** 2) * (1 - t) + .010 * np.exp(-(A / .30) ** 2) * (1 - t) + t * .024, lambda A, x, t: R(A, x) + .0105 - .003 * t, 'cuff', .004, 6)
    tubeish('puff', lambda A, t: .221 + t * .046 + 0 * A, lambda A, x, t: R(A, x) + .0045 + .0075 * np.sin(np.pi * t) ** .7 + .0012 * np.sin(A * 9), 'puff', .003, 9)
    tubeish('band', lambda A, t: .264 + t * .019 + 0 * A, lambda A, x, t: R(A, x) + .0088 + .001 * np.sin(np.pi * t), 'band', .004, 4)
    # bell sleeve, slit on the outer/front side
    nu, nv = 35, 22; u = np.linspace(-1, 1, nu); v = np.linspace(0, 1, nv); P = np.zeros((nu, nv, 3)); mid = np.radians(-128)      # hangs towards the back/underside
    for j, t in enumerate(v):
        half = np.pi * (1 - .02) - np.radians(62) * smooth(.02, .8, t); an = mid + u * half; ln = .315 - .135 * np.abs(u) ** 1.25; x = .280 + t * ln
        r0 = R((an + np.pi) % (2 * np.pi) - np.pi, x) + .0065; g = t ** 1.25; bell = .018 * g + .040 * g * np.cos(u * np.pi / 2) ** 1.0 + .004 * np.sin(u * 13) * g; P[:, j] = pt(an, x, r0 + bell)
    V, F, U, N = sheet(P, .003, L.uv('bell'), L.uv('bellin')); q = P.reshape(-1, 3) - axis(P.reshape(-1, 3)[:, 0])
    if (N[:nu * nv] * q).sum() < 0: V, F, U, N = sheet(P, .003, L.uv('bell'), L.uv('bellin'), flip=True)
    ks = (.12, .5, .88); ch = [m.chain(f'Sleeve_{k}_L', 'J_Bip_L_LowerArm', [P[int(s * (nu - 1)), int(q * (nv - 1))] for q in (.30, .55, .78, 1.)]) for k, s in enumerate(ks)]; [mbones(c, q) for q in ch]
    gi = sidx(nu, nv); us, vs = np.repeat((u + 1) / 2, nv)[gi], np.tile(v, nu)[gi]; J, W = c.netw(np.interp(us, ks, (0, 1, 2)), (vs - .30) / .235, [q[:3] for q in ch], 'J_Bip_L_LowerArm')
    # blend the root part with the plain arm weights
    k = 1 - smooth(.10, .42, vs); names = sorted({x for x in J.ravel()} | {'J_Bip_L_UpperArm', 'J_Bip_L_LowerArm'}); ix = {n: i for i, n in enumerate(names)}; Dn = np.zeros((len(V), len(names))); Ja, Wa = c.W(V, only=('L_UpperArm', 'L_LowerArm'))
    for q in range(4): np.add.at(Dn, (np.arange(len(V)), [ix[b] for b in J[:, q]]), W[:, q] * (1 - k)); np.add.at(Dn, (np.arange(len(V)), [ix.get(b, 0) for b in Ja[:, q]]), Wa[:, q] * k)
    add_m(c, 'bell', 'Cloth_Limb', V, F, U, Weights.pack(Dn, names), N); c.slch = ch; c.bellP = P


def paint(c, T, mot, G):
    A = c.C; yk = View(A, *A.rects['yoke']); g = yk.surface(G['yoke']); px, py = 466 - g[..., 0] / K, 1960 - g[..., 1] / K
    u, v = yk.grid(); yk.px[..., :3] = rgb('#51474a'); yk.px[..., 3] = 1; t = np.clip((1.24 - g[..., 1]) / .16, 0, 1)[..., None]; yk.px[..., :3] = rgb('#564c4e') * (1 - t) + rgb('#3c353b') * t
    # below the gold arc: smoother inner panel
    arc = np.interp(abs(px - 466), [0, 12, 25, 45, 70, 100, 140], [545, 560, 582, 605, 625, 641, 655]); inn = gaussian_filter((py > arc).astype(float), 2); yk.mask(inn, '#453a40'); yk.mask(inn * np.clip((py - 600) / 60, 0, 1), '#5a4c52', .5)
    yk.line([(.5, .02), (.5, .42)], 4, '#231d22', .7); em = mot['back_embroidery'].copy(); em[:int(.27 * em.shape[0]), :int(.12 * em.shape[1])] = 0; em[:int(.27 * em.shape[0]), int(.88 * em.shape[1]):] = 0
    yk.project(px, py, em, (330, 425, 606, 668), '#c2a062', outline='#241a14', ow=2.5); mm = np.clip(em - gaussian_filter(em, 16), 0, 1) * 1.3; yk.project(px, py, mm, (330, 425, 606, 668), '#e8d096', .55); yk.line([(0, .012), (1, .012)], 9, '#19161a'); yk.line([(.008, 0), (.008, 1)], 8, '#19161a'); yk.line([(.992, 0), (.992, 1)], 8, '#19161a')
    # tails: u front edge -> centre back
    s = View(A, *A.rects['tail']); g = s.surface(G['tail']); u, v = s.grid(); s.grad([(0, '#25242a'), (.5, '#2b2930'), (1, '#322e35')]); s.mask(smooth(.62, .80, u) * smooth(.1, .6, v), '#4a3a40', .75)
    for k in range(7): x0 = .06 + k * .14; s.poly([(x0, .1), (x0 + .03, .1), (x0 + .085, 1), (x0 + .02, 1)], '#17161b', .65, 11)
    for k in range(6): x0 = .13 + k * .14; s.line([(x0, .15), (x0 + .03, 1)], 7, '#46434c', .5, 5)
    px, py = 473 - g[..., 0] / K, 1960 - g[..., 1] / K; front = (u < .36).astype(float); f = mot['flame_tail']; fm = map_coordinates(f, [(py - 1235) / 295 * f.shape[0], (px - 72) / 108 * f.shape[1]], order=1, mode='constant') * front * smooth(.38, .62, np.abs(gridN(g)[..., 2]))
    s.mask(fm, '#66636c'); s.mask(np.clip(fm - gaussian_filter(fm, 9), 0, 1), '#8d8994', .8)
    s.line([(.010, 0), (.010, 1)], 13, '#77747e'); s.line([(.030, 0), (.030, 1)], 4, '#131217')
    for w, col in ((15, '#2b2016'), (8, '#c2a062')): s.line([(q, .955) for q in np.linspace(.36, .985, 40)] + [(.985, .3)], w, col)
    s.line([(0, .994), (1, .994)], 9, '#131217')
    # short back panel: u inner slit -> outer
    s = View(A, *A.rects['short']); g = s.surface(G['short']); u, v = s.grid(); s.grad([(0, '#25242a'), (.45, '#2d2c33'), (1, '#28272d')]); s.poly([(.45, .1), (.6, .1), (.8, 1), (.5, 1)], '#1b1a1f', .5, 16); s.poly([(0, .1), (.12, .1), (.2, 1), (0, 1)], '#3a3941', .5, 14)
    px, py = 466 - g[..., 0] / K, 1960 - g[..., 1] / K; f = mot['panel_corner']; fm = map_coordinates(f, [(py - 1085) / 135 * f.shape[0], (px - 308) / 100 * f.shape[1]], order=1, mode='constant'); s.mask(np.clip(gaussian_filter(fm, 2.5) * 2.2, 0, 1), '#241a14', .9); s.mask(fm, '#c2a062'); s.mask(np.clip(fm - gaussian_filter(fm, 8), 0, 1), '#ecd59a', .7)
    for w, col in ((13, '#8f1826'), (8, '#c3283a')): s.line([(.008, .34), (.010, .995), (.99, .995)], w, col)
    s.line([(.985, 0), (.985, 1)], 6, '#131217')
    s = View(A, *A.rects['lining']); s.grad([(0, '#7f1f30'), (.4, '#942538'), (1, '#8a2234')]); 
    for k in range(6): x0 = .05 + k * .17; s.poly([(x0, 0), (x0 + .05, 0), (x0 + .10, 1), (x0, 1)], '#661828', .75, 9)
    s.poly([(.5, .4), (.7, .4), (.8, 1), (.4, 1)], '#aa2f44', .35, 25)
    for nm in ('lapelL', 'lapelR'):   # u top->bottom runs along sheet u; rect is tall, so v = inner->outer
        s = View(A, *A.rects[nm]); s.grad([(0, '#6d6974'), (.55, '#5c5963'), (1, '#4b4852')], 0); s.poly([(0, .0), (.5, 0), (.25, 1), (0, 1)], '#7d7985', .45, 22)
        for q in ([(.012, 0), (.012, 1)], [(.988, 0), (.988, 1)], [(0, .006), (1, .006)], [(0, .994), (1, .994)]): s.line(q, 7, '#1b1a1f')
        s.line([(.05, .07), (.95, .07)], 3, '#38363e', .9); s.line([(.05, .93), (.95, .93)], 3, '#38363e', .9); s.line([(.045, .06), (.045, .94)], 3, '#38363e', .9)
    for nm in ('collar', 'collarL'):
        s = View(A, *A.rects[nm]); s.grad([(0, '#55525c'), (.5, '#625f69'), (1, '#6d6974')]); s.poly([(.62, 0), (.8, 0), (1, 1), (.75, 1)], '#7d7985', .5, 16); s.line([(0, .94), (.955, .94), (.955, 0)], 3, '#38363e', .9); s.line([(0, .99), (1, .99)], 8, '#1b1a1f'); s.line([(.994, 0), (.994, 1)], 8, '#1b1a1f'); s.line([(0, .01), (1, .01)], 8, '#1b1a1f')
    # red vines on the character's left collar and lapel, projected from the face close-up
    for nm, key, box in (('collarL', 'vine_upper', (1020, 1300, 1270, 1520)), ('lapelL', 'vine_lower', (1125, 1580, 1300, 1800))):
        s = View(A, *A.rects[nm]); g = s.surface(G[nm]); px, py = 745 + g[..., 0] / .00026, 1165 - (g[..., 1] - 1.312) / .00026; f = mot[key].copy()
        if key == 'vine_upper': f[int(.72 * f.shape[0]):, :int(.35 * f.shape[1])] = 0; f[:, int(.9 * f.shape[1]):] = 0
        s.project(px, py, f, box, '#a81f2e'); s.project(px, py, np.clip(f - gaussian_filter(f, 12), 0, 1), box, '#d8434a', .6)
    s = View(A, *A.rects['lapelL']); g = s.surface(G['lapelL']); px, py = 745 + g[..., 0] / .00026, 1165 - (g[..., 1] - 1.312) / .00026; f = mot['vine_lower']; s.project(px, py, f[::-1], (1100, 1800, 1230, 1990), '#a81f2e')
    A.save(f'{T}/coat.png')
