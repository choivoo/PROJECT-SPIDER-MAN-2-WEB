"""Ornaments: head band, bells, flowers, choker, tattoo, frog knots, chains, straps with padlocks, ribbons, gems."""
import numpy as np
from PIL import Image
from rig import *; from paint import *; from geo import *
from p_coat import mirror_name, mbones, add_m
from p_body import sidx, square_ring, GOLD_UV
from p_hair import zE, C0, AX

R_ = dict(choker=(0, 0, 1536, 300), strap=(1560, 0, 1760, 1400), strapb=(1780, 0, 1980, 1400), petalb=(0, 320, 400, 720), petald=(420, 320, 820, 720), teal=(840, 320, 960, 720), ribbon=(980, 320, 1100, 720), grey=(1120, 320, 1240, 720), white=(1260, 320, 1380, 720), pouch=(0, 740, 200, 1140), bluerib=(220, 740, 420, 1140), black=(440, 740, 560, 860))
M = lambda n, k=1024.: tuple(v / k for v in dict(gold=(10, 10, 500, 500), bell=(512, 2, 1024, 510), dark=(20, 532, 236, 748), rope=(258, 514, 510, 766), tassel=(516, 516, 764, 764), lock=(770, 514, 1022, 766), ruby=(4, 772, 252, 1020), sapphire=(260, 772, 508, 1020), diamond=(516, 772, 764, 1020), blue=(772, 772, 1020, 1020))[n])


