"""Fringe traced from the sheet's face close-up: three wide curved panels (centre, two cheek locks) with the strand lines and highlights drawn on them.
Trace pixels are those of the close-up crop (330,150)-(1190,1010) enlarged to 1500 px."""
import numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from shapely.geometry import Polygon
from shapely import contains_xy, distance, points
from rig import *; from paint import *; from geo import *

C0 = np.array([0, 1.452, -.010]); K = 860 / 1500
X = lambda a: (330 + np.asarray(a, float) * K - 738) * .00026      # the drawn parting sits at 738
Y = lambda b: 1.312 + (1165 - (150 + np.asarray(b, float) * K)) * .00026
TH = 118.; Y0, Y1 = 1.336, 1.590                                   # texture window: angle +-118 deg, height


def Rx(y): u = np.clip((y - C0[1]) / .1335, 0, .9995); return .1135 * np.sqrt(1 - u ** 2) * np.interp(y, [1.335, 1.36, 1.40, 1.45], [.955, .975, 1., 1.])
def ang(x, y): return np.degrees(np.arcsin(np.clip(x / Rx(y), -1, 1)))
def uv(th, y): return (np.asarray(th) + TH) / (2 * TH), (Y1 - np.asarray(y)) / (Y1 - Y0)


def T(p):
    """trace point -> (angle, height); ('t', deg, y) passes through"""
    if p[0] == 't': return float(p[1]), float(p[2])
    y = float(Y(p[1])); return float(ang(X(p[0]), y)), y


def path(pts, step=.0010):
    """closed outline; '*' marks a corner, the runs between corners are splines"""
    q = np.array([T(p) for p in pts]); cor = [i for i, p in enumerate(pts) if p[-1] == '*']; q = np.roll(q, -cor[0], 0); cor = [i - cor[0] for i in cor] + [len(q)]; q = np.vstack([q, q[:1]]); out = []
    for a, b in zip(cor[:-1], cor[1:]):
        s = q[a:b + 1]; m = np.c_[np.radians(s[:, 0]) * .1, s[:, 1], 0 * s[:, 0]]; L = np.linalg.norm(np.diff(m, axis=0), axis=1).sum(); n = max(2, int(L / step) + 1); r = curve(m, n) if len(m) > 2 else m[0] + (m[1] - m[0]) * np.linspace(0, 1, n)[:, None]; out.append(r[:-1, :2])
    return np.vstack(out)


def mesh(o, gap=.0036):
    pg = Polygon(o).buffer(0); x0, y0, x1, y1 = pg.bounds; gx, gy = np.meshgrid(np.arange(x0, x1, gap), np.arange(y0, y1, gap * .87)); gx[::2] += gap / 2; g = np.c_[gx.ravel(), gy.ravel()]; ok = contains_xy(pg.buffer(-gap * .45), g[:, 0], g[:, 1]); P = np.vstack([o, g[ok]]); F = Delaunay(P).simplices; c = P[F].mean(1); F = F[contains_xy(pg, c[:, 0], c[:, 1])]
    a, b = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; cr = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; F = F[abs(cr) > 1e-9]; cr = cr[abs(cr) > 1e-9]; F[cr < 0] = F[cr < 0][:, ::-1]; return P, F, distance(pg.boundary, points(P))


CENTRE = [(710, 104, '*'), (860, 112), (1010, 200), (1140, 370), (1232, 560), (1284, 780), (1300, 960), (1262, 1100, '*'), (1190, 1020), (1125, 930), (1089, 852, '*'), (1096, 940), (1130, 1068, '*'), (1050, 985), (975, 875), (919, 735, '*'), (912, 860), (917, 990), (932, 1104, '*'), (914, 1084), (906, 1062, '*'), (903, 1090), (900, 1128, '*'), (862, 1072), (845, 1026, '*'), (846, 1085), (854, 1148, '*'), (800, 1141), (735, 1127), (714, 1114, '*'), (718, 1159, '*'), (664, 1110), (622, 1030), (600, 972, '*'), (608, 1055), (634, 1148, '*'), (558, 1080), (508, 1000), (487, 948, '*'), (494, 1015), (513, 1088, '*'), (462, 985), (432, 860), (420, 716, '*'), (392, 830), (362, 930), (343, 1068, '*'), (312, 950), (303, 850, '*'), (262, 950), (212, 1090, '*'), (160, 960), (168, 760), (240, 520), (380, 280), (560, 112)]
CHEEK_L = [(704, 142, '*'), (622, 114), (555, 131), (486, 183), (438, 255), (380, 342), (300, 480), (236, 690), (226, 860), (252, 1000), (292, 1130), (338, 1270), (386, 1390, '*'), (330, 1374), (280, 1324, '*'), (324, 1402), (402, 1453, '*'), (300, 1453), (212, 1406), (138, 1322, '*'), (152, 1402), (198, 1478, '*'), (110, 1408), (52, 1302), (20, 1182, '*'), (24, 1264), (48, 1345, '*'), ('t', -74, 1.390), ('t', -88, 1.412), ('t', -100, 1.445), ('t', -104, 1.480), ('t', -100, 1.512), ('t', -80, 1.547), ('t', -52, 1.571), (560, 52)]
CHEEK_R = [(716, 142, '*'), (764, 146), (832, 117), (905, 132), (962, 182), (1044, 294), (1112, 398), (1186, 570), (1222, 780), (1204, 950), (1164, 1120), (1122, 1270), (1078, 1390, '*'), (1140, 1374), (1190, 1330, '*'), (1140, 1414), (1058, 1456, '*'), (1160, 1455), (1262, 1410), (1342, 1312, '*'), (1330, 1402), (1262, 1490, '*'), (1360, 1408), (1425, 1290), (1450, 1182, '*'), (1448, 1264), (1424, 1345, '*'), ('t', 74, 1.390), ('t', 88, 1.412), ('t', 100, 1.445), ('t', 104, 1.480), ('t', 100, 1.512), ('t', 80, 1.547), ('t', 52, 1.571), (870, 52)]

