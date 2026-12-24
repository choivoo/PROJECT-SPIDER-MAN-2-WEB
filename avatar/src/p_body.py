"""Skin, face, legs, boots, dress."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
from rig import *
from paint import *
from geo import *


def sidx(nu, nv, closed=False):
    """vertex order of geo.sheet -> grid index"""
    g = np.arange(nu * nv).reshape(nu, nv); e = [g[:, 0], g[:, -1]] + ([] if closed else [g[0], g[-1]]); o = [g.ravel(), g.ravel()]
    for q in e: o += [q, q]
    return np.concatenate(o)


# ------------------------------------------------------------------ face + skin textures
def face_textures(c, src, out):
    """Repaints the base face maps: sheet skin tone, hair-coloured scalp, sheet eye design."""
    names = dict(face='face', iris='iris', hl='eye_highlight', white='eye_white', eyeline='eyeline', eyelash='eyelash', brow='brow', mouth='mouth')
    import os, inspect, hashlib
    tag = hashlib.md5(inspect.getsource(face_textures).encode()).hexdigest(); tf = f'{out}/.face_tag'      # repaint only when this function changes
    if os.path.exists(tf) and open(tf).read() == tag: return {k: f'{out}/{v}.png' for k, v in names.items()}
    L = lambda n: np.asarray(Image.open(f'{src}/{n}').convert('RGBA')).astype(float) / 255
    def S(a, n): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/{n}.png', compress_level=4); return f'{out}/{n}.png'
    r = {}
    # face skin
    a = L('11_F00_000_00_Face_00.png'); im = Image.fromarray((a * 255).astype(np.uint8)).resize((2048, 2048), Image.LANCZOS); a = np.asarray(im).astype(float) / 255
    l = a[..., :3] @ [.3, .59, .11]; v, u = np.mgrid[0:2048, 0:2048] / 2048.
    hair = np.clip((.62 - l) / .12, 0, 1) * (v < .66); hair = gaussian_filter(hair, 2)
    hi, lo = rgb('#fee7da'), rgb('#f8cdbb'); t = np.clip((l - .80) / .16, 0, 1)[..., None]; sk = lo * (1 - t) + hi * t
    # cheeks / eye corners
    def blob(x, y, rx, ry, c, op): 
        nonlocal sk; g = np.exp(-(((u - x) / rx) ** 2 + ((v - y) / ry) ** 2))[..., None] * op; sk = sk * (1 - g) + rgb(c) * g
    for sx in (-1, 1):
        blob(.5 + sx * .150, .665, .055, .036, '#f9b3a4', .28); blob(.5 + sx * .195, .553, .028, .024, '#ef8d84', .55); blob(.5 + sx * .150, .505, .060, .012, '#f0a090', .30)
    line = np.clip((.80 - l) / .25, 0, 1) * (1 - np.clip(hair * 3, 0, 1)) * (v > .4) * (abs(u - .5) < .1)
    sk = sk * (1 - line[..., None]) + rgb('#8a3a38') * line[..., None]
    for (x, y, rx, ry, col_, op, e_) in ((.4965, .644, .0085, .0135, '#fffaf6', .9, 3.), (.5015, .674, .0017, .0075, '#7e4038', .9, 2.)):      # nose highlight + shadow tick
        g = np.clip((1 - np.sqrt(((u - x) / rx) ** 2 + ((v - y) / ry) ** 2)) * e_, 0, 1)[..., None] * op; sk = sk * (1 - g) + rgb(col_) * g
    a[..., :3] = sk * (1 - hair[..., None]) + rgb('#8f1f2a') * hair[..., None]; a[..., 3] = 1; r['face'] = S(a, 'face')
    # iris: painted from the sheet's eye specification
    A = Atlas(2048, '#000000', 0); 
    for sgn, cx in ((-1, 260 / 1024), (1, 764 / 1024)):
        V = A.rect('i%d' % sgn, int(cx * 2048) - 300, 150, int(cx * 2048) + 300, 890); w, h = 600., 740.
        ux, vy = V.grid(); X_ = (ux - .5) * 600; Y_ = (vy - .5) * 740; rx, ry = 222., 280.; d = np.sqrt((X_ / rx) ** 2 + (Y_ / ry) ** 2)
        body = np.clip((1 - d) * 70, 0, 1); q = np.clip((Y_ / ry + 1) / 2, 0, 1); C = np.stack([np.interp(q, [0, .22, .42, .62, .82, 1], [rgb(c)[k] for c in ('#4a0c26', '#8a1430', '#d3242c', '#f04a2e', '#ff9a4a', '#ffd27a')]) for k in range(3)], -1)
        V.px[..., :3] = C; V.px[..., 3] = body
        V.ell(.5, .5 + .245, .20, .115, '#ffe79a', .85, 14); V.ell(.5, .5 + .27, .12, .06, '#fff3bf', .8, 10)
        for k in range(26):   # iris fibres
            an = np.pi * (k / 25) * 1.1 - .15; x0, y0 = .5 + np.cos(an) * .19, .52 + np.sin(an) * .17; x1, y1 = .5 + np.cos(an) * .33, .52 + np.sin(an) * .33; V.line([(x0, y0), (x1, y1)], 7, '#b3142a' if k % 2 else '#ff8a55', .38, 2, taper=True)
        V.mask(np.clip(np.exp(-((d - .97) / .075) ** 2) * 1.25, 0, 1) * (body > .3), '#5a0b1c')            # dark limbal ring
        V.mask(np.clip((.40 - q) / .28, 0, 1) * (d < 1), '#2e0a20', .72)                              # lid shadow
        V.ell(.5, .475, .098, .148, '#4d0716', 1, 2); V.ell(.5, .475, .066, .110, '#a3122c', 1, 5); V.ell(.5, .46, .036, .07, '#5d0a1c', .9, 6)
        V.px[..., 3] = body
    A.a = A.a[:1024]; A.save(f'{out}/iris.png'); r['iris'] = f'{out}/iris.png'
    A = Atlas(1024, '#ffffff', 0)
    H = View(A, 0, 0, 1024, 512)
    A2 = Atlas(1024, '#ffffff', 0)
    a = np.zeros((512, 1024, 4)); a[..., :3] = 1
    for cx in (260, 764):
        yy, xx = np.mgrid[0:512, 0:1024]
        for (dx, dy, rx, ry, o) in ((-3, -62, 17, 30, 1), (62, 36, 17, 11, .92), (-74, 2, 10, 10, .75)):
            a[..., 3] = np.maximum(a[..., 3], np.clip((1 - np.sqrt(((xx - cx - dx) / rx) ** 2 + ((yy - 256 - dy) / ry) ** 2)) * 9, 0, 1) * o)
    r['hl'] = S(a, 'eye_highlight')
    a = L('04_F00_000_00_EyeWhite_00.png'); t = a[..., :3].mean(-1, keepdims=True); a[..., :3] = rgb('#aeaabb') * (1 - np.clip((t - .90) / .05, 0, 1)) + rgb('#fdfbfb') * np.clip((t - .90) / .05, 0, 1); r['white'] = S(a, 'eye_white')
    for n, f, c0, c1 in (('eyeline', '05_F00_000_00_FaceEyeline_00.png', '#2a0b12', '#8c2028'), ('eyelash', '07_F00_000_00_FaceEyelash_00.png', '#2a0b12', '#5c141c'), ('brow', '08_F00_000_00_FaceBrow_00.png', '#6e1620', '#8c2430')):
        a = L(f); h, w = a.shape[:2]; im = Image.fromarray((a * 255).astype(np.uint8)).resize((w * 2, h * 2), Image.LANCZOS); a = np.asarray(im).astype(float) / 255; al = a[..., 3]; h, w = al.shape; uu = (np.arange(w) / w)[None]
        if n == 'brow': al = np.minimum(al, np.roll(al, 13, 0)); al = np.clip(gaussian_filter(al, 1) * 1.25, 0, 1)
        else:
            from scipy.ndimage import grey_dilation
            al = np.clip(gaussian_filter(grey_dilation(al, size=(11, 5) if n == 'eyeline' else (3, 3)), 1.0) * 1.5, 0, 1)
        out_ = np.clip((abs(uu - .5) - .25) / .2, 0, 1); k = out_[..., None] * (1 if n != 'brow' else .5); a[..., :3] = rgb(c0) * (1 - k) + rgb(c1) * k
        if n == 'eyeline':  # bring the sheet's warm sheen into the lash line
            vv = (np.arange(h) / h)[:, None]; sh = np.exp(-(((uu - .25) / .07) ** 2 + ((vv - .23) / .03) ** 2)) + np.exp(-(((uu - .75) / .07) ** 2 + ((vv - .23) / .03) ** 2)); a[..., :3] += sh[..., None] * rgb('#5a1c1c') * .55
        a[..., 3] = al; r[n] = S(a, n)
    a = L('00_F00_000_00_FaceMouth_00.png'); r['mouth'] = S(a, 'mouth'); open(tf, 'w').write(tag)
    return r


def calm_eyes(c, lid=.06, brow=.40):
    """Bake the sheet's half-lidded, level gaze into the neutral face and re-base every morph on it."""
    b = c.base; ix = lambda s: next(i for i, n in enumerate(b.target_names) if n.endswith(s)); dc = b.targets[ix('EYE_Close')].copy(); nb = b.targets[ix('BRW_Angry')].copy()
    b.face['V'] = b.face['V'] + lid * dc + brow * nb; q = (dc * dc).sum()
    V = b.face['V']; ax_, sg = np.abs(V[:, 0]), np.sign(V[:, 0])      # lift and lengthen the outer corners; upper and lower lids move together, so the eyes still close
    s = smooth(.044, .070, ax_) * smooth(1.365, 1.385, V[:, 1]) * (1 - smooth(1.425, 1.450, V[:, 1])) * (1 - smooth(.090, .102, ax_)) * (V[:, 2] > .035); br = np.zeros(len(V)); br[np.unique(np.concatenate([F for n, F in b.face['prims'] if 'Brow' in n]))] = 1; ir = np.zeros(len(V)); ir[np.unique(np.concatenate([F for n, F in b.face['prims'] if 'Iris' in n or 'Highlight' in n]))] = 1
    s = s * (1 - br) * (1 - ir); V[:, 0] += sg * .0040 * s; V[:, 1] += .0062 * s + br * (.0085 * smooth(.022, .070, ax_) + .001); V[:, 2] -= .0015 * s
    for i, d in enumerate(b.targets):
        f = np.clip((d * dc).sum() / q, 0, 1); d = d - f * lid * dc
        if any(k in b.target_names[i] for k in ('BRW', 'ALL')) and 'Neutral' not in b.target_names[i]: d = d - brow * nb * (np.linalg.norm(d, axis=1, keepdims=True) > 1e-6)
        b.targets[i] = d