def build(c, T, mot, cloth):
    m = c.m; H = 'J_Bip_C_Head'; UC = 'J_Bip_C_UpperChest'; A = paint(c, T, mot); D = c.D; char = D.uv('charcoal'); drop = ('Arm', 'Hand', 'Bust', 'Leg'); CL = 'Cloth_Dress'
    m.material('Acc', f'{T}/acc.png', **{**cloth, 'mode': 'cutout', 'cull': 0, 'outline': .05}); m.material('Gem', f'{T}/metal.png', shade=(.70, .55, .70), shift=.05, toony=.95, outline=.045, ocolor=(.12, .04, .06), matcap=f'{T}/matcap_gold.png', gi=.35)
    def flat(nm, mat, vfu, jw, ang=45, mirror=True):
        V, F, U, N = split_flat(*vfu, ang); J = jw(V) if callable(jw) else rigid(len(V), jw); (add_m(c, nm, mat, V, F, U, J, N) if mirror else m.add(nm, mat, V, F, U, J, N))
    def soft(nm, mat, vfu, jw, mirror=True):
        V, F, U = vfu[:3]; J = jw(V) if callable(jw) else rigid(len(V), jw); (add_m(c, nm, mat, V, F, U, J, None) if mirror else m.add(nm, mat, V, F, U, J, None))
    at = lambda vfu, p, R=None, s=1.: (place(vfu[0], p, R, s), *vfu[1:])
    tw = lambda V: c.W(V, drop=drop); one = lambda b: (lambda V: rigid(len(V), b))
    near1 = lambda V: (lambda J, W: (np.repeat(J[:1], len(V), 0), np.repeat(W[:1], len(V), 0)))(*c.W(V.mean(0)[None], drop=drop))     # whole ornament moves as one piece
    # ---- head band: plane tilted back, resting on the hair
    y = np.linspace(1.468, 1.590, 200); zz = .060 - (1.575 - y) * .66; o = .0175; s = 1 - ((zz - C0[2]) / (AX[2] + o)) ** 2 - ((y - C0[1]) / (AX[1] + o)) ** 2; k = s > 0; x = np.sqrt(s[k]) * (AX[0] + o); q = np.c_[x, y[k], zz[k]]; q = np.r_[q, (q[::-1] * [-1, 1, 1])]; path = curve(q[::8], 61)
    out = nrm((path - C0) / AX ** 2); V, F, U = lock(path, interp([0, .1, .9, 1], [.0030, .0046, .0046, .0030]), .0022, out, sec=8, ridge=0, r=M('gold')); m.add('headband', 'Gold', V, F, U, rigid(len(V), H))
    p = path[30] + [0, .0005, .004]; flat('bandtip', 'Gold', at((lambda e: (e[0], e[1], rect(e[2], M('gold'))))(extrude([(-.028, .0005), (-.012, -.0035), (0, -.0105), (.012, -.0035), (.028, .0005), (.012, .0052), (0, .0058), (-.012, .0052)], .003, bevel=.0008)), p, basis(out[30] + [0, -.55, .4])), H, mirror=False)
    # ---- bells
    bc = np.array([.138, 1.469, -.052]); prof = [(.0330 * np.sin(t), -.0330 * np.cos(t)) for t in np.linspace(0, np.pi, 17)]; b = lathe(prof, 28); b = (b[0] * [-1, 1, -1], b[1], rect(b[2], M('bell'))); soft('bell', 'Gold', at(b, bc, basis([.75, .05, .65], (-.12, 1, 0))), H); soft('bellring', 'Gold', at(torus(.0075, .0022, 16, 6, r=M('gold')), bc + [-.006, .034, -.004], basis([.6, 0, .8])), H)
    # ---- small blue flowers beside the bells
    flower(c, 'headflower', np.array([.1085, 1.507, .000]), [.60, .16, .78], .0185, 5, 'petalb', 'blue', H, A, flat, soft)
    # ---- butterfly clip, character's left only
    HR = ('bang_', 'temple', 'cap')
    def wing(p_, cx, cy):      # outline traced from the sheet (2.727x crop at 1040,400), x widened for the slant of the hair
        q = np.array(p_, float); q = np.stack([.75 * q + .25 * np.roll(q, -1, 0), .25 * q + .75 * np.roll(q, -1, 0)], 1).reshape(-1, 2); return (q - [cx, cy]) / 2.727 * .00026 * [1.22, -1]
    W1 = [wing(p_, 118, 158) for p_ in ([(55, 18), (100, 14), (128, 45), (150, 110), (205, 205), (212, 262), (196, 306), (150, 288), (90, 212), (4, 206), (58, 142), (40, 80)], [(88, 76), (116, 66), (132, 90), (134, 140), (178, 200), (196, 250), (184, 282), (156, 262), (122, 210), (82, 168), (100, 130)])]
    W2 = [wing(p_, 262, 440) for p_ in ([(190, 306), (226, 290), (262, 330), (278, 404), (318, 446), (344, 510), (344, 586), (300, 572), (228, 520), (158, 548), (200, 470), (176, 400)], [(208, 338), (236, 328), (256, 370), (250, 442), (292, 462), (318, 510), (322, 540), (292, 526), (256, 488), (222, 492), (232, 440), (204, 384)])]
    for i, (w, (x_, y_)) in enumerate(((W1, (.0885, 1.4955)), (W2, (.1010, 1.4690)))):
        n0 = nrm([.58, .12, .80]); dd = np.array([(a_, b_) for a_ in (-.008, 0, .008) for b_ in (-.012, 0, .012)]); q_ = c.hit(HR, np.c_[x_ + dd[:, 0], y_ + dd[:, 1], 0 * dd[:, 0]]); B = basis(n0, (.18, 1, 0)); p = np.array([x_, y_, np.percentile(q_[:, 2] + (dd @ n0[:2]) / n0[2], 80)]) + n0 * .003; flat(f'clip{i}', CL, at((lambda e: (e[0], e[1], rect(e[2] * 0 + .5, D.uv('black'))))(extrude(w[0], .0034, bevel=.0006)), p, B), H, mirror=False); flat(f'clipw{i}', 'Acc', at((lambda e: (e[0], e[1], rect(e[2] * 0 + .5, A.uv('white'))))(extrude(w[1], .0044, bevel=.0004)), p, B), H, mirror=False)
    # ---- hair ribbons below the bells, long black streamers
    rb = [m.bone('HairRibbon_1_L', H, (.122, 1.452, -.068)), m.bone('HairRibbon_2_L', 'HairRibbon_1_L', (.120, 1.380, -.066)), m.bone('HairRibbon_3_L', 'HairRibbon_2_L', (.118, 1.300, -.064))]; mbones(c, rb); rw = lambda V: c.chainw((1.452 - V[:, 1]) / .075, rb[:2], H)
    def strip(pts, w, rc, nup=(0, 0, 1), th=.0012, n=16, cut=.0, ends=(1, 1)):
        P = curve(pts, n); T_, B, N = frames(P, nup); hw = np.interp(np.linspace(0, 1, n), [0, 1], ends) * w; G = np.stack([P - B * hw[:, None], P, P + B * hw[:, None]], 0); G[0, -1] += T_[-1] * cut; G[2, -1] -= T_[-1] * cut; return sheet(G, th, rc)
    acc = A.uv
    def sh(nm, mat, vfun, jw, mirror=True): V, F, U, N = vfun; J = jw(V) if callable(jw) else rigid(len(V), jw); (add_m(c, nm, mat, V, F, U, J, N) if mirror else m.add(nm, mat, V, F, U, J, N))
    sh('hrib1', 'Acc', strip([(.126, 1.455, -.052), (.130, 1.39, -.044), (.127, 1.305, -.046)], .0095, acc('ribbon'), (.35, 0, 1), cut=.008), rw); sh('hrib2', 'Acc', strip([(.112, 1.455, -.056), (.106, 1.39, -.050), (.102, 1.300, -.054)], .0090, acc('ribbon'), (-.15, 0, 1), cut=-.008), rw); sh('hrib3', 'Acc', strip([(.118, 1.452, -.050), (.120, 1.41, -.036), (.119, 1.352, -.036)], .0072, acc('teal'), (.1, 0, 1), cut=.006), rw)
    sh('greyloop', 'Acc', strip([(.120, 1.448, -.082), (.140, 1.43, -.094), (.158, 1.39, -.106), (.158, 1.355, -.107), (.140, 1.345, -.098)], .010, acc('grey'), (-1, .2, .3), n=18), one('Loop_1_L'))
    sp_ = [(.118, 1.440, -.098), (.140, 1.335, -.112), (.196, 1.215, -.128), (.262, 1.110, -.140), (.300, 1.010, -.146), (.303, .950, -.146)]; P = curve(sp_, 30); st = m.chain('Streamer_L', H, [P[i] for i in (1, 7, 13, 20, 29)]); mbones(c, st); V, F, U, N = strip(sp_, .0068, acc('ribbon'), (.5, 0, 1), n=30, ends=(.7, 1.15), cut=.01); t = np.tile(np.linspace(0, 1, 30), 3)[sidx(3, 30)]; add_m(c, 'streamer', 'Acc', V, F, U, c.chainw(np.interp(t, np.array((1, 7, 13, 20, 29)) / 29, (0, 1, 2, 3, 4)), st[:4], H), N)
    # ---- earrings
    e = np.array([.0690, 1.352, -.006]); er = m.bone('Earring_L', H, e + [0, .012, 0]); er2 = m.bone('EarringEnd_L', 'Earring_L', e + [0, -.022, 0]); mbones(c, [er, er2]); soft('earhook', 'Gold', at(torus(.0032, .0008, 12, 5, r=M('gold')), e + [0, .010, 0], basis([1, 0, 0])), er); flat('eargem', 'Gold', at((lambda g: (g[0], g[1], rect(g[2], M('gold'))))(gem(.0060, .0118, .0045)), e + [0, -.0062, 0]), er, 20); flat('eartip', 'Gold', at((lambda g: (g[0], g[1], rect(g[2], M('gold'))))(gem(.0022, .0030, .0020)), e + [0, .0068, .001]), er, 20)
    # ---- choker (alpha-cut lattice) with diamond and ruby drop
    nk = lambda d, y, o: (lambda D_: np.array([0, y, -.012 + .0]) + D_ * (c.head.far([[0, y, -.012]], [D_])[0] + o))(np.array([np.sin(np.radians(d)), 0, np.cos(np.radians(d))]))
    dg = np.linspace(-180, 180, 49); ys = np.linspace(1.306, 1.262, 6); G = np.array([[nk(d, yy - .006 * np.cos(np.radians(d)) , .0) for yy in ys] for d in dg]); r = np.linalg.norm((G - [0, 0, -.012])[..., [0, 2]], axis=-1); r = gaussian_filter1d(gaussian_filter1d(np.minimum(r, .046), 1.0, axis=0, mode='wrap'), .8, axis=1) + .0025; r[-1] = r[0]
    G[..., 0] = np.sin(np.radians(dg))[:, None] * r; G[..., 2] = -.012 + np.cos(np.radians(dg))[:, None] * r; V, F, U, N = sheet(G, .0012, acc('choker'), closed=True); m.add('choker', 'Acc', V, F, U, c.W(V, drop=drop), N); fz = lambda yy: G[24, int(np.clip((1.300 - yy) / .044 * 5, 0, 5)), 2]
    fr = lambda x_, y_: float(np.nan_to_num(1 - c.trunk.far([[x_, y_, 1.]], [[0, 0, -1.]], 'near')[0], nan=.02)); c.front = fr
    def G_(n, w_, h_, d_): g = gem(w_, h_, d_); return g[0], g[1], rect(g[2], M(n))
    z0 = fr(0, 1.262); [flat(n_, 'Gem', at(G_('diamond', w_, h_, d_), (0, y_, max(z0 if y_ < 1.28 else 0, fz(y_)) + o_), basis([0, .22, 1])), 'J_Bip_C_Neck', 15, False) for n_, w_, h_, d_, y_, o_ in (('chokerdia', .0068, .0066, .0032, 1.2725, .0045), ('chokerdia2', .0046, .0052, .0026, 1.2915, .0010), ('chokerdia3', .0112, .0098, .0022, 1.2660, .0015))]; z1 = fr(0, 1.247); flat('ruby2', 'Gem', at(G_('ruby', .0070, .0125, .0045), c.T(0, 1.1500, .0100), basis([0, .1, 1])), tw, 15, False); flat('ruby', 'Gem', at(G_('ruby', .0112, .0150, .0060), (0, 1.246, z1 + .006), basis([0, .35, 1])), UC, 15, False)
    # ---- corsage at the collar
    fp = np.array([.047, 1.283, .046]); fn = nrm([.42, .10, 1]); flower(c, 'corsage', fp, fn, .0335, 6, 'petald', 'petalb', UC, A, flat, soft, mirror=False, two=True)
    B = basis(fn)
    for i, (a, l, w_) in enumerate(((172, .034, .0115), (8, .034, .0115), (205, .028, .0080), (-25, .028, .0080))):
        d_ = np.array([np.cos(np.radians(a)), np.sin(np.radians(a)), 0]); p = fp + B @ np.array([0, -.036, .002 - .003 * (i > 1)]); path = curve([p, p + B @ (d_ * l * .5 + [0, .002, .003]), p + B @ (d_ * l + [0, -.001, -.004])], 10); V, F, U = lock(path, interp([0, .25, .7, .93, 1], [.0035, .75 * w_, w_, w_ * .85, w_ * .45]), interp([0, .5, 1], [.0025, .0045, .002]), B[:, 2], sec=8, ridge=-.35, r=acc('ribbon')); m.add(f'bow{i}', 'Acc', V, F, U, tw(V))
    rb2 = [m.bone('BowTail_1', UC, fp + B @ np.array([0, -.036, 0])), m.bone('BowTail_2', 'BowTail_1', fp + [.0, -.075, .012]), m.bone('BowTail_3', 'BowTail_2', fp + [.004, -.118, .02])]; bw = lambda V: c.chainw((fp[1] - .036 - V[:, 1]) / .040, rb2[:2], UC)
    for i, (dx, l) in enumerate(((-.012, .075), (.012, .098))): p = fp + B @ np.array([dx * .3, -.036, .002]); q = [p, p + [dx * .9, -l * .5, .008], p + [dx * 1.1, -l, .022 if i else .014]]; q = [(a_[0], a_[1], max(a_[2], fr(a_[0], a_[1]) + .012 if a_[1] > 1.19 else a_[2] + .012)) for a_ in q]; sh(f'bowtail{i}', 'Acc', strip(q, .0068, acc('ribbon'), (.2, 0, 1), n=12, cut=.006 if i else -.006), bw, False)
    soft('bowknot', 'Acc', at((lambda t_: (t_[0], t_[1], rect(t_[2] * 0 + .5, acc('ribbon'))))(lathe([(0, -.005), (.006, -.003), (.0065, .003), (0, .005)], 10)), fp + B @ np.array([0, -.034, .003]), B), near1, False)
    # ---- tattoo decal following the chest
    xs, yy = np.linspace(-.0650, .0650, 53), np.linspace(1.2609, 1.150, 44); hit = c.trunk.far(np.array([[x_, y_, 1.] for x_ in xs for y_ in yy]), np.tile([0, 0, -1.], (len(xs) * len(yy), 1)), 'near'); P = np.array([[x_, y_, 0] for x_ in xs for y_ in yy]); P[:, 2] = 1 - hit + .0009; F = gridF(len(xs), len(yy))[:, ::-1]; UV = np.c_[(P[:, 0] + .0650) / .130, (1.261 - P[:, 1]) / .1083]
    im = np.zeros((1024, 1024, 4)); 
    rs = lambda k_: np.asarray(Image.fromarray((mot[k_] * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)) / 255.
    a, l = rs('tattoo_red'), rs('tattoo_line'); im[..., :3] = rgb('#d9835f'); im[..., 3] = l * .9; im[..., :3] = im[..., :3] * (1 - a[..., None]) + rgb('#c4162a') * a[..., None]; im[..., 3] = np.maximum(im[..., 3], a); im[a > .02, :3] = rgb('#c4162a'); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{T}/tattoo.png', compress_level=4)
    m.material('Tattoo', f'{T}/tattoo.png', shade=(.93, .76, .74), shift=-.05, toony=.92, mode='blendz', gi=.25, queue=2502); ok = ~np.isnan(P[F][..., 2]).any(1); F = F[ok]; u, inv = np.unique(F, return_inverse=True); V = P[u]; F = inv.reshape(-1, 3)
    if np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]])[2] < 0: F = F[:, ::-1]
    m.add('tattoo', 'Tattoo', V, F, UV[u], c.W(V, k=4), None)
    # ---- frog knots on the bust band
    def clover(rad, r0, n=3, start=90, spread=100, fat=.46):
        out = []
        for i in range(n):
            a0 = np.radians(start + (i - (n - 1) / 2) * spread if n < 4 else start + i * 360 / n); t = np.linspace(0, 2 * np.pi, 18, endpoint=False); lx = rad * (.5 - .5 * np.cos(t)) * 1.0; ly = rad * fat * np.sin(t) * (np.sin(t / 2) ** .5); out.append(tube(np.c_[lx * np.cos(a0) - ly * np.sin(a0), lx * np.sin(a0) + ly * np.cos(a0), .0016 * np.sin(t)], r0, (0, 0, 1), 6, closed=True, r=char))
        return merge(out)
    dia = lambda s_, d_, rc: (lambda e_: (e_[0], e_[1], rect(e_[2], rc)))(extrude([(0, s_), (-s_, 0), (0, -s_), (s_, 0)], d_, bevel=s_ * .2))
    for sg in (1,):
        p = c.bandpt(41, .016, .0205); n_ = nrm(p - c.bandpt(41, .016, 0)); Bk = basis(nrm(n_ + [0, .15, .55])); soft('frog', CL, at(clover(.0250, .0026, fat=.60), p, Bk), tw); flat('frogk', CL, at(dia(.0078, .0085, char), p + n_ * .002, Bk), tw)
        for i, dx in enumerate((-.0058, .0050)):      # two ribbon ends resting on the bust
            q = np.array([p + [dx * k_, -d_, 0] for k_, d_ in ((.6, .004), (1.05, .020), (1.35, .036))]); q[1:] = c.hit(('bodice', 'topband'), q[1:] * [1, 1, 0]) + [0, 0, .0035]; sh(f'frogt{i}', CL, strip(q, .0044, char, n_, n=8), tw)
    p = c.bandpt(0, .011, .0170)
    for sg in (1,): q = c.bandpt(9.5, .011, .0170); soft('frogs', CL, at(clover(.0125, .0017, 3, 0, 95, .56), q, basis([.15, .1, 1])), tw); flat('frogsk', CL, at(dia(.0034, .004, char), q, basis([.15, .1, 1])), tw)
    a_, b_ = c.bandpt(9.5, .011, .0170), c.bandpt(-9.5, .011, .0170); soft('frogbar', CL, tube(curve([a_, p + [0, 0, .002], b_], 9), .0018, (0, 1, 0), 6, r=char), tw, False)
    # ---- sash hanging from the left knot
    p = c.bandpt(38, .040, .016); sash = [m.bone('Sash_1', 'J_Bip_C_Chest', p), m.bone('Sash_2', 'Sash_1', c.T(31, 1.075, .020)), m.bone('Sash_3', 'Sash_2', c.T(30, .985, .022))]; sw = lambda V: c.chainw((p[1] - V[:, 1]) / .078, sash[:2], 'J_Bip_C_Chest')
    sh('sash1', 'Acc', strip([p, c.T(31, 1.10, .022), c.T(30.5, 1.064, .021)], .0125, acc('pouch'), p - [0, p[1], c.ZC], th=.004, n=10, ends=(.45, 1.1)), sw, False); sh('sash2', 'Acc', strip([p, c.T(27, 1.09, .018), c.T(25, 1.03, .017)], .0085, acc('ribbon'), p - [0, p[1], c.ZC], n=12, cut=.008), sw, False); sh('sash3', 'Acc', strip([p, c.T(29.5, 1.06, .0165), c.T(30, .985, .0165)], .0088, acc('bluerib'), p - [0, p[1], c.ZC], n=14, cut=-.006), sw, False)
    # ---- centre chain: braided cord, bow knot, lozenge, tassel
    cz = lambda y_, o=.012: c.T(0, y_, o); ch = m.chain('Charm', 'J_Bip_C_Chest', [cz(1.040), cz(.990, .015), cz(.915, .018)]); cw = lambda V: c.chainw((1.040 - V[:, 1]) / .055, ch[:2], 'J_Bip_C_Chest')
    P = np.array([cz(y_, .0125) for y_ in np.linspace(1.139, 1.036, 40)]); t = np.linspace(0, 1, 40)
    for i in (0, 1): a = t * 26 + i * np.pi; soft(f'braid{i}', 'Gold', tube(P + np.c_[np.cos(a) * .0030, 0 * a, np.sin(a) * .0022], .0021, (0, 0, 1), 6, r=M('gold')), tw, False)
    kp = cz(1.030, .0165); soft('charmbow', 'Gold', at(merge([(np.asarray(v) * [sg, 1, 1], f if sg > 0 else f[:, ::-1], u) for sg in (1, -1) for v, f, u in [loop2d([(0, 0), (.014, .007), (.028, .004), (.029, -.004), (.016, -.005)], .0017)]]), kp), cw, False); soft('charmloz', 'Gold', at(loop2d([(0, -.002), (.0065, -.017), (0, -.036), (-.0065, -.017)], .0015, smooth_=False), kp), cw, False); flat('charmk', 'Gold', at(dia(.0055, .006, M('gold')), kp), cw, 40, False)
    V, F, U = lathe([(.0, -.052), (.0062, -.050), (.0052, -.020), (.0034, -.006), (.0040, -.003), (.0022, 0)], 12); soft('charmtas', CL, (place(V, kp + [0, -.037, .001]), F, rect(U, char)), cw, False); soft('charmring', 'Gold', at(torus(.0036, .0013, 12, 6, r=M('gold')), kp + [0, -.041, .001], basis([0, 1, 0], (0, 0, 1))), cw, False)
    # ---- waist hardware
    p = c.T(31.5, .969, .0225); n_ = nrm(p - c.T(31.5, .969, 0)); V, F, U = lathe([(0, -.003), (.0085, -.0025), (.009, 0), (.0062, .0018), (.0040, .0012), (0, .0032)], 18); soft('brooch', 'Gold', (place(V, p, basis([0, 1, 0], n_) @ np.eye(3) if False else np.stack([np.cross(n_, [0, 1, 0]), n_, np.cross(np.cross(n_, [0, 1, 0]), n_)], 1)), F, rect(U, M('gold'))), tw)
    r1, r2 = np.array([.0655, .944, 0]), np.array([.0660, .897, 0]); fz_ = lambda x_, y_: max(c.hit(('bodice', 'frontpanel', 'belt', 'pleats', 'tail'), [[x_ + dx, y_ + dy, 0] for dx in (-.008, 0, .006) for dy in (-.008, 0, .008)])[:, 2]); r1[2] = fz_(.0655, .944) + .0035; r2[2] = fz_(.0660, .897) + .0045; hw = lambda V: tw(V) ; soft('ringA', 'Gold', at(torus(.0088, .0024, 20, 8, r=M('gold'), sx=.8), r1, basis([.25, 0, 1])), near1); sh('ringstrap', CL, strip([r1 + [0, -.004, .003], (r1 + r2) / 2 + [0, 0, .003], r2 + [0, .008, .002]], .0062, D.uv('belt'), (.2, 0, 1), th=.0022, n=8), near1); soft('ringB', 'Gold', at(torus(.0112, .0033, 22, 8, r=M('gold')), r2 + [0, -.004, .001], basis([.25, 0, 1])), near1)
    # ---- back knots on the belt with tassels
    bz = lambda x_, y_, r_=.012: min(c.hit(('beltback', 'tail', 'backpanel', 'bodice', 'yoke'), [[x_ + dx, y_ + dy, 0] for dx in (-r_, 0, r_) for dy in (-r_, 0, r_)], (0, 0, 1.))[:, 2])
    p = np.array([.0460, 1.002, bz(.046, 1.002) - .0045]); n_ = nrm([.22, 0, -1]); Bk = basis(n_); g4 = clover(.0190, .0042, 4, 90); g4 = (g4[0], g4[1], rect(g4[2] * 0 + .4, M('gold'))); soft('bknot', 'Gold', at(g4, p, Bk), 'J_Bip_C_Spine'); flat('bknotc', 'Gold', at(dia(.0068, .010, M('gold')), p + n_ * .002, Bk), 'J_Bip_C_Spine')
    q0 = np.array([.0520, .974, bz(.052, .974) - .004]); kz = np.array([.0610, .934, bz(.061, .934, .020) - .0065]); tz = np.array([.0690, .898, min(bz(.069, .898), bz(.076, .868)) - .0185]); bn = m.chain('BackCharm_L', 'J_Bip_C_Hips', [p + [0, -.012, -.004], kz + [0, 0, -.002], tz + [.006, -.030, -.004]]); mbones(c, bn); bw_ = lambda V: c.chainw((p[1] - .012 - V[:, 1]) / .052, bn[:2], 'J_Bip_C_Hips'); lk = basis(n_, (-.2, 1, 0))
    soft('blink', 'Gold', at(torus(.0140, .0030, 20, 6, r=M('gold'), sx=.62, sy=1.30), q0, lk), bw_); kp = kz
    soft('bbow', 'Gold', at(merge([loop2d([(0, 0), (sg * .016, .0095), (sg * .031, .004), (sg * .030, -.007), (sg * .014, -.008)], .0030) for sg in (1, -1)]), kp, lk), bw_); flat('bbowk', 'Gold', at(dia(.0092, .012, M('gold')), kp, lk), bw_); soft('bcord', 'Gold', tube(curve([kp, (kp + tz) / 2 + [0, 0, -.001], tz + [0, .012, 0]], 6), .0026, n_, 6, r=M('gold')), bw_); V, F, U = lathe([(0, -.036), (.0105, -.035), (.0088, -.014), (.0058, -.006), (.0068, -.003), (.003, 0)], 14); soft('btassel', 'Gold', (place(V * [1.12, 1.18, 1.12], tz + [.001, .012, 0]), F, rect(U, M('tassel'))), bw_)
    # ---- filigree straps ending in padlocks
    def strap(nm, pts, w, root, out, idx, rc='strap'):
        P = curve(pts, 30); cb = m.chain(nm + '_L', root, [P[i] for i in idx]); mbones(c, cb); V, F, U, N = strip(pts, w, acc(rc), out, th=.0022, n=30); t = np.tile(np.linspace(0, 1, 30), 3)[sidx(3, 30)]; tt = np.interp(t, np.array(idx) / 29, np.arange(len(idx))); add_m(c, nm, 'Acc', V, F, U, c.chainw(tt, cb[:-1], root), N)
        e = P[-1]; d_ = nrm(P[-1] - P[-4]); Bk = basis(np.asarray(out) - d_ * (np.asarray(out) @ d_), -d_); last = cb[-2]; j = one(last)
        flat(nm + 'plate', 'Gold', at(dia(w * 1.12, .006, M('gold')), e, Bk), j); soft(nm + 'link', 'Gold', at(torus(.0075, .0026, 18, 8, r=M('gold'), sx=.75, sy=1.7), e + d_ * .019, Bk @ rotY(65)), j); lockp = e + d_ * .030
        a = np.linspace(-.15, np.pi + .15, 16); sk = np.c_[np.cos(a) * .0150, np.sin(a) * .0190 - .018, 0 * a]; sk = np.r_[[(.0150, -.042, 0)], sk, [(-.0150, -.042, 0)]]; soft(nm + 'shackle', 'Gold', at(tube(sk, .0036, (0, 0, 1), 8, r=M('gold')), lockp, Bk), j)
        sh_ = [(-.0285, 0), (-.0300, -.004), (-.0285, -.0085), (-.0262, -.0095), (-.0265, -.021), (-.0225, -.034), (-.012, -.044), (0, -.0505)]; pl = sh_ + [(-x_, y_) for x_, y_ in sh_[::-1][1:]]; pl += [(.022, .0032), (.013, .0012), (0, .0030), (-.013, .0012), (-.022, .0032)]; e_ = extrude(pl, .0150, bevel=.0032, uv=lambda q: np.c_[q[:, 0] / .062 + .5, np.clip(-(q[:, 1] - .004) / .056, 0, 1)]); flat(nm + 'lock', 'Gold', at((e_[0], e_[1], rect(e_[2], M('lock'))), lockp + Bk @ np.array([0, -.036, 0]), Bk), j, 50)
        return cb
    f1 = strap('FrontStrap', [(.110, 1.050, .046), (.138, .905, .096), (.156, .800, .124), (.172, .663, .128)], .0165, 'J_Bip_C_Hips', (.25, 0, 1), (1, 10, 20, 29)); f2 = strap('BackStrap', [(.0700, .908, bz(.070, .908) + .002), (.0830, .850, bz(.083, .850, .018) - .002), (.128, .690, min(-.225, bz(.128, .690, .018) - .008)), (.178, .535, -.248), (.216, .378, -.256)], .0165, 'J_Bip_C_Hips', (.2, 0, -1), (1, 8, 15, 22, 29), 'strapb')
    # ---- gems on the arm bands, ribbon drops on the sleeves
    p = c.armpt(24, .2735, .0165); n_ = nrm(p - c.armpt(24, .2735, 0)); Bk = basis(n_, (-1, 0, 0)); ar = lambda V: (lambda J, W: (np.repeat(J[:1], len(V), 0), np.repeat(W[:1], len(V), 0)))(*c.W(p[None], only=('L_UpperArm', 'L_LowerArm'))); fr_ = extrude([(0, .0195), (-.0125, 0), (0, -.0195), (.0125, 0)], .004, [[(0, .0140), (-.0088, 0), (0, -.0140), (.0088, 0)]], bevel=.0009); flat('armframe', 'Gold', at((fr_[0], fr_[1], rect(fr_[2], M('gold'))), p, Bk), ar); flat('armgem', 'Gem', at(G_('sapphire', .0092, .0145, .0055), p, Bk), ar, 15)
    for i, sg in enumerate((1, -1)): V, F, U = lathe([(0, -.002), (.0042, -.0015), (.0045, .001), (0, .0035)], 10); q = c.armpt(24 + sg * 34, .2735, .0145); nn = nrm(q - c.armpt(24 + sg * 34, .2735, 0)); soft(f'armstud{i}', 'Gold', (place(V, q, np.stack([np.cross(nn, [1, 0, 0]), nn, [1, 0, 0]], 1)), F, rect(U, M('gold'))), ar)
    BP = c.bellP; q = BP[BP.shape[0] // 2 + 3, -1]; pts = [q + [-.012, .001, 0], q + [.055, .006, -.004], q + [.115, .010, -.004], q + [.175, .006, .0]]; P = curve(pts, 16); sb = m.chain('SleeveDrop_L', c.slch[1][2], [P[i] for i in (0, 5, 10, 15)]); mbones(c, sb); V, F, U, N = strip(pts, .0058, acc('ribbon'), (0, 0, 1), n=16); t = np.tile(np.linspace(0, 1, 16), 3)[sidx(3, 16)]; add_m(c, 'sldrop', 'Acc', V, F, U, c.chainw(t * 3, sb[:3], c.slch[1][2]), N); d_ = nrm(P[-1] - P[-3]); Bk = basis([0, 0, 1.], -d_)
    soft('sldring', 'Gold', at(torus(.0034, .0014, 12, 6, r=M('gold')), P[-1] + d_ * .002, Bk), one(sb[2])); fr_ = extrude([(0, .018), (-.0105, 0), (0, -.018), (.0105, 0)], .0065, bevel=.002); flat('slddia', 'Gold', at((fr_[0], fr_[1], rect(fr_[2], M('gold'))), P[-1] + d_ * .023, Bk), one(sb[2]), 30)
    def sp(m_, lg):
        mr = lambda b_: [b_, mirror_name(b_)]
        m_.spring('hairribbon', mr(rb[0]) + mr(st[0]), 1.0, .12, .4, .01, ['Head', 'Chest']); m_.spring('strap', mr(f1[0]) + mr(f2[0]), 2.0, .06, .40, .02, lg); m_.spring('ornament', [rb2[0], sash[0], ch[0]] + mr(bn[0]) + mr(er), 1.2, .25, .4, .0, []); m_.spring('sleevedrop', mr(sb[0]), .9, .16, .38, .008, [])
    c.springs.append(sp)


def rotY(d): a = np.radians(d); return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])


