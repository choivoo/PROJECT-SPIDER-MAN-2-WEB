"""Small procedural-modelling kit: curves, tubes, hair locks, solid sheets, extrusions, lathes."""
import numpy as np
from scipy.interpolate import CubicSpline


def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def curve(pts, n, ts=None):
    """Spline through pts sampled n times (or at ts in 0..1), chord-length parametrised."""
    p = np.asarray(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .7 + 1e-9)]; d /= d[-1]
    t = np.linspace(0, 1, n) if ts is None else np.asarray(ts)
    if len(p) == 2: return p[0] + (p[1] - p[0]) * t[:, None]
    return CubicSpline(d, p, bc_type='natural' if len(p) > 3 else 'not-a-knot')(t)


def interp(xs, ys): return lambda t: np.interp(t, xs, ys)


def gridF(nu, nv, closed=False):
    """Faces of a [u][v] grid; outward normal = dP/du x dP/dv."""
    F = []
    for i in range(nu if closed else nu - 1):
        for j in range(nv - 1):
            a = i * nv + j; b = ((i + 1) % nu) * nv + j
            F += [(a, b, b + 1), (a, b + 1, a + 1)]
    return np.array(F)


def frames(path, up):
    """Tangent / side / normal along path. up: (3,) or (n,3) outward hint."""
    T = nrm(np.gradient(path, axis=0)); U = np.broadcast_to(np.asarray(up, float), path.shape)
    B = nrm(np.cross(U, T)); N = np.cross(T, B); return T, B, N


def merge(parts):
    """[(V,F,UV)...] -> one"""
    o = 0; Vs, Fs, Us = [], [], []
    for V, F, U in parts: Vs.append(V); Fs.append(np.asarray(F) + o); Us.append(U); o += len(V)
    return np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Us)


def rect(uv, r):
    """map 0..1 uv into atlas rect (x0,y0,x1,y1)"""
    uv = np.asarray(uv, float); return np.stack([r[0] + uv[:, 0] * (r[2] - r[0]), r[1] + uv[:, 1] * (r[3] - r[1])], 1)


def lock(path, w, h, up, n=None, sec=8, r=(0, 0, 1, 1), ridge=.35, twist=None, vr=(0, 1)):
    """Hair lock: lens cross-section swept along path; w,h half-width / half-thickness (callable of t or arrays)."""
    path = np.asarray(path, float); m = len(path); t = np.linspace(0, 1, m)
    w = w(t) if callable(w) else np.broadcast_to(w, m); h = h(t) if callable(h) else np.broadcast_to(h, m)
    T, B, N = frames(path, up)
    if twist is not None:
        a = np.asarray(twist(t) if callable(twist) else twist * t)[:, None]; B, N = B * np.cos(a) + N * np.sin(a), N * np.cos(a) - B * np.sin(a)
    half = sec // 2; V = []; UV = []
    ang = np.linspace(0, np.pi, half + 1)
    top = [(-np.cos(a), np.sin(a) ** .8 * (1 + ridge * np.sin(a) ** 6)) for a in ang]
    bot = [(np.cos(a), -np.sin(a) * .55) for a in ang[1:-1]]
    ring = top + bot
    us = [(1 - np.cos(a)) / 2 for a in ang] + [(1 + np.cos(a)) / 2 for a in ang[1:-1]]
    k = len(ring); P = np.zeros((k, m, 3)); U = np.zeros((k, m, 2))
    for i, (x, y) in enumerate(ring):
        P[i] = path + B * (x * w)[:, None] + N * (y * h)[:, None]; U[i, :, 0] = us[i]; U[i, :, 1] = vr[0] + (vr[1] - vr[0]) * t
    F = gridF(k, m, True)
    V = P.reshape(-1, 3); c = V.reshape(k, m, 3).mean(0)
    # orientation check
    a, b, d = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; nn = np.cross(b - a, d - a); cen = (a + b + d) / 3
    j = F[:, 0] % m; 
    if ((cen - c[j]) * nn).sum() < 0: F = F[:, ::-1]
    # cap ends
    caps = []
    for e, rev in ((0, True), (m - 1, False)):
        if w[e] > 1e-4:
            for i in range(1, k - 1): caps.append((e, i * m + e, (i + 1) * m + e))
    if caps:
        caps = np.array(caps); a, b, d = V[caps[:, 0]], V[caps[:, 1]], V[caps[:, 2]]; nn = np.cross(b - a, d - a); tt = np.where((caps[:, 0] == 0)[:, None], -T[0], T[-1])
        bad = (nn * tt).sum(1) < 0; caps[bad] = caps[bad][:, ::-1]; F = np.concatenate([F, caps])
    return V, F, rect(U.reshape(-1, 2), r)


