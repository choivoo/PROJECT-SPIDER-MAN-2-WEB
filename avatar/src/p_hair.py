"""Hair: scalp cap, fringe, side locks, ahoge, buns, loops, twin tails."""
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from rig import *; from paint import *; from geo import *
from p_coat import mirror_name, mbones, add_m
from p_body import sidx

C0 = np.array([0, 1.452, -.010]); AX = np.array([.0985, .1175, .121])


def zE(x, y, o):
    q = 1 - (x / (AX[0] + o)) ** 2 - (np.maximum(0, y - C0[1]) / (AX[1] + o)) ** 2; return C0[2] + (AX[2] + o) * np.sqrt(np.maximum(q, .015))


def build(c, T, mot):
    m = c.m; rng = np.random.default_rng(7); paint(T, rng); A = Atlas(8); A.w = A.h = 2048; A.rects = RECTS
    m.material('Hair', f'{T}/hair.png', shade=(.68, .42, .50), shift=-.02, toony=.90, outline=.095, ocolor=(.20, .03, .06), gi=.2, rim=(.16, .05, .06), rimpow=4.5); m.material('HairCap', f'{T}/hair.png', shade=(.68, .42, .50), shift=-.02, toony=.90, outline=.06, ocolor=(.20, .03, .06), gi=.2)
    H = 'J_Bip_C_Head'; c.hairA = A
    col = lambda kind, i: (lambda r: (r[0] + (r[2] - r[0]) * (i % 4) / 4 + .004, r[1], r[0] + (r[2] - r[0]) * (i % 4 + 1) / 4 - .004, r[3]))(A.uv(kind))
    # ---------------------------------------------------------------- scalp cap (two halves meeting in a zigzag parting)
    nP, nT = 41, 30; bun = np.array([.100, 1.496, -.082])
    ymin = lambda d: np.interp(d, [0, 45, 60, 72, 84, 98, 112, 128, 150, 180], [1.512, 1.500, 1.455, 1.430, 1.430, 1.422, 1.385, 1.358, 1.345, 1.338])
    def cap(sg):
        d = np.linspace(0, 180, nP); P = np.zeros((nP, nT, 3)); t = np.linspace(0, 1, nT)
        for i, a in enumerate(d):
            y0 = ymin(a); 
            # polar walk from crown to hairline
            top = np.arccos(np.clip((y0 - C0[1]) / (AX[1] + .007), -1, 1)) if y0 > C0[1] else np.pi / 2
            for j, q in enumerate(t):
                tot = top + max(0, C0[1] - y0) / .11; s = q * tot
                if s <= np.pi / 2: y = C0[1] + (AX[1] + .007) * np.cos(s); r = np.sin(s)
                else: y = C0[1] - (s - np.pi / 2) * .11; r = 1.
                kx = r * np.interp(y, [1.335, 1.35, 1.38, 1.42, 1.452], [.55, .70, .905, .985, 1.0]); kzb = r * np.interp(y, [1.335, 1.35, 1.36, 1.39, 1.42, 1.452], [.42, .50, .58, .77, .93, 1.0]); kz = kzb if a > 90 else r
                yy = np.clip((y - C0[1]) / (AX[1] + .007), 0, 1); bx = 1 + smooth(48, 84, a) * ((1 - yy ** 2.9) ** (1 / 2.9) / max((1 - yy ** 2) ** .5, 1e-3) - 1) if yy < .9999 else 1      # fuller crown behind the head band
                P[i, j] = (sg * np.sin(np.radians(a)) * (AX[0] + .007) * kx * bx, y, C0[2] + np.cos(np.radians(a)) * (AX[2] + .007) * kz)
        zz = np.abs(((t * 9) % 2) - 1) - .5; P[-1, :, 0] = zz * .012 * np.sin(np.pi * np.clip(t * 1.0, 0, 1)); P[0, :, 0] = 0
        return P
    for sg, nm in ((1, 'capL'), (-1, 'capR')):
        P = cap(sg); Q = P.reshape(-1, 3); b = bun * [sg, 1, 1]; dv = Q - b; dist = np.linalg.norm(dv, axis=1); ang = np.arctan2(dv[:, 2], dv[:, 1]); UV = np.stack([(ang / (2 * np.pi) * 3) % 1, np.clip(dist / .24, 0, 1)], 1)
        F = gridF(nP, nT); F = fixo(Q, F, C0); 
        # unwrap angle seams per face
        V2, U2, F2 = [], [], []
        a3 = ang[F] / (2 * np.pi); a3 = a3 - np.round(a3 - a3[:, :1]); u3 = a3 * 5
        V2 = Q[F].reshape(-1, 3); U2 = np.stack([(u3 - np.floor(u3.min(1, keepdims=True))).reshape(-1) / 2.2, np.clip(dist[F].reshape(-1) / .22, 0, 1)], 1); F2 = np.arange(len(V2)).reshape(-1, 3)
        N = vnormals(Q, F)[F].reshape(-1, 3); U2 = rect(np.clip(U2, 0, 1), A.uv('cap')); m.add(nm, 'HairCap', V2, F2, U2, rigid(len(V2), H), N); m.add(nm + '_lining', 'HairCap', V2 - N * .0024, F2[:, ::-1], np.repeat(rect(np.full((1, 2), .5), A.uv('dark')), len(V2), 0), rigid(len(V2), H), -N)
    P = cap(1)[-1][7:-3]; ln = P + [0, 0, .0002]; V, F, U = tube(ln, .0009, (0, 0, -1), 5, r=A.uv('dark')); m.add('parting', 'HairCap', V, F, U, rigid(len(V), H))
    # nape wisps
    for i, (a, l, w) in enumerate(((180, .022, .013), (161, .021, .013), (-161, .021, .013))):
        r = np.radians(a); y0 = ymin(abs(a)); k = np.interp(y0, [1.335, 1.35, 1.36, 1.39], [.42, .50, .58, .77]); kx = np.interp(y0, [1.335, 1.35, 1.38, 1.42], [.55, .70, .905, .985]); p = np.array([np.sin(r) * AX[0] * kx, y0 + .022, C0[2] + np.cos(r) * (AX[2]) * k * 1.10]); out = nrm(np.array([np.sin(r), 0, np.cos(r)]))
        path = curve([p + out * .002, p + out * .001 + [0, -.018, 0], p - out * .002 + [0, -.022 - l * .6, 0], p + out * .002 + [0, -.022 - l, 0]], 9); V, F, U = lock(path, interp([0, .4, 1], [w * .9, w, 0]), interp([0, .5, 1], [.004, .004, .001]), out, r=col('tail', i)); m.add(f'nape{i}', 'Hair', V, F, U, rigid(len(V), H))
    # ---------------------------------------------------------------- fringe, traced from the face close-up (pixels of that crop)
    def flk(nm, px, W, o, i, h=.0085, chain=None, prof=((0, .12, .45, .75, .92, 1), (.62, .92, 1, .74, .36, 0)), n=20, dz=0., curl=0.):
        zc = [p[2] if len(p) > 2 else np.nan for p in px]; q = np.array([p[:2] for p in px], float); x, y = fX(q[:, 0]), fY(q[:, 1]); P2 = curve(np.c_[x, y, 0 * x], n); t = np.linspace(0, 1, n); oo = o * np.interp(t, [0, .10, .32, 1], [.25, .55, 1, 1]); z = zE(P2[:, 0], P2[:, 1], oo) + dz * t ** 2; fz = 1 - c.head.far(np.c_[P2[:, :2], np.ones(n)], np.tile([0, 0, -1.], (n, 1)), 'near'); zt = np.where(np.isnan(fz), .046, fz + .008 + .3 * np.maximum(o - .010, 0)); low = smooth(1.475, 1.385, P2[:, 1]) if chain else 0; z = np.maximum(gaussian_filter1d(z * (1 - low) + np.minimum(zt, z) * low, 1.2, mode='nearest'), np.where(np.isnan(fz) | (np.abs(P2[:, 0]) > .085), -1, fz + .006))
        if np.isfinite(zc).any():
            zv = np.where(np.isfinite(zc), zc, zE(x, y, o)); path = curve(np.c_[x, y, zv], n); s_ = np.sign(x[-1]); k_ = path[:, 1] < 1.47; sx = .3 - c.head.far(np.c_[np.full(n, s_ * .3), path[:, 1:]], np.tile([-s_, 0, 0.], (n, 1)), 'near'); hx = np.where(np.isnan(sx), 0, sx) + .0065; path[:, 0] = s_ * gaussian_filter1d(np.where(k_, np.maximum(np.abs(path[:, 0]), hx), np.abs(path[:, 0])), 1.0, mode='nearest')
        else: path = np.c_[P2[:, 0], P2[:, 1], z]
        nup = nrm(np.c_[path[:, 0] / AX[0] ** 2, np.maximum(0, path[:, 1] - C0[1]) / AX[1] ** 2, (path[:, 2] - C0[2]) / AX[2] ** 2]); w = np.interp(t, *prof) * W * .00026; hh = np.interp(t, [0, .2, .8, 1], [.6, 1, .8, .15]) * h
        V, F, U = lock(path, w, hh, nup, sec=8); r = col('bang', i); U[:, 0] = r[0] + U[:, 0] * (r[2] - r[0]); U[:, 1] = np.clip((1.578 - V[:, 1]) / .235, 0.01, .99) * (r[3] - r[1]) + r[1]
        if chain:
            ch = m.chain(f'Bang_{nm}', H, [path[int(q_ * (n - 1))] for q_ in (.38, .66, 1.)]); c.bangs.append(ch[0]); tv = np.tile(t, len(V) // n + 1)[:len(V)]; JW = c.chainw((tv - .38) / .30, ch[:2], H)
        else: JW = rigid(len(V), H)
        if nm not in OVER: m.add('bang_' + nm, 'Hair', V, F, U, JW); return
        # Lower part of the fringe: drawn without depth, before the eyes, so brows, lashes and eyes stay on top of the hair from every angle.
        # MToon's own outline needs depth, therefore each lock carries its ink line as an inverted hull and locks are painted inside-out.
        N = vnormals(V, F); lo_ = V[F][..., 1].mean(1) < 1.482; hi = F[~lo_]; F = F[lo_]
        if len(hi): m.add('bang_' + nm, 'Hair', V, hi, U, JW, N)
        c.fringe.append((o, nm, V, F, U, JW, N))
    c.bangs = []; c.fringe = []; OVER = {'Lcheek', 'Lmid', 'L2', 'L3', 'L4', 'C1', 'C2', 'C3', 'R1', 'R2', 'R3', 'R4', 'Rcheek', 'Rmid'} | {f'thin{k}' for k in range(5)}
    m.material('HairFront', f'{T}/hair.png', shade=(.68, .42, .50), shift=-.02, toony=.90, gi=.2, rim=(.16, .05, .06), rimpow=4.5, mode='blend', queue=2960)
    F_ = [('Lback', [(662, 200), (578, 292), (486, 420), (378, 600, .048), (340, 800, .020), (356, 965, .022)], 72, .021, 2, 1), ('Lout', [(672, 200), (606, 304), (530, 450), (434, 640, .070), (388, 820, .046), (408, 955, .048)], 68, .021, 0, 1), ('Lcheek', [(682, 216), (636, 330), (564, 490), (486, 690, .086), (468, 850, .080), (558, 990, .087)], 62, .017, 1, 1), ('L2', [(692, 216), (652, 350), (596, 530), (536, 690), (496, 790)], 44, .0135, 2, 0), ('L3', [(702, 216), (672, 370), (624, 540), (586, 650), (580, 752)], 40, .0165, 3, 0),
          ('L4', [(713, 216), (690, 380), (652, 550), (632, 660), (650, 772)], 40, .0125, 0, 0), ('C1', [(724, 214), (706, 390), (682, 560), (684, 700), (720, 812)], 44, .0175, 1, 0), ('C2', [(738, 210), (722, 400), (705, 580), (715, 720), (752, 806)], 46, .0130, 2, 0), ('C3', [(752, 210), (765, 400), (768, 580), (782, 710), (822, 812)], 50, .0180, 3, 0),
          ('R1', [(768, 214), (790, 390), (814, 560), (828, 680), (816, 800)], 42, .0125, 0, 0), ('R2', [(780, 216), (806, 380), (850, 550), (876, 640), (858, 742)], 38, .0165, 1, 0), ('R3', [(790, 216), (826, 370), (886, 550), (930, 660), (976, 765)], 42, .0130, 2, 0), ('R4', [(802, 216), (850, 360), (930, 550), (984, 690), (1022, 790)], 44, .0165, 3, 0),
          ('Rcheek', [(812, 216), (864, 330), (940, 490), (1004, 690, .086), (1022, 850, .080), (932, 990, .087)], 62, .017, 0, 1), ('Rout', [(822, 200), (894, 304), (964, 450), (1060, 640, .070), (1106, 820, .046), (1074, 1002, .048)], 68, .021, 1, 1), ('Rback', [(832, 200), (922, 292), (1010, 420), (1116, 600, .048), (1154, 800, .020), (1138, 965, .022)], 72, .021, 3, 1)]
    F_ += [('Lmid', [(677, 200), (620, 318), (548, 470), (462, 665, .072), (424, 840, .050), (478, 985, .052)], 56, .0185, 2, 1), ('Rmid', [(817, 200), (878, 318), (950, 470), (1034, 665, .072), (1072, 840, .050), (1012, 985, .052)], 56, .0185, 3, 1)]
    F_ += [('Lside', [(392, 395, .016), (352, 560, .010), (338, 740, .004), (364, 925, .008)], 56, .012, 1, 1), ('Rside', [(1102, 395, .016), (1142, 560, .010), (1156, 740, .004), (1130, 925, .008)], 56, .012, 2, 1)]
    for nm, px, W, o, i, ch in F_: flk(nm, [(p[0], p[1] - 16 * (p[1] < 220 and p[1] > 200), *p[2:]) for p in px], W, o, i, chain=ch)
    # thinner accent strands on top of the fringe
    for k, (px, W, o) in enumerate((([(660, 225), (512, 430), (430, 640), (392, 800), (420, 975)], 16, .023), ([(834, 225), (990, 430), (1070, 640), (1104, 800), (1052, 940)], 16, .023))): flk(f'thin{k}', px, W, o, k, h=.0035)
    ink = rect(np.full((1, 2), .5), A.uv('ink'))
    for o, nm, V, F, U, JW, N in sorted(c.fringe, key=lambda q: q[0]): m.add('bang_' + nm + '_ink', 'HairFront', V + N * (.00095 * (1 - smooth(1.440, 1.480, V[:, 1])))[:, None], F[:, ::-1], np.repeat(ink, len(V), 0), JW, N); m.add('bang_' + nm + '_low', 'HairFront', V, F, U, JW, N)
    # hair between fringe and head band, sweeping back over the temples
    for sg in (1, -1):
        for k, (y1, z1) in enumerate(((1.535, .035), (1.51, .02), (1.485, .008))):
            p0 = np.array([sg * (.028 + .018 * k), 1.562 - .010 * k, .058 - .006 * k]); q = []
            for t in np.linspace(0, 1, 6): x = sg * (abs(p0[0]) + (.108 - abs(p0[0])) * np.sin(t * np.pi / 2)); y = p0[1] + (y1 - .075 - p0[1]) * t ** 1.3; q.append((x, y, min(zE(x, y, .012), .085 - .062 * t)))
            path = curve(q, 14); nu = nrm(path - C0); V, F, U = lock(path, interp([0, .3, .8, 1], [.010, .018, .016, .004]), .006, nu, r=col('bang', k)); U[:, 1] = np.clip((1.578 - V[:, 1]) / .235, .01, .99); m.add(f'temple{k}{sg}', 'Hair', V, F, U, rigid(len(V), H))
    # ---------------------------------------------------------------- ahoge
    a = np.array([(748, 222), (786, 160), (806, 95), (775, 42), (700, 50), (625, 125), (575, 240), (560, 350), (585, 445), (640, 515), (722, 556)], float); ax_, ay_ = fX(a[:, 0]), fY(a[:, 1]); z = np.r_[.054, .046, .036, .032, .044, .076, zE(ax_[6:], ay_[6:], np.array([.040, .040, .037, .035, .034]))]; path = curve(np.c_[ax_, ay_, z], 40); T_ = np.gradient(path, axis=0); V, F, U = lock(path, interp([0, .15, .5, .8, 1], [.0030, .0042, .0046, .0036, 0]), interp([0, .5, 1], [.0028, .0032, .0006]), [0, .25, 1], sec=8, r=col('tail', 1)); ch = m.chain('Ahoge', H, [path[k] for k in (2, 11, 21, 39)]); t = np.tile(np.linspace(0, 1, 40), 9)[:len(V)]; m.add('ahoge', 'Hair', V, F, U, c.chainw(np.interp(t, [0, 2 / 39, 11 / 39, 21 / 39, 1], [-.35, 0, 1, 2, 3]), ch[:3], H)); c.ahoge = ch
    # ---------------------------------------------------------------- buns
    bc, br = np.array([.1285, 1.5015, -.098]), .0400; ax = nrm([.62, .52, -.55]); e1 = nrm(np.cross(ax, [0, 0, 1.])); e2 = np.cross(ax, e1); n = 8
    for k in range(n):
        ph = 2 * np.pi * k / n + .2; rad = e1 * np.cos(ph) + e2 * np.sin(ph); s = np.linspace(.10, .93, 15) * np.pi; tw = .55 * (s / np.pi)      # slight spiral like wound hair
        rr = np.array([e1 * np.cos(ph + a_) + e2 * np.sin(ph + a_) for a_ in tw]); path = bc + br * (-np.cos(s)[:, None] * ax + np.sin(s)[:, None] * rr) * (1 + .075 * ((k * 5) % 3 - 1)); w = np.sin(s) * br * np.sin(np.pi / n) * 1.18 + .0025
        V, F, U = lock(path, w, .0165 * np.sin(s) ** .6 + .002, path - bc, sec=10, ridge=.45, r=col('bun', k)); add_m(c, f'bun{k}', 'Hair', V, F, U, rigid(len(V), H), None)
    for k, (p0_, tw_, k0, k1, w_) in enumerate(((.55, 1.5, .10, .80, .0062), (1.75, 1.2, .14, .86, .0052), (2.9, 1.7, .08, .74, .0066), (4.1, 1.3, .16, .90, .0050), (5.2, 1.6, .10, .78, .0060))):      # single strands wound over the bun
        s = np.linspace(k0, k1, 18) * np.pi; rr = np.array([e1 * np.cos(p0_ + tw_ * a_) + e2 * np.sin(p0_ + tw_ * a_) for a_ in np.linspace(0, 1, 18)]); path = bc + br * 1.30 * (-np.cos(s)[:, None] * ax + np.sin(s)[:, None] * rr); V, F, U = lock(path, interp([0, .3, .7, 1], [.002, w_, w_, 0]), interp([0, .5, 1], [.0025, .0042, .001]), path - bc, sec=6, r=col('bun', k)); add_m(c, f'bunwrap{k}', 'Hair', V, F, U, rigid(len(V), H), None)
    V, F, U = lathe([(0, -.036), (.022, -.030), (.035, -.012), (.037, .008), (.027, .027), (0, .037)], 16); V = place(V, bc, basis(ax, (0, 0, 1))); add_m(c, 'buncore', 'Hair', V, F, rect(U, A.uv('dark')), rigid(len(V), H), None)
    # loose loops that stick out of the bun
    for k, pts in enumerate(([(.112, 1.548, -.075), (.126, 1.585, -.070), (.150, 1.583, -.078), (.166, 1.555, -.090)], [(.105, 1.545, -.090), (.104, 1.578, -.098), (.125, 1.590, -.112), (.152, 1.572, -.118), (.166, 1.540, -.115)], [(.150, 1.545, -.075), (.178, 1.545, -.072), (.186, 1.515, -.078), (.170, 1.485, -.088)], [(.108, 1.535, -.080), (.100, 1.566, -.078), (.108, 1.590, -.080)])):
        path = curve(np.array(pts) - [.002, .0135, 0], 14); V, F, U = lock(path, interp([0, .3, .7, 1], [.0035, .0068, .0060, .0012] if k != 3 else [.003, .0040, .0028, 0]), interp([0, .5, 1], [.003, .0034, .001]), path - bc, sec=6, r=col('tail', k)); add_m(c, f'bunloop{k}', 'Hair', V, F, U, rigid(len(V), H), None)
    # ---------------------------------------------------------------- teardrop loops under the bells
    o = nrm(np.array([.074, 0, -.050])); L = lambda a_, y, s=0: tuple(np.array([.112, 0, -.082]) + o * a_ + np.array([0, y, 0]) + np.cross(o, [0, 1, 0]) * s)
    lp = [m.bone('Loop_1_L', H, L(.012, 1.452)), m.bone('Loop_2_L', 'Loop_1_L', L(.050, 1.335))]; mbones(c, lp)
    for k, (s, g, w) in enumerate(((-.013, 1.0, .0185), (.012, .90, .0170))):
        pts = [L(.004, 1.462, s), L(.040, 1.440, s), L(.074 * g, 1.402, s), L(.082 * g, 1.362, s), L(.064 * g, 1.332, s), L(.040 * g, 1.330, s), L(.024 * g, 1.352, s), L(.018 * g, 1.395, s), L(.012, 1.440, s)]; path = curve(pts, 34); V, F, U = lock(path, interp([0, .2, .5, .8, 1], [.012, w, w * 1.05, w * .8, .007]), interp([0, .2, .5, .8, 1], [.008, .0125, .0170, .0115, .005]), path - np.array(L(.040, 1.385, s)), sec=10, ridge=.15, r=col('bun', k)); w_ = np.clip((1.452 - V[:, 1]) / .05, 0, 1); add_m(c, f'loop{k}', 'Hair', V, F, U, Weights.pack(np.stack([1 - w_, w_], 1), [H, lp[0]]), None)
    # ---------------------------------------------------------------- twin tails
    r0 = np.array([.110, 1.468, -.090]); specs = [  # control points after the root, half width, thickness, up hint, chain id
        ([(.110, 1.34, -.098), (.124, 1.21, -.115), (.158, 1.07, -.145), (.206, .93, -.178), (.226, .82, -.198), (.204, .742, -.205)], .036, .016, (.35, 0, 1), 0),
        ([(.122, 1.34, -.108), (.152, 1.21, -.130), (.206, 1.07, -.165), (.272, .95, -.205), (.325, .875, -.232), (.348, .828, -.238)], .032, .015, (1, .15, .35), 1),
        ([(.112, 1.34, -.128), (.132, 1.21, -.158), (.172, 1.07, -.205), (.222, .93, -.252), (.254, .83, -.278), (.262, .772, -.288)], .036, .016, (.3, 0, -1), 2),
        ([(.096, 1.34, -.106), (.100, 1.21, -.122), (.118, 1.07, -.142), (.146, .95, -.160), (.166, .86, -.166), (.156, .805, -.160)], .025, .012, (-1, 0, .5), 3),
        ([(.120, 1.34, -.118), (.146, 1.21, -.146), (.192, 1.07, -.186), (.248, .94, -.226), (.282, .85, -.250), (.276, .785, -.256)], .038, .020, (1, 0, -.4), 1),
        ([(.104, 1.34, -.118), (.114, 1.21, -.142), (.140, 1.07, -.176), (.178, .94, -.206), (.200, .85, -.222), (.192, .775, -.228)], .032, .018, (-.4, 0, -1), 3),
        ([(.150, 1.36, -.108), (.196, 1.26, -.125), (.246, 1.15, -.148), (.284, 1.06, -.165), (.290, 1.00, -.168), (.280, .955, -.165)], .0095, .005, (1, 0, .3), 1),
        ([(.112, 1.35, -.140), (.128, 1.24, -.180), (.160, 1.10, -.235), (.200, .97, -.285), (.232, .87, -.310), (.262, .80, -.308)], .017, .009, (.2, 0, -1), 2),
        ([(.118, 1.34, -.102), (.140, 1.21, -.122), (.184, 1.06, -.156), (.240, .93, -.196), (.272, .85, -.216), (.300, .79, -.214)], .024, .012, (.8, 0, .7), 0)]
    n = 34; paths = []
    for k, (pts, w, h, up, ci) in enumerate(specs): p = curve([r0 + [0, .012, 0]] + [r0 * .35 + np.array(pts[0]) * .65 + [0, .035, 0]] + pts, n); paths.append(p)
    qs = (.10, .27, .44, .61, .78, 1.0); chs = [m.chain(f'Tail{"ABCD"[i]}_hair_L', H, [paths[k][int(round(q * (n - 1)))] for q in qs]) for i, k in enumerate((0, 1, 2, 3))]; [mbones(c, q) for q in chs]; c.hairch = chs
    for k, (pts, w, h, up, ci) in enumerate(specs):
        p = paths[k]; V, F, U = lock(p, interp([0, .08, .25, .55, .80, .93, 1], [w * .35 + .004, w * .55 + .003, w * .80, w, w * .78, w * .40, 0]), interp([0, .1, .5, .85, 1], [h * .7, h * .8, h, h * .6, .001]), up, sec=10, ridge=.25, r=col('tail', k)); t = np.tile(np.linspace(0, 1, n), 11)[:len(V)]; add_m(c, f'ttail{k}', 'Hair', V, F, U, c.chainw(np.interp(t, (0,) + qs, (-.5, 0, 1, 2, 3, 4, 5)), chs[ci][:5], H), None)
    # hair tie
    V, F, U = torus(.017, .0065, 18, 8, sx=1.35, sy=1.1); V = place(V, r0 + [.001, -.012, 0], basis([.1, 1, -.1], (0, 0, 1))); add_m(c, 'tie', 'Hair', V, F, rect(U, A.uv('dark')), rigid(len(V), H), None)
    def sp(m_, lg):
        mr = lambda q: [q, mirror_name(q)]
        m_.spring('twintail', sum([mr(q[0]) for q in chs], []), 1.5, .05, .40, .02, ['Head', 'Chest', 'Spine', 'Hips']); m_.spring('loop', mr(lp[0]), 2.2, .1, .5, 0, []); m_.spring('ahoge', [ch[0]], 1.8, .05, .35, 0, []); m_.spring('bang', c.bangs, 1.9, .08, .45, .0, [])
    c.springs = getattr(c, 'springs', []) + [sp]


def fixo(V, F, cen):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); bad = ((V[F].mean(1) - cen) * n).sum(1) < 0; F = F.copy(); F[bad] = F[bad][:, ::-1]; return F