def body_skin(c, out):
    A = Atlas(1024, '#fde4d7'); V = A.rect('all', 0, 0, 1024, 1024)
    # nail strips in the base UV layout, soft warm tint near the wrist/hand islands
    k = 1024 / 550
    for x0, x1 in ((172, 192), (369, 379)):
        V.poly([(x0 / 550, 432 / 550), (x1 / 550, 432 / 550), (x1 / 550, 1), (x0 / 550, 1)], '#f8b9ae', .85)
    A.save(f'{out}/skin.png'); B = c.base.body; m = c.m
    m.material('Skin_Body', f'{out}/skin.png', shade=(.95, .77, .73), shift=-.05, toony=.92, outline=.045, ocolor=(.45, .16, .15), gi=.25)
    P = B['V']; F = np.concatenate([c.bodyF['body'], c.bodyF['hands']]); q = P[F]; ax = abs(q[..., 0]); y = q[..., 1]
    trunk = (y.max(1) < 1.125) & (y.min(1) > .735) & (ax.max(1) < .19); shin = y.max(1) < .575; fore = (ax.min(1) > .235) & (ax.max(1) < .525)
    keep = ~(trunk | shin | fore)
    F = F[keep]; u, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 3)
    m.add('skin', 'Skin_Body', P[u], F, B['UV'][u], (B['J'][u], B['W'][u]), N=B['N'][u])


