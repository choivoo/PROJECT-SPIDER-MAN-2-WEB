"""손(가죽장갑)·도구·동물 모델: SDF → 마칭큐브 → Blender 정리/데시메이트 → AO 굽기 → assets/mesh/models.json"""
import sys, os, json, base64; sys.path.insert(0, os.path.dirname(__file__))
from common import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes
LAY = dict(grass=0, soil=1, forest=2, granite=3, basalt=5, bark_pine=14, rings=15, planks=16, leather=21, linen=22, steel=23, none=255)
r = np.random.default_rng(5)

def cap(P, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d + 1e-12), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def ell(P, c, s, R=None):
    q = P - np.asarray(c, float); 
    if R is not None: q = q @ R
    s = np.asarray(s, float); k0 = np.linalg.norm(q / s, axis=-1); k1 = np.linalg.norm(q / s ** 2, axis=-1); return k0 * (k0 - 1) / (k1 + 1e-9)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def poly(f, lo, hi, step):
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / step).astype(int); ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); D = f(P); V, F, _, _ = marching_cubes(D, 0, spacing=(step,) * 3); return V + lo, F[:, ::-1]

def finish(V, F, tris, smooth=2):
    bpy.ops.wm.read_factory_settings(use_empty=True); o = mesh('m', V, F); bpy.context.view_layer.objects.active = o; o.select_set(True)
    if smooth: m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth
    if len(F) > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(F)
    m = o.modifiers.new('t', 'TRIANGULATE'); dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh()
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); N_ = np.empty_like(V); me.vertices.foreach_get('normal', N_)
    F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); return V.reshape(-1, 3), N_.reshape(-1, 3), F.reshape(-1, 3)