STRANDS = [  # thin tapering strand lines: points, width
    ([(645, 200), (600, 300), (582, 400), (580, 490)], 3), ([(585, 235), (522, 305), (482, 372)], 3), ([(772, 198), (830, 280), (872, 390)], 3), ([(822, 180), (920, 240), (990, 330)], 3), ([(882, 470), (905, 600), (920, 738)], 5), ([(455, 560), (430, 640), (420, 720)], 6), ([(560, 520), (560, 700), (574, 850), (601, 980)], 4), ([(600, 690), (640, 780), (705, 868)], 3), ([(765, 842), (790, 930), (845, 1030)], 4), ([(785, 690), (788, 740), (796, 790)], 2.4),
    ([(318, 640), (304, 740), (303, 852)], 5), ([(440, 765), (452, 850), (488, 952)], 4), ([(380, 640), (350, 760), (345, 850)], 2.4), ([(592, 900), (622, 985), (668, 1078), (718, 1118)], 5), ([(868, 900), (886, 990), (906, 1064)], 3), ([(1040, 650), (1062, 760), (1089, 854)], 5), ([(980, 760), (1010, 850), (1060, 930)], 3), ([(1095, 735), (1130, 850), (1195, 960)], 4), ([(960, 600), (968, 680), (990, 740)], 2.4), ([(700, 860), (720, 960), (742, 1040)], 2.2), ([(540, 860), (548, 930), (575, 1010)], 2.4),
    # cheek locks
    ([(128, 670), (92, 820), (88, 1000)], 3), ([(182, 960), (208, 1100), (262, 1240), (330, 1350)], 5), ([(150, 1060), (180, 1200), (240, 1300)], 3), ([(92, 1200), (120, 1290), (190, 1390)], 4), ([(40, 800), (22, 960), (30, 1110)], 3), ([(250, 470), (180, 640), (160, 800)], 2.4), ([(320, 330), (240, 440), (205, 520)], 2.6),
    ([(1290, 720), (1312, 860), (1298, 1020)], 3), ([(1268, 960), (1240, 1100), (1195, 1230), (1120, 1350)], 5), ([(1300, 1060), (1272, 1200), (1215, 1300)], 3), ([(1372, 1190), (1345, 1290), (1280, 1395)], 4), ([(1400, 800), (1420, 960), (1408, 1110)], 3), ([(1180, 470), (1250, 640), (1268, 790)], 2.4), ([(1115, 330), (1190, 440), (1228, 520)], 2.6)]
GLOSS = [[(92, 560), (165, 395), (232, 302), (205, 370), (192, 422), (236, 404), (232, 446), (272, 442), (304, 418), (272, 500), (256, 560), (230, 622), (224, 560), (200, 514), (165, 520), (125, 562), (84, 622)], [(294, 588), (330, 510), (360, 428), (374, 480), (418, 490), (402, 540), (376, 606), (365, 560), (340, 554), (312, 580)], [(456, 652), (450, 610), (470, 560), (500, 562), (541, 483), (549, 530), (557, 602), (520, 562), (482, 602)],
         [(599, 500), (615, 483), (640, 530), (690, 556), (740, 546), (766, 513), (766, 570), (760, 667), (741, 620), (720, 636), (680, 666), (641, 640), (626, 672), (606, 610), (600, 550)], [(799, 513), (815, 545), (845, 535), (866, 503), (871, 560), (881, 657), (855, 605), (830, 610), (805, 662), (800, 590)], [(928, 498), (960, 520), (1000, 506), (1031, 438), (1041, 500), (1087, 572), (1040, 576), (1010, 591), (985, 622), (960, 560)], [(1056, 438), (1080, 470), (1122, 594), (1090, 530)], [(1130, 398), (1180, 426), (1211, 380), (1188, 305), (1240, 370), (1296, 448), (1262, 472), (1232, 470), (1201, 527), (1180, 460)]]
