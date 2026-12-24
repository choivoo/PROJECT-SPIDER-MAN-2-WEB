"""Atlas painter: rect-local vector drawing plus sheet-motif projection."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, zoom


def rgb(c):
    if isinstance(c, str): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.asarray(c, float)[:3]


class Atlas:
    def __init__(s, size, bg='#201e24', alpha=1.):
        s.w = s.h = size; s.a = np.zeros((size, size, 4), np.float32); s.a[..., :3] = rgb(bg); s.a[..., 3] = alpha; s.rects = {}

    def rect(s, name, x0, y0, x1, y1):
        s.rects[name] = (x0, y0, x1, y1); return View(s, x0, y0, x1, y1)

    def uv(s, name, pad=2):
        x0, y0, x1, y1 = s.rects[name]; return ((x0 + pad) / s.w, (y0 + pad) / s.h, (x1 - pad) / s.w, (y1 - pad) / s.h)

    def save(s, path): Image.fromarray((np.clip(s.a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(path, compress_level=4)


class View:
    def __init__(s, at, x0, y0, x1, y1): s.at = at; s.x0, s.y0 = x0, y0; s.w, s.h = x1 - x0, y1 - y0; s.sl = (slice(y0, y1), slice(x0, x1))

    @property
    def px(s): return s.at.a[s.sl]

    def grid(s): v, u = np.mgrid[0:s.h, 0:s.w]; return (u + .5) / s.w, (v + .5) / s.h

    def fill(s, c, a=1.): s.px[..., :3] = rgb(c); s.px[..., 3] = a; return s

    def grad(s, stops, axis=1):
        """stops [(pos,color)...] along v (axis=1) or u (axis=0)"""
        t = s.grid()[axis]; p = [q[0] for q in stops]; C = np.array([rgb(q[1]) for q in stops])
        for k in range(3): s.px[..., k] = np.interp(t, p, C[:, k])
        s.px[..., 3] = 1; return s

    def mask(s, m, c, op=1., alpha=False):
        if m.shape != (s.h, s.w): m = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).resize((s.w, s.h), Image.LANCZOS)) / 255
        ys = np.flatnonzero(m.max(1) > 0); xs = np.flatnonzero(m.max(0) > 0)
        if not len(ys): return s
        q = (slice(ys[0], ys[-1] + 1), slice(xs[0], xs[-1] + 1)); k = (np.clip(m[q], 0, 1) * op).astype(np.float32)[..., None]; t = s.px[q]
        t[..., :3] = t[..., :3] * (1 - k) + rgb(c).astype(np.float32) * k
        if alpha: t[..., 3] = np.maximum(t[..., 3], k[..., 0])
        return s

    def mult(s, m): s.px[..., :3] *= m[..., None]; return s

    def _m(s, fn, ss=2, blur=0):
        im = Image.new('L', (s.w * ss, s.h * ss)); fn(ImageDraw.Draw(im), ss); m = np.asarray(im.reduce(ss)).astype(np.float32) / 255
        if not blur: return m
        ys = np.flatnonzero(m.max(1) > 0); xs = np.flatnonzero(m.max(0) > 0)
        if len(ys): p = int(blur * 4) + 1; q = (slice(max(0, ys[0] - p), ys[-1] + p), slice(max(0, xs[0] - p), xs[-1] + p)); m[q] = gaussian_filter(m[q], blur)
        return m

    def P(s, pts, ss=1): return [(float(x) * s.w * ss, float(y) * s.h * ss) for x, y in pts]

    def poly(s, pts, c, op=1., blur=0, alpha=False): return s.mask(s._m(lambda d, k: d.polygon(s.P(pts, k), fill=255), blur=blur), c, op, alpha)

    def line(s, pts, w, c, op=1., blur=0, closed=False, alpha=False, taper=False):
        """w in px"""
        def f(d, k):
            q = s.P(list(pts) + ([pts[0]] if closed else []), k); n = len(q)
            for i in range(n - 1):
                ww = w * (np.sin(np.pi * (i + .5) / (n - 1)) * .85 + .15 if taper else 1) * k
                d.line([q[i], q[i + 1]], fill=255, width=max(1, int(round(ww)))); r = ww / 2
                if r > .8: d.ellipse([q[i][0] - r, q[i][1] - r, q[i][0] + r, q[i][1] + r], fill=255)
            if n and w * k / 2 > .8 and not taper: r = w * k / 2; d.ellipse([q[-1][0] - r, q[-1][1] - r, q[-1][0] + r, q[-1][1] + r], fill=255)
        return s.mask(s._m(f, blur=blur), c, op, alpha)

    def ell(s, cx, cy, rx, ry, c, op=1., blur=0, alpha=False): return s.mask(s._m(lambda d, k: d.ellipse([(cx - rx) * s.w * k, (cy - ry) * s.h * k, (cx + rx) * s.w * k, (cy + ry) * s.h * k], fill=255), blur=blur), c, op, alpha)

    def streaks(s, rng, n, c, op, wmin=.002, wmax=.012, v0=(0, .3), v1=(.6, 1), wob=.01, blur=.7):
        for _ in range(n):
            u = rng.uniform(0, 1); a = rng.uniform(*v0); b = rng.uniform(*v1); t = np.linspace(0, 1, 14); ph = rng.uniform(0, 6)
            s.line(np.c_[u + wob * np.sin(t * 3 + ph), a + (b - a) * t], rng.uniform(wmin, wmax) * s.w, c, op * rng.uniform(.5, 1), blur, taper=True)
        return s

    def surface(s, G):
        """Upsample a [u][v][3] position grid to this rect's pixels -> (h,w,3)"""
        u, v = s.grid(); nu, nv = G.shape[:2]; co = [u * (nu - 1), v * (nv - 1)]
        return np.stack([map_coordinates(G[..., k], co, order=1, mode='nearest') for k in range(3)], -1)

    def project(s, px, py, mask, box, c, op=1., outline=None, ow=2.):
        """Sample motif mask (covering sheet box x0,y0,x1,y1) at per-pixel sheet coords."""
        x0, y0, x1, y1 = box; H, W = mask.shape
        m = map_coordinates(mask, [(py - y0) / (y1 - y0) * H, (px - x0) / (x1 - x0) * W], order=1, mode='constant')
        if outline is not None: s.mask(np.clip(gaussian_filter(m, ow) * 2.2, 0, 1), outline, .8)
        return s.mask(m, c, op)


def load_mask(path): return np.asarray(Image.open(path).convert('L')) / 255.