def loop2d(pts, r, smooth_=True, n=26):
    p = np.array([(x, y, 0) for x, y in pts] + [(pts[0][0], pts[0][1], 0)], float); q = curve(p, n + 1)[:-1] if smooth_ else np.concatenate([np.linspace(p[i], p[i + 1], 5)[:-1] for i in range(len(p) - 1)]); return tube(q, r, (0, 0, 1), 7, closed=True, r=M('gold'))


def flower(c, nm, pos, nrm_, rad, n, tex, ctex, bone, A, flat, soft, mirror=True, two=False):
    B = basis(nrm_, (.1, 1, 0)); G = []
    def petal(L_, W_, cup, lift):
        t = np.linspace(0, 1, 7); s = np.linspace(-1, 1, 7); pf = np.interp(t, [0, .25, .6, .85, 1], [.16, .62, 1, .80, .30]); P = np.zeros((7, 7, 3)); P[..., 0] = s[:, None] * pf * W_; P[..., 1] = t[None] * L_ * (1 - .10 * np.abs(s[:, None]) ** 2 * t) ; P[..., 2] = lift * t + cup * (t ** 2) - .18 * W_ * (1 - s[:, None] ** 2) * np.sin(np.pi * t) + .10 * W_ * s[:, None] ** 2 * t; return P
    lay = [(n, rad, rad * .56, -.05 * rad, .22 * rad, 0, 0)] + ([(5, rad * .72, rad * .42, .06 * rad, .42 * rad, 36, .003)] if two else [])
    for (k, L_, W_, cup, lift, a0, dz) in lay:
        for i in range(k):
            a = np.radians(a0 + 360 * i / k); R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); V, F, U, N = sheet(petal(L_, W_, cup, lift) + [0, 0, dz + .0004 * (i % 2)], .0009, A.uv(tex)); V = (V @ R.T) @ B.T + pos; N = (N @ R.T) @ B.T
            J = rigid(len(V), bone); (add_m(c, f'{nm}{k}{i}', 'Acc', V, F, U, J, N) if mirror else c.m.add(f'{nm}{k}{i}', 'Acc', V, F, U, J, N))
    V, F, U = lathe([(rad * (.09 if two else .15), 0), (rad * (.10 if two else .16), rad * .08), (0, rad * .16)], 10); Rm = np.stack([B[:, 0], B[:, 2], -B[:, 1]], 1); soft(nm + 'c', 'Gold', (place(V, pos + B[:, 2] * (rad * .30 if two else rad * .02), Rm), F, rect(U, M('blue' if two else 'gold'))), bone, mirror)
    if two:
        for i in range(5):
            a = np.radians(72 * i + 10); R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); V, F, U, N = sheet(petal(rad * .36, rad * .17, 0, .10 * rad) + [0, 0, rad * .30], .0008, A.uv('petalb')); c.m.add(f'{nm}s{i}', 'Acc', (V @ R.T) @ B.T + pos, F, U, rigid(len(V), bone), (N @ R.T) @ B.T)