# ------------------------------------------------------------------ legs + boots
def legs(c, L, mat):
    """L: limb atlas"""
    m = c.m; hip, knee, ank = [c.m.bones[f'J_Bip_L_{b}'][1] for b in ('UpperLeg', 'LowerLeg', 'Foot')]
    nT, nY = 37, 44; th = np.linspace(-np.pi, np.pi, nT); ax = lambda y: np.stack([np.interp(y, [ank[1], knee[1], hip[1]], [q[0] for q in (ank, knee, hip)]), y, np.interp(y, [ank[1], knee[1], hip[1]], [ank[2] - .004, knee[2] - .012, hip[2]])], -1)
    dg = np.degrees(th); ytop = .622 - .036 * np.exp(-(dg / 11) ** 2) + .006 * np.exp(-((abs(dg) - 22) / 9) ** 2)
    v = np.linspace(0, 1, nY); Yg = ytop[:, None] * (1 - v) + .148 * v; P = np.zeros((nT, nY, 3))
    rad = np.zeros((nT, nY))
    for j in range(nY):
        O = ax(Yg[:, j]); D = np.c_[np.sin(th), 0 * th, np.cos(th)]; r = c.legL.far(O, D); rad[:, j] = r
    for j in range(nY):
        r = rad[:, j]; bad = np.isnan(r); 
        if bad.any(): r[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), r[~bad])
    rad[-1] = rad[0]; rad = gaussian_filter(rad, (.8, .8), mode=('wrap', 'nearest')); rad[-1] = rad[0]
    off = np.interp(v, [0, .06, .85, .93, .965, 1], [.0022, .0022, .003, .0042, .0030, -.0050])
    # boot-shaft creases just above the ankle
    off = off + .0016 * np.sin(np.clip((v - .82) / .13, 0, 1) * np.pi * 3) * (v > .82) * (v < .95)
    r = rad + off
    P = ax(Yg.ravel()).reshape(nT, nY, 3) + np.stack([np.sin(th)[:, None] * r, 0 * r, np.cos(th)[:, None] * r], -1)
    V_, F_, U_, N_ = sheet(P, .002, L.uv('stock'), closed=True)
    w = c.W(V_, drop=('Toe',)); c.add2('stocking', mat, V_, F_, U_, w, N_, mirrorUV=None)
    c.stockP = P; c.legax = ax; c.legrad = (th, Yg, rad)
    def legpt(deg, y, o):
        i = (np.radians(deg) + np.pi) / (2 * np.pi) * (nT - 1); j = np.clip((.622 - y) / (.622 - .148), 0, 1) * (nY - 1); rr = map_coordinates(rad, [[i], [j]], order=1)[0] + o
        return ax(np.array(y)) + np.array([np.sin(np.radians(deg)) * rr, 0, np.cos(np.radians(deg)) * rr])
    c.legpt = legpt; TR = np.array([(100, .606), (60, .603), (24, .601), (15, .585), (5.5, .564), (11, .555), (17, .546), (8, .530), (0, .5156)])
    # thigh strap
    ys = np.linspace(.588, .564, 4); G = np.array([[legpt(d, y + .0025 * np.cos(np.radians(d)), .0055) for y in ys] for d in np.linspace(-180, 180, 41)]); G[-1] = G[0]
    V_, F_, U_, N_ = sheet(G, .003, L.uv('strap'), closed=True); c.add2('thighstrap', mat, V_, F_, U_, c.W(V_), N_)
    for sg in (1, -1):      # raised gold trim: runs along the cuff, dives over the strap and closes in a pointed drop
        q = np.concatenate([np.linspace(a_, b_, 7)[:-1] for a_, b_ in zip(TR[:-1], TR[1:])] + [TR[-1:]]); path = np.array([legpt(sg * d, y, .0100 if .558 < y < .594 else .0058) for d, y in q]); path = gaussian_filter1d(path, .6, axis=0, mode='nearest'); nn = nrm(path - ax(path[:, 1])); V_, F_, U_ = tube(path, .0019, nn, 6, r=GOLD_UV); c.add2(f'garter{sg}', 'Gold', V_, F_, U_, c.W(V_), None)
    # buckle on the outer front
    for nm, d, y, rx, ry, src in (('thighbuckle', 52, .576, .011, .0165, legpt),):
        p = src(d, y, .0105); z = p - src(d, y, 0); bk = square_ring(rx, ry, .0026); V_ = place(bk[0], p, basis(z)); V_, F_, U_, N_ = split_flat(V_, bk[1], bk[2]); c.add2(nm, 'Gold', V_, F_, U_, c.W(V_), N_)
    # ---- shoe
    def soletop(z): return np.interp(z, [-.075, -.030, -.005, .025, .050, .085, .125], [.066, .060, .046, .024, .0135, .0130, .0150])
    R = [(0, .180, -.0265, .0270, .0235), (0, .160, -.0265, .0325, .0290), (0, .146, -.026, .0335, .0295), (6, .128, -.0245, .040, .0305), (22, .106, -.0190, .049, .0325), (42, .088, -.0060, .0525, .0335), (60, .070, .0165, .0440, .0350), (74, .054, .044, .0330, .0370), (84, .044, .069, .0245, .0365), (90, .036, .092, .0175, .0310), (90, .029, .108, .0115, .0225), (90, .025, .118, .0060, .0115)]
    ks = np.linspace(0, len(R) - 1, 34); R = np.array(R, float); R = CubicSpline(np.arange(len(R)), R)(ks)
    a = np.linspace(-np.pi, np.pi, 29); G = np.zeros((len(R), len(a), 3)); cx = np.interp(ks, [0, 4, len(R)], [ank[0], ank[0], ank[0]])
    for i, (ph, cy, cz, h, w_) in enumerate(R):
        e = np.array([0, np.sin(np.radians(ph)), np.cos(np.radians(ph))]); sq = lambda t, p: np.sign(t) * abs(t) ** p; tx = np.interp(cz, [-.03, .06, .12], [0, .004, .0]); G[i] = np.array([ank[0] + tx, cy, cz]) + np.outer(sq(np.sin(a), .92) * w_, [1, 0, 0]) + np.outer(np.cos(a) * h, e)
    st = soletop(G[..., 2]); G[..., 1] = np.maximum(G[..., 1], st); lw = smooth(.35, .85, -np.cos(a))[None] * smooth(4., 7., ks)[:, None]; G[..., 1] = G[..., 1] * (1 - lw) + (st + .0006) * lw      # seat the shoe on its sole
    G = G.transpose(1, 0, 2); G[-1] = G[0]
    V_, F_, U_, N_ = sheet(G, .002, L.uv('boot'), closed=True); JW = shoe_w(c, V_); c.add2('shoe', mat, V_, F_, U_, JW, N_)
    # sole + heel
    zz = np.linspace(-.077, .1215, 26); hw = PchipInterpolator([-.077, -.070, -.050, -.02, .02, .055, .085, .105, .117, .1215], [.004, .018, .0285, .0270, .0290, .0375, .0365, .0265, .0165, .0060])(zz)
    xs = np.linspace(-1, 1, 9); G = np.array([[(ank[0] + np.interp(z, [-.03, .06, .12], [0, .004, 0]) + x * w_, soletop(z) + .0012, z) for z, w_ in zip(zz, hw * .95)] for x in xs])
    V_, F_, U_, N_ = sheet(G, .0125, GOLD_UV, flip=True); 
    c.add2('sole', 'Gold', V_, F_, U_, shoe_w(c, V_), None)
    ring = lambda y, sx, z0, z1, n=16: np.array([(ank[0] + np.sign(np.sin(t)) * abs(np.sin(t)) ** .6 * sx, y, (z0 + z1) / 2 + np.sign(np.cos(t)) * abs(np.cos(t)) ** .6 * (z1 - z0) / 2) for t in np.linspace(0, 2 * np.pi, n + 1)])
    G = np.stack([ring(.060, .0265, -.075, -.026), ring(.046, .0225, -.073, -.032), ring(.025, .0185, -.0705, -.038), ring(.004, .0175, -.070, -.0395), ring(0, .017, -.069, -.040), ring(0, .001, -.055, -.054)], 1)
    V_, F_, U_ = G.reshape(-1, 3), gridF(17, 6)[:, ::-1], rect(np.stack(np.meshgrid(np.linspace(0, 1, 17), np.linspace(.2, .9, 6), indexing='ij'), -1).reshape(-1, 2), GOLD_UV)
    F_ = fix_out(V_, F_); V_, F_, U_, N_ = split_flat(V_, F_, U_, 50); c.add2('heel', 'Gold', V_, F_, U_, rigid(len(V_), 'J_Bip_L_Foot'), N_)
    # instep strap + buckle
    def shoept(k, t, o):
        ph, cy, cz, h, w_ = [np.interp(k, ks, R[:, q]) for q in range(5)]; e = np.array([0, np.sin(np.radians(ph)), np.cos(np.radians(ph))]); p = np.array([ank[0] + .001, cy, cz]) + np.array([1, 0, 0]) * np.sin(t) * (w_ + o) + e * np.cos(t) * (h + o); return np.array([p[0], max(p[1], soletop(p[2]) + .002), p[2]])
    G = np.array([[shoept(k, t, .0032) for k in np.linspace(5.15, 5.95, 5)] for t in np.linspace(-2.2, 2.2, 31)]); V_, F_, U_, N_ = sheet(G, .003, L.uv('strap')); F_, N_ = orient(V_, F_, N_, G.mean((0, 1))); c.add2('shoestrap', mat, V_, F_, U_, shoe_w(c, V_), None)
    p = shoept(5.55, 1.02, .0075); q = shoept(5.55, 1.02, 0); bk = square_ring(.0105, .0125, .0024); V_ = place(bk[0], p, basis(p - q)); V_, F_, U_, N_ = split_flat(V_, bk[1], bk[2]); c.add2('shoebuckle', 'Gold', V_, F_, U_, shoe_w(c, V_), N_)