def tube(path, rad, up=(0, 0, 1), sec=8, flat=1., r=(0, 0, 1, 1), closed=False, cap=True, rep=1.):
    path = np.asarray(path, float); m = len(path); rad = np.broadcast_to(rad(np.linspace(0, 1, m)) if callable(rad) else rad, m)
    if closed:
        T = nrm(np.roll(path, -1, 0) - np.roll(path, 1, 0)); U = np.broadcast_to(np.asarray(up, float), path.shape); B = nrm(np.cross(U, T)); N = np.cross(T, B)
    else: T, B, N = frames(path, up)
    a = np.linspace(0, 2 * np.pi, sec, endpoint=False)
    P = path[None] + (B[None] * np.cos(a)[:, None, None] + N[None] * (np.sin(a) * flat)[:, None, None]) * rad[None, :, None]
    U = np.zeros((sec, m, 2)); U[..., 0] = np.linspace(0, 1, sec)[:, None]; U[..., 1] = np.linspace(0, 1, m)[None] * rep % 1.0001
    if closed:
        F = []
        for i in range(sec):
            for j in range(m):
                p, q = i * m + j, ((i + 1) % sec) * m + j; p2, q2 = i * m + (j + 1) % m, ((i + 1) % sec) * m + (j + 1) % m; F += [(p, q, q2), (p, q2, p2)]
        F = np.array(F)
    else: F = gridF(sec, m, True)
    V = P.reshape(-1, 3); j = F[:, 0] % m; c = path[j]
    nn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); cen = V[F].mean(1)
    if ((cen - c) * nn).sum() < 0: F = F[:, ::-1]
    if not closed and cap:
        for e, tt in ((0, -T[0]), (m - 1, T[-1])):
            cf = np.array([(e, i * m + e, (i + 1) * m + e) for i in range(1, sec - 1)]); nn = np.cross(V[cf[:, 1]] - V[cf[:, 0]], V[cf[:, 2]] - V[cf[:, 0]])
            if (nn @ tt).sum() < 0: cf = cf[:, ::-1]
            F = np.concatenate([F, cf])
    return V, F, rect(U.reshape(-1, 2), r)


def gridN(P):
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); return nrm(np.cross(du, dv))


