"""Eye line, lid crease, lashes and brows: traced from the sheet's face close-up and projected onto the base meshes."""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, distance_transform_edt
from rig import *; from paint import *; from geo import curve

Z = lambda pts: [(x / 1.6667 + 430, y / 1.6667 + 640) for x, y in pts]      # trace units (zoomed crop) -> close-up pixels
X0, Y0, W_, H_, SS = 745, 580, 360, 330, 6                                  # drawing window (character's left half), supersampling


def stroke(d, pts, w, col, n=60):
    P = curve(np.array(Z(pts)), n); w = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(w)), w) / 2; T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; N = np.c_[-T[:, 1], T[:, 0]]
    q = np.r_[P + N * w[:, None], (P - N * w[:, None])[::-1]]; d.polygon([((x - X0) * SS, (y - Y0) * SS) for x, y in q], fill=col)


def canvas(): im = Image.new('RGBA', (W_ * SS, H_ * SS), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)


def smooth_poly(d, top, bot, col):
    q = np.r_[curve(np.array(Z(top)), 80), curve(np.array(Z(bot)), 80)]; d.polygon([((x - X0) * SS, (y - Y0) * SS) for x, y in q], fill=col)


def draw_line():
    im, d = canvas(); ink = (40, 12, 18, 255); red = (150, 34, 42, 255); br = (112, 44, 42, 255)
    stroke(d, [(694, 246), (728, 216), (780, 191), (835, 184), (884, 191)], (1.0, 1.9, 2.0, 1.8, .8), br)                   # lid crease
    smooth_poly(d, [(790, 224), (845, 203), (905, 197), (955, 203), (1018, 226)], [(1018, 230), (950, 236), (900, 230), (850, 224), (790, 226)], red)      # warm sheen on the lashes
    for a, b, w in (((868, 208), (846, 188), 3.4), ((905, 206), (893, 176), 4.0), ((944, 208), (952, 178), 4.4), ((976, 214), (1000, 190), 4.4)): stroke(d, [a, ((a[0] + b[0]) / 2 + 3, (a[1] + b[1]) / 2 + 2), b], (w, w * .6, .3), (92, 20, 30, 255))
    smooth_poly(d, [(660, 314), (688, 280), (716, 256), (750, 231), (795, 215), (845, 211), (895, 216), (945, 224), (992, 229), (1048, 222)],
                [(1048, 223), (1016, 246), (990, 268), (970, 302), (946, 338), (922, 354), (936, 326), (950, 294), (954, 276), (936, 264), (895, 254), (850, 249), (800, 250), (762, 258), (730, 273), (700, 294), (668, 317)], ink)
    stroke(d, [(700, 268), (684, 254), (672, 240)], (2.6, 1.6, .3), ink); stroke(d, [(716, 254), (704, 238), (697, 226)], (2.4, 1.4, .3), ink)
    stroke(d, [(735, 374), (800, 380), (868, 377), (900, 366)], (.3, 1.3, 1.5, .8), br)                                    # lower lid
    for a, b in (((872, 376), (882, 388)), ((893, 370), (909, 383)), ((908, 360), (930, 370))): stroke(d, [a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 1), b], (2.6, 1.8, .3), br)
    return im


def draw_brow():
    im, d = canvas(); stroke(d, [(643, 158), (690, 135), (760, 116), (850, 104), (930, 98), (996, 98)], (2.4, 6.2, 6.6, 5.4, 4.0, .8), (98, 16, 27, 255)); return im


def coverage(V, F):
    im = Image.new('L', (W_ * 2, H_ * 2)); d = ImageDraw.Draw(im); P = np.c_[(V[:, 0] / .00026 + 745 - X0) * 2, (1165 - (V[:, 1] - 1.312) / .00026 - Y0) * 2]
    for f in F: 
        if V[f, 0].min() > -.002: d.polygon([tuple(P[i]) for i in f], fill=120, outline=200)
    return im


def flatten(f, F, art, path, size=1024):
    """re-unwrap a face part straight from the front, so the drawing itself becomes its texture (both eyes share it, mirrored)"""
    vi = np.unique(F); others = np.concatenate([q.ravel() for _, q in f['prims'] if q is not F]); assert not np.isin(vi, others).any(), 'vertices shared with another part'
    V = f['V'][vi]; f['UV'] = f['UV'].copy(); f['UV'][vi] = np.c_[(np.abs(V[:, 0]) / .00026 + 745 - X0) / W_, (1165 - (V[:, 1] - 1.312) / .00026 - Y0) / H_]
    A = np.asarray(art).astype(float) / 255; a = A[..., 3]; idx = distance_transform_edt(a < .5, return_distances=False, return_indices=True); A = np.dstack([A[idx[0], idx[1], :3], gaussian_filter(a, SS * .22)])      # ink colour bleeds under the soft edge
    Image.fromarray((np.clip(A, 0, 1) * 255).round().astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS).save(path, compress_level=6)


def reach(b, F, cx=906, cy=815):
    """stretch the upper lash strip over the lid edge so that it can hold the whole drawn line (inner corner included)"""
    V = b.face['V']; V0 = V.copy(); e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); targets, names = b.targets, b.target_names; b = np.unique(u[n == 1]); x, y = np.abs(V[b, 0]) / .00026 + 745, 1165 - (V[b, 1] - 1.312) / .00026
    r = np.hypot((x - cx) / 78, (y - cy) / 42); k = (y < cy + 2) & (r < 1.32); inn = 1 - smooth(832, 880, x[k]); V[b[k], 1] -= .0040 + .0022 * inn; V[b[k], 0] -= np.sign(V[b[k], 0]) * .0016 * inn; V[b[k], 2] += .0030 + .0008 * inn
    up = np.setdiff1d(np.unique(F[np.isin(F, b[k]).any(1)]), b[k]); V[up, 2] += .0010
    sh = V - V0; dc = targets[next(i for i, n in enumerate(names) if n.endswith('EYE_Close'))].copy(); mv = np.linalg.norm(sh, axis=1) > 1e-7      # shut lids: the strip folds back to its own place
    for d in targets: f = np.clip(d[mv, 1] / np.minimum(dc[mv, 1], -1e-5), 0, 1)[:, None]; d[mv] -= f * sh[mv] * [.4, .4, .2]


def paint(c, T):
    f = c.base.face; pr = {k: F for n, F in f['prims'] for k in ('Eyeline', 'Brow') if k in n}; reach(c.base, pr['Eyeline'])
    flatten(f, pr['Eyeline'], draw_line(), f'{T}/eyeline.png'); flatten(f, pr['Brow'], draw_brow(), f'{T}/brow.png')
