"""Shared build context: sheet<->world mapping, body surface queries, spring-chain skinning, mirroring."""
import numpy as np
from scipy.spatial import ConvexHull
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from scipy.interpolate import PchipInterpolator, CubicSpline
from core import *
import geo
from geo import nrm

K = .000834            # metres per pixel of the 2x sheet crops
X = lambda px: (px - 473) * K          # front view
XB = lambda px: -(px - 466) * K        # back view
Y = lambda py: (1960 - py) * K
ZL = lambda px: (249 - px) * K         # left view
fX = lambda px: (px - 745) * .00026    # face close-up
fY = lambda py: 1.312 + (1165 - py) * .00026


def swap(b): return b.replace('_L_', '_#_').replace('_R_', '_L_').replace('_#_', '_R_')


class Ctx:
    def __init__(s, base_path):
        s.base = b = Base(base_path); s.m = Model(b); B = b.body
        s.bodyF = {n: f for n, f in zip(('body', 'feet', 'hands', 'scalp'), [f for _, f in B['prims'][:4]])}
        F = np.concatenate([s.bodyF[k] for k in ('body', 'feet', 'hands', 'scalp')])
        s.V, s.F = B['V'], F
        used = np.unique(F); inv = np.full(len(s.V), -1); inv[used] = np.arange(len(used))
        s.W = Weights(s.V[used], inv[F], B['J'][used], B['W'][used], b.bones)
        c = s.V[F].mean(1); mx = abs(s.V[F][..., 0]).max(1)
        s.torso = Caster(s.V, F[(c[:, 1] > .70) & (c[:, 1] < 1.30) & (mx < .125)])
        s.trunk = Caster(s.V, F[(c[:, 1] > .70) & (c[:, 1] < 1.32) & (mx < .20)])
        s.armL = Caster(s.V, np.concatenate([s.bodyF['body'], s.bodyF['hands']])[(lambda q: (q[..., 0].min(1) > .08) & (q[..., 1].min(1) > 1.1))(s.V[np.concatenate([s.bodyF['body'], s.bodyF['hands']])])])
        s.legL = Caster(s.V, s.bodyF['body'][(lambda q: (q[..., 0].min(1) > -.002) & (q[..., 1].max(1) < .80))(s.V[s.bodyF['body']])])
        fF = b.face; hf = np.concatenate([f for n, f in fF['prims'] if n.endswith('Face_00_SKIN')])
        s.headV = np.concatenate([fF['V'], s.V]); s.headF = np.concatenate([hf, s.bodyF['scalp'] + len(fF['V']), s.bodyF['body'][c[:len(s.bodyF['body'])][:, 1] > 1.19] + len(fF['V'])])
        s.head = Caster(s.headV, s.headF)
        s._torso_table()

    # ---- torso as a smooth radial function around a slightly shifted axis ----
    ZC = .022
    def _torso_table(s):
        s.tY = np.linspace(.74, 1.225, 60); s.tT = np.radians(np.arange(-180, 180, 5)); R = []
        for y in s.tY:
            D = np.c_[np.sin(s.tT), 0 * s.tT, np.cos(s.tT)]; r = s.torso.far(np.tile([0, y, s.ZC], (len(D), 1)), D); ok = ~np.isnan(r)
            r = np.interp(np.arange(len(r)), np.flatnonzero(ok), r[ok]); p = D[:, [0, 2]] * r[:, None]
            h = ConvexHull(p); e = p[h.vertices]; e2 = np.roll(e, -1, 0); rr = []
            for d in D[:, [0, 2]]:   # ray vs hull polygon
                ed = e2 - e; det = d[0] * -ed[:, 1] + d[1] * ed[:, 0]; t = (e[:, 0] * -ed[:, 1] + e[:, 1] * ed[:, 0]) / np.where(abs(det) < 1e-12, 1e-12, det); q = d * t[:, None]
                w = ((q - e) * ed).sum(1) / (ed ** 2).sum(1); g = (t > 0) & (w > -1e-6) & (w < 1 + 1e-6); rr.append(t[g].max())
            R.append(np.array(rr) * .75 + r * .25)
        R = np.array(R); R = gaussian_filter(R, (1.2, .8), mode=('nearest', 'wrap')); s.tR = R

    def R(s, th, y):
        """garment radius at angle th (rad, 0=front, +=left) and height y"""
        from scipy.ndimage import map_coordinates
        th = np.asarray(th, float); y = np.asarray(y, float); i = (np.clip(y, s.tY[0], s.tY[-1]) - s.tY[0]) / (s.tY[1] - s.tY[0]); j = (np.degrees(th) + 180) / 5 % 72
        sh = np.broadcast(i, j).shape; r = map_coordinates(np.c_[s.tR, s.tR[:, :1]], [np.broadcast_to(i, sh).ravel(), np.broadcast_to(j, sh).ravel()], order=1).reshape(sh)
        # corset keeps a straight front line instead of the base's sway-back
        f = np.clip(np.cos(th), 0, 1) ** 1.6
        g = np.clip(-np.cos(th), 0, 1) ** 1.3      # ... and the small of the back is filled the same way
        return r + f * np.interp(y, [.80, .90, .95, 1.0], [.008, .006, .001, 0]) + g * np.interp(y, [.84, .92, 1.0, 1.07, 1.12], [0, .016, .024, .016, .002]) + np.sin(th) ** 2 * np.interp(y, [.90, .95, 1.02, 1.09], [0, .009, .009, 0])

    @staticmethod
    def ang(deg):
        """placement angles are given around a nominal axis at z=-.022; convert to the axis used by R"""
        d = np.asarray(deg, float); a = (d + 180) % 360 - 180; a = np.where(d == 180, 180., a); q = np.abs(a); r = np.interp(q, [0, 45, 90, 135, 180], [.140, .135, .110, .070, .045]); t = np.radians(q)
        return np.sign(a) * np.degrees(np.arctan2(r * np.sin(t), -.022 + r * np.cos(t) - Ctx.ZC))

    def T(s, deg, y, off=0., raw=False):
        th = np.radians(deg if raw else s.ang(deg)); r = s.R(th, y) + off
        return np.stack(np.broadcast_arrays(r * np.sin(th), y, s.ZC + r * np.cos(th)), -1)

    def hit(s, prefixes, P, D=(0, 0, -1.), dist=1., fallback=0.):
        """first point of the already built parts met by rays that start at P - D*dist"""
        ps = [p for p in s.m.parts if p['name'].startswith(tuple(prefixes))]; o = np.cumsum([0] + [len(p['V']) for p in ps]); cs = Caster(np.concatenate([p['V'] for p in ps]), np.concatenate([p['F'] + k for p, k in zip(ps, o)]))
        P = np.atleast_2d(P).astype(float); D = nrm(np.broadcast_to(np.asarray(D, float), P.shape)); r = cs.far(P - D * dist, D, 'near'); r = np.where(np.isnan(r), dist + fallback, r); return P + D * (r - dist)[:, None]

    # ---- spring-chain skinning ----
    @staticmethod
    def seg(T, n):
        """T in chain-length units (0 at joint 1) -> weights over [root, b1..bn]"""
        T = np.asarray(T, float); c = np.r_[-.35, np.arange(n) + .45]; W = np.zeros((len(T), n + 1)); T = np.clip(T, c[0], c[-1])
        i = np.clip(np.searchsorted(c, T, side='right') - 1, 0, n - 1); f = (T - c[i]) / (c[i + 1] - c[i]); f = f * f * (3 - 2 * f); r = np.arange(len(T)); W[r, i] = 1 - f; W[r, i + 1] = f; return W

    @classmethod
    def chainw(cls, T, bones, root):
        return Weights.pack(cls.seg(T, len(bones)), [root] + list(bones))

    @classmethod
    def netw(cls, S, T, chains, root, wrap=False):
        """S: fractional chain index per vertex; T: chain units per vertex"""
        S = np.asarray(S, float); nc = len(chains); n = len(chains[0]); names = [root] + [b for c in chains for b in c]; D = np.zeros((len(S), len(names))); W = cls.seg(T, n)
        if not wrap: S = np.clip(S, 0, nc - 1 - 1e-9)
        i = np.floor(S).astype(int); f = S - i; f = f * f * (3 - 2 * f)
        for k, w in ((i, 1 - f), (i + 1, f)):
            k = k % nc if wrap else np.clip(k, 0, nc - 1)
            for q in range(n): np.add.at(D, (np.arange(len(S)), 1 + k * n + q), W[:, q + 1] * w)
        D[:, 0] += W[:, 0]; return Weights.pack(D, names)

    def add2(s, name, mat, V, F, UV, JW, N=None, side=None, mirror=True, mirrorUV=None, mesh='Body'):
        """add for character-left (+X) and mirrored"""
        s.m.add(name + '_L', mat, V, F, UV, JW, N, mesh)
        J = np.vectorize(swap, otypes=[object])(JW[0]); f = np.array([-1, 1, 1.])
        s.m.add(name + '_R', mat, V * f, np.asarray(F)[:, ::-1], UV if mirrorUV is None else mirrorUV(UV), (J, JW[1]), None if N is None else N * f, mesh)


def net(ctrl, nu, nv, su=None, sv=None):
    """Smooth grid through a [cols][rows][3] control net (shape-preserving splines)."""
    C = np.asarray(ctrl, float); a = np.linspace(0, 1, C.shape[0]) if su is None else su; b = np.linspace(0, 1, C.shape[1]) if sv is None else sv
    G = CubicSpline(b, C, axis=1, bc_type='natural')(np.linspace(0, 1, nv)); return PchipInterpolator(a, G, axis=0)(np.linspace(0, 1, nu))


def ruled(c0, c1, nu, nv, bulge=None):
    """[nu][nv] surface between curves c0 (v=0) and c1 (v=1)"""
    A, B = geo.curve(c0, nu), geo.curve(c1, nu); t = np.linspace(0, 1, nv)[None, :, None]; return A[:, None] * (1 - t) + B[:, None] * t


def sheetw(P, extra_rims):
    """replicate per-gridpoint arrays to the vertex order geo.sheet emits"""
    raise NotImplementedError
