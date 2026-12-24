"""Kit for the companions: the same base body, but every garment, hair style and ornament is built from the small pieces in here.

Hair points are written (azimuth in degrees with 0 at the front and + to the character's left, height, distance from the scalp); a list [x, y, z] is taken as is.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from rig import *; from paint import *; from geo import *
import p_body, p_eyes
from p_body import sidx, square_ring, GOLD_UV

C0 = np.array([0, 1.452, -.010]); AX = np.array([.0985, .1175, .121]); HEAD = 'J_Bip_C_Head'; CHEST = 'J_Bip_C_UpperChest'; HIPS = 'J_Bip_C_Hips'
CELLS = dict(main=(0, 0, 512, 512), second=(512, 0, 1024, 512), skirt=(0, 512, 512, 1024), dark=(512, 512, 640, 640), light=(640, 512, 768, 640), accent=(768, 512, 896, 640), trim=(896, 512, 1024, 640), sleeve=(512, 640, 640, 1024), stock=(640, 640, 768, 1024), boot=(768, 640, 1024, 896), strap=(768, 896, 1024, 960), plain=(768, 960, 1024, 1024))


def mixc(a, b, k): return rgb(a) * (1 - k) + rgb(b) * k


class Kit:
    def __init__(k, c, T, S):
        k.c, k.T, k.S, k.m = c, T, S, c.m; k.springs = {}; k.rng = np.random.default_rng(S.get('seed', 3))

    # ------------------------------------------------------------------ face
    def eyes(k):
        S, T = k.S, k.T; a = np.asarray(Image.open(f'{T}/face.png')).astype(float) / 255; n = a.shape[0]; v = (np.arange(n) / n)[:, None]; u = (np.arange(n) / n)[None]
        h = np.clip((.62 - a[..., 1]) / .48, 0, 1) * ((v < .5) | ((v < .66) & (abs(u - .5) > .12))); a[..., :3] += h[..., None] * (rgb(S['hair'][0]) - rgb('#8f1f2a')); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{T}/face.png', compress_level=4)
        ink = S['ink']
        for f, col, q in (('brow', mixc(S['hair'][0], ink, .35), .92), ('eyeline', rgb(ink), .75)):
            a = np.asarray(Image.open(f'{T}/{f}.png')).astype(float) / 255; l = a[..., :3].max(-1, keepdims=True); a[..., :3] = a[..., :3] * (1 - q) + (col * .85 + l * .30 * rgb(S['hair'][1])) * q; Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{T}/{f}.png')
        A = Atlas(2048, '#000000', 0); st = S['iris']
        for cx in (260 / 1024, 764 / 1024):
            V = A.rect('i%d' % int(cx * 10), int(cx * 2048) - 300, 150, int(cx * 2048) + 300, 890); ux, vy = V.grid(); X_ = (ux - .5) * 600; Y_ = (vy - .5) * 740; d = np.sqrt((X_ / 222) ** 2 + (Y_ / 280) ** 2); body = np.clip((1 - d) * 70, 0, 1); q = np.clip((Y_ / 280 + 1) / 2, 0, 1)
            V.px[..., :3] = np.stack([np.interp(q, np.linspace(0, 1, len(st)), [rgb(z)[j] for z in st]) for j in range(3)], -1); V.px[..., 3] = body; V.ell(.5, .745, .20, .115, mixc(st[-1], '#ffffff', .35), .8, 14)
            for j in range(26): an = np.pi * (j / 25) * 1.1 - .15; V.line([(.5 + np.cos(an) * .19, .52 + np.sin(an) * .17), (.5 + np.cos(an) * .33, .52 + np.sin(an) * .33)], 7, st[1] if j % 2 else st[-2], .38, 2, taper=True)
            dk = mixc(st[0], '#000000', .35); V.mask(np.clip(np.exp(-((d - .97) / .075) ** 2) * 1.25, 0, 1) * (body > .3), dk); V.mask(np.clip((.40 - q) / .28, 0, 1) * (d < 1), dk, .72); p = S.get('pupil', 'round')
            if p == 'clock':      # a dial: ring, twelve marks and two hands
                V.line([(.5 + .118 * np.cos(z), .475 + .150 * np.sin(z)) for z in np.linspace(0, 2 * np.pi, 40)], 9, dk, .95, 1); V.ell(.5, .475, .05, .064, dk, 1, 2)
                for j in range(12): z = j * np.pi / 6; V.line([(.5 + .150 * np.cos(z), .475 + .190 * np.sin(z)), (.5 + .185 * np.cos(z), .475 + .232 * np.sin(z))], 9 if j % 3 else 15, st[-1], .85, 1)
            elif p == 'star':
                V.ell(.5, .475, .10, .148, dk, 1, 2); V.poly([(.5, .355), (.525, .452), (.60, .475), (.525, .498), (.5, .60), (.475, .498), (.40, .475), (.475, .452)], '#ffffff', .95, 1)
            elif p == 'key': V.ell(.5, .475, .098, .140, dk, 1, 2); V.ell(.5, .435, .034, .046, st[-1], .95, 1); V.poly([(.488, .46), (.512, .46), (.530, .56), (.470, .56)], st[-1], .95, 1)
            elif p == 'slit': V.ell(.5, .475, .045, .165, dk, 1, 2); V.ell(.5, .475, .105, .19, dk, .35, 10)
            elif p == 'gear':
                V.ell(.5, .475, .105, .135, dk, 1, 1); V.ell(.5, .475, .055, .07, st[-1], .9, 1)
                for j in range(8): z = j * np.pi / 4 + .39; V.line([(.5 + .095 * np.cos(z), .475 + .122 * np.sin(z)), (.5 + .140 * np.cos(z), .475 + .18 * np.sin(z))], 30, dk, 1, 1)
            else: V.ell(.5, .475, .098, .148, dk, 1, 2); V.ell(.5, .475, .062, .10, st[1], .8, 5); V.ell(.5, .46, .036, .07, dk, .9, 6)
            V.px[..., 3] = body
        A.a = A.a[:1024]; im = Image.fromarray((np.clip(A.a, 0, 1) * 255).astype(np.uint8), 'RGBA'); im.resize((1024, 512), Image.LANCZOS).save(f'{T}/iris.png')

    # ------------------------------------------------------------------ cloth
    def cloth(k, P, trims, motif=None):
        """P: cell -> gradient stops.  trims: cell -> (colour, width) drawn just inside the edge"""
        A = k.A = Atlas(1024, '#808080'); A.rects = dict(CELLS); rng = k.rng
        for n, st in P.items():
            q = View(A, *CELLS[n]); q.grad([(i / max(1, len(st) - 1), z) for i, z in enumerate(st)])
            if n in ('main', 'second', 'skirt', 'sleeve'): q.streaks(rng, 9, mixc(st[-1], '#000000', .4), .16, .02, .06, (0, .4), (.5, 1), .02, 5); q.streaks(rng, 6, mixc(st[0], '#ffffff', .4), .12, .01, .04, (0, .4), (.5, 1), .02, 5)
        for n, (col, w) in trims.items():
            q = View(A, *CELLS[n]); e = .035
            if w < 0:      # closed skirts: hem only
                for y, ww, cc in ((1 - e, 5 - w, mixc(col, '#000000', .6)), (1 - e, -w, col), (1 - e * 2.6, 2.5, col)): q.line([(0, y), (1, y)], ww, cc)
                continue
            for ww, cc in ((w + 5, mixc(col, '#000000', .6)), (w, col)): q.line([(e, 0), (e, 1 - e), (1 - e, 1 - e), (1 - e, 0)], ww, cc)
            q.line([(e * 2.4, 0), (e * 2.4, 1 - e * 2.4), (1 - e * 2.4, 1 - e * 2.4), (1 - e * 2.4, 0)], max(1.5, w * .28), col, .8)
        if motif: motif(k, A)
        A.save(f'{k.T}/cloth.png'); k.m.material('Cloth_Main', f'{k.T}/cloth.png', shade=k.S.get('shade', (.62, .58, .72)), shift=-.02, toony=.93, outline=.07, ocolor=tuple(rgb(k.S['ink']) * .5), gi=.18, rim=(.10, .09, .12), rimpow=4.)

    def uvc(k, cell, n): return rect(np.full((n, 2), .5), k.A.uv(cell))

    def layer(k, nm, sel, off, cell, parts=('body',), mat='Cloth_Main', uv=None):
        """a tight garment: part of the body surface, moved outwards. sel(q[faces,3 corners,xyz]) -> mask"""
        c = k.c; B = c.base.body; F = np.concatenate([c.bodyF[p] for p in parts]); F = F[sel(B['V'][F])]; w, inv = np.unique(F, return_inverse=True); V = B['V'][w]; o = off(V) if callable(off) else off; V = V + B['N'][w] * np.broadcast_to(o, len(w))[:, None]
        U = B['UV'][w] if mat == 'Skin_Body' else rect(uv(V), k.A.uv(cell)) if uv else k.uvc(cell, len(w)); k.m.add(nm, mat, V, inv.reshape(-1, 3), U, (B['J'][w], B['W'][w]), N=B['N'][w])

    def band(k, nm, d0, d1, top, bot, off, cell, th=.003, nu=61, nv=16, mat='Cloth_Main', bulge=0., uvrep=1):
        """garment around the torso between two heights (numbers or functions of the angle)"""
        c = k.c; cl = d1 - d0 >= 359; dg = np.linspace(d0, d1, nu); v = np.linspace(0, 1, nv); T_ = np.array([top(d) if callable(top) else top for d in dg]); B_ = np.array([bot(d) if callable(bot) else bot for d in dg]); Y_ = T_[:, None] * (1 - v) + B_[:, None] * v; o = off(v) if callable(off) else np.full(nv, off); o = o + bulge * np.sin(np.pi * v)
        t = np.radians(dg)[:, None]; r = c.R(t * np.ones(nv), Y_) + o; P = np.stack([r * np.sin(t), Y_, c.ZC + r * np.cos(t)], -1)
        if cl: P[-1] = P[0]
        U0 = np.stack(np.meshgrid(np.linspace(0, uvrep, nu) % 1.0001, v, indexing='ij'), -1); V, F, U, N = sheet(P, th, k.A.uv(cell), closed=cl, UV=U0); k.m.add(nm, mat, V, F, U, c.W(V, drop=('Arm', 'Hand', 'Shoulder')), N); return P

    def sleeve(k, nm, x0, x1, off, cell, nu=25, nv=14, th=.002, sag=None, mat='Cloth_Main', sides=2):
        """tube along the arm between two reaches; off(v) looseness, sag(v) extra cloth hanging below"""
        c = k.c; b = [k.m.bones[f'J_Bip_L_{n}'][1] for n in ('UpperArm', 'LowerArm', 'Hand')]; xs = np.linspace(x0, x1, nv); v = np.linspace(0, 1, nv); a = np.linspace(-np.pi, np.pi, nu); P = np.zeros((nu, nv, 3)); xx = [q[0] for q in b]
        for j, x in enumerate(xs):
            O = np.array([x, np.interp(x, xx, [q[1] for q in b]), np.interp(x, xx, [q[2] for q in b])]); D = np.c_[0 * a, np.cos(a), np.sin(a)]; r = c.armL.far(np.tile(O, (nu, 1)), D); ok = ~np.isnan(r); r = np.interp(a, a[ok], r[ok]) if ok.any() else np.full(nu, .035); r = np.minimum(r, .062); r = gaussian_filter1d(r[:-1], 1.2, mode='wrap'); r = np.r_[r, r[0]]
            P[:, j] = O + D * (r + (off(v[j]) if callable(off) else off))[:, None]
            if sag: P[:, j, 1] -= np.clip(-np.cos(a), 0, 1) ** 1.5 * sag(v[j])
        P[-1] = P[0]; V, F, U, N = sheet(P, th, k.A.uv(cell), closed=True, flip=True); JW = c.W(V, only=('_L_UpperArm', '_L_LowerArm', '_L_Hand', '_L_Shoulder'))
        if sides == 2: c.add2(nm, mat, V, F, U, JW, N)
        else: k.one(nm, mat, V, F, U, JW, N, sides)
        return P

    def one(k, nm, mat, V, F, U, JW, N, s):
        """a left-hand part put on one side only (s = 1 left, -1 right)"""
        if s > 0: return k.m.add(nm, mat, V, F, U, JW, N)
        f = np.array([-1, 1, 1.]); k.m.add(nm, mat, V * f, np.asarray(F)[:, ::-1], U, (np.vectorize(swap, otypes=[object])(JW[0]), JW[1]), None if N is None else N * f)

    def leg(k, nm, y0, y1, off, cell, nu=29, nv=20, th=.0025, mat='Cloth_Main', sides=2):
        c = k.c; hip, knee, ank = [k.m.bones[f'J_Bip_L_{b}'][1] for b in ('UpperLeg', 'LowerLeg', 'Foot')]; a = np.linspace(-np.pi, np.pi, nu); P = np.zeros((nu, nv, 3)); v = np.linspace(0, 1, nv)
        for j, y in enumerate(np.linspace(y0, y1, nv)):
            O = np.array([np.interp(y, [ank[1], knee[1], hip[1]], [q[0] for q in (ank, knee, hip)]), y, np.interp(y, [ank[1], knee[1], hip[1]], [ank[2] - .004, knee[2] - .012, hip[2]])]); D = np.c_[np.sin(a), 0 * a, np.cos(a)]; r = c.legL.far(np.tile([O[0], max(y, .15), O[2]], (nu, 1)), D); ok = ~np.isnan(r); r = np.interp(a, a[ok], r[ok]) if ok.any() else np.full(nu, .05); r = gaussian_filter1d(r[:-1], 1., mode='wrap'); r = np.r_[r, r[0]]
            q = O + D * (r + (off(v[j]) if callable(off) else off))[:, None]; q[:, 0] = np.maximum(q[:, 0], .0015); P[:, j] = q
        P[-1] = P[0]; V, F, U, N = sheet(P, th, k.A.uv(cell), closed=True); ax_ = np.interp(V[:, 1], [ank[1], knee[1], hip[1]], [q[0] for q in (ank, knee, hip)]); az_ = np.interp(V[:, 1], [ank[1], knee[1], hip[1]], [q[2] for q in (ank, knee, hip)]); JW = c.W(np.c_[ax_ + .006 + (V[:, 0] - ax_) * .55, V[:, 1], az_ + (V[:, 2] - az_) * .55], drop=('Toe', '_R_')); c.add2(nm, mat, V, F, U, JW, N) if sides == 2 else k.one(nm, mat, V, F, U, JW, N, sides); return P

    def skirt(k, nm, d0, d1, top, bot, flare, cell, th=.0025, pleat=0, amp=.0, nu=61, nv=16, chains=8, joints=3, stiff=1.6, off=.006, ride=.3, uvrep=1, wave=0.):
        """hanging cloth from the waist: skirt (d0=-180, d1=180), coat tails or panels. bot may depend on the angle"""
        c = k.c; cl = d1 - d0 >= 359; dg = np.linspace(d0, d1, nu); v = np.linspace(0, 1, nv); B_ = np.array([bot(d) if callable(bot) else bot for d in dg], float); T_ = np.array([top(d) if callable(top) else top for d in dg], float)
        def pos(d, v, tp, bt, o=0.):
            y = tp * (1 - v) + bt * v; t = np.radians(d); r0 = c.R(t, max(tp, .75)) + off; h = np.maximum(0, .93 - y); rh = c.R(t, np.clip(y, .80, 1.2)) + off; ex = 1 / np.sqrt((np.sin(t) / .150) ** 2 + (np.cos(t) / .132) ** 2) * smooth(.95, .80, y) if False else 0
            hip = 1 / np.sqrt((np.sin(t) / .152) ** 2 + (np.cos(t) / .130) ** 2) + .004; w = smooth(0, .10, tp - y); r = np.maximum(rh, r0 * (1 - w) + hip * w) + flare * np.maximum(0, tp - y - .06) ** 1.15; r = r + o; return np.array([r * np.sin(t), y, c.ZC * (1 - w) - .008 * w + r * np.cos(t)])
        P = np.zeros((nu, nv, 3))
        for i, d in enumerate(dg):
            for j, vv in enumerate(v):
                f = (np.abs((i / max(1, nu - 1) * pleat) % 1 - .5) * 2 - .5) * amp * vv if pleat else 0; P[i, j] = pos(d, vv, T_[i], B_[i], f + wave * vv * np.sin(np.radians(d) * 5))
        if cl: P[-1] = P[0]
        nc = chains; cd = np.linspace(d0, d1, nc + 1)[:-1] if cl else np.linspace(d0, d1, nc); ch = []; q0 = .12
        for i, d in enumerate(cd):
            ii = int(round((d - d0) / (d1 - d0) * (nu - 1))); ch.append(k.m.chain(f'Sk_{nm}_{i}', HIPS, [pos(d, q, T_[ii], B_[ii]) for q in np.linspace(q0, 1, joints + 1)]))
        V, F, U, N = sheet(P, th, k.A.uv(cell), closed=cl, UV=np.stack(np.meshgrid(np.linspace(0, uvrep, nu) % 1.0001, v, indexing='ij'), -1)); gi = sidx(nu, nv, cl); gu = np.repeat(np.arange(nu), nv)[gi]; gv = np.tile(v, nu)[gi]
        J, W = c.netw(gu / (nu - 1) * (nc if cl else nc - 1) % (nc if cl else 1e9), (gv - q0) / ((1 - q0) / joints), [q[:joints] for q in ch], HIPS, wrap=cl)
        if ride:      # part of the cloth follows the thighs, so knees do not come through before the springs answer
            kk = ride * smooth(.08, .3, gv) * (1 - .5 * smooth(.5, 1, gv)); lf = smooth(-.05, .05, V[:, 0]); names = sorted(set(J.ravel()) | {'J_Bip_L_UpperLeg', 'J_Bip_R_UpperLeg'}); ix = {b: i for i, b in enumerate(names)}; D_ = np.zeros((len(V), len(names))); r_ = np.arange(len(V))
            for q in range(J.shape[1]): np.add.at(D_, (r_, np.vectorize(ix.get)(J[:, q])), W[:, q] * (1 - kk))
            D_[:, ix['J_Bip_L_UpperLeg']] += kk * lf; D_[:, ix['J_Bip_R_UpperLeg']] += kk * (1 - lf); J, W = Weights.pack(D_, names)
        k.m.add(nm, 'Cloth_Main', V, F, U, (J, W), N); k.springs.setdefault(('skirt', stiff, .18, .5, .012, 'legs'), []).extend(q[0] for q in ch); return P

    def cape(k, nm, d0, d1, y0, y1, rx, cell, th=.003, nu=45, nv=16, chains=6, joints=3, neck=(.058, .056), zc=-.012, scallop=0, long=None):
        """shoulder cape / shawl / hood drape: starts at the neck, lies on the shoulders, then hangs (long: extra length behind)"""
        c = k.c; dg = np.linspace(d0, d1, nu); v = np.linspace(0, 1, nv); P = np.zeros((nu, nv, 3))
        for i, d in enumerate(dg):
            t = np.radians(d); s, co = np.sin(t), np.cos(t); L = y0 - (y1 + (abs(((i / (nu - 1) * scallop) % 1) - .5) * .05 if scallop else 0)) + (long(d) if long else 0)
            for j, q in enumerate(v):
                a = min(1, q / .45); out = np.sin(a * np.pi / 2); x = neck[0] + (rx - neck[0]) * out + .03 * max(0, q - .45); z = neck[1] + (rx * .66 - neck[1]) * out + .05 * max(0, q - .45); P[i, j] = [s * x, y0 - L * (q ** 1.55), zc + co * z]
        q0 = .5; cd = np.linspace(d0, d1, chains); ch = [k.m.chain(f'Cp_{nm}_{i}', CHEST, [P[int(round(i / (chains - 1) * (nu - 1))), int(round(q * (nv - 1)))] for q in np.linspace(q0, 1, joints + 1)]) for i in range(chains)]
        V, F, U, N = sheet(P, th, k.A.uv(cell)); gi = sidx(nu, nv); gu = np.repeat(np.arange(nu), nv)[gi]; gv = np.tile(v, nu)[gi]; J, W = c.netw(gu / (nu - 1) * (chains - 1), (gv - q0) / ((1 - q0) / joints), [q[:joints] for q in ch], CHEST); k.m.add(nm, 'Cloth_Main', V, F, U, (J, W), N); k.springs.setdefault(('cape', 1.6, .15, .5, .02, 'arms'), []).extend(q[0] for q in ch); return P

    def collar(k, nm, y0, y1, r0, r1, cell, d0=22, d1=338, th=.003, zc=-.012, sq=.92, lean=0.):
        dg = np.linspace(d0, d1, 41); v = np.linspace(0, 1, 7); P = np.array([[[np.sin(np.radians(d)) * (r0 + (r1 - r0) * q ** 1.4), y0 + (y1 - y0) * q - lean * (1 + np.cos(np.radians(d))) / 2 * q, zc + np.cos(np.radians(d)) * (r0 + (r1 - r0) * q ** 1.4) * sq] for q in v] for d in dg]); V, F, U, N = sheet(P[:, ::-1], th, k.A.uv(cell)); k.m.add(nm, 'Cloth_Main', V, F, U, k.c.W(V, only=('Neck', 'UpperChest')), N)

    def prop(k, nm, V, F, U, pos, bone, mat='Gold', R=None, s=1., N=None, mir=False, crisp=0):
        if crisp: V, F, U, N = split_flat(V, F, U, crisp)
        V = place(V, pos, R, s); N = N @ (R.T if R is not None else np.eye(3)) if N is not None else None; JW = rigid(len(V), bone)
        if mir: k.c.add2(nm, mat, V, F, U, JW, N)
        else: k.m.add(nm, mat, V, F, U, JW, N)

    def gold(k, stops, matcap='#fff2cf'):
        A = Atlas(256, stops[1]); V = A.rect('g', 0, 0, 256, 256); V.grad([(i / (len(stops) - 1), z) for i, z in enumerate(stops)]); A.save(f'{k.T}/metal.png'); p_body_matcap(f'{k.T}/matcap.png', matcap); k.m.material('Gold', f'{k.T}/metal.png', shade=(.60, .52, .56), shift=.02, toony=.9, outline=.05, ocolor=tuple(rgb(stops[-1]) * .25), matcap=f'{k.T}/matcap.png', gi=.2)

    def glow(k, col, e=1.6): A = Atlas(16, col); A.save(f'{k.T}/glow.png'); k.m.material('Glow', f'{k.T}/glow.png', shade=tuple(rgb(col)), shift=.4, toony=1., gi=.5, emi=tuple(np.minimum(1, rgb(col) * e * .6)))

    # ------------------------------------------------------------------ hair
    def hair_paint(k):
        dk, md, hi = k.S['hair']; tip = k.S.get('tip', md); A = k.HA = Atlas(1024, md); A.rects = dict(bang=(0, 0, 512, 1024), tail=(512, 0, 768, 1024), cap=(768, 0, 1024, 896), dark=(768, 912, 896, 1024)); rng = k.rng
        for kind in ('bang', 'tail'):
            x0, y0, x1, y1 = A.rects[kind]; w = (x1 - x0) // 4
            for i in range(4):
                s = View(A, x0 + i * w, y0, x0 + (i + 1) * w, y1); s.grad([(0, mixc(dk, md, .25)), (.10, mixc(dk, md, .8)), (.35, md), (.70, mixc(md, tip, .35)), (1, tip)] if kind == 'tail' else [(0, mixc(dk, md, .2)), (.10, mixc(dk, md, .85)), (.35, md), (1, mixc(md, dk, .25))])
                u, v = s.grid(); s.mask(np.clip((np.abs(u - .5) - .36) / .14, 0, 1) ** 1.5, dk, .5); s.mask(np.clip((np.abs(u - .5) - .455) / .02, 0, 1), mixc(dk, '#000000', .35), .8); s.streaks(rng, 6, dk, .5, .012, .035, (0, .45), (.55, 1), .02, .5); s.streaks(rng, 3, hi, .30, .02, .05, (.1, .4), (.5, .95), .02, 1)
                for yb in ((.36, ) if kind == 'bang' else (.22, .55)): yb += (.02, -.012, .01, -.02)[i]; s.poly([(.14, yb - .04), (.30, yb - .014), (.5, yb - .006), (.70, yb - .016), (.86, yb - .045), (.86, yb + .025), (.78, yb + .055), (.70, yb + .02), (.60, yb + .042), (.5, yb + .018), (.38, yb + .046), (.30, yb + .016), (.20, yb + .05), (.14, yb)], hi, .72 if kind == 'bang' else .5, 1)
        s = View(A, *A.rects['cap']); s.grad([(0, mixc(dk, md, .4)), (.25, mixc(dk, md, .85)), (.6, md), (1, md)]); s.streaks(rng, 26, dk, .55, .008, .02, (0, .3), (.45, 1), .006, .5); s.streaks(rng, 8, hi, .45, .02, .04, (.40, .5), (.56, .64), .004, 1); View(A, *A.rects['dark']).fill(mixc(dk, '#000000', .25)); A.save(f'{k.T}/hair.png')
        kw = dict(shade=tuple(np.clip(.55 + .3 * rgb(md), 0, .95)), shift=-.02, toony=.90, ocolor=tuple(rgb(dk) * .35), gi=.2); k.m.material('Hair', f'{k.T}/hair.png', outline=.09, rim=tuple(rgb(hi) * .15), rimpow=4.5, **kw); k.m.material('HairCap', f'{k.T}/hair.png', outline=.06, **kw); k.m.material('HairFront', f'{k.T}/hair.png', outline=.075, mode='blendz', queue=2960, **kw)

    def scalp(k, front=1.512, side=1.430, nape=1.338, crown=(0, 1.560, -.03), puff=.007):
        m, c = k.m, k.c; A = k.HA; nP, nT = 41, 26; ym = lambda d: np.interp(d, [0, 45, 60, 72, 84, 98, 112, 128, 150, 180], [front, front - .012, 1.455, side, side, side - .008, 1.385, 1.358, nape + .007, nape])
        for sg, nm in ((1, 'capL'), (-1, 'capR')):
            t = np.linspace(0, 1, nT); P = np.zeros((nP, nT, 3))
            for i, a in enumerate(np.linspace(0, 180, nP)):
                y0 = ym(a); top = np.arccos(np.clip((y0 - C0[1]) / (AX[1] + puff), -1, 1)) if y0 > C0[1] else np.pi / 2; tot = top + max(0, C0[1] - y0) / .11
                for j, q in enumerate(t):
                    s = q * tot; y, r = (C0[1] + (AX[1] + puff) * np.cos(s), np.sin(s)) if s <= np.pi / 2 else (C0[1] - (s - np.pi / 2) * .11, 1.)
                    kx = r * np.interp(y, [1.335, 1.35, 1.38, 1.42, 1.452], [.55, .70, .905, .985, 1.0]); kz = r * np.interp(y, [1.335, 1.35, 1.36, 1.39, 1.42, 1.452], [.42, .50, .58, .77, .93, 1.0]) if a > 90 else r; P[i, j] = (sg * np.sin(np.radians(a)) * (AX[0] + puff) * kx, y, C0[2] + np.cos(np.radians(a)) * (AX[2] + puff) * kz)
            Q = P.reshape(-1, 3); F = gridF(nP, nT); n_ = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); bad = ((Q[F].mean(1) - C0) * n_).sum(1) < 0; F[bad] = F[bad][:, ::-1]; N0 = vnormals(Q, F); dv = Q - np.array(crown); dist = np.linalg.norm(dv, axis=1); ang = np.arctan2(dv[:, 0], dv[:, 2]) / (2 * np.pi); a3 = ang[F]; a3 = a3 - np.round(a3 - a3[:, :1]); u3 = a3 * 7
            V2 = Q[F].reshape(-1, 3); U2 = rect(np.clip(np.stack([(u3 - np.floor(u3.min(1, keepdims=True))).reshape(-1) / 2.2, dist[F].reshape(-1) / .26], 1), 0, 1), A.uv('cap')); N = N0[F].reshape(-1, 3); F2 = np.arange(len(V2)).reshape(-1, 3); m.add(nm, 'HairCap', V2, F2, U2, rigid(len(V2), HEAD), N); m.add(nm + '_in', 'HairCap', V2 - N * .0024, F2[:, ::-1], rect(np.full((len(V2), 2), .5), A.uv('dark')), rigid(len(V2), HEAD), -N)

    def shell(k, p):
        if isinstance(p, list): return np.array(p, float)
        a, y, o = np.radians(p[0]), p[1], p[2]; q = np.clip((y - C0[1]) / (AX[1] + o), 0, 1); r = np.sqrt(max(1 - q * q, 0)); bk = np.interp(y, [1.335, 1.36, 1.39, 1.42, 1.452], [.62, .70, .82, .95, 1.0]) if abs(p[0]) > 90 else 1.
        P = np.array([np.sin(a) * (AX[0] + o) * r, y, C0[2] + np.cos(a) * (AX[2] + o) * r * bk])
        return P

    def lk(k, nm, pts, w, h=.008, i=0, kind='tail', chain=0, prof=((0, .15, .5, .8, 1), (.55, .9, 1, .62, 0)), n=18, up=None, front=False, mir=False, q0=.34, stiff=1.7, sec=8, curl=0., safe=True):
        """one hair lock"""
        if mir: k.lk(nm + 'r', [[-p[0], *p[1:]] if isinstance(p, list) else (-p[0], *p[1:]) for p in pts], w, h, i + 1, kind, chain, prof, n, None if up is None else [-up[0], *up[1:]], front, False, q0, stiff, sec, -curl, safe)
        m, c = k.m, k.c; path = curve(np.array([k.shell(p) for p in pts]), n); t = np.linspace(0, 1, n)
        if curl: s_ = np.gradient(path, axis=0); b_ = nrm(np.cross(s_, path - C0 + 1e-6)); path = path + b_ * (np.sin(t * 9) * curl * smooth(.25, .7, t))[:, None]
        if safe:
            on = (path[:, 1] > 1.335) & (path[:, 1] < 1.53)
            if on.any(): O = np.c_[0 * t, path[:, 1], np.full(n, C0[2])][on]; D = path[on] - O; r = np.linalg.norm(D, axis=1); q = c.head.far(O, D); path[on] = O + D / r[:, None] * np.maximum(r, np.where(np.isnan(q), 0, q) + .0035 + h * .5)[:, None]; path = np.c_[[gaussian_filter1d(path[:, j], .8, mode='nearest') for j in range(3)]].T
        nup = nrm(np.c_[path[:, 0] / AX[0] ** 2, np.maximum(0, path[:, 1] - C0[1]) / AX[1] ** 2, (path[:, 2] - C0[2]) / AX[2] ** 2]) if up is None else np.asarray(up, float); ww = np.interp(t, *prof) * w; hh = np.interp(t, [0, .2, .8, 1], [.6, 1, .8, .15]) * h; V, F, U = lock(path, ww, hh, nup, sec=sec); r = k.HA.uv(kind); d = (r[2] - r[0]) / 4; U[:, 0] = r[0] + (i % 4) * d + .003 + U[:, 0] * (d - .006)
        U[:, 1] = (np.clip((1.578 - V[:, 1]) / .235, .01, .99) if kind == 'bang' else U[:, 1]) * (r[3] - r[1]) + r[1]
        if chain:
            qs = np.linspace(q0, 1, chain + 1); ch = m.chain(f'H_{nm}', HEAD, [path[int(round(q * (n - 1)))] for q in qs]); tv = np.tile(t, len(V) // n + 1)[:len(V)]; JW = c.chainw(np.interp(tv, (0, *qs), (-.5, *range(chain + 1))), ch[:chain], HEAD); k.springs.setdefault(('hair', stiff, .06, .42, .012, 'body'), []).append(ch[0])
        else: JW = rigid(len(V), HEAD)
        m.add('hair_' + nm, 'HairFront' if front else 'Hair', V, F, U, JW); return path

    def finish(k):
        L = dict(legs=['Lap_L', 'Lap_R', 'Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R'], arms=['Chest', 'Spine', 'Hips', 'Arm_L', 'Arm_R'], body=['Head', 'Chest', 'Spine', 'Hips'])
        def f(m, lg):
            for (nm, st, g, d, r, co), roots in k.springs.items(): m.spring(nm, roots, st, g, d, r, L[co])
        k.c.springs = [f]


def p_body_matcap(path, col, n=128):
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1; g = np.clip(1 - ((x + .30) ** 2 + (y + .42) ** 2) / .10, 0, 1) ** 1.5 * .55 + np.clip(1 - ((x - .4) ** 2 + (y - .55) ** 2) / .12, 0, 1) * .16; Image.fromarray((np.clip(g[..., None] * rgb(col), 0, 1) * 255).astype(np.uint8), 'RGB').save(path)


# ---------------------------------------------------------------------- small shapes
def gear2d(r, n, d=.18, hole=.35, sub=4):
    a = []; 
    for i in range(n):
        for q, rr in ((.0, 1), (.22, 1 + d), (.52, 1 + d), (.74, 1)): z = (i + q) / n * 2 * np.pi; a.append((np.cos(z) * r * rr, np.sin(z) * r * rr))
    h = [(np.cos(z) * r * hole, np.sin(z) * r * hole) for z in np.linspace(0, 2 * np.pi, 20, endpoint=False)]; return a, h


def gear(r, n=12, t=.004, d=.18, hole=.35): a, h = gear2d(r, n, d, hole); V, F, U = extrude(a, t, [h], bevel=t * .2); return V, F, rect(U, (.02, .02, .98, .98))


def leaf(l, w, bend=.2, n=9):
    t = np.linspace(0, 1, n); path = np.c_[0 * t, t * l, bend * l * np.sin(t * np.pi * .8)]; return lock(path, lambda q: np.sin(np.pi * np.clip(q, 0, 1) ** .75) * w + 1e-5, .0022, (0, 0, 1), sec=6, ridge=.6)


def crystal(l, r, n=6): V, F, U = lathe([(0, -l * .28), (r, 0), (r * .92, l * .45), (0, l)], n); return V, F, U


def ball(r, n=14, sq=1.): z = np.linspace(-np.pi / 2, np.pi / 2, 9); return lathe([(np.cos(a) * r, np.sin(a) * r * sq) for a in z], n)


def dome(rx, ry, rz, n=17, m=9, lip=.0): u = np.linspace(-1, 1, n); v = np.linspace(0, 1, m); return np.array([[[np.sin(a * np.pi / 2) * rx * np.sin(b * np.pi / 2 + 1e-3), np.cos(b * np.pi / 2) * ry + lip * b ** 4, np.cos(a * np.pi / 2) * rz * np.sin(b * np.pi / 2 + 1e-3)] for b in v] for a in u])