UNDER = [[(446, 246), (488, 182), (560, 131), (622, 117), (688, 152), (622, 159), (552, 172), (492, 206)], [(752, 159), (830, 121), (902, 135), (948, 176), (988, 232), (1044, 300), (960, 236), (880, 182), (820, 166)]]


def paint(T_):
    A = Atlas(2048, '#d03c47'); A.w = A.h = 2048; v = View(A, 0, 0, 2048, 2048); q = lambda pts: [uv(*T(p)) for p in pts]
    yy = lambda b: float(uv(0, Y(b))[1]); v.grad([(yy(60), '#b42c3a'), (yy(170), '#c63540'), (yy(420), '#cf3a45'), (yy(800), '#d13e48'), (yy(1150), '#cb3a45'), (yy(1480), '#b93040')])
    gu, gv = v.grid(); th = gu * 2 * TH - TH; y = Y1 - gv * (Y1 - Y0); x = np.sin(np.radians(th)) * Rx(y); px = (x / .00026 + 738 - 330) / K; py = ((1165 - (y - 1.312) / .00026) - 150) / K
    v.mask(np.exp(-((px - 775) / 120) ** 2 - ((py - 985) / 95) ** 2), '#d9716c', .62)                       # the paler, almost translucent centre tips
    v.mask(np.exp(-((px - 160) / 95) ** 2 - ((py - 470) / 130) ** 2) + np.exp(-((px - 1265) / 95) ** 2 - ((py - 420) / 130) ** 2), '#dd5a5c', .45)
    v.mask(np.clip((np.abs(px - 725) - 575) / 160, 0, 1) * np.clip((py - 500) / 400, 0, 1), '#a92a3a', .55); v.mask(np.clip((np.abs(th) - 72) / 26, 0, 1), '#a92a3a', .6)
    for s in (CHEEK_L, CHEEK_R):                                                                               # soft shade the cheek locks throw on the centre
        o = path(s); w = np.c_[np.degrees(o[:, 0] / .1), o[:, 1]]; U = np.c_[uv(w[:, 0], w[:, 1])]; m = v._m(lambda d, k: d.line(v.P(U[: int(len(U) * .30)], k), fill=255, width=26 * k), blur=9); v.mask(m, '#8f2030', .55)
    for g in GLOSS: p = q(g); v.poly(p, '#ec8078', .92, 1.4); c = np.mean(p, 0); v.poly([tuple(c + (np.array(z) - c) * [.55, .5]) for z in p], '#f29a90', .45, 9)
    for g in UNDER: v.poly(q(g), '#7a1a28', 1, 1.)
    dense = lambda p, n=28: [uv(*w) for w in (lambda m: np.c_[np.degrees(m[:, 0]), m[:, 1]])(curve(np.array([(np.radians(T(z)[0]), T(z)[1], 0) for z in p]), n)[:, :2])]
    for p, w in STRANDS: v.line(dense(p), w * 2.6, '#7c1a28', .95, .8, taper=True)
    for s in (CENTRE, CHEEK_L, CHEEK_R): o = path(s); v.line([uv(np.degrees(a / .1), b) for a, b in o[::2]], 11, '#4a0c18', 1, .7, closed=True)
    A.save(f'{T_}/fringe.png')