RECTS = dict(bang=(0, 0, 1024, 2048), tail=(1024, 0, 1536, 2048), bun=(1536, 0, 2048, 1024), cap=(1536, 1024, 2048, 1920), dark=(1536, 1936, 1790, 2048), ink=(1800, 1936, 2048, 2048))


def paint(T, rng):
    A = Atlas(2048, '#c62a38')
    base, deep, lite = '#cf3a45', '#8f1f2d', '#ee7c76'
    for kind in ('bang', 'tail', 'bun'):
        x0, y0, x1, y1 = RECTS[kind]; w = (x1 - x0) // 4
        for i in range(4):
            s = View(A, x0 + i * w, y0, x0 + (i + 1) * w, y1)
            if kind == 'bang': s.grad([(0, '#7a1826'), (.045, '#a82734'), (.11, '#c4333f'), (.35, '#d13f49'), (.70, '#ca3843'), (1, '#b62e3b')])
            elif kind == 'tail': s.grad([(0, '#a02432'), (.12, '#c0333f'), (.45, '#d14049'), (.8, '#c23642'), (1, '#b2303f')])
            else: s.grad([(0, '#a02432'), (.25, '#ca3843'), (.5, '#d8474f'), (.8, '#c0333f'), (1, '#9c2331')])
            u, v = s.grid(); s.mask(np.clip((np.abs(u - .5) - .36) / .14, 0, 1) ** 1.5, deep, .50); s.mask(np.clip((np.abs(u - .5) - .455) / .02, 0, 1), '#6d1422', .85); s.streaks(rng, 6, deep, .55, .012, .035, (0, .45), (.55, 1), .02, .6); s.streaks(rng, 3, '#e45358', .35, .02, .05, (.1, .4), (.5, .95), .02, 1.2)
            if kind == 'bang':      # serrated highlight halo, as on the sheet
                yb = (.385, .345, .372, .360)[i]; a = (.62, .78, .50, .70)[i]; k = (1., .8, 1.15, .9)[i]; fl = i % 2      # horns up at the strand's sides, hollow top, a few points hanging down
                pts = [(.13, -.052), (.20, -.030), (.32, -.013), (.48, -.006), (.64, -.012), (.77, -.030), (.86, -.060), (.875, -.010), (.855, .034), (.825, .074), (.79, .034), (.735, .020), (.70, .047), (.665, .022), (.50, .017), (.36, .022), (.325, .040), (.29, .023), (.225, .030), (.19, .060), (.16, .026), (.135, -.010)]
                s.poly([(1 - x if fl else x, yb + y * k) for x, y in pts], lite, a, 1.3)
            if kind == 'tail': 
                for yb in (.47, .74): s.poly([(.38, yb), (.50, yb - .035), (.60, yb - .005), (.56, yb + .02), (.52, yb + .06), (.46, yb + .02)], lite, .60, 1.2)
            if kind == 'bun': s.streaks(rng, 7, '#8f1f2d', .7, .012, .03, (.05, .3), (.7, .95), .03, .8); s.poly([(.34, .44), (.5, .40), (.64, .45), (.60, .53), (.5, .56), (.40, .52)], '#f0817a', .65, 1.5)
    s = View(A, *RECTS['cap']); s.grad([(0, '#a22633'), (.25, '#c43540'), (.6, '#d03f48'), (1, '#ca3843')]); s.streaks(rng, 26, deep, .60, .006, .016, (0, .3), (.45, 1), .006, .5); s.streaks(rng, 6, '#f07f79', .5, .02, .035, (.42, .5), (.56, .62), .004, 1)
    View(A, *RECTS['dark']).fill('#7c1624'); View(A, *RECTS['ink']).fill('#36060f'); A.save(f'{T}/hair.png')
