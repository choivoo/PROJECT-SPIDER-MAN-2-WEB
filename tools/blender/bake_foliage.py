"""잎 뭉치·풀·꽃 아틀라스 (알파 포함) 굽기: python bake_foliage.py [이름...]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from common import *
from bake_materials import leaf_mesh, scatter
from scipy.ndimage import distance_transform_edt

def save_fol(name, sat=1.1, gain=1.0):
    ortho_cam(1.); R = render_passes('f_' + name); a = np.clip(R['a'], 0, 1); ao = np.clip(R['ao'], 0, 1)
    col = R['col'] / np.maximum(a, 1e-3)[..., None]; col = col * (.42 + .58 * ao[..., None]) * gain
    l = col @ np.array([.2126, .7152, .0722]); col = l[..., None] + (col - l[..., None]) * sat
    i = distance_transform_edt(a < .5, return_distances=False, return_indices=True); far = col[i[0], i[1]] # 투명부 색 번짐 방지
    col = np.where((a < .5)[..., None], far, col); A = np.concatenate([srgb(col), a[..., None]], -1)
    d = os.path.join(OUT, 'fol'); os.makedirs(d, exist_ok=True)
    Image.fromarray((A * 255 + .5).astype(np.uint8), 'RGBA').resize((512, 512), Image.BOX).save(os.path.join(d, name + '.webp'), quality=88, method=6, exact=True)
    print(f'[bake] {name} cover {a.mean():.2f}', flush=True)

def tube(P, w0, w1, col, r, k=5):
    P = np.asarray(P, float); n = len(P); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    s = np.cross(d, [0, 0, 1.]); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9; u = np.cross(s, d); w = np.linspace(w0, w1, n)[:, None]; an = np.arange(k) * 2 * math.pi / k
    V = np.stack([P + (s * math.cos(q) + u * math.sin(q)) * w for q in an], 1).reshape(-1, 3)
    F = [[i * k + j, i * k + (j + 1) % k, i * k + k + (j + 1) % k] for i in range(n - 1) for j in range(k)] + [[i * k + j, i * k + k + (j + 1) % k, i * k + k + j] for i in range(n - 1) for j in range(k)]
    return (V, np.array(F), (0, 0, 0), 0, 0, 1, col, r.random(3))

def cluster(name, seed, lobes, leafL, W, nt, per, pal, twig):
    reset(res=1024, ao=.06); r = np.random.default_rng(seed); it = []; LV = []
    var = [leaf_mesh(1, W, r.uniform(-.5, .8), r.uniform(.1, .5), lobes, seed=i) for i in range(8)]
    for i in range(nt):
        a = i * 2.39996 + r.normal() * .1; L = r.uniform(.22, .47); n = 9; t = np.linspace(0, 1, n); bend = r.normal() * .7
        P = np.stack([.5 + np.cos(a + bend * t * .5) * L * t, .5 + np.sin(a + bend * t * .5) * L * t, r.uniform(-.06, .06) + .05 * np.sin(t * 3)], -1); it.append(tube(P, .005, .0015, twig, r))
        for k in range(per):
            q = r.uniform(.12, 1.) ** .8; p = np.array([np.interp(q, t, P[:, j]) for j in range(3)]); side = 1 if k % 2 else -1
            aa = a + bend * q * .5 + side * r.uniform(.35, 1.35) if q < .96 else a; s = leafL * r.uniform(.7, 1.15); z = p[2] + r.uniform(-.05, .09)
            e = p[:2] + np.array([math.cos(aa), math.sin(aa)]) * s; m = np.max(np.abs(e - .5)); 
            if m > .485: continue
            V, F = var[r.integers(8)]; c = rgb(pal[r.integers(len(pal))]) * r.uniform(.72, 1.22); rib = np.exp(-(V[:, 0] / .025) ** 2)[:, None]; edge = np.clip(np.abs(V[:, 0]) / (W * .5), 0, 1)[:, None]
            cc = c * (1 - .12 * edge) * (1 + rib * .35) + rib * .02; LV.append((V, F, (p[0], p[1], z), aa - math.pi / 2, r.normal() * .5, s, cc, r.random(3) * 20))
    scatter('tw', 9., it, mat_attr('tw')); o = scatter('lv', 9., LV, mat_attr('lv', .22, 26, .0008)); save_fol(name)

def oak(): cluster('oak', 31, 0, .105, .52, 21, 34, ['#4c6d1f', '#5d7f28', '#3d5c1a', '#6f8f35', '#54742a', '#7d9440'], rgb('#5a4632'))
def birch(): cluster('birch', 32, 0, .078, .66, 21, 36, ['#8aa03a', '#a3ae42', '#c2b341', '#76923a', '#d0b03c', '#6a8a35'], rgb('#4a3a2e'))
def maple(): cluster('maple', 33, 7, .115, .5, 20, 26, ['#b8301a', '#d04a1e', '#a02316', '#dd6a24', '#c23b1b', '#8c1c14', '#e2872f'], rgb('#4a332a'))
def pine():
    reset(res=1024, ao=.05); r = np.random.default_rng(34); it = []; VV = []; CC = []; pal = [rgb(c) for c in ['#2f4d22', '#3f6129', '#4f7030', '#5e7d38', '#35552a']]
    tips = []
    for i in range(19):
        a = i * 2.39996 + r.normal() * .1; L = r.uniform(.14, .40); n = 8; t = np.linspace(0, 1, n); b = r.normal() * .6
        P = np.stack([.5 + np.cos(a + b * t) * L * t, .5 + np.sin(a + b * t) * L * t, .05 * np.sin(t * 3)], -1); it.append(tube(P, .007, .003, rgb('#7a5236'), r)); 
        for q in np.linspace(.35, 1, 5): tips.append((np.array([np.interp(q, t, P[:, j]) for j in range(3)]), a + b * q))
    for p, a in tips:
        for k in range(75):
            an = a + r.normal() * .85; el = r.uniform(-.2, 1.); L = r.uniform(.07, .125); d = np.array([math.cos(an) * math.cos(el), math.sin(an) * math.cos(el), math.sin(el)]); s = np.array([-math.sin(an), math.cos(an), 0]) * .0013
            q = p + r.normal(size=3) * .006; e = q + d * L; 
            if np.abs(e[:2] - .5).max() > .49: continue
            m = q + d * L * .5 + [0, 0, .004]; VV.append([q - s, q + s, m + s, m - s, e + s * .3, e - s * .3]); c = pal[r.integers(5)] * r.uniform(.7, 1.3); CC.append([c * .55, c * .55, c, c, c * 1.25, c * 1.25])
    V = np.array(VV); m = len(V); F = (np.array([[0, 1, 2, 3], [3, 2, 4, 5]])[None] + np.arange(m)[:, None, None] * 6).reshape(-1, 4)
    mesh('nd', V.reshape(-1, 3), F, np.array(CC).reshape(-1, 3), mat=mat_attr('nd')); scatter('tw', 9., it, mat_attr('t2')); save_fol('pine')
def blade(P, w, c0, c1, tip=1.): # 납작한 잎줄기 띠
    P = np.asarray(P, float); n = len(P); d = np.gradient(P, axis=0); s = np.stack([-d[:, 1], d[:, 0], 0 * d[:, 0]], -1); s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9; t = np.linspace(0, 1, n); ww = (w * (1 - t ** 2.5 * tip) * np.minimum(1, .4 + t * 3))[:, None]
    V = np.concatenate([P - s * ww, P + [0, 0, w * .5], P + s * ww]); c = c0 + (c1 - c0) * t[:, None]; C = np.concatenate([c * .85, c * 1.15, c * .9]); q = np.array([[j * n + k, (j + 1) * n + k, (j + 1) * n + k + 1, j * n + k + 1] for j in range(2) for k in range(n - 1)])
    return V, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), C
def add(it, vfc, r, z=0): it.append((vfc[0] + [0, 0, z], vfc[1], (0, 0, 0), 0, 0, 1, vfc[2], r.random(3) * 9))
def fern():
    reset(res=1024, ao=.05); r = np.random.default_rng(35); it = []
    for f in range(9):
        a = (f / 8 - .5) * 2.5 + r.normal() * .08; L = r.uniform(.62, .86) * (1 - .22 * abs(a) / 1.25); n = 30; t = np.linspace(0, 1, n); x = .5 + np.sin(a * (.35 + .75 * t)) * L * t * .62; y = .02 + np.cos(a * (.35 + .8 * t)) * L * t * (1 - .12 * t); P = np.stack([x, y, 0 * t], -1); z = f * .012 + r.random() * .01; g0, g1 = rgb('#3c5a1a'), rgb(['#6d9130', '#5b8129', '#7d9c3b'][f % 3])
        it.append(tube(P + [0, 0, z], .0035, .001, rgb('#6b7a35'), r, 4)); d = np.gradient(P, axis=0)
        for k in range(4, n - 1):
            for sd in (-1, 1):
                an = math.atan2(d[k, 1], d[k, 0]) + sd * 1.15; l = .115 * math.sin(math.pi * min(1, (k - 2) / n * 1.02) ** .75) + .008; m = 9; u = np.linspace(0, 1, m); Q = np.stack([P[k, 0] + np.cos(an - sd * .25 * u) * l * u, P[k, 1] + np.sin(an - sd * .25 * u) * l * u, 0 * u], -1)
                V, F, C = blade(Q, .0085 * (.4 + l * 6), g0, g1); wv = 1 + .0; add(it, (V, F, C * r.uniform(.8, 1.15)), r, z + .004)
    scatter('f', 9., it, mat_attr('f', .15, 30)); save_fol('fern')
def reed(): # 억새
    reset(res=1024, ao=.04); r = np.random.default_rng(36); it = []
    for i in range(34):
        x0 = .5 + r.normal() * .05; a = r.normal() * .42; L = r.uniform(.4, .82); n = 16; t = np.linspace(0, 1, n); dr = r.uniform(.2, 1.1) * np.sign(a + 1e-6); P = np.stack([np.clip(x0 + a * L * t * .5 + dr * .16 * t ** 2.6, .02, .98), .01 + L * t * (1 - .28 * abs(dr) * t ** 2), 0 * t], -1); add(it, blade(P, .0055, rgb('#5d6b2a'), rgb(['#a89a52', '#8d9a48', '#c0a868'][i % 3])), r, r.random() * .05)
    for i in range(6): # 이삭
        x0 = .5 + r.normal() * .04; a = r.uniform(-.32, .32); L = r.uniform(.66, .76); n = 14; t = np.linspace(0, 1, n); P = np.stack([x0 + a * L * t * .7, .01 + L * t, 0 * t + .05], -1); it.append(tube(P, .0028, .0016, rgb('#a59657'), r, 4)); top = P[-1]; sg = 1 if a > 0 else -1
        for k in range(24):
            q = k / 24; b = top + np.array([-a * .06 * (1 - q), -.09 * (1 - q), 0]); an = math.pi / 2 - sg * r.uniform(.05, .75) + r.normal() * .22; l = r.uniform(.12, .2); u = np.linspace(0, 1, 12); Q = np.stack([b[0] + np.cos(an - sg * .7 * u) * l * u, b[1] + np.sin(an - sg * .7 * u) * l * u, .05 + .02 * u], -1); c = rgb(['#d9cdb2', '#efe6d2', '#c9b796'][k % 3]); add(it, blade(Q, .0019, c * .8, c), r)
            for h in range(20):
                g = r.random(); p = np.array([np.interp(g, u, Q[:, j]) for j in range(3)]); an2 = an - sg * .7 * g + r.choice([-1, 1]) * r.uniform(.3, 1.1); hl = r.uniform(.008, .02); u2 = np.linspace(0, 1, 3); add(it, blade(np.stack([p[0] + np.cos(an2) * hl * u2, p[1] + np.sin(an2) * hl * u2, p[2] + 0 * u2], -1), .0008, c, c * 1.1), r, .004)
    scatter('r', 9., it, mat_attr('r')); save_fol('reed', 1.)
def flower(name, seed, pet, wd, cols, ctr, nst, R, leafcol):
    reset(res=1024, ao=.05); r = np.random.default_rng(seed); it = []
    for i in range(nst):
        x0 = .5 + r.normal() * .05; a = (i / max(1, nst - 1) - .5) * 1.25 + r.normal() * .08; L = r.uniform(.5, .84); n = 14; t = np.linspace(0, 1, n); P = np.stack([x0 + np.sin(a * t) * L * t * .62, .01 + L * t * (1 - .1 * abs(a)), 0 * t], -1); it.append(tube(P, .0032, .002, rgb('#5a7430'), r, 4)); h = P[-1]; tilt = r.uniform(-.5, .5); base = rgb(cols[i % len(cols)])
        for k in range(14): # 가는 잎
            q = r.uniform(.08, .8); p = np.array([np.interp(q, t, P[:, j]) for j in range(3)]); an = math.pi / 2 + r.choice([-1, 1]) * r.uniform(.4, 1.2); l = r.uniform(.05, .13); u = np.linspace(0, 1, 7); add(it, blade(np.stack([p[0] + np.cos(an) * l * u, p[1] + np.sin(an) * l * u, .01 * u], -1), .0028, rgb(leafcol) * .7, rgb(leafcol)), r, -.01)
        for k in range(pet): # 꽃잎
            an = k / pet * 6.283 + r.normal() * .05; u = np.linspace(0, 1, 9); sx = math.cos(tilt); l = R * r.uniform(.9, 1.06); c = np.stack([h[0] + np.cos(an) * l * u * sx, h[1] + np.sin(an) * l * u, .03 + .018 * np.sin(u * 2.6)], -1); d = np.array([-math.sin(an) * sx, math.cos(an), 0]); w = (wd * R * np.sin(np.pi * np.clip(.12 + .80 * u, 0, 1)) ** .7)[:, None]
            V = np.concatenate([c - d * w, c + [0, 0, -.003], c + d * w]); n9 = 9; q = np.array([[j * n9 + m, j * n9 + m + 1, (j + 1) * n9 + m + 1, (j + 1) * n9 + m] for j in range(2) for m in range(8)]); F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])[:, ::-1]; cc = np.tile(base * (.62 + .45 * u[:, None]), (3, 1)); cc[9:18] *= .84; add(it, (V, F, cc * r.uniform(.88, 1.08)), r, k * .0004)
        for k in range(90): # 꽃술
            q = R * .27 * math.sqrt(r.random()); an = r.random() * 6.28; p = np.array([h[0] + math.cos(an) * q, h[1] + math.sin(an) * q, .05 + .014 * (1 - (q / R / .27) ** 2)]); o = np.array([[0, 0, .006], [.0042, 0, 0], [0, .0042, 0], [-.0042, 0, 0], [0, -.0042, 0]]); it.append((o + p, np.array([[1, 2, 0], [2, 3, 0], [3, 4, 0], [4, 1, 0]]), (0, 0, 0), 0, 0, 1, rgb(ctr) * r.uniform(.6, 1.2), r.random(3)))
    scatter('fl', 9., it, mat_attr('fl')); save_fol(name, 1.05)
def daisy(): flower('daisy', 37, 18, .17, ['#f4eef2', '#ead9ea', '#fbf7f8'], '#e2a91c', 6, .092, '#5d7a34')
def cosmos(): flower('cosmos', 38, 8, .40, ['#e07fb4', '#c43c86', '#f3d3e4', '#d85a9c'], '#e8b42a', 6, .098, '#6b8a3c')
if __name__ == '__main__':
    for f in [oak, birch, pine, maple, fern, reed, daisy, cosmos]:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