def build(c, T_):
    m = c.m; H = 'J_Bip_C_Head'; paint(T_); kw = dict(shade=(.68, .42, .50), shift=-.02, toony=.90, gi=.2, rim=(.16, .05, .06), rimpow=4.5)
    m.material('Fringe', f'{T_}/fringe.png', **kw); m.material('HairFront', f'{T_}/fringe.png', mode='blend', queue=2960, **kw)
    # height field z(angle, y): ellipsoid above, resting on the face below; x is never touched, so the front view stays the traced one
    gt, gy = np.radians(np.arange(-117, 118, 2.)), np.arange(1.330, 1.600, .003); tt, yy = np.meshgrid(gt, gy, indexing='ij'); xx = Rx(yy) * np.sin(tt); fz = (1 - c.head.far(np.c_[xx.ravel(), yy.ravel(), np.ones(xx.size)], np.tile([0, 0, -1.], (xx.size, 1)), 'near')).reshape(xx.shape); fz[(np.abs(xx) > .074) | (np.abs(tt) > 1.5)] = np.nan
    def field(off):
        u = np.clip((yy - C0[1]) / (.1175 + off), 0, .9995); ze = C0[2] + (.121 + off) * np.sqrt(1 - u ** 2) * np.cos(tt); low = np.clip((1.478 - yy) / .085, 0, 1); low = low * low * (3 - 2 * low); lay = off - .012
        fill = fz.copy(); idx = distance_transform_edt(np.isnan(fill), sampling=[1, 6], return_distances=False, return_indices=True); fill = fill[idx[0], idx[1]]; drop = np.where(np.isnan(fz), np.maximum(np.abs(xx) - np.abs(xx[idx[0], idx[1]]), 0) * .42, 0); near = fill + .0085 + lay * .9 - drop
        w = low * smooth(1.35, .80, np.abs(tt)); z = gaussian_filter(ze * (1 - w) + np.minimum(ze, near) * w, [1.6, 1.6]); lim = np.where(np.isnan(fz), -1, fz + .0050 + lay * .8); return gaussian_filter(np.maximum(z, lim), [.8, .8])
    for nm, tr, o_, puff in (('centre', CENTRE, .0120, .0040), ('cheekL', CHEEK_L, .0170, .0042), ('cheekR', CHEEK_R, .0170, .0042)):
        P, F, d = mesh(path(tr)); th = P[:, 0] / .1; y = P[:, 1]; Z = field(o_); e = 1.5e-2; q = lambda a, b: map_coordinates(Z, [(a - gt[0]) / (gt[1] - gt[0]), (b - gy[0]) / (gy[1] - gy[0])], order=1, mode='nearest')
        z = q(th, y); x = Rx(y) * np.sin(th); tx, tz = Rx(y) * np.cos(th), (q(th + e, y) - q(th - e, y)) / (2 * e); n_ = np.c_[-tz, tx]; n_ /= np.linalg.norm(n_, axis=1, keepdims=True) + 1e-9
        cur = -puff * np.exp(-d / .0030); z = z + cur * np.maximum(n_[:, 1], 0); x = x + cur * n_[:, 0] * (np.abs(th) > .9)
        x0_, z0_ = x, z                                                                                          # the shading keeps the undeformed shape
        if nm != 'centre':                                                                                       # lock tips fall outside the jaw and back towards the ear, as in the sheet's side views
            s_ = np.clip((1.412 - y) / .060, 0, 1); s_ = s_ * s_ * (3 - 2 * s_) * np.clip((1.75 - np.abs(th)) / .5, 0, 1); x = x + np.sign(x) * .0045 * s_; zb = z - .024 * s_
            hit = 1 - c.head.far(np.c_[x, y, np.ones(len(x))], np.tile([0, 0, -1.], (len(x), 1)), 'near'); ok = np.isfinite(hit) & (hit > -.05); z = np.where(ok, np.maximum(zb, np.minimum(hit + .0060, z)), zb)
        V = np.c_[x, y, z]; t = np.degrees(th); U = np.c_[uv(t, y)]; V0 = np.c_[x0_, y, z0_]; N = nrm(vnormals(V0, F) * .30 + nrm((V0 - C0) * [1, .55, 1]) * .70)      # rounded-head normals keep the toon shading clean
        if nm == 'centre': grp = [('CL', t < ang(X(420), Y(716)), (340, 1068), (330, 700)), ('CM', (t >= ang(X(420), Y(716))) & (t < ang(X(919), Y(735))), (700, 1150), (690, 700)), ('CR', t >= ang(X(919), Y(735)), (1130, 1068), (1080, 700))]
        else: s = -1 if nm == 'cheekL' else 1; grp = [(nm, np.ones(len(V), bool), (395, 1450) if s < 0 else (1065, 1450), (240, 760) if s < 0 else (1220, 760))]
        J = np.full((len(V), 4), H, dtype=object); W = np.zeros((len(V), 4)); W[:, 0] = 1
        for g, sel, tip, root in grp:
            pts = []
            for f in (0, .5, 1.):
                a = np.array(root) + (np.array(tip) - root) * f; b = np.array([X(a[0]), Y(a[1])]); i = np.argmin(np.hypot(V[:, 0] - b[0], V[:, 1] - b[1])); pts.append(V[i])
            ch = m.chain(f'Bang_{g}', H, pts); c.bangs.append(ch[0]); y_a, y_b = Y(root[1]), Y(tip[1]); tv = (y_a - y[sel]) / (y_a - y_b) * 2; j, w_ = c.chainw(tv, ch[:2], H); n = j.shape[1]; J[sel, :n] = j; W[sel] = 0; W[sel, :n] = w_
        lo = V[F][..., 1].mean(1) < 1.482; m.add('fringe_' + nm, 'Fringe', V, F[~lo], U, (J, W), N); m.add('fringe_' + nm + '_low', 'HairFront', V, F[lo], U, (J, W), N)