def orient(V, F, N, cen):
    return F, N


def fix_out(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); return F[:, ::-1] if ((V[F].mean(1) - V.mean(0)) * n).sum() < 0 else F


def shoe_w(c, V):
    D = np.zeros((len(V), 3)); t = smooth(.045, .075, V[:, 2]); s = smooth(.135, .165, V[:, 1]); D[:, 2] = t; D[:, 1] = (1 - t) * (1 - s); D[:, 0] = (1 - t) * s
    return Weights.pack(D, ['J_Bip_L_LowerLeg', 'J_Bip_L_Foot', 'J_Bip_L_ToeBase'])


GOLD_UV = (.02, .02, .48, .48)


def square_ring(rx, ry, t):
    o = [(-rx, -ry), (rx, -ry), (rx, ry), (-rx, ry)]; k = t * 1.0; i = [(-rx + k * 1.3, -ry + k * 1.3), (rx - k * 1.3, -ry + k * 1.3), (rx - k * 1.3, ry - k * 1.3), (-rx + k * 1.3, ry - k * 1.3)]
    V, F, U = extrude(o, t * 1.2, [i], bevel=t * .25); pr = extrude([(-rx, -t * .35), (rx * .9, -t * .35), (rx * .9, t * .35), (-rx, t * .35)], t * .8); V2 = pr[0] + [0, 0, t * .4]; return merge([(V, F, rect(U, GOLD_UV)), (V2, pr[1], rect(pr[2], GOLD_UV))])


# ------------------------------------------------------------------ dress
def dress(c, D, mot):
    m = c.m; mat = 'Cloth_Dress'
    # ---- bodice
    nT, nY = 73, 26; dg = np.linspace(-180, 180, nT); th = np.radians(dg); a = abs(dg)
    top = np.interp(a, c.ang([0, 8, 25, 42, 62, 88, 110, 180]), [1.166, 1.174, 1.192, 1.200, 1.176, 1.137, 1.128, 1.128]); top = gaussian_filter1d(top, 1.0, mode='wrap'); v = np.linspace(0, 1, nY); bot = .872 + .034 * smooth(38, 62, a) * (1 - smooth(120, 150, a))
    Yg = top[:, None] * (1 - v) + bot[:, None] * v; r = c.R(th[:, None] * np.ones(nY), Yg) + .0045 + .006 * np.clip((v - .85) / .15, 0, 1)
    P = np.stack([r * np.sin(th)[:, None], Yg, c.ZC + r * np.cos(th)[:, None]], -1); P[-1] = P[0]
    V, F, U, N = sheet(P, .003, (0, 0, 1, 1), closed=True); g = P.reshape(-1, 3)
    # explicit unwrap: u = angle, v = height
    gi = sidx(nT, nY, True); uu = np.stack([(np.repeat(dg, nY) + 180) / 360, (1.215 - Yg.ravel()) / .37], 1); U = rect(uu[gi], D.uv('bodice'))
    c.m.add('bodice', mat, V, F, U, c.W(V, drop=('Arm', 'Hand', 'Shoulder')), N)
    # folded top band
    for sg, nm in ((-1, 'topbandR'), (1, 'topbandL')):      # two halves; the clasp bridges the open centre
        dd = np.linspace(6.5, 104, 25) * sg; dd = np.sort(dd); tp = np.interp(dd, dg, top); G = np.array([[c.T(d + sg * k_ * .9 * np.exp(-((abs(d) - 6.5) / 4) ** 2), y, o, raw=True) for k_, (y, o) in enumerate(zip(np.linspace(t + .004, t - .034, 5), (.0065, .0095, .0098, .0090, .0085)))] for d, t in zip(dd, tp)])
        V, F, U, N = sheet(G, .0035, D.uv('band')); c.m.add(nm, mat, V, F, U, c.W(V, drop=('Arm', 'Hand', 'Shoulder')), N)
    c.bandpt = lambda d, dy, o=.013, dg=dg, top=top: c.T(d, np.interp(c.ang(d), dg, top) - dy, o)
    # ---- skirt spring chains
    ys = [.885, .820, .755, .695]; ang = np.array([0, 32, 64, 98, 140, 180, 220, 262, 296, 328]);      # two chains sit right over the thighs
    rx = lambda y: np.interp(y, [.69, .76, .80, .87, .90], [.162, .154, .149, .137, .116]); rz = lambda y: np.interp(y, [.69, .76, .80, .87, .90], [.146, .134, .126, .108, .090]); c.rx, c.rz = rx, rz
    ell = lambda d, y, o=0: np.stack(np.broadcast_arrays((rx(y) + o) * np.sin(np.radians(d)), y, -.008 + (rz(y) + o) * np.cos(np.radians(d))), -1); c.ell = ell
    ch = [m.chain(f'Skirt_{int(d):03d}', 'J_Bip_C_Hips', [ell(d, y) for y in ys]) for d in ang]; c.skirtch = ch
    def sw(V):
        d = np.degrees(np.arctan2(V[:, 0], V[:, 2] + .008)) % 360; J, W = c.netw(np.interp(d, np.r_[ang, 360], np.arange(len(ang) + 1)), (.885 - V[:, 1]) / .0645, [q[:3] for q in ch], 'J_Bip_C_Hips', wrap=True)
        # the back and sides partly ride on the thighs; the front hangs from the chains, which the lap colliders lift
        k = (1 - smooth(.828, .905, V[:, 1])) * .28 * (1 - np.cos(np.radians(d))); lf = smooth(-.045, .045, V[:, 0]); names = sorted(set(J.ravel()) | {'J_Bip_L_UpperLeg', 'J_Bip_R_UpperLeg'}); ix = {b_: i for i, b_ in enumerate(names)}; D_ = np.zeros((len(V), len(names))); r_ = np.arange(len(V))
        for q_ in range(J.shape[1]): np.add.at(D_, (r_, np.vectorize(ix.get)(J[:, q_])), W[:, q_] * (1 - k))
        D_[:, ix['J_Bip_L_UpperLeg']] += k * lf; D_[:, ix['J_Bip_R_UpperLeg']] += k * (1 - lf); return Weights.pack(D_, names)
    c.sw = sw
    def hipell(d, y, o):      # skirt ellipse that tucks under the corset hem
        d, y = np.broadcast_arrays(np.asarray(d, float), np.asarray(y, float)); E = ell(d, y, o); a_ = np.degrees(np.arctan2(E[..., 0], E[..., 2] - c.ZC)); w = smooth(.800, .905, y)[..., None]; return E * (1 - w) + c.T(a_, y, .0032 + np.maximum(np.minimum(o, 0) * .25, -.0030), raw=True) * w
    def clear(G, o):      # never closer to the hips than o
        d = G - [0, 0, c.ZC]; a_ = np.arctan2(d[..., 0], d[..., 2]); r = np.hypot(d[..., 0], d[..., 2]); k = np.maximum(1, (c.R(a_, G[..., 1]) + o) / np.maximum(r, 1e-6)); G = G.copy(); G[..., 0] *= k; G[..., 2] = c.ZC + d[..., 2] * k; return G
    # underskirt: red in front, black behind
    dg = np.linspace(-180, 180, 65); yy = np.linspace(.918, .708, 12); G = hipell(dg[:, None], yy[None], -.010 - .024 * np.clip(-np.cos(np.radians(dg)), 0, 1)[:, None]); G = clear(G, .0040); G[-1] = G[0]; V, F, U, N = sheet(G, .0015, D.uv('under'), closed=True); m.add('underskirt', mat, V, F, U, sw(V), N)
    # white pleats, both sides
    n = 85; q_ = np.linspace(0, 1, n); yy = np.linspace(.925, .684, 14); f = np.abs((np.arange(n) / 4) % 2 - 1); amp = np.interp(yy, [.684, .84, .905, .925], [.0105, .004, .0, .0]); d0 = np.interp(yy, [.684, .925], [45, 33]); dgs = d0 + (128 - d0) * q_[:, None]; G = hipell(dgs, yy[None], 0.)
    G += np.stack([np.sin(np.radians(dgs)), 0 * dgs, np.cos(np.radians(dgs))], -1) * ((f - .5)[:, None] * amp[None])[..., None]; G = clear(G, .0062)
    uv = np.stack(np.meshgrid((np.arange(n) / 8) % 1, np.linspace(0, 1, 14), indexing='ij'), -1); uv[..., 0] = (np.abs((np.arange(n) / 4) % 2 - 1) * .9 + .05)[:, None]
    V, F, U = G.reshape(-1, 3), gridF(n, 14), rect(uv.reshape(-1, 2), D.uv('pleat')); m.material('Cloth_Pleat', f'{c.texdir}/dress.png', shade=(.80, .77, .86), shift=-.02, toony=.90, gi=.25, cull=0); c.add2('pleats', 'Cloth_Pleat', V, F, U, sw(V), None)
    # front panel
    nu, nv = 23, 20; u = np.linspace(-1, 1, nu); v = np.linspace(0, 1, nv); yy = .950 + (.690 - .950) * v; xe = np.interp(yy, [.690, .80, .89, .950], [.0945, .083, .071, .066])
    z0 = np.interp(yy, [.690, .74, .80, .86, .90, .950], [.155, .145, .133, .1245, .117, .115]); G = np.zeros((nu, nv, 3)); G[..., 0] = u[:, None] * xe; G[..., 1] = yy - .004 * (1 - u[:, None] ** 2) * v; G[..., 2] = z0 - (np.abs(u[:, None]) ** 2.2) * np.interp(yy, [.69, .915], [.034, .030])
    # match the bodice where they meet
    for i in range(nu):
        for j in range(nv):   # keep clear of the bodice underneath, blend out below the hips
            tt = np.radians(np.linspace(-60, 60, 121)); rr = c.R(tt, np.full(121, max(yy[j], .872))) + .0045 + float(np.interp(yy[j], [.895, .915, .935, .95], [.0045, .0035, .0005, -.003])) + .006 * np.clip((.90 - yy[j]) / .03, 0, 1); zb = c.ZC + np.interp(G[i, j, 0], rr * np.sin(tt), rr * np.cos(tt)); w = np.clip((yy[j] - .84) / .06, 0, 1); G[i, j, 2] = G[i, j, 2] * (1 - w) + zb * w if yy[j] < .90 else zb
            G[i, j, 2] = max(G[i, j, 2], zb if yy[j] > .872 else -1)
    G[..., 2] = gaussian_filter(G[..., 2], (0, 1.2)); V, F, U, N = sheet(G, .0028, D.uv('panel')); m.add('frontpanel', mat, V, F, U, sw(V), N); c.panelG = G
    c.panelz = lambda x, y: float(np.interp(y, yy[::-1], z0[::-1]) - (abs(x) / np.interp(y, yy[::-1], xe[::-1])) ** 2.2 * .031)
    # shorts under the skirt so nothing shows when it lifts
    B = c.base.body; F0 = c.bodyF['body']; q = B['V'][F0]; k = (q[..., 1].min(1) > .715) & (q[..., 1].max(1) < .93); F0 = F0[k]; w, inv = np.unique(F0, return_inverse=True); V = B['V'][w] + B['N'][w] * .0022
    U = rect(np.tile([[.5, .5]], (len(w), 1)), D.uv('black')); m.add('shorts', mat, V, inv.reshape(-1, 3), U, (B['J'][w], B['W'][w]), N=B['N'][w])


