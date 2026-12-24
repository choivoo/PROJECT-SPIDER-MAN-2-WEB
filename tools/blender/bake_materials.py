"""재질 타일 굽기:  python bake_materials.py [이름 ...]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from common import *

# ================================================================= 흩뿌리기 도우미
def rock_variants(seed, k=10, sub=3, rough=.18, flat=.65, angular=0):
    r = np.random.default_rng(seed); out = []
    for i in range(k):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1)
        o = bpy.context.object; me = o.data
        V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
        F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3)
        bpy.data.objects.remove(o)
        d = np.zeros(len(V))
        for j in range(6):
            q = r.normal(size=3) * (1 + j * .8); d += np.sin(V @ q + r.random() * 6.28) / (1 + j) * rough
        W = V * (1 + d[:, None])
        for j in range(angular): # 평면으로 깎아 각진 돌
            nrm = r.normal(size=3); nrm /= np.linalg.norm(nrm); c = r.uniform(.55, .85)
            t = W @ nrm; W = W - np.maximum(t - c, 0)[:, None] * nrm
        W = W * [1, r.uniform(.6, .95), r.uniform(flat * .7, flat)]
        out.append((W, F))
    return out

def scatter(name, T, items, mat):
    """items: (V,F,pos,rotZ,tilt,scale,col3,rest_off) 목록 → 가장자리 복제 포함 하나의 메시"""
    VV, FF, CC, RR = [], [], [], []; base = 0
    for (V, F, pos, rz, tilt, sc, col, ro) in items:
        c, s = math.cos(rz), math.sin(rz); ct, st = math.cos(tilt), math.sin(tilt)
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
        W = (V * sc) @ R.T; rad = np.abs(W[:, :2]).max()
        cc = np.broadcast_to(col, (len(V), 3))
        for ox in (-T, 0, T):
            if not (-rad - .1 < pos[0] + ox < T + rad + .1): continue
            for oy in (-T, 0, T):
                if not (-rad - .1 < pos[1] + oy < T + rad + .1): continue
                VV.append(W + [pos[0] + ox, pos[1] + oy, pos[2]]); FF.append(F + base); base += len(V)
                CC.append(cc); RR.append(V * sc + ro)
    return mesh(name, np.concatenate(VV), np.concatenate(FF), np.concatenate(CC), np.concatenate(RR), mat)

def leaf_mesh(L=1., W=.45, curl=.3, fold=.25, lobes=0, nx=9, ny=5, seed=0):
    """잎 하나. 원점=잎자루 끝, +y 방향. lobes>0 이면 단풍잎."""
    r = np.random.default_rng(seed)
    if lobes:
        ang = np.linspace(-math.pi * .86, math.pi * .86, 84); rr = np.zeros_like(ang)
        cs = np.linspace(-1.9, 1.9, lobes); ln = 1 - .42 * np.abs(cs / 1.9) ** 1.5
        for c, l in zip(cs, ln):
            w = .23; rr = np.maximum(rr, l * np.clip(1 - np.abs(ang - c) / w, 0, 1) ** .62)
        rr = np.maximum(rr, .27) * (1 + .05 * np.sin(ang * 40))
        rings = np.linspace(0, 1, 5)[1:]; V = [[0, 0, 0]]
        for k in rings:
            for a, q in zip(ang, rr): V.append([math.sin(a) * q * k, math.cos(a) * q * k, 0])
        V = np.array(V); V[:, 2] = curl * (V[:, 0] ** 2 + V[:, 1] ** 2) * .5 - .04 * np.cos(np.arctan2(V[:, 0], V[:, 1]) * lobes / .62 * .62)
        n = len(ang); F = [[0, 1 + i, 2 + i] for i in range(n - 1)]
        for k in range(3):
            a = 1 + k * n; F += [[a + i, a + n + i, a + n + i + 1] for i in range(n - 1)] + [[a + i, a + n + i + 1, a + i + 1] for i in range(n - 1)]
        V = V * L * .6; V[:, 1] += L * .1
        return V, np.array(F)
    t = np.linspace(0, 1, nx); w = np.sin(np.pi * t ** .8) ** .8 * W * (1 + .04 * np.sin(t * 60)); w[0] = .02 * L; w[-1] = .001
    u = np.linspace(-1, 1, ny); V = []
    for a, ww in zip(t, w):
        for b in u: V.append([b * ww * .5, a * L, abs(b) * ww * fold + curl * L * (a - .5) ** 2 + .03 * L * math.sin(a * 9 + b * 2)])
    F = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            a = i * ny + j; F += [[a, a + 1, a + ny + 1], [a, a + ny + 1, a + ny]]
    return np.array(V), np.array(F)

# ================================================================= 암석 높이맵
def facets(seed, cells, w, tilt=1.0, sx=1, sy=1):
    F1, F2, I, dx, dy = voro(seed, cells, w * spec(seed + 7, 3.4, 1, 60), w * spec(seed + 8, 3.4, 1, 60), sx, sy)
    r = np.random.default_rng(seed + 9); g = r.normal(size=(cells, 2)) * tilt; o = r.normal(size=cells)
    s = math.sqrt(sx * sy / cells)
    return (dx * g[I, 0] + dy * g[I, 1]) / s + o[I] * .55, (F2 - F1) / s, I

def cliff(seed):
    a, ea, ia = facets(seed, 20, .014, 1.2, 1, 2); b, eb, ib = facets(seed + 20, 70, .007, 1.2, 1, 2); c, ec, ic = facets(seed + 40, 260, .004, 1.1)
    f = spec(seed + 60, 2.4, 2, 500); g = spec(seed + 61, 1.2, 60, 512)
    crack = ss(.0, .05 + .03 * np.clip(f, -1, 1), ea) * (.72 + .28 * ss(0, .06, eb))
    H = a * .040 + b * .017 + c * .0050 + f * .005 + g * .0007 - (1 - crack) * .035
    return H, crack, (ia, ib, ic), f, g, ec

def rock_color(seed, H, crack, ids, f, stops, speck=(.9, .5), stain='#8a6a45'):
    r = np.random.default_rng(seed + 5)
    C = ramp(u01(spec(seed + 70, 1.6, 3, 300)) * .55 + r.random(400)[ids[1]] * .25 + r.random(400)[ids[2]] * .2, stops)
    F1, _, I, *_ = voro(seed + 71, 26000); k = r.random(26000)[I] # 결정 알갱이
    C = C * (1 + (k[..., None] - .5) * .34)
    bio = (k > speck[0]) * ss(.008, .002, F1 * .9); C = mix(C, rgb('#23211f') , bio * speck[1])
    st = ss(.6, .98, u01(spec(seed + 72, 2.6, 1, 60, ax=2, ay=.7))) * .5; C = mix(C, C * rgb(stain) / rgb('#8d8d8d').mean(), st)
    C = mix(C, C * .38, (1 - crack) * .8)
    return C

def granite(name='granite', post=None, seed=11, extra=None):
    T = 2.; H, crack, ids, f, g, ec = cliff(seed)
    C = rock_color(seed, H, crack, ids, f, [(0, '#77706a'), (.35, '#968f87'), (.7, '#aea69c'), (1, '#c4bab0')])
    lich = ss(.80, .93, u01(spec(seed + 80, 1.9, 6, 200))) * ss(-.5, .8, f); C = mix(C, rgb('#a9ad8f'), lich * .5)
    reset(ao=.10)
    if extra: H, C = extra(T, H, C, crack, f)
    heightfield(T, H, C); return bake(name, T, post=post)

def mossrock():
    T = 2.; H, crack, ids, f, g, ec = cliff(211)
    C = rock_color(211, H, crack, ids, f, [(0, '#55524c'), (.5, '#77726a'), (1, '#96908a')])
    m = u01(spec(213, 2.3, 1, 120)); M = ss(.38, .62, m + (1 - crack) * .25 - ss(-1, 2, (H - H.mean()) / H.std()) * .12)
    clump = spec(214, 1.0, 40, 512); lump = spec(215, 1.8, 14, 120)
    Hm = gaussian_filter(H, 5, mode='wrap') + .016 + lump * .006 + clump * .0035
    H2 = mix(H, np.maximum(H, Hm), M)
    G = ramp(u01(clump * .8 + lump * .7 + spec(216, 2, 2, 20) * .8), [(0, '#1f2a0c'), (.4, '#3d5217'), (.75, '#637a24'), (1, '#93a33e')])
    C = mix(C, G, M); reset(ao=.08); heightfield(T, H2, C); return bake('mossrock', T)

def basalt():
    T = 2.; H, crack, ids, f, g, ec = cliff(311)
    C = rock_color(311, H, crack, ids, f, [(0, '#2a2b2d'), (.5, '#3d3e40'), (1, '#545453')], speck=(2, 0), stain='#6d6660')
    F1, _, I, *_ = voro(315, 5200); r = np.random.default_rng(3).random(5200)[I]
    hole = ss(.0062, .003, F1 * (1.6 - r)) * (r > .45); H = H - hole * .008; C = mix(C, C * .35, hole)
    reset(ao=.08); heightfield(T, H, C); return bake('basalt', T)

def iron():
    def ex(T, H, C, crack, f):
        v = np.abs(spec(401, 2.4, 2, 90)); M = ss(.30, .10, v) * ss(.35, .7, u01(spec(402, 2.2, 1, 12)))
        n = spec(403, 1.4, 30, 512); H = H + M * (.018 + .006 * n)
        O = ramp(u01(n + spec(404, 2, 4, 60)), [(0, '#3a1c10'), (.35, '#74371a'), (.6, '#a8582a'), (.8, '#5d5653'), (1, '#b9aea6')])
        return H, mix(C * .8, O, M)
    return granite('iron', extra=ex, seed=431)

def crystal():
    T = 2.; H, crack, ids, f, g, ec = cliff(511)
    C = rock_color(511, H, crack, ids, f, [(0, '#3c3d44'), (.5, '#55565e'), (1, '#74747c')])
    reset(ao=.12); hf = heightfield(T, H * .8 - .02, C); r = np.random.default_rng(5); items = []
    def prism(L, w):
        V = []; 
        for z, s in ((-.3, 1.), (L * .78, .92)): V += [[math.cos(a) * w * s, math.sin(a) * w * s, z] for a in np.arange(6) * math.pi / 3]
        V.append([w * .15, w * .1, L]); V = np.array(V)
        F = [[i, (i + 1) % 6, 6 + (i + 1) % 6] for i in range(6)] + [[i, 6 + (i + 1) % 6, 6 + i] for i in range(6)] + [[6 + i, 6 + (i + 1) % 6, 12] for i in range(6)]
        return V, np.array(F)
    for c in range(17):
        p = r.random(2) * T
        for k in range(r.integers(6, 12)):
            V, F = prism(r.uniform(.10, .26), r.uniform(.016, .042)); off = r.normal(size=2) * .055
            t = min(1.1, np.linalg.norm(off) * 9 + r.uniform(0, .3)); az = math.atan2(off[1], off[0]) + math.pi / 2
            b = r.random(); col = mix(rgb('#2fb8c9'), rgb('#b9f4f2'), b) if r.random() > .25 else mix(rgb('#4f7fe0'), rgb('#c9dcff'), b)
            tip = ((V[:, 2] - V[:, 2].min()) / np.ptp(V[:, 2]))[:, None]
            items.append((V, F, (p[0] + off[0], p[1] + off[1], 0), az + math.pi, -t if False else t, 1, col * (.35 + .75 * tip), r.random(3) * 9))
    o = scatter('cr', T, items, mat_attr('cr', .25, 30, 0)); o.data.polygons.foreach_set('use_smooth', np.zeros(len(o.data.polygons), bool))
    return bake('crystal', T, -.08, .20)

# ================================================================= 토양/모래/자갈/눈
def soil_base(seed, stops, amp=1.):
    F1, F2, I, *_ = voro(seed, 1500, .006 * spec(seed + 1, 2, 4, 90), .006 * spec(seed + 2, 2, 4, 90))
    r = np.random.default_rng(seed); k = r.random(1500)[I]; s = 1 / math.sqrt(1500)
    crumb = np.sqrt(np.clip(1 - (F1 / s / (.55 + .5 * k)) ** 2, 0, 1)) * (.3 + k)
    F1b, _, Ib, *_ = voro(seed + 3, 14000); kb = r.random(14000)[Ib]; sb = 1 / math.sqrt(14000)
    cb = np.sqrt(np.clip(1 - (F1b / sb / (.5 + .5 * kb)) ** 2, 0, 1)) * kb
    f = spec(seed + 4, 2.4, 1, 200); g = spec(seed + 5, 1, 90, 512)
    H = (f * .010 + crumb * .015 + cb * .006 + g * .0012) * amp
    C = ramp(np.clip(u01(f) * .35 + k * .25 + kb * .25 + u01(g) * .15, 0, 1), stops) * (.72 + .4 * np.clip(crumb + cb * .5, 0, 1))[..., None]
    return H, C

SOIL = [(0, '#2c2016'), (.35, '#473424'), (.65, '#644a33'), (1, '#8b6c4c')]
def pebbles(seed, n, T, smin, smax, pal, zfun, var, spread=1.):
    r = np.random.default_rng(seed); it = []
    for i in range(n):
        V, F = var[r.integers(len(var))]; s = smin * (smax / smin) ** (r.random() ** 2.2)
        c = rgb(pal[r.integers(len(pal))]) * r.uniform(.75, 1.2); p = r.random(2) * T
        it.append((V, F, (p[0], p[1], zfun(p, s, r)), r.random() * 6.28, r.normal() * .22, s, c, r.random(3) * 20))
    return it

def soil():
    T = 2.; H, C = soil_base(611, SOIL); reset(ao=.07); heightfield(T, H, C); r = np.random.default_rng(6)
    var = rock_variants(6, 8, 3, .16, .8, 4)
    hz = lambda p, s, r: H[int(p[1] / T * N) % N, int(p[0] / T * N) % N] + s * .12
    scatter('st', T, pebbles(61, 260, T, .006, .042, ['#8f8274', '#76695c', '#a49684', '#5d5349'], hz, var), mat_attr('st', .3, 60, .002))
    # 잔뿌리
    it = []
    for i in range(70):
        n = 22; p = r.random(2) * T; a = r.random() * 6.28; da = r.normal() * .1; w = r.uniform(.0012, .0035); P = []
        for k in range(n):
            P.append([p[0], p[1], H[int(p[1] / T * N) % N, int(p[0] / T * N) % N] + .004 + .004 * math.sin(k * .7 + i)]); da += r.normal() * .09; a += da * .5; p = p + np.array([math.cos(a), math.sin(a)]) * .012
        P = np.array(P); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; s = np.stack([-d[:, 1], d[:, 0], 0 * d[:, 0]], -1)
        tw = (w * np.linspace(1, .3, n))[:, None]; up = np.array([0, 0, 1.])
        V = np.concatenate([P - s * tw, P + up * tw, P + s * tw]) - P[0]
        F = [[j * n + k, j * n + k + 1, (j + 1) * n + k + 1, (j + 1) * n + k] for j in range(2) for k in range(n - 1)]
        F = np.array(F); F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])[:, ::-1]
        it.append((V, F, P[0], 0, 0, 1, rgb('#a58a68') * r.uniform(.6, 1.1), r.random(3)))
    scatter('rt', T, it, mat_attr('rt', .3, 80)); return bake('soil', T, -.03, .05)

def forest():
    T = 2.; H, C = soil_base(711, [(0, '#1b140d'), (.5, '#32251a'), (1, '#54412e')]); reset(ao=.05); heightfield(T, H, C); r = np.random.default_rng(7)
    lv = [leaf_mesh(1, .5, r.uniform(-.7, .9), r.uniform(.05, .5), 0, seed=i) for i in range(8)] + [leaf_mesh(1, .5, r.uniform(-.5, .9), 0, 5 if i % 2 else 7, seed=i) for i in range(6)]
    pal = ['#8a5a2b', '#a06a35', '#6f4526', '#b98446', '#59381f', '#9a4a22', '#c08e4e', '#7a5a3a', '#a83f1c', '#5b4a30']
    it = []
    for i in range(2300):
        V, F = lv[r.integers(len(lv))]; F = np.concatenate([F, F[:, ::-1]]) if False else F; z = i / 2300 * .035 + r.random() * .008
        s = r.uniform(.045, .105); c = rgb(pal[r.integers(len(pal))]) * r.uniform(.55, 1.15); rib = np.exp(-(V[:, 0] / .03) ** 2)[:, None] * .25
        it.append((V - [0, .5, 0], F, (*r.random(2) * T, z), r.random() * 6.28, r.normal() * .22, s, c * (1 + rib), r.random(3) * 20))
    scatter('lv', T, it, mat_attr('lv', .35, 30, .0015)); it = []
    for i in range(46): # 잔가지
        L = r.uniform(.08, .32); n = 10; t = np.linspace(-.5, .5, n); w = r.uniform(.0025, .006); a = np.arange(6) * math.pi / 3
        cx = np.cumsum(r.normal(size=n)) * .006; V = np.concatenate([[[cx[k] + math.cos(q) * w, t[k] * L, math.sin(q) * w] for q in a] for k in range(n)])
        F = np.array([[k * 6 + j, k * 6 + (j + 1) % 6, k * 6 + 6 + (j + 1) % 6, k * 6 + 6 + j] for k in range(n - 1) for j in range(6)]); F = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])[:, ::-1]
        it.append((V, F, (*r.random(2) * T, .045), r.random() * 6.28, r.normal() * .06, 1, rgb(['#4b3b2c', '#6b5742', '#3a2d22'][i % 3]), r.random(3) * 9))
    scatter('tw', T, it, mat_attr('tw', .4, 50, .001)); return bake('forest', T, -.02, .06)

def gravel():
    T = 2.; H, C = soil_base(811, [(0, '#3a352f'), (.5, '#5c554c'), (1, '#8a8174')], .8); reset(ao=.09); heightfield(T, H - .02, C)
    var = rock_variants(8, 14, 4, .10, .62); pal = ['#8b8680', '#a39c93', '#6d6a68', '#bdb5a8', '#5a5653', '#978672', '#7f8380', '#c9c2b6', '#4a494b', '#94796a']
    zf = lambda p, s, r: r.uniform(-.018, .02) - s * .2
    scatter('g', T, pebbles(81, 2600, T, .012, .085, pal, zf, var), mat_attr('g', .28, 22, .0015)); return bake('gravel', T, -.03, .055)

def sand():
    T = 2.; w = .035 * spec(911, 2.8, 1, 9); X, Y = grid(); ph = (Y + w) * 14 * 2 * np.pi
    rip = (np.sin(ph) + .28 * np.sin(2 * ph + .9)) * (.55 + .45 * u01(spec(912, 2.6, 1, 8)))
    g = spec(913, .6, 120, 512); f = spec(914, 2.2, 1, 80); H = rip * .0065 + f * .004 + g * .0011
    r = np.random.default_rng(9); k = r.random((N, N)); C = ramp(np.clip(u01(f) * .4 + u01(rip) * .3 + k * .3, 0, 1), [(0, '#a58f6e'), (.4, '#c4ac86'), (.75, '#d8c3a0'), (1, '#eadabd')])
    C = np.where((k > .985)[..., None], C * .45, C); reset(ao=.05); heightfield(T, H, C)
    var = rock_variants(9, 6, 2, .1, .6); scatter('p', T, pebbles(91, 60, T, .003, .012, ['#efe6d6', '#8b8178', '#c8a58a', '#6b6460'], lambda p, s, r: H[int(p[1] / T * N) % N, int(p[0] / T * N) % N] + s * .2, var), mat_attr('p', .2, 60))
    return bake('sand', T)

def snow():
    T = 2.; f = spec(1011, 2.9, 1, 60); g = spec(1012, 1.2, 60, 512); m = spec(1013, 2.0, 6, 90)
    H = f * .013 + m * .0016 + g * .0004; k = np.random.default_rng(1).random((N, N))
    C = ramp(np.clip(.55 + f * .12 + k * .15, 0, 1), [(0, '#dfe7f0'), (1, '#fbfcfd')]); reset(ao=.06); heightfield(T, H, C); return bake('snow', T, ao_albedo=.2)

def clay():
    T = 2.; w1, w2 = .008 * spec(1111, 3.0, 1, 60), .008 * spec(1112, 3.0, 1, 60)
    F1, F2, I, *_ = voro(1113, 46, w1, w2); e = (F2 - F1) * math.sqrt(46); F1b, F2b, Ib, *_ = voro(1114, 260, w1, w2); eb = (F2b - F1b) * math.sqrt(260)
    cr = ss(.0, .11, e + spec(1117, 2, 8, 200) * .012); cb = ss(0, .09, eb) * .35 + .65; f = spec(1115, 2.4, 1, 200); g = spec(1116, 1, 60, 512)
    H = f * .006 + g * .0009 - (1 - cr) * .035 - (1 - cb) * .012 + ss(0, .5, e) * .008
    C = ramp(np.clip(u01(f) * .6 + np.random.default_rng(1).random(46)[I] * .25 + u01(g) * .15, 0, 1), [(0, '#8a4a2b'), (.5, '#b06a41'), (1, '#cf9063')])
    C = mix(C, C * .4, 1 - cr * cb); reset(ao=.07); heightfield(T, H, C); return bake('clay', T)

def grass():
    T = 2.; H, C = soil_base(1211, [(0, '#1c180e'), (.5, '#33301b'), (1, '#4f4a2b')]); reset(ao=.10); heightfield(T, H - .03, C); r = np.random.default_rng(12)
    n = 52000; P = r.random((n, 2)) * T; dens = map_coordinates(u01(spec(1212, 2.2, 1, 40)), [P[:, 1] / T * N, P[:, 0] / T * N], order=1, mode='grid-wrap')
    L = r.uniform(.05, .13, n) * (.6 + .7 * dens); a = r.random(n) * 6.28 + 1.2 * dens; lean = r.uniform(.35, 1.25, n); w = r.uniform(.0018, .0042, n); seg = 5; t = np.linspace(0, 1, seg)
    d = np.stack([np.cos(a), np.sin(a)], -1); sd = np.stack([-d[:, 1], d[:, 0]], -1)
    th = t[None, :] * lean[:, None]; rx = np.cumsum(np.sin(th) * (L / (seg - 1))[:, None], 1); rz = np.cumsum(np.cos(th) * (L / (seg - 1))[:, None], 1)
    cxy = d[:, None, :] * rx[..., None]; ww = (w[:, None] * (1 - t ** 2.2)[None, :])[..., None] * sd[:, None, :]
    VL = np.concatenate([cxy - ww, rz[..., None] - .012], -1); VR = np.concatenate([cxy + ww, rz[..., None] - .012], -1); V = np.stack([VL, VR], 2).reshape(n, -1, 3)
    pal = np.stack([rgb(c) for c in ['#4a6b1d', '#5f8126', '#3b5a18', '#78933a', '#8c9a48', '#a99e5e', '#6d8a2c']]); ci = r.choice(7, n, p=[.24, .22, .2, .14, .09, .04, .07])
    B = pal[ci] * r.uniform(.7, 1.2, (n, 1)); Cv = B[:, None, :] * (.35 + .85 * np.repeat(t, 2))[None, :, None]
    q = np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(seg - 1)]); Vs, Cs = [], []
    for ox in (-T, 0, T):
        for oy in (-T, 0, T):
            m = (P[:, 0] + ox > -.15) & (P[:, 0] + ox < T + .15) & (P[:, 1] + oy > -.15) & (P[:, 1] + oy < T + .15)
            W = V[m].copy(); W[..., 0] += P[m, 0][:, None] + ox; W[..., 1] += P[m, 1][:, None] + oy; Vs.append(W); Cs.append(Cv[m])
    V = np.concatenate(Vs); Cv = np.concatenate(Cs); m = len(V); F = (q[None] + np.arange(m)[:, None, None] * seg * 2).reshape(-1, 4)
    mesh('gr', V.reshape(-1, 3), F, Cv.reshape(-1, 3), mat=mat_attr('gr')); return bake('grass', T, -.03, .10, ao_albedo=.5)

# ================================================================= 나무껍질/목재
def bark_oak():
    T = 1.2; w = .012 * spec(1301, 3.2, 1, 40, 1, .5); w2 = .012 * spec(1302, 3.2, 1, 40)
    F1, F2, I, *_ = voro(1303, 60, w, w2, 6, 1); e = (F2 - F1) * math.sqrt(10); F1b, F2b, Ib, *_ = voro(1304, 260, w, w2, 5, 1); eb = (F2b - F1b) * math.sqrt(52)
    f = spec(1305, 2, 2, 300, 1, .3); g = spec(1306, 1.1, 40, 512, .8, .35)
    ridge = ss(0, .42, e) * .75 + ss(0, .3, eb) * .25; H = ridge * .030 + f * .003 + g * .0016; r = np.random.default_rng(13)
    C = ramp(np.clip(ridge * .55 + u01(g) * .25 + r.random(60)[I] * .2, 0, 1), [(0, '#1f1813'), (.35, '#43352a'), (.7, '#6d5b4b'), (1, '#94836f')])
    ms = ss(.72, .95, u01(spec(1307, 2.2, 1, 60))) * ridge; C = mix(C, rgb('#5f6b35'), ms * .45); reset(ao=.05); heightfield(T, H, C); return bake('bark_oak', T)

def bark_pine(): # 적송
    T = 1.2; w = .014 * spec(1401, 3.0, 1, 60); w2 = .014 * spec(1402, 3.0, 1, 60)
    F1, F2, I, dx, dy = voro(1403, 44, w, w2, 3, 1); s = math.sqrt(3 / 44); e = (F2 - F1) / s; r = np.random.default_rng(14)
    F1b, F2b, Ib, bx, by = voro(1404, 330, w, w2, 2, 1); sb = math.sqrt(2 / 330); eb = (F2b - F1b) / sb
    g = spec(1406, 1.2, 40, 512, 1, .6); lay = (r.random(330)[Ib] * .010 + (by / sb) * .004) * ss(0, .25, eb)
    plate = ss(.0, .30, e); H = plate * .020 + lay * plate + g * .0009
    t = np.clip(r.random(330)[Ib] * .5 + r.random(44)[I] * .25 + u01(g) * .25, 0, 1)
    C = ramp(t, [(0, '#5d3220'), (.3, '#8b4a2b'), (.6, '#b4673c'), (.85, '#c98a5e'), (1, '#a8958a')]); C = mix(rgb('#33190f') * np.ones((N, N, 3)), C, plate * (.45 + .55 * ss(0, .16, eb)))
    reset(ao=.045); heightfield(T, H, C); return bake('bark_pine', T)

def bark_birch():
    T = 1.2; f = spec(1501, 2.4, 1, 60, .5, 1.2); g = spec(1502, 1.2, 30, 512, .4, 1.4)
    F1, _, I, dx, dy = voro(1503, 230, sx=1, sy=6); r = np.random.default_rng(15); k = r.random(230)[I]; s = math.sqrt(6 / 230)
    len_ = np.sqrt((dx * 6 / (s * (1. + 2.4 * k))) ** 2 + (dy / (s * .28)) ** 2); lent = ss(1., .55, len_ + spec(1505, 1.4, 20, 300) * .12) * (k > .35)
    peel = ss(.55, .95, u01(spec(1506, 2.4, 2, 60, .45, 1.6))); H = f * .0022 + g * .0006 - lent * .004 + peel * .004
    C = ramp(np.clip(u01(f) * .5 + u01(g) * .5, 0, 1), [(0, '#c3b8a8'), (.4, '#ddd5c8'), (1, '#f2ede4')]); C = mix(C, rgb('#e2bfa0'), peel * .45); C = mix(C, rgb('#2f2823'), lent * .88)
    F1c, _, Ic, cx, cy = voro(1507, 5); sc = ss(.10, .03, np.abs(cx) + np.abs(cy) * 1.5 + spec(1508, 2, 3, 100) * .012); C = mix(C, rgb('#1e1a18'), sc * .95); H = H + sc * .006
    reset(ao=.04); heightfield(T, H, C); return bake('bark_birch', T)

def rings():
    T = 1.; X, Y = grid(); dx, dy = X - .5, Y - .5; a = np.arctan2(dy, dx); w = spec(1601, 2.8, 1, 24)
    R = np.sqrt(dx ** 2 + dy ** 2) * (1 + .035 * np.sin(a * 3 + 1) + .02 * np.sin(a * 5)) + w * .006; R = R * .93 + np.maximum(np.abs(dx), np.abs(dy)) * .07
    ph = R * 26 + .5 * np.sin(R * 17); fr = ph % 1.; late = ss(.55, .97, fr) * ss(1., .97, fr); g = spec(1602, 1.1, 50, 512)
    ck = np.zeros((N, N)); r = np.random.default_rng(16)
    for i in range(11):
        aa = r.random() * 6.28 - 3.14; l = r.uniform(.12, .5) if i > 2 else .5; d = np.abs((a - aa + w * .05 + np.pi) % (2 * np.pi) - np.pi) * R; ck = np.maximum(ck, ss(.0055, .001, d) * (R < l) * ss(0, .03, R))
    C = ramp(np.clip(.75 - late * .55 + u01(g) * .2 - (R < .17) * .14, 0, 1), [(0, '#7a5230'), (.4, '#a87a4b'), (.8, '#cfa776'), (1, '#e2c598')]); C = mix(C, rgb('#2c1b10'), ck * .9)
    bk = ss(.462, .475, np.maximum(np.abs(dx), np.abs(dy)) + w * .002); C = mix(C, rgb('#3b2c20') * (.6 + .8 * u01(g))[..., None], bk)
    H = -late * .0014 + g * .0006 - ck * .012 + bk * .004; reset(ao=.03); heightfield(T, H, C); return bake('rings', T)

def planks():
    T = 2.; X, Y = grid(); rows = 8; row = np.floor(Y * rows).astype(int); fy = Y * rows - row; r = np.random.default_rng(17); H = np.zeros((N, N)); C = np.zeros((N, N, 3))
    g1 = spec(1701, 1.7, 2, 512, .045, 1); g2 = spec(1702, 1.2, 20, 512, .06, 1); w = spec(1703, 2.6, 1, 20, .4, 1)
    off = np.array([0, .5] * 4)[row]; seg = (np.floor((X + off) * 1)).astype(int) % 1; sid = row * 2 + (np.floor((X + off) * 2) % 2).astype(int); fx = ((X + off) * 2) % 1
    k = r.random(16)[sid]; sh = r.random(16)[sid]
    ringp = (fy + w * .10 + k * 7) * (5 + 6 * sh); gr = .5 + .5 * np.sin(ringp * 6.28 + g1 * 1.1); tone = np.clip(gr * .35 + u01(g2) * .3 + k * .35, 0, 1)
    C = ramp(tone, [(0, '#7c5532'), (.4, '#a37649'), (.75, '#c39a68'), (1, '#dcbb8a')]) * (.82 + .3 * sh)[..., None]
    gap = np.minimum(np.minimum(fy, 1 - fy) / rows * T, np.minimum(fx, 1 - fx) / 2 * T); ed = ss(.001, .007, gap); H = ed * .012 + g2 * .0006 + gr * .0009 + (k - .5) * .004; C = mix(C * .16, C, ed)
    for nx in (.035, .965): # 못
        for ny in (.25, .75):
            d = np.hypot((fx - nx) / 2 * T, (fy - ny) / rows * T); m = ss(.0065, .005, d); C = mix(C, rgb('#3b3634'), m); H = H + m * .0015 - ss(.012, .007, d) * (1 - m) * .001
    reset(ao=.03); heightfield(T, H, C); return bake('planks', T)

# ================================================================= 건축 재질
def hewn():
    T = 2.; X, Y = grid(); wx, wy = .0025 * spec(1801, 2.2, 2, 60), .0025 * spec(1802, 2.2, 2, 60); X = (X + wx) % 1; Y = (Y + wy) % 1
    ys = np.array([0, .26, .5, .77, 1.]); row = np.clip(np.searchsorted(ys, Y, 'right') - 1, 0, 3); r = np.random.default_rng(18); D = np.zeros((N, N)); I = np.zeros((N, N), int); nid = 0
    for k in range(4):
        cuts = np.sort((np.array([0, .34, .62]) + r.uniform(-.05, .05, 3) + k * .19) % 1); m = row == k; x = X[m]; j = np.searchsorted(cuts, x, 'right') % 3
        a = cuts[(j - 1) % 3]; b = cuts[j]; dl = (x - a) % 1; dr = (b - x) % 1; y = Y[m]; D[m] = np.minimum(np.minimum(dl, dr), np.minimum(y - ys[k], ys[k + 1] - y)) * T; I[m] = nid + j; nid += 3
    f = spec(1803, 1.9, 4, 400); ch = spec(1804, 1.2, 40, 512, .5, 1.3); ed = ss(.008, .034, D + f * .002); r2 = r.random(12)[I]
    H = ed * .042 + f * .0036 * ed + ch * .0012 + (r2 - .5) * .010 + ss(.03, .15, D) * .008
    F1, _, Ig, *_ = voro(1805, 26000); kk = r.random(26000)[Ig]; C = ramp(np.clip(r2 * .4 + u01(f) * .4 + u01(ch) * .2, 0, 1), [(0, '#7b756d'), (.5, '#9c958b'), (1, '#bbb3a7')]) * (.86 + .28 * kk)[..., None]
    mo = (1 - ed); C = mix(C, ramp(u01(spec(1806, 1.3, 20, 512)), [(0, '#34321f'), (.6, '#59552f'), (1, '#6f7a37')]), mo * .9); reset(ao=.06); heightfield(T, H, C); return bake('hewn', T)

def brick():
    T = 1.; X, Y = grid(); rows = 8; row = np.floor(Y * rows).astype(int); fy = Y * rows - row; x2 = X * 4 + (row % 2) * .5; col = np.floor(x2).astype(int) % 4; fx = x2 % 1; I = row * 4 + col; r = np.random.default_rng(19)
    D = np.minimum(np.minimum(fx, 1 - fx) / 4, np.minimum(fy, 1 - fy) / rows) * T; f = spec(1901, 1.7, 5, 500); g = spec(1902, .9, 60, 512); ed = ss(.004, .011, D + f * .0009); k = r.random(32)[I]
    H = ed * .010 + f * .0010 + g * .0005 + (k - .5) * .003; C = ramp(np.clip(k * .55 + u01(f) * .3 + u01(g) * .15, 0, 1), [(0, '#3f4247'), (.5, '#5b5f64'), (1, '#7d8083')])
    C = mix(rgb('#a9a498') * (.75 + .3 * u01(g))[..., None], C, ed); reset(ao=.03); heightfield(T, H, C); return bake('brick', T)

def giwa(): # 기와
    T = 1.; X, Y = grid(); cx = (X * 3) % 1; fy = (Y * 4) % 1; r = np.random.default_rng(20); I = (np.floor(X * 3) + 3 * np.floor(Y * 4)).astype(int) % 12
    u = np.abs(cx - .5) * 2; conv = np.sqrt(np.clip(1 - (u / .46) ** 2, 0, 1)); conc = -np.sqrt(np.clip(1 - ((1 - u) / .62) ** 2, 0, 1)) * .55; m = u < .46
    step = (1 - fy); lip = ss(0, .03, fy); g = spec(2001, 1.1, 30, 512); f = spec(2002, 2.2, 2, 100); H = np.where(m, conv * .060 + .012, conc * .040) + (step * .024 + (1 - lip) * -.010) + f * .001 + g * .0005
    k = r.random(12)[I]; C = ramp(np.clip(k * .45 + u01(f) * .35 + u01(g) * .2, 0, 1), [(0, '#25282b'), (.5, '#3a3e42'), (1, '#5b6064')]); C = mix(C, rgb('#6c7355'), ss(.86, .97, u01(spec(2003, 1.9, 5, 200))) * .5)
    reset(ao=.08); heightfield(T, H, C); return bake('giwa', T)

def lantern(): # 한지 문살 등
    T = 1.; X, Y = grid(); fr = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); a = ss(.068, .062, fr)
    def bar(t, n, w): d = np.abs((t * n + .5) % 1 - .5) / n; return ss(w + .002, w - .002, d)
    U, V = (X - .06) / .88, (Y - .06) / .88; lat = np.maximum(bar(U, 6, .0085), bar(V, 6, .0085)); dg = np.maximum(bar((U + V), 6, .006), bar((U - V), 6, .006)); inner = ss(.32, .30, np.maximum(np.abs(X - .5), np.abs(Y - .5)))
    lat = np.maximum(lat, dg * inner); wood = np.maximum(a, lat); g = spec(2101, 1.2, 10, 512, .15, 1); fb = spec(2102, 1.0, 30, 512, .25, 1) + spec(2103, 1.0, 30, 512, 1, .25)
    H = a * .030 + lat * .016 + g * .0005 * wood + fb * .0003; W = ramp(u01(g), [(0, '#3a2115'), (.5, '#5a3520'), (1, '#7d5031')]); P = ramp(u01(fb), [(0, '#e8d7b0'), (.5, '#f5e8c8'), (1, '#fff8e2')])
    reset(ao=.03); heightfield(T, H, mix(P, W, wood)); return bake('lantern', T, ao_albedo=.35)

def leather():
    T = .25; F1, F2, I, *_ = voro(2201, 5200, .003 * spec(2202, 2, 6, 90), .003 * spec(2203, 2, 6, 90)); e = (F2 - F1) * math.sqrt(5200); f = spec(2204, 2.3, 2, 90); cr = np.abs(spec(2205, 2.2, 3, 60)); 
    H = ss(0, .5, e) * .0005 + f * .0004 - ss(.12, .0, cr) * .0006; C = ramp(np.clip(u01(f) * .5 + ss(0, .5, e) * .25 + np.random.default_rng(2).random(5200)[I] * .25, 0, 1), [(0, '#4a2c19'), (.5, '#7b4d2c'), (1, '#a8754a')]); reset(ao=.004); heightfield(T, H, C); return bake('leather', T)

def linen():
    T = .25; X, Y = grid(); n = 64; w1, w2 = .0016 * spec(2301, 2, 2, 60), .0016 * spec(2302, 2, 2, 60); a = (X + w1) * n; b = (Y + w2) * n; pa = np.sin(a * np.pi) ** 2; pb = np.sin(b * np.pi) ** 2; over = ((np.floor(a) + np.floor(b)) % 2)
    h = np.where(over > 0, pa * (.6 + .4 * np.sin((b % 1) * np.pi)), pb * (.6 + .4 * np.sin((a % 1) * np.pi))); g = spec(2303, .8, 60, 512); f = spec(2304, 2, 2, 60); H = h * .0012 + g * .0001; C = ramp(np.clip(h * .5 + u01(f) * .3 + u01(g) * .2, 0, 1), [(0, '#5e5a4c'), (.5, '#9b9581'), (1, '#c9c3ad')])
    reset(ao=.004); heightfield(T, H, C); return bake('linen', T)

def steel():
    T = .5; F1, F2, I, dx, dy = voro(2401, 420, .004 * spec(2404, 2, 4, 60), .004 * spec(2405, 2, 4, 60)); s = 1 / math.sqrt(420); f = spec(2402, 2, 2, 300); g = spec(2403, 1, 40, 512, 1, .15); H = (F1 / s) ** 2 * .0016 + f * .0002 + g * .00004
    C = ramp(np.clip(u01(f) * .5 + u01(g) * .3 + ss(0, .6, F1 / s) * .2, 0, 1), [(0, '#3f3c3a'), (.5, '#6b6866'), (1, '#a19d99')]); C = mix(C, rgb('#6a3a20'), ss(.86, .99, u01(spec(2406, 1.8, 4, 200))) * .6); reset(ao=.01); heightfield(T, H, C); return bake('steel', T)

ALL = [grass, soil, forest, granite, mossrock, basalt, sand, gravel, snow, clay, iron, crystal, bark_oak, bark_birch, bark_pine, rings, planks, hewn, brick, giwa, lantern, leather, linen, steel]
if __name__ == '__main__':
    want = sys.argv[1:]
    for f in ALL:
        if not want or f.__name__ in want:
            try: f()
            except Exception as e:
                import traceback; print('FAIL', f.__name__); traceback.print_exc()