def paint(c, T, mot):
    A = Atlas(2048, '#1d1c21', 1.); [A.rect(k, *v) for k, v in R_.items()]; V = lambda n: View(A, *R_[n])
    # choker: solid band, open diamond lattice at the front, zigzag edges
    s = V('choker'); s.fill('#1b1a1f'); u, v = s.grid(); d = (u - .5) * 360; ad = np.abs(d); up = np.interp(ad, [0, 20.5, 35, 50, 180], [.20, .03, .11, .08, .08]); lo = np.interp(ad, [0, 20.5, 36, 60, 82, 104, 180], [.56, .84, .62, .78, .64, .72, .72]); al = np.clip(np.minimum(v - up, lo - v) * 70 + .5, 0, 1)      # signed distances keep the alpha-tested edge smooth
    for cx in (-20.5, 20.5): al = np.minimum(al, np.clip((np.abs(d - cx) / 7.2 + np.abs(v - .42) / .165 - 1) * 9 + .5, 0, 1))
    s.px[..., 3] = al; edge = np.zeros_like(u)
    for cx in (-20.5, 20.5): k_ = np.abs(d - cx) / 7.2 + np.abs(v - .42) / .165; edge = np.maximum(edge, np.clip(1 - np.abs(k_ - 1.12) / .10, 0, 1))
    a = s.px[..., 3].copy(); s.mask(edge, '#55545d', .8); s.mask(((np.abs(v - up) < .03) | (np.abs(v - lo) < .03)).astype(float), '#45444d', .8); s.px[..., 3] = a
    # strap: blue filigree (scroll line with curls), as on the sheet
    s = V('strap'); s.grad([(0, '#1f232c'), (.5, '#262c37'), (1, '#1f242e')]); t = np.linspace(0, 1, 260); BL = '#5f93ad'
    for ph, w, col in ((0, 13, BL), (0, 4, '#a9d0dc')): s.line(np.c_[.5 + .24 * np.sin(t * 2 * np.pi * 5.5 + ph), .03 + .92 * t], w, col, .95)
    for k in range(11):
        y0 = .03 + .92 * (k + .5) / 11; sg = 1 if k % 2 == 0 else -1; q = np.linspace(0, 1, 26); r = .16 * (1 - q * .78); an = q * 4.6 + (0 if sg > 0 else np.pi); s.line(np.c_[.5 - sg * .12 + r * np.cos(an) * 1.0, y0 + r * np.sin(an) * .16], 9, BL, .95); s.line([(.5 + sg * .24, y0 + .012), (.5 + sg * .36, y0 - .012), (.5 + sg * .30, y0 - .034)], 9, BL, .95, taper=True)
    s.line([(.035, 0), (.035, 1)], 9, '#11141a'); s.line([(.965, 0), (.965, 1)], 9, '#11141a'); s.line([(.10, 0), (.10, 1)], 4, '#3d4656'); s.line([(.90, 0), (.90, 1)], 4, '#3d4656')
    a = V('strapb'); a.px[:] = s.px; k_ = smooth(.50, .60, a.grid()[1])[..., None]; a.px[..., :3] = rgb('#25262d') * (1 - k_) + a.px[..., :3] * k_
    s = V('petalb'); s.grad([(0, '#2f5f92'), (.35, '#3f7db4'), (1, '#7db6dc')]); [s.line([(.5, 0), (.5 + k * .10, .5), (.5 + k * .16, .85)], 6, '#2d5f94', .8, 1, taper=True) for k in (-2, -1, 0, 1, 2)]; s.line([(.0, .2), (.0, .6), (.12, .92), (.5, .995), (.88, .92), (1, .6), (1, .2)], 16, '#b9def0', .8, 3)
    s = V('petald'); s.grad([(0, '#0e0f16'), (.4, '#1d212f'), (1, '#343a50')]); [s.line([(.5, 0), (.5 + k * .10, .45), (.5 + k * .17, .8)], 8, '#0a0b11', .8, 1, taper=True) for k in (-2, -1, 0, 1, 2)]; s.ell(.36, .62, .12, .16, '#4d5674', .5, 18); s.line([(.0, .2), (.0, .6), (.12, .92), (.5, .992), (.88, .92), (1, .6), (1, .2)], 17, '#5a83ad', .95, 2)
    s = V('teal'); s.grad([(0, '#3f7f94'), (.6, '#6cb0bd'), (1, '#8fc9cf')]); 
    for k in range(9): s.line([(.1, k / 9 + .02), (.5, k / 9 + .06), (.9, k / 9 + .02), (.9, k / 9 + .09)], 5, '#2f6c82', .8)
    s = V('ribbon'); s.grad([(0, '#2b2c33'), (.5, '#3a3b43'), (1, '#24252b')]); s.line([(.07, 0), (.07, 1)], 5, '#55565f', .9); s.line([(.93, 0), (.93, 1)], 5, '#121216', .9); V('grey').grad([(0, '#7b8088'), (1, '#9a9fa6')]); V('white').fill('#f2f0f2')
    s = V('pouch'); s.grad([(0, '#2b2d36'), (.4, '#3a4152'), (1, '#262a35')]); [s.line([(.05, .35 + k * .075), (.5, .30 + k * .075), (.95, .37 + k * .075)], 8, '#8fb4c6', .8, taper=True) for k in range(8)]
    s = V('bluerib'); s.grad([(0, '#24405a'), (1, '#3b6f92')]); [s.line([(.2, k / 7), (.7, k / 7 + .05), (.3, k / 7 + .1), (.8, k / 7 + .14)], 8, '#7fb2cb', .8, taper=True) for k in range(7)]; s.line([(.05, 0), (.05, 1)], 8, '#141b26'); s.line([(.95, 0), (.95, 1)], 8, '#141b26')
    V('black').fill('#17161a'); A.save(f'{T}/acc.png'); return A