def paint_dress(c, out, mot):
    D = Atlas(2048, '#201f24')
    b = D.rect('bodice', 0, 0, 2048, 900); D.rect('panel', 0, 920, 900, 2048); D.rect('pleat', 920, 920, 1400, 2048); D.rect('under', 1420, 920, 2048, 1400); D.rect('band', 1420, 1420, 2048, 1560); D.rect('belt', 1420, 1580, 2048, 1700); D.rect('black', 1420, 1720, 1560, 1860); D.rect('charcoal', 1580, 1720, 1720, 1860); D.rect('ribbon', 1740, 1720, 2048, 2048); D.rect('grey', 1420, 1880, 1560, 2040); D.rect('red', 1580, 1880, 1720, 2040)
    c.D = D; yv = lambda y: (1.215 - y) / .37
    def uvp(x, y):   # front-projected point -> bodice uv
        t = np.radians(np.linspace(-90, 90, 361)); r = c.R(t, np.full(361, y)); return (np.degrees(np.interp(x, r * np.sin(t), t)) + 180) / 360, yv(y)
    front = lambda pts: [uvp(X(a), Y(b_)) for a, b_ in pts]; mir = lambda pts: [(1 - u, v) for u, v in pts]
    b.grad([(0, '#29282e'), (.45, '#26252a'), (1, '#232227')])
    u, v = b.grid(); b.mult(1 - .16 * np.clip((np.abs(u - .5) - .16) / .2, 0, 1))
    edge = front([(474, 698), (461, 681), (445, 671), (421, 666), (397, 665), (371, 663), (352, 655)]); cup = front([(474, 500), (352, 500)]) + [(.12, yv(1.23)), (.12, edge[-1][1] - .03)] + edge[::-1]; cup2 = mir(cup); edge2 = mir(edge)
    for q in (cup, cup2): b.poly(q, '#393840')
    for q in (edge, edge2): e_ = q + [((.12 if q is edge else .88), edge[-1][1] - .03)]; b.line(e_, 7, '#0c0b0e'); b.line([(x, y + .010) for x, y in e_], 4, '#55545e', .8)
    for sg in (0, 1):       # bust shading, light from upper left
        f = (lambda p: p) if sg == 0 else mir
        x, y = f(front([(410, 640)]))[0]; b.ell(x, y, .045, .045, '#222127', .85, 26); x, y = f(front([(402, 585)]))[0]; b.ell(x, y, .026, .040, '#565560', .60, 20)
        b.line(f(front([(379, 575), (378, 620), (383, 662)])), 4, '#17161b', .9)
        b.poly(f(front([(371, 664), (397, 666), (407, 700), (408, 712), (396, 690), (380, 678)])), '#34333b', .9, 2); b.line(f(front([(397, 667), (405, 695), (408, 712), (404, 760), (400, 806), (402, 850)])), 6, '#0b0a0d'); b.line(f(front([(401, 672), (409, 697), (412, 712), (408, 760), (404, 806), (406, 850)])), 4, '#4a4952', .8); b.line(f(front([(371, 664), (376, 720), (377, 780), (372, 850)])), 4, '#0f0e12', .9)
    gap = front([(459, 520), (489, 520), (484, 575), (477, 606), (471, 606), (464, 575)]); b.poly(gap, '#f6d9ca'); b.poly(front([(469, 520), (479, 520), (478, 560), (474, 596), (470, 560)]), '#b81b2b', .95, 1); b.line(gap[1:5] + [gap[5], gap[0]], 7, '#0b0a0d'); b.line(front([(474, 606), (474, 698)]), 7, '#0b0a0d'); b.ell(.5, yv(1.0), .030, .16, '#34333b', .50, 30); x0, y0 = front([(384, 760)])[0]; b.ell(x0, y0, .012, .10, '#3b3a42', .5, 16); b.ell(1 - x0, y0, .012, .10, '#3b3a42', .5, 16)
    # back: translucent brown yoke above a heart-shaped corset line
    def bk(pts):
        o_ = []
        for px, py in pts: t = np.radians(np.linspace(90, 270, 361)); r = c.R(t, np.full(361, Y(py))); x_ = r * np.sin(t); o_.append(((np.degrees(np.interp(-XB(px), -x_, t)) + 180) / 360 % 1, yv(Y(py))))
        return o_
    for s0 in (0, 1):
        x0 = 0 if s0 == 0 else .72; b.poly([(x0, 0), (x0 + .28, 0), (x0 + .28, yv(1.065)), (x0, yv(1.065))], '#4a4045', .9, 6)
    hl = bk([(350, 668), (380, 664), (420, 672), (452, 695), (465.9, 722)]); hr = bk([(466.1, 722), (480, 695), (512, 672), (552, 664), (582, 668)])
    for h_ in (hl, hr): b.line(h_, 6, '#0c0b0e'); b.line([(x, y + .011) for x, y in h_], 5, '#6a6a77', .95)
    for x in (.0, 1., .06, .94, .12, .88): b.line([(x, yv(1.06)), (x + (.5 - x) * .03, 1)], 3, '#0b0a0d', .9)
    # ---- panel
    p = View(D, *D.rects['panel']); p.grad([(0, '#232227'), (.35, '#27262c'), (1, '#1f1e23')]); G = p.surface(c.panelG); px, py = G[..., 0] / K + 473, 1960 - G[..., 1] / K
    p.poly([(.40, .24), (.60, .24), (.58, .45), (.5, .62), (.42, .45)], '#34333a', .55, 40); p.poly([(.0, .62), (.30, .1), (.38, .1), (.22, 1), (0, 1)], '#17161a', .5, 26); p.poly([(1, .62), (.72, .1), (.64, .1), (.8, 1), (1, 1)], '#17161a', .45, 26)
    p.project(px, py, mot['flame_front'], (366, 950, 462, 1128), '#565460'); p.project(px, py, np.clip(gaussian_filter(mot['flame_front'], 14), 0, 1), (366, 950, 462, 1128), '#8a8893', .12)
    g = View(D, *D.rects['panel']); sh = 588 - 598; li = mot['lion'].copy(); h_ = li.shape[0]; li[:int(.165 * h_)] = 0; p.project(px, py, li, (496 + sh, 945, 612 + sh, 1133), '#b99b60', outline='#2e2415', ow=2.2)
    m2 = map_coordinates(li, [(py - 945) / 188 * mot['lion'].shape[0], (px - 496 - sh) / 116 * mot['lion'].shape[1]], order=1, mode='constant'); p.mask(m2 * smooth(.35, .65, np.sin(px * .10 + py * .07) * .5 + .5), '#dcc48c', .55)
    # fill the sheet-occluded top of the crest with a matching petal arc
    for w_, col_ in ((11, '#2e2415'), (6, '#b99b60')): p.line([(.795, .640), (.785, .56), (.800, .49), (.835, .445), (.885, .425), (.935, .445), (.970, .500)], w_, col_); p.line([(.845, .60), (.875, .54), (.925, .525), (.970, .545)], w_ * .7, col_, .8)
    p.line([(.012, 0), (.012, .988), (.988, .988), (.988, 0)], 10, '#0e0d10'); p.line([(.032, 0), (.032, .972), (.968, .972), (.968, 0)], 3, '#4a4951', .8)
    q = View(D, *D.rects['pleat']); q.grad([(0, '#8c8894'), (.35, '#b9b5bd'), (1, '#c4c0c7')], 0)  # u: fold depth
    a = q.px[..., :3].copy(); u, v = q.grid(); q.px[..., :3] = np.stack([np.interp(u, [0, .35, .7, 1], [z[k] for z in map(rgb, ('#a7a2ae', '#d6d2d6', '#f4f2f0', '#ffffff'))]) for k in range(3)], -1); q.mult(1 - .30 * np.clip(1 - v * 2.2, 0, 1)); q.line([(0, .985), (1, .985)], 6, '#8f8a96')
    q = View(D, *D.rects['under']); q.fill('#1a191d'); u, v = q.grid(); q.mask(((u > .31) & (u < .5)).astype(float), '#a82a38'); q.mask(((u >= .5) & (u < .69)).astype(float), '#2a292f'); q.line([(.5, .965), (.69, .965)], 16, '#8f2230'); q.line([(.614 + .007 * np.sin(t * 11), .40 + .50 * t) for t in np.linspace(0, 1, 40)], 6, '#b99b60', .9); q.line([(.628 + .006 * np.sin(t * 9 + 2), .55 + .35 * t) for t in np.linspace(0, 1, 30)], 5, '#b99b60', .8); q.mult(1 - .35 * np.clip(1 - v * 2, 0, 1))
    for k in range(4): q.line([(.33 + k * .045, .1), (.33 + k * .045, 1)], 5, '#7c1a28', .7, 1)
    q = View(D, *D.rects['band']); q.grad([(0, '#5a5861'), (.5, '#4d4b54'), (1, '#403e47')]); q.line([(0, .12), (1, .12)], 4, '#77747f'); q.line([(0, .86), (1, .86)], 4, '#2a2930'); 
    q = View(D, *D.rects['belt']); q.grad([(0, '#3f3e46'), (.5, '#2f2e35'), (1, '#222127')]); q.line([(0, .14), (1, .14)], 4, '#5d5c66'); q.line([(0, .86), (1, .86)], 4, '#111014')
    View(D, *D.rects['black']).fill('#17161a'); View(D, *D.rects['charcoal']).grad([(0, '#56545e'), (1, '#3c3a43')]); View(D, *D.rects['grey']).grad([(0, '#8b9097'), (1, '#6c7078')]); View(D, *D.rects['red']).fill('#b3202f')
    q = View(D, *D.rects['ribbon']); q.grad([(0, '#3c3d45'), (1, '#26272d')]); q.line([(.06, 0), (.06, 1)], 5, '#55565f'); q.line([(.94, 0), (.94, 1)], 5, '#141418')
    D.save(f'{out}/dress.png'); return D