def flat(V, F): # 각진 음영
    W = np.asarray(V)[np.asarray(F)]; n = np.cross(W[:, 1] - W[:, 0], W[:, 2] - W[:, 0]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12; return W.reshape(-1, 3), np.repeat(n, 3, 0), np.arange(len(F) * 3).reshape(-1, 3)
def tube(P, R, k=10, sx=1., close=True):
    P = np.asarray(P, float); n = len(P); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-12; ref = np.array([0, 0, 1.]) if abs(d[0, 2]) < .8 else np.array([1., 0, 0]); s = np.cross(d, ref); s /= np.linalg.norm(s, axis=1)[:, None]; u = np.cross(s, d); R = np.broadcast_to(R, n); a = np.arange(k) * 2 * math.pi / k
    o = np.stack([s * math.cos(q) * sx + u * math.sin(q) for q in a], 1); V = (P[:, None] + o * R[:, None, None]).reshape(-1, 3); No = (s[:, None] * (np.cos(a) / sx)[None, :, None] + u[:, None] * np.sin(a)[None, :, None]).reshape(-1, 3); No /= np.linalg.norm(No, axis=1)[:, None]
    F = [[i * k + j, i * k + k + (j + 1) % k, i * k + (j + 1) % k] for i in range(n - 1) for j in range(k)] + [[i * k + j, i * k + k + j, i * k + k + (j + 1) % k] for i in range(n - 1) for j in range(k)]
    if close:
        for e, sg in ((0, -1), (n - 1, 1)):
            b = len(V); V = np.concatenate([V, P[e][None], V[e * k:e * k + k]]); No = np.concatenate([No, np.tile(d[e] * sg, (k + 1, 1))]); F += [[b, b + 1 + j, b + 1 + (j + 1) % k] if sg > 0 else [b, b + 1 + (j + 1) % k, b + 1 + j] for j in range(k)]
    return V, No, np.array(F)

class Model:
    def __init__(s): s.p = []
    def add(s, V, No, F, lay, tint=(.5, .5, .5), part=0):
        t = np.broadcast_to(np.asarray(tint, float), (len(V), 3)); s.p.append((np.asarray(V, float), np.asarray(No, float), np.asarray(F), np.full(len(V), lay), t, np.broadcast_to(part, len(V)))); return s
    def out(s, name, xf=None, ao=.05, aom=.25, rays=40):
        b = 0; V, No, F, L, T, Pt = [], [], [], [], [], []
        for v, n, f, l, t, p in s.p: V.append(v); No.append(n); F.append(f + b); L.append(l); T.append(t); Pt.append(p); b += len(v)
        V, No, F, L, T, Pt = map(np.concatenate, (V, No, F, L, T, Pt)); bv = BVHTree.FromPolygons(V.tolist(), F.tolist()); A = np.ones(len(V)); q = np.random.default_rng(1).normal(size=(rays, 3)); q /= np.linalg.norm(q, axis=1)[:, None]
        for i in range(len(V)):
            n = No[i]; d = q * np.sign(q @ n)[:, None]; d = d + n * .35; d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; o = Vector(V[i] + n * ao * .03); h = 0
            for e in d:
                t = bv.ray_cast(o, Vector(e), ao)
                if t[0] is not None: h += 1 - .5 * t[3] / ao
            A[i] = 1 - h / rays
        A = aom + (1 - aom) * A; sc = np.abs(V).max() / 32000
        MODELS[name] = dict(s=float(sc), nv=len(V), p=b64((V / sc).round().astype('<i2')), n=b64((No * 127).round().astype('i1')), c=b64(np.concatenate([np.clip(T * 255, 0, 255), A[:, None] * 255], 1).round().astype('u1')), m=b64(np.stack([L, Pt], 1).astype('u1')), i=b64(F.astype('<u2')))
        print(f'[model] {name}: {len(V)} verts {len(F)} tris', flush=True)
MODELS = {}; b64 = lambda a: base64.b64encode(a.tobytes()).decode()

# ------------------------------------------------------------------ 손
def rot(ax, a): ax = np.asarray(ax, float) / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def hand(curls, thumb, spread=(.10, .02, -.05, -.13)):
    """손바닥 +z, 손가락 +y, 엄지 -x (오른손을 손바닥 쪽에서 본 모습). curls: 손가락별 3관절 굽힘"""
    bx = [-.031, -.0095, .0125, .0325]; by = [.094, .098, .093, .083]; Ls = [(.044, .027, .022), (.049, .031, .023), (.045, .028, .022), (.035, .021, .019)]; rr = [.0112, .0114, .0108, .0096]; seg = []
    for i in range(4):
        p = np.array([bx[i], by[i], 0.]); a = 0; R0 = rot([0, 0, 1], spread[i] * -1); c = []
        for k in range(3):
            a += curls[i][k]; d = R0 @ np.array([0, math.cos(a), math.sin(a)]); q = p + d * Ls[i][k]; c.append((p, q, rr[i] * (1 - .09 * k), rr[i] * (1 - .09 * (k + 1)))); p = q
        seg.append(c)
    p = np.array([-.026, .026, .008]); tc = []
    for (d, l, ra, rb) in thumb: d = np.array(d, float); d /= np.linalg.norm(d); q = p + d * l; tc.append((p, q, ra, rb)); p = q
    def f(P):
        D = cap(P, (-.020, .012, 0), (-.030, .088, 0), .0175, .0125)
        for a, b, ra, rb in [((-.006, .008, 0), (-.0095, .092, .0), .019, .0135), ((.010, .010, 0), (.0125, .088, 0), .0185, .013), ((.021, .014, 0), (.031, .078, .0), .016, .0118), ((0, -.05, 0), (0, .012, 0), .0275, .0235)]: D = smin(D, cap(P, a, b, ra, rb), .014)
        D = smin(D, ell(P, (.024, .036, .010), (.013, .030, .012)), .012); fs = None
        for c in seg:
            g = None
            for a, b, ra, rb in c: q = cap(P, a, b, ra, rb); g = q if g is None else smin(g, q, .0045)
            j = np.linalg.norm(P - c[1][0], axis=-1) - c[1][2] * 1.07; g = smin(g, j, .004); fs = g if fs is None else np.minimum(fs, g)
        D = smin(D, fs, .0065); g = None
        for a, b, ra, rb in tc: q = cap(P, a, b, ra, rb); g = q if g is None else smin(g, q, .007)
        D = smin(D, g, .012); cuff = cap(P, (0, -.040, 0), (0, -.026, 0), .0315, .0305); D = smin(D, cuff, .004) # 장갑 끝단
        return D + .00055 * np.sin(P[..., 1] * 520 + P[..., 0] * 160) * np.exp(-((P[..., 1] - .0) / .03) ** 2)
    allp = np.array([x for c in seg for s in c for x in s[:2]] + [x for s in tc for x in s[:2]] + [(0, -.05, 0)]); lo, hi = allp.min(0) - .034, allp.max(0) + .034; lo[1] = -.052
    V, F = poly(f, lo, hi, .0021); return finish(V, F, 5200, 2)
def sleeve(m):
    n = 34; k = 44; t = np.linspace(0, 1, n); a = np.arange(k) / k * 2 * math.pi; y = -.034 - .34 * t; V = []
    for i in range(n):
        base = .0345 + .020 * t[i] ** .8 + (.0042 if t[i] < .085 else 0); fo = .0030 * np.sin(a * 3 + t[i] * 9) * (t[i] > .05) + .0034 * np.sin(t[i] * 46 + 1.4 * np.sin(a * 2 + 1)) * ss(.08, .2, t[i]) * (1 - .4 * t[i]); rad = base + fo; V.append(np.stack([np.cos(a) * rad, np.full(k, y[i]), np.sin(a) * rad], -1))
    V = np.concatenate(V); F = np.array([[i * k + j, i * k + (j + 1) % k, i * k + k + (j + 1) % k] for i in range(n - 1) for j in range(k)] + [[i * k + j, i * k + k + (j + 1) % k, i * k + k + j] for i in range(n - 1) for j in range(k)]); V, No, F = finish(V, F, 9999, 0)
    if ((V - [0, 1, 0] * V) * No).sum() < 0: No = -No; F = F[:, ::-1]
    m.add(V, No, F, LAY['linen'], (.42, .47, .55))
def mk_hand(name, *a, **k):
    m = Model(); V, No, F = hand(*a, **k); m.add(V, No, F, LAY['leather'], (.62, .55, .50)); sleeve(m); m.out(name, ao=.035)
TH = lambda *d: [(d[0], .036, .0165, .0135), (d[1], .031, .0130, .0118), (d[2], .026, .0118, .0098)]
def hands():
    mk_hand('hand_hold', [(.42, .50, .42), (.36, .46, .42), (.40, .50, .42), (.50, .55, .45)], TH((-.9, .55, .55), (-.55, .75, .75), (-.1, .80, .75)), (.16, .04, -.07, -.19))
    mk_hand('hand_grip', [(1.30, 1.55, .95), (1.36, 1.60, .95), (1.42, 1.60, .95), (1.45, 1.6, .95)], TH((-.55, .75, .75), (.15, .75, .85), (.75, .55, .30)), (.02, 0, -.02, -.05))
    mk_hand('hand_free', [(.30, .42, .30), (.38, .52, .36), (.48, .60, .40), (.55, .62, .42)], TH((-.75, .8, .35), (-.45, .95, .35), (-.15, 1, .30)), (.09, .02, -.05, -.13))

# ------------------------------------------------------------------ 도구 (손잡이 축 = y, 손 위치 = 원점)
def handle(m, L0, L1, w=.0135, bend=.012):
    t = np.linspace(0, 1, 18); P = np.stack([0 * t, L0 + (L1 - L0) * t, bend * np.sin(t * 5.2)], -1); R = w * (1 + .16 * np.cos(t * 6.28) + .25 * ss(.12, 0, t)); m.add(*tube(P, R, 14, 1.25), LAY['planks'], (.44, .39, .34))
def lash(m, y, n, rad, sx, tilt=.25, w=.0032):
    for i in range(n): a = np.linspace(0, 6.2832, 22); P = np.stack([np.cos(a) * rad * sx, y + (i - n / 2) * w * 1.75 + np.sin(a) * tilt * rad * (1 if i % 2 else -1), np.sin(a) * rad], -1); m.add(*tube(P, w, 6, close=False), LAY['linen'], (.56, .47, .36))
def knap(f, lo, hi, tris): # 떼어낸 듯 각진 석기
    V, F = poly(f, lo, hi, .0032); V, No, F = finish(V, F, tris, 1); return flat(V, F)
def tools():
    m = Model(); handle(m, -.10, .37); n = r.normal(size=(26, 3)); n /= np.linalg.norm(n, axis=1)[:, None]
    def ax(P):
        x, y, z = P[..., 0], P[..., 1] - .315, P[..., 2]; t = np.clip((x + .055) / .19, 0, 1); d = np.maximum(np.abs(y) - (.030 + .036 * t ** 1.6), np.abs(z) - (.021 * (1 - t ** 1.4) + .0015)); d = np.maximum(d, np.maximum(-x - .055, x - .135 + 6 * y * y)); q = np.stack([x - .035, y, z * 2.4], -1)
        for i, v in enumerate(n): d = np.maximum(d, (q @ v) - (.074 + .016 * ((i * 7) % 5) / 5))
        return d
    m.add(*knap(ax, (-.075, .22, -.04), (.155, .41, .04), 420), LAY['basalt'], (.62, .62, .64)); lash(m, .285, 3, .0215, 1.15); lash(m, .347, 3, .0215, 1.15); lash(m, .315, 2, .0250, 1.12, .9); m.out('axe', ao=.05)
    m = Model(); handle(m, -.10, .40)
    def pk(P):
        x, z = P[..., 0], P[..., 2]; y = P[..., 1] - .345 + 1.55 * x * x; t = np.clip(np.abs(x) / .185, 0, 1); d = np.sqrt((y / 1.15) ** 2 + z ** 2) - (.026 * (1 - t ** 1.7) + .001); d = np.maximum(d, np.abs(x) - .185); q = np.stack([x * .35, y, z], -1)
        for i, v in enumerate(n): d = np.maximum(d, (q @ v) - (.0225 + .006 * ((i * 3) % 5) / 5))
        return d
    m.add(*knap(pk, (-.20, .26, -.04), (.20, .385, .04), 460), LAY['granite'], (.50, .50, .52)); lash(m, .312, 3, .0215, 1.15); lash(m, .376, 3, .0215, 1.15); lash(m, .345, 2, .0285, 1.05, .8); m.out('pick', ao=.05)
    m = Model(); handle(m, -.10, .36)
    def sp(P): x, y, z = P[..., 0], P[..., 1] - .42, P[..., 2] - 1.6 * P[..., 0] ** 2; w = .068 - .55 * np.clip(y - .02, 0, 1) ** 1.4 * 1.6; d = np.maximum(np.abs(x) - w, np.maximum(-y - .075, y - .115)); return np.maximum(d, np.abs(z) - .0075 * (1 - np.clip(y / .16, -.3, .9))) - .003
    V, F = poly(sp, (-.09, .32, -.03), (.09, .56, .04), .003); m.add(*finish(V, F, 1200, 2), LAY['planks'], (.52, .46, .40)); lash(m, .345, 4, .0205, 1.2); m.out('spade', ao=.05)
    m = Model() # 물통: 나무 널 + 새끼줄
    k = 20; a = np.arange(k * 4) / (k * 4) * 6.2832; gap = 1 - .035 * (np.abs(np.sin(a * k / 2)) < .14)
    pr = [(0, .0), (.088, 0), (.092, .004), (.108, .175), (.108, .182), (.098, .182), (.083, .015), (0, .012)]; V = np.concatenate([np.stack([np.cos(a) * q * (gap if .09 < q else 1), np.full(k * 4, y), np.sin(a) * q * (gap if .09 < q else 1)], -1) for q, y in pr]); K = k * 4
    F = np.array([[i * K + j, i * K + K + (j + 1) % K, i * K + (j + 1) % K] for i in range(7) for j in range(K)] + [[i * K + j, i * K + K + j, i * K + K + (j + 1) % K] for i in range(7) for j in range(K)])[:, ::1]; V2, N2, F2 = flat(V, F[:, ::-1]) if False else flat(V, F); m.add(V2, N2, F2, LAY['planks'], (.48, .42, .36))
    for y in (.045, .135): a2 = np.linspace(0, 6.2832, 40); R = .0925 + (y / .175) * .016; m.add(*tube(np.stack([np.cos(a2) * R, np.full(40, y), np.sin(a2) * R], -1), .005, 7, close=False), LAY['linen'], (.52, .43, .32))
    a2 = np.linspace(0, math.pi, 24); m.add(*tube(np.stack([np.cos(a2) * .104, .175 + np.sin(a2) * .125, 0 * a2], -1), .0055, 7), LAY['linen'], (.52, .43, .32)); m.out('bucket', ao=.08)

# ------------------------------------------------------------------ 동물
def part_sdf(prims, k, lo, hi, step, tris):
    def f(P):
        D = None
        for p in prims:
            d = cap(P, *p[1:]) if p[0] == 'c' else ell(P, *p[1:]); D = d if D is None else smin(D, d, k)
        return D
    V, F = poly(f, lo, hi, step); return finish(V, F, tris, 3)
def deer(): # 노루: x 앞, y 위 (m)
    m = Model(); body = [('e', (.22, .74, 0), (.21, .165, .125)), ('e', (-.08, .75, 0), (.28, .155, .130)), ('e', (-.32, .77, 0), (.20, .165, .125)), ('c', (.30, .80, 0), (.50, 1.06, 0), .098, .058)]
    def fur(V): 
        y, x, z = V[:, 1], V[:, 0], V[:, 2]; t = np.clip((y - .60) / .3, 0, 1)[:, None]; c = rgb('#c9ab86') * (1 - t) + rgb('#8a5a34') * t; rump = ss(-.42, -.50, x) * ss(.62, .7, y); c = mix(c, rgb('#efe4d2'), rump[:, None]); return srgb(c * r.uniform(.9, 1.1, (len(V), 1)))
    V, No, F = part_sdf(body, .09, (-.6, .5, -.2), (.62, 1.18, .2), .012, 1500); m.add(V, No, F, 255, fur(V), np.where((V[:, 0] > .36) & (V[:, 1] > .88), 5, 0))
    head = [('c', (.50, 1.06, 0), (.545, 1.13, 0), .060, .062), ('e', (.565, 1.145, 0), (.085, .064, .056)), ('c', (.60, 1.135, 0), (.735, 1.085, 0), .046, .026)]
    V, No, F = part_sdf(head, .035, (.40, .96, -.1), (.80, 1.24, .1), .0075, 900); c = fur(V); nose = ss(.735, .752, V[:, 0])[:, None]; c = c * (1 - nose) + srgb(rgb('#17120f')) * nose; m.add(V, No, F, 255, c, 5)
    for s in (-1, 1):
        V, No, F = part_sdf([('e', (.535, 1.265, s * .072), (.022, .088, .034), rot([1, 0, 0], s * .42))], .01, (.48, 1.14, s * .072 - .08), (.60, 1.38, s * .072 + .08), .007, 220); m.add(V, No, F, 255, srgb(rgb('#7a4f2f')), 5)
        V, No, F = part_sdf([('e', (.607, 1.160, s * .046), (.013, .013, .009))], .01, (.58, 1.13, s * .046 - .02), (.64, 1.19, s * .046 + .02), .003, 90); m.add(V, No, F, 255, (.05, .035, .03), 5)
        P = np.array([[.55, 1.20, s * .030], [.535, 1.27, s * .042], [.525, 1.33, s * .055], [.545, 1.395, s * .062]]); m.add(*tube(P, [.012, .010, .0075, .002], 7), 255, srgb(rgb('#7b6650')), 5); m.add(*tube(P[2] + np.array([[0, 0, 0], [-.03, .035, .004 * s], [-.045, .065, .006 * s]]), [.007, .005, .001], 6), 255, srgb(rgb('#8c775f')), 5)
    for i, (x, z) in enumerate([(.27, .075), (.27, -.075), (-.36, .080), (-.36, -.080)]):
        hd = i > 1; pr = [('c', (x, .74, z), (x + (-.05 if hd else .01), .42, z), .085 if hd else .062, .034 if hd else .030), ('c', (x + (-.05 if hd else .01), .42, z), (x + (.0 if hd else -.005), .06, z), .025, .016), ('c', (x + (.0 if hd else -.005), .06, z), (x + .028, .018, z), .019, .021)]
        V, No, F = part_sdf(pr, .03, (x - .16, -.01, z - .1), (x + .13, .84, z + .1), .0095, 560); c = fur(V + [0, .22, 0]); k = ss(.07, .045, V[:, 1])[:, None]; c = c * (1 - k) + srgb(rgb('#1d1815')) * k; m.add(V, No, F, 255, c, 1 + i)
    m.out('deer', ao=.2, aom=.4)
def fish(): # 비단잉어
    m = Model(); V, No, F = part_sdf([('e', (.05, 0, 0), (.17, .062, .045)), ('c', (-.05, 0, 0), (-.20, .004, 0), .040, .012), ('e', (.16, -.004, 0), (.065, .043, .036))], .03, (-.26, -.09, -.07), (.26, .09, .07), .008, 700); k = np.sin(V[:, 0] * 31 + 1) + np.sin(V[:, 0] * 17 + V[:, 2] * 40) + .4 * np.sin(V[:, 1] * 60); t = ss(.1, .5, k) * ss(-.03, .02, V[:, 1]); c = mix(rgb('#efe9df'), rgb('#d8481d'), t[:, None] * np.ones(3)); m.add(V, No, F, 255, srgb(c), 6)
    def fin(P, col): P = np.array(P, float); n = len(P); W = np.concatenate([P, P]); nn = np.cross(P[1] - P[0], P[2] - P[0]); nn /= np.linalg.norm(nn); f = np.array([[0, i, i + 1] for i in range(1, n - 1)]); m.add(W, np.concatenate([np.tile(nn, (n, 1)), np.tile(-nn, (n, 1))]), np.concatenate([f, f[:, ::-1] + n]), 255, srgb(rgb(col)), 6)
    fin([(-.18, .004, 0), (-.25, .05, 0), (-.34, .095, 0), (-.29, .01, 0), (-.33, -.08, 0), (-.25, -.04, 0)], '#f0c9b4'); fin([(.08, .055, 0), (.02, .105, 0), (-.08, .085, 0), (-.10, .045, 0)], '#e9a98c')
    for s in (-1, 1): fin([(.10, -.02, s * .036), (.03, -.045, s * .115), (.01, -.05, s * .08), (.05, -.03, s * .038)], '#f1d6c8')
    m.out('fish', ao=.05, aom=.5)
def crane(): # 두루미
    m = Model(); V, No, F = part_sdf([('e', (0, 0, 0), (.26, .095, .095)), ('c', (.2, .02, 0), (.46, .05, 0), .05, .024), ('c', (.46, .05, 0), (.74, .055, 0), .022, .020), ('e', (.76, .06, 0), (.045, .030, .026))], .04, (-.32, -.14, -.14), (.84, .16, .14), .0135, 700); nk = ss(.34, .42, V[:, 0]) * ss(.72, .68, V[:, 0]); red = ss(.075, .085, V[:, 1]) * (V[:, 0] > .72); c = mix(mix(rgb('#f4f4f2'), rgb('#16171a'), nk[:, None] * np.ones(3)), rgb('#c22a1c'), red[:, None] * np.ones(3)); m.add(V, No, F, 255, srgb(c), 0)
    m.add(*tube([(.79, .058, 0), (.86, .052, 0), (.95, .044, 0)], [.014, .010, .002], 7), 255, srgb(rgb('#6d6a4a')), 0)
    for s in (-1, 1): m.add(*tube([(-.18, -.03, s * .03), (-.45, -.02, s * .03), (-.78, -.01, s * .032), (-.90, -.015, s * .034)], [.014, .009, .008, .003], 6), 255, srgb(rgb('#1b1c1e')), 0)
    for s in (-1, 1):
        nx, nz = 12, 15; W = []; C = []
        for j in range(nz):
            t = j / (nz - 1); lead = .13 + .10 * math.sin(t * 2.2) - .20 * t ** 2.6; ch = .34 - .07 * t - .17 * t ** 3.2
            for i in range(nx): u = i / (nx - 1); saw = .03 * abs(math.sin(t * 28)) * (u > .9); W.append([lead - ch * u + saw, .05 + .035 * math.sin(math.pi * min(1, u * 1.6)) * (1 - t) + .03 * math.sin(t * 2.5), s * (.05 + 1.08 * t)]); C.append(rgb('#17181b') if (t > .80 and u > .15) or (u > .62 and t < .35) else rgb('#f2f2f0') * (1 - .08 * (i % 2)))
        W = np.array(W); C = np.array(C); q = np.array([[j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i] for j in range(nz - 1) for i in range(nx - 1)]); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V, No, F = finish(W, f, 9999, 0)
        if No[:, 1].mean() < 0: No = -No; F = F[:, ::-1]
        n = len(V); m.add(np.concatenate([V, V - [0, .004, 0]]), np.concatenate([No, -No]), np.concatenate([F, F[:, ::-1] + n]), 255, srgb(np.concatenate([C, C])), 7 if s < 0 else 8)
    m.out('crane', ao=.2, aom=.6)
if __name__ == '__main__':
    hands(); tools(); deer(); fish(); crane(); d = os.path.join(ROOT, 'assets', 'mesh'); os.makedirs(d, exist_ok=True); json.dump(MODELS, open(os.path.join(d, 'models.json'), 'w'), separators=(',', ':')); print(os.path.getsize(os.path.join(d, 'models.json')))