def sheet(P, th, r_out=(0, 0, 1, 1), r_in=None, flip=False, UV=None, UVin=None, closed=False):
    """Closed solid from a [u][v] surface grid: outer face, inner face (offset th inwards) and rim. Returns V,F,UV,N."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; N = gridN(P)
    if closed: N[0] = N[-1] = nrm(N[0] + N[-1])
    if flip: N = -N
    th = np.broadcast_to(np.asarray(th, float), (nu, nv))[..., None]
    F = gridF(nu, nv); F = F[:, ::-1] if flip else F
    if UV is None:
        UV = np.zeros((nu, nv, 2)); UV[..., 0] = np.linspace(0, 1, nu)[:, None]; UV[..., 1] = np.linspace(0, 1, nv)[None]
    uo = rect(UV.reshape(-1, 2), r_out); ui = rect((UVin if UVin is not None else UV).reshape(-1, 2), r_in or r_out)
    A = P.reshape(-1, 3); Bq = (P - N * th).reshape(-1, 3); n = N.reshape(-1, 3)
    V = [A, Bq]; Fs = [F, F[:, ::-1] + nu * nv]; Us = [uo, ui]; Ns = [n, -n]; o = 2 * nu * nv
    idx = np.arange(nu * nv).reshape(nu, nv); edges = [(idx[:, 0], P[:, 0] - P[:, 1]), (idx[:, -1], P[:, -1] - P[:, -2])]
    if not closed: edges += [(idx[0], P[0] - P[1]), (idx[-1], P[-1] - P[-2])]
    for e, out in edges:
        q = np.concatenate([A[e], Bq[e]]); k = len(e); on = nrm(out); on = nrm(on - (on * n[e]).sum(1, keepdims=True) * n[e])
        f = np.array([(i, i + 1, i + k + 1) for i in range(k - 1)] + [(i, i + k + 1, i + k) for i in range(k - 1)])
        nn = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
        if (nn * on[f[:, 0] % k]).sum() < 0: f = f[:, ::-1]
        V.append(q); Fs.append(f + o); Us.append(np.concatenate([uo[e], uo[e]])); Ns.append(np.concatenate([on, on])); o += 2 * k
    return np.concatenate(V), np.concatenate(Fs), np.concatenate(Us), np.concatenate(Ns)


def split_flat(V, F, UV, ang=40):
    """Split vertices across creases sharper than ang; returns V,F,UV,N."""
    fn = nrm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])); area = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
    key = np.unique(np.round(V, 6), axis=0, return_inverse=True)[1].reshape(-1); inc = {}
    for i, f in enumerate(F):
        for v in f: inc.setdefault(key[v], []).append(i)
    c = np.cos(np.radians(ang)); nV, nU, nN, nF = [], [], [], []; memo = {}
    for i, f in enumerate(F):
        g = []
        for v in f:
            fs = [q for q in inc[key[v]] if fn[q] @ fn[i] > c]; n = (fn[fs] * area[fs][:, None]).sum(0); n = n / (np.linalg.norm(n) + 1e-12)
            k = (v, *np.round(n, 3))
            if k not in memo: memo[k] = len(nV); nV.append(V[v]); nU.append(UV[v]); nN.append(n)
            g.append(memo[k])
        nF.append(g)
    return np.array(nV), np.array(nF), np.array(nU), np.array(nN)


def extrude(poly, depth, holes=(), bevel=0., uv=None):
    """2D polygon (XY) -> solid, front face at +Z. uv: fn(xy)->uv. Returns V,F,UV (use split_flat for crisp edges)."""
    import mapbox_earcut as ec
    from shapely.geometry import Polygon, LinearRing
    rings = [np.asarray(poly, float)] + [np.asarray(h, float) for h in holes]
    def orient(r, ccw): return r if LinearRing(r).is_ccw == ccw else r[::-1]
    rings = [orient(rings[0], True)] + [orient(h, False) for h in rings[1:]]
    def tri(rs):
        pts = np.concatenate(rs); f = ec.triangulate_float64(pts, np.cumsum([len(r) for r in rs]).astype(np.uint32)).reshape(-1, 3).astype(int)
        cr = np.cross(np.c_[pts[f[:, 1]] - pts[f[:, 0]], np.zeros(len(f))], np.c_[pts[f[:, 2]] - pts[f[:, 0]], np.zeros(len(f))])[:, 2]; f[cr < 0] = f[cr < 0][:, ::-1]; return pts, f
    def inset(r, d):
        a = nrm(r - np.roll(r, 1, 0)); b = nrm(np.roll(r, -1, 0) - r); na = np.c_[-a[:, 1], a[:, 0]]; nb = np.c_[-b[:, 1], b[:, 0]]; m = nrm(na + nb); k = np.clip((m * na).sum(1), .45, 1); return r + m * (d / k)[:, None]
    inner = [inset(r, bevel) for r in rings] if bevel else rings
    p, f = tri(inner); n = len(p); V = [np.c_[p, np.full(n, depth / 2)], np.c_[p, np.full(n, -depth / 2)]]; F = [f, f[:, ::-1] + n]; o = 2 * n
    zs = [depth / 2, depth / 2 - bevel, -depth / 2 + bevel, -depth / 2] if bevel else [depth / 2, -depth / 2]
    for r, ri in zip(rings, inner):
        k = len(r); lay = [ri, r, r, ri] if bevel else [r, r]
        for l, z in zip(lay, zs): V.append(np.c_[l, np.full(k, z)])
        for a in range(len(zs) - 1):
            for i in range(k):
                j = (i + 1) % k; A, B = o + a * k + i, o + a * k + j; C, D = A + k, B + k; F.append(np.array([(A, C, D), (A, D, B)]))
        o += k * len(zs)
    V = np.concatenate(V); F = np.concatenate(F)
    if uv is None:
        lo, hi = rings[0].min(0), rings[0].max(0); uv = lambda q: np.c_[(q[:, 0] - lo[0]) / (hi[0] - lo[0]), 1 - (q[:, 1] - lo[1]) / (hi[1] - lo[1])]
    return V, F, uv(V[:, :2])


def lathe(prof, n=24, r=(0, 0, 1, 1)):
    """prof [(radius, y)...] from bottom to top around Y."""
    p = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, n + 1)
    P = np.stack([np.outer(np.sin(a), p[:, 0]), np.broadcast_to(p[:, 1], (n + 1, len(p))), np.outer(np.cos(a), p[:, 0])], -1)
    U = np.zeros((n + 1, len(p), 2)); U[..., 0] = (a / (2 * np.pi))[:, None]; U[..., 1] = 1 - np.linspace(0, 1, len(p))[None]
    return P.reshape(-1, 3), gridF(n + 1, len(p)), rect(U.reshape(-1, 2), r)


def torus(R, r0, n=28, sec=8, r=(0, 0, 1, 1), sx=1., sy=1.):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); return tube(np.c_[np.cos(a) * R * sx, np.sin(a) * R * sy, 0 * a], r0, (0, 0, 1), sec, closed=True, r=r)


def gem(w, h, d, r=(0, 0, 1, 1), cut=.35):
    """Faceted rhombus facing +Z."""
    c = cut; P = np.array([(0, h, 0), (w, 0, 0), (0, -h, 0), (-w, 0, 0), (0, h * c, d), (w * c, 0, d), (0, -h * c, d), (-w * c, 0, d), (0, 0, -d)], float)
    F = [(4, 7, 6), (4, 6, 5)]
    for i in range(4): j = (i + 1) % 4; F += [(i, i + 4, j + 4), (i, j + 4, j), (i, j, 8)]
    F = np.array(F); cen = P.mean(0); nn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = ((P[F].mean(1) - cen) * nn).sum(1) < 0; F[bad] = F[bad][:, ::-1]
    return P, F, rect(np.c_[(P[:, 0] / w + 1) / 2, (1 - P[:, 1] / h) / 2], r)


def basis(z, up=(0, 1, 0)):
    """Rotation whose local +Z is z and local +Y is close to up."""
    z = nrm(z); x = nrm(np.cross(up, z)); y = np.cross(z, x); return np.stack([x, y, z], 1)


def place(V, pos, R=None, s=1.): return (np.asarray(V) * s) @ (R.T if R is not None else np.eye(3)) + np.asarray(pos)


def subdivide(V, F, UV):
    """1->4 midpoint subdivision."""
    V = list(V); U = list(UV); m = {}
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in m: m[k] = len(V); V.append((V[a] + V[b]) / 2); U.append((U[a] + U[b]) / 2)
        return m[k]
    G = []
    for a, b, c in F: ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); G += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
    return np.array(V), np.array(G), np.array(U)