def paint_limb(c, out, mot):
    L = Atlas(2048, '#2f2c33')
    L.rect('stock', 0, 0, 1024, 2048); L.rect('inner', 1040, 0, 1500, 700); L.rect('cuff', 1520, 0, 2048, 220); L.rect('puff', 1520, 240, 2048, 460); L.rect('band', 1520, 480, 2048, 600); L.rect('strap', 1520, 620, 2048, 700); L.rect('bell', 1040, 720, 2048, 1400); L.rect('bellin', 1040, 1410, 1500, 1500); L.rect('boot', 1040, 1520, 2048, 2048); L.rect('plain', 1520, 1410, 1700, 1500)
    c.L = L; s = View(L, *L.rects['stock']); u, v = s.grid(); d = (u - .5) * 360
    # sheer at the thigh, opaque towards the boot
    s.grad([(0, '#5b4b4c'), (.10, '#6d5a57'), (.22, '#5f4f50'), (.40, '#493f45'), (.62, '#3f3940'), (1, '#36333b')])
    s.mult(1 - .30 * np.clip((abs(d) - 38) / 60, 0, 1) - .10 * np.clip((d + 120) / -60, 0, 1)); s.ell(.5, .13, .10, .06, '#8a7068', .5, 40); s.ell(.52, .40, .07, .035, '#66565a', .6, 22); s.ell(.0, .47, .06, .07, '#5a4c54', .6, 24); s.ell(1., .47, .06, .07, '#5a4c54', .6, 24)
    s.poly([(.40, .405), (.5, .44), (.60, .405), (.57, .455), (.5, .475), (.43, .455)], '#2f2930', .55, 8)
    s.line([(.5, .19), (.503, .6), (.5, 1)], 5, '#1d1a20', .9); s.line([(.508, .19), (.511, .6), (.508, 1)], 3, '#6a5d66', .6); s.line([(.006, .02), (.006, 1)], 4, '#1d1a20', .8); s.line([(.994, .02), (.994, 1)], 4, '#1d1a20', .8)
    yv = lambda y: (.622 - y) / (.622 - .148); uu = lambda px: .5 + np.degrees(np.arcsin(np.clip((px - 397) * K / .066, -1, 1))) / 360
    f = lambda pts: [(uu(a), max(yv(Y(b)), .004)) for a, b in pts]
    s.poly([(0, 0), (1, 0), (1, .035), (.62, .035), (.55, .022), (.5, .075), (.45, .022), (.38, .035), (0, .035)], '#3b3238', .55, 2)
    GO, GD = '#c9a765', '#33261a'
    yt_ = lambda a: .622 - .036 * np.exp(-(a / 11) ** 2) + .006 * np.exp(-((abs(a) - 22) / 9) ** 2); s.poly([(.5 + a / 360, (yt_(a) - y) / (yt_(a) - .148)) for a, y in ((-22, .600), (22, .600), (6, .564), (17, .546), (0, .5156), (-17, .546), (-6, .564))], '#33303a', .95, 1)      # dark field inside the gold trim (the trim itself is geometry)
    for sg in (-1, 1): s.line([(.5 + sg * .22, yv(Y(1250))), (.5 + sg * .5, yv(Y(1240)))], 10, GO, .0)
    # ankle zigzag sheen
    st = View(L, *L.rects['strap']); sv = lambda py: (.588 - Y(py)) / .024
    s.line([(.455, .905), (.5, .885), (.545, .905), (.5, .93), (.455, .905)], 9, '#5c5862', .9)
    q = View(L, *L.rects['strap']); q.grad([(0, '#46444d'), (.5, '#35333a'), (1, '#26242a')]); q.line([(0, .15), (1, .15)], 3, '#66646e'); q.line([(0, .88), (1, .88)], 4, '#121115')
    q = View(L, *L.rects['plain']); q.fill('#35333a')
    # inner sleeve: u around arm (0.5 = outer/dorsal), v shoulder->hand
    q = View(L, *L.rects['inner']); q.grad([(0, '#3c343d'), (.5, '#443a45'), (1, '#322d3a')]); u, v = q.grid(); q.mult(1 - .22 * np.clip((abs(u - .55) - .16) / .2, 0, 1)); q.line([(.0, .9), (.3, .9), (.5, .985), (.7, .9), (1, .9)], 5, '#1b1820', .0)
    fl = mot['sleeve_flame']; h, w = q.h, q.w; mm = np.zeros((h, w)); im = np.asarray(Image.fromarray((fl * 255).astype(np.uint8)).resize((int(w * .34), int(h * .46)), Image.LANCZOS)) / 255.; y0, x0 = int(h * .40), int(w * .5 - im.shape[1] / 2); mm[y0:y0 + im.shape[0], x0:x0 + im.shape[1]] = im
    q.mask(np.clip(gaussian_filter(mm, 3) * 2.5, 0, 1), '#2a0f18', .9); q.mask(mm, '#c4202f'); q.mask(np.clip(mm - gaussian_filter(mm, 5), 0, 1) * 1.5, '#ef7a5a', .6)
    q = View(L, *L.rects['cuff']); q.grad([(0, '#5b5963'), (.6, '#4a4852'), (1, '#37353d')]); q.line([(0, .10), (1, .10)], 4, '#7a7783'); q.line([(.44, 0), (.5, .75), (.56, 0)], 5, '#1c1b20')
    q = View(L, *L.rects['puff']); q.grad([(0, '#2b2a30'), (.5, '#3a3941'), (1, '#24232a')])
    for sg in (-1, 1): q.line([(.5 + sg * .03, .95), (.5 + sg * .06, .55), (.5 + sg * .13, .45), (.5 + sg * .15, .2), (.5 + sg * .11, .12), (.5 + sg * .10, .28)], 11, '#6a6872', .9, 1)
    for k in range(7): q.line([(k / 7 + .03, 1), (k / 7 + .06, .55), (k / 7 + .05, .2)], 7, '#19181c', .7, 2, taper=True)
    q = View(L, *L.rects['band']); q.grad([(0, '#46454e'), (.5, '#33323a'), (1, '#222128')]); q.line([(0, .12), (1, .12)], 4, '#62606b'); q.line([(0, .88), (1, .88)], 5, '#0f0e12')
    # bell sleeve: v = along sleeve, u = slit edge -> slit edge
    q = View(L, *L.rects['bell']); q.grad([(0, '#25242a'), (.5, '#2e2d34'), (1, '#232228')]); u, v = q.grid()
    for k, (a0, a1) in enumerate(((.18, .12), (.36, .30), (.55, .52), (.72, .78), (.88, .9))): q.poly([(a0, 0), (a0 + .03, 0), (a1 + .09, 1), (a1, 1)], '#17161b', .6, 9)
    q.line([(.012, 0), (.012, 1)], 14, '#5a5963'); q.line([(.988, 0), (.988, 1)], 14, '#5a5963'); q.line([(0, .985), (1, .985)], 12, '#5a5963')
    q = View(L, *L.rects['bellin']); q.grad([(0, '#a02335'), (1, '#7d1a2a')], 0)
    # boot: u around (0.5 = top/front), v ankle -> toe
    q = View(L, *L.rects['boot']); q.grad([(0, '#36333b'), (.4, '#3b3841'), (1, '#322f37')]); u, v = q.grid(); q.mult(1 - .30 * np.clip((abs(u - .5) - .16) / .2, 0, 1))
    q.line([(.5, 0), (.5, .62)], 5, '#19171c'); q.line([(.5 + .5 * t, .70 + .05 * np.sin(abs(t) * 3.1) - .08 * abs(t)) for t in np.linspace(-1, 1, 21)], 5, '#17151a'); q.poly([(.42, .78), (.46, .80), (.47, .93), (.43, .92)], '#6f6b77', .75, 6); q.poly([(.47, .12), (.49, .12), (.49, .55), (.47, .5)], '#5d5964', .6, 5); q.line([(.2, .2), (.24, .34), (.2, .5)], 4, '#19171c', .8); q.line([(.8, .2), (.76, .34), (.8, .5)], 4, '#19171c', .8)
    L.save(f'{out}/limb.png'); return L


def gold_textures(out):
    A = Atlas(1024, '#caa663'); V = A.rect('g', 0, 0, 512, 512); V.grad([(0, '#e3c98d'), (.35, '#cfae6c'), (.7, '#b8924f'), (1, '#94703a')])
    A.rect('bell', 512, 0, 1024, 512); b = View(A, 512, 0, 1024, 512); b.grad([(0, '#e9d6a6'), (.25, '#d9bd82'), (.55, '#bd9a5b'), (1, '#8a6a3b')])
    # bell (front at u=.5): overlapping plates, dark mouth band, cloud crest with a slit
    b.ell(.42, .22, .09, .10, '#f6e9c6', .75, 12); b.ell(.60, .30, .05, .06, '#efdcab', .5, 10)
    band = [(0, .57), (.12, .56), (.25, .54), (.34, .50), (.42, .52), (.50, .56), (.58, .60), (.68, .59), (.78, .55), (.90, .56), (1, .57)]; b.poly(band + [(x, y + .10) for x, y in band[::-1]], '#1b1719'); b.line([(x, y - .008) for x, y in band], 5, '#f0dcae'); b.line([(x, y + .11) for x, y in band], 4, '#7d5f31')
    for pts in ([(.20, .10), (.30, .20), (.42, .26), (.55, .24), (.66, .14)], [(.42, .26), (.40, .36), (.45, .46), (.52, .54)], [(.55, .24), (.64, .34), (.76, .40), (.86, .52)], [(.12, .30), (.24, .36), (.30, .46), (.33, .50)], [(.80, .10), (.84, .24), (.76, .40)]): b.line(pts, 8, '#4a3720', .95); b.line([(x + .006, y + .012) for x, y in pts], 3, '#f6e6ba', .8)
    crest = [(.36, .70), (.35, .64), (.39, .60), (.43, .62), (.455, .565), (.50, .545), (.545, .565), (.57, .62), (.61, .60), (.65, .64), (.64, .70), (.60, .74), (.565, .72), (.53, .77), (.50, .735), (.47, .77), (.435, .72), (.40, .74)]; b.poly(crest, '#d8bd80'); b.line(crest, 6, '#33250f', closed=True); b.ell(.50, .645, .020, .030, '#1b1719'); b.poly([(.488, .66), (.512, .66), (.522, .80), (.50, .84), (.478, .80)], '#1b1719')
    for sg in (-1, 1): b.poly([(.5 + sg * .06, .665), (.5 + sg * .10, .645), (.5 + sg * .115, .675), (.5 + sg * .08, .695)], '#1b1719'); b.poly([(.5 + sg * .17, .74), (.5 + sg * .25, .71), (.5 + sg * .23, .79), (.5 + sg * .15, .82)], '#2a2018', .9)
    q = A.rect('dark', 0, 512, 256, 768); q.fill('#1c191b'); A.rect('rope', 256, 512, 512, 768); q = View(A, 256, 512, 512, 768); q.fill('#c5a262')
    for k in range(-8, 16): q.line([(0, k / 8), (1, k / 8 + .22)], 9, '#7d5f31', .9); q.line([(0, k / 8 + .05), (1, k / 8 + .27)], 5, '#eed9a5', .8)
    q = A.rect('tassel', 512, 512, 768, 768); q.grad([(0, '#d8bb7c'), (1, '#a37f45')])
    for k in range(14): q.line([(k / 14 + .02, 0), (k / 14 + .035, 1)], 5, '#6d5129', .8)
    q = A.rect('lock', 768, 512, 1024, 768); q.grad([(0, '#dcc088'), (.5, '#c39f5e'), (1, '#9b7840')]); q.line([(.5 + .40 * np.sin(t), .5 - .40 * np.cos(t)) for t in np.linspace(0, 6.28, 40)], 4, '#6d5129', .6); q.ell(.5, .43, .085, .085, '#17120e'); q.poly([(.46, .45), (.54, .45), (.60, .74), (.40, .74)], '#17120e'); q.ell(.27, .24, .06, .05, '#fff1cc', .8, 4); q.line([(.08, .12), (.92, .12)], 6, '#7d5f31')
    q = A.rect('ruby', 0, 768, 256, 1024); q.grad([(0, '#f2424e'), (.5, '#d0162c'), (1, '#8d0d22')]); q.poly([(.2, .3), (.45, .1), (.5, .45)], '#ff9a94', .8); q.poly([(.55, .5), (.8, .55), (.55, .85)], '#a50f26', .8)
    q = A.rect('sapphire', 256, 768, 512, 1024); q.grad([(0, '#7fb4ea'), (.5, '#3d78c8'), (1, '#1f3f86')]); q.poly([(.2, .3), (.45, .1), (.5, .45)], '#cfe6ff', .8)
    q = A.rect('diamond', 512, 768, 768, 1024); q.grad([(0, '#ffffff'), (1, '#c9c4cc')]); q = A.rect('blue', 768, 768, 1024, 1024); q.fill('#3d78a8')
    A.save(f'{out}/metal.png')
    # soft gold matcap, additive
    y, x = np.mgrid[0:256, 0:256] / 127.5 - 1; r = np.sqrt(x * x + y * y); z = np.sqrt(np.clip(1 - r * r, 0, 1)); n = np.stack([x, -y, z], -1); l1 = np.clip(n @ (np.array([-.5, .65, .57])), 0, 1); a = np.exp(-((1 - l1) / .035)) * .75 + np.clip((l1 - .82) * 12, 0, 1) * .16 + np.exp(-(((n[..., 1] + .45) / .12) ** 2)) * .10 * (r < .97)
    im = np.zeros((256, 256, 4)); im[..., :3] = a[..., None] * rgb('#ffe9b8'); im[..., 3] = 1; Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{out}/matcap_gold.png'); return A
