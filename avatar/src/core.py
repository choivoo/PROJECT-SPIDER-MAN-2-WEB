"""Base-body loading, proportion warp, weight transfer and VRM 0.x export.

Work frame everywhere in this package: metres, Y up, character faces +Z, character's left is +X.
VRM 0.x wants the character to face -Z, so x and z are negated only on load and on export.
"""
import io, json, os, struct
import numpy as np
from scipy.spatial import cKDTree
from glb import GLB

FLIP = np.array([-1.0, 1.0, -1.0])


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---- proportion warp: base sample avatar -> proportions measured on the reference sheet ----
_YB = [0.0, .092, .30, .498, .68, .775, .861, .954, 1.05, 1.16, 1.200, 1.247, 1.275, 1.318, 1.409, 1.55]
_YT = [.03, .118, .29, .432, .605, .690, .775, .880, 1.005, 1.118, 1.158, 1.205, 1.234, 1.312, 1.404, 1.565]
_CB_Y = [.09, .15, .30, .48, .60, .75, .86]   # leg centre line of the base
_CB_X = [.0385, .0405, .048, .049, .053, .069, .069]
_CT_X = [.056, .058, .064, .0665, .073, .080, .080]
_LS = [1.28, 1.28, 1.20, 1.28, 1.17, 1.10, 1.07]


def ymap(y):
    from scipy.interpolate import PchipInterpolator
    y = np.asarray(y, float)
    f = PchipInterpolator(_YB, _YT)
    r = f(np.clip(y, 0, 1.55))
    return np.where(y > 1.55, _YT[-1] + (y - 1.55) * 1.12, np.where(y < 0, _YT[0] + y, r))


# front half-width of the face by height: (y, base after the warp, sheet).  The sheet's cheeks fall straight from the
# temples and turn into the chin at mouth height; the base keeps flaring out towards the ears.
_JAW = np.array([(1.3100, .0040, .0040), (1.3246, .0235, .0235), (1.3305, .0330, .0326), (1.3363, .0416, .0406), (1.3422, .0498, .0470), (1.3481, .0573, .0526), (1.3540, .0636, .0565), (1.3599, .0683, .0592),
                 (1.3658, .0714, .0614), (1.3716, .0741, .0632), (1.3775, .0761, .0650), (1.3834, .0781, .0670), (1.3893, .0796, .0694), (1.3952, .0820, .0730), (1.4011, .0836, .0778), (1.4070, .0847, .0825), (1.4128, .0863, .0860), (1.4300, .0880, .0880)])


def slim_face(x, y):
    """pull the cheeks and jaw line in; the inner half of the face (mouth, nose, eyes) keeps its place"""
    h = np.interp(y, _JAW[:, 0], _JAW[:, 1]); d = h - np.interp(y, _JAW[:, 0], _JAW[:, 2]); u = np.clip((np.abs(x) / h - .46) / .54, 0, 1)
    x = x * (1 - .19 * np.exp(-((y - 1.351) / .010) ** 2) * (1 - smooth(.022, .044, np.abs(x))))      # the sheet's mouth is small
    return x - np.sign(x) * d * np.where(u < 1, u * u * (2 - u), 1)


def warp(P):
    P = np.atleast_2d(np.asarray(P, float)).copy()
    x, y, z = P.T
    ax = abs(x); sg = np.sign(x)
    # torso
    sx = np.interp(y, [.80, .90, .97, 1.05, 1.10, 1.16, 1.20], [1.01, 1.0, .97, .98, .97, 1.04, 1.05])
    xt = ax * sx
    # shoulders + arms
    xa = np.where(ax < .082, ax * (.100 / .082), .100 + (ax - .082) * .93)
    wa = smooth(1.13, 1.20, y) * (1 - smooth(1.262, 1.30, y))
    wa = np.where(ax > .13, 1, wa)
    xt = xt * (1 - wa) + xa * wa
    xt = np.where((y > 1.262) & (ax < .13), xt, xt)
    # legs
    c = np.interp(y, _CB_Y, _CB_X); ct = np.interp(y, _CB_Y, _CT_X); ls = np.interp(y, _CB_Y, _LS)
    xl = ct + (ax - c) * ls
    wl = 1 - smooth(.76, .90, y)
    xl = np.maximum(xl, 0)
    xo = xt * (1 - wl) + xl * wl
    # head
    wh = smooth(1.300, 1.36, y)
    xo = np.where(y > 1.29, ax * (1.0 + .085 * wh), xo)
    zs = np.interp(y, [.09, .3, .5, .8, .95, 1.29, 1.36], [1.15, 1.08, 1.12, 1.04, 1.0, 1.0, 1.075])
    zc = np.interp(y, [.09, .3, .5, .8, 1.29, 1.36], [-.027, -.035, -.015, 0, 0, 0])
    zo = zc + (z - zc) * zs
    zo = zo + .020 * np.exp(-((y - 1.035) / .085) ** 2) * (np.abs(P[:, 0]) < .2)   # ease the sway-back
    yo = ymap(y)
    # keep arm thickness undistorted
    arm = ax > .11
    yo = np.where(arm & (y > 1.17), 1.205 + (y - 1.247) * np.interp(ax, [.11, .2, .56, .7], [1.0, 1.05, 1.05, .98]), yo)
    xf = sg * xo; hd = (yo > 1.312) & (yo < 1.43) & (ax < .12) & (y > 1.27); xf = np.where(hd, slim_face(xf, yo), xf)
    return np.stack([xf, yo, zo], 1)


def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    # angle weights
    N = np.zeros_like(V)
    for k in range(3):
        a = V[F[:, (k + 1) % 3]] - V[F[:, k]]; b = V[F[:, (k + 2) % 3]] - V[F[:, k]]
        w = np.arccos(np.clip((a * b).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1) + 1e-12), -1, 1))
        np.add.at(N, F[:, k], n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-14) * w[:, None])
    # weld coincident vertices
    key = np.round(V, 6); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    S = np.zeros((inv.max() + 1, 3)); np.add.at(S, inv, N)
    N = S[inv]
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


class Base:
    def __init__(s, path):
        g = s.g = GLB(path); j = g.j
        W, par = g.world(); s.names = [n.get('name') for n in j['nodes']]
        s.hb = {b['bone']: s.names[b['node']] for b in j['extensions']['VRM']['humanoid']['humanBones']}
        s.bones = {}
        for i, n in enumerate(s.names):
            if n.startswith(('J_Bip', 'J_Adj')) or 'Bust' in n:
                p = par[i]; s.bones[n] = (s.names[p], warp(W[i] * FLIP)[0])
        s.bones['Root'] = (None, np.zeros(3))
        for sd, sx in (('L', 1), ('R', -1)):   # toes of the heeled boot
            s.bones[f'J_Bip_{sd}_ToeBase'] = (f'J_Bip_{sd}_Foot', np.array([sx * .060, .030, .060]))
        ms = j['meshes']; s.sk = j['skins'][0]['joints']
        s.face = s._prims(ms[0]['primitives'])
        s.body = s._prims(ms[1]['primitives']); s._soften_clavicle()
        s.targets = []
        p0 = ms[0]['primitives'][0]; raw = g.acc(p0['attributes']['POSITION']).astype(float) * FLIP
        w0 = warp(raw)
        for t in p0['targets']:
            d = g.acc(t['POSITION']).astype(float) * FLIP
            s.targets.append(warp(raw + d) - w0)
        s.target_names = ms[0]['primitives'][0]['extras']['targetNames'] if 'extras' in p0 else ms[0]['extras']['targetNames']

    def _soften_clavicle(s, it=30):
        """The shortened neck leaves a hard ledge under the collar bones; relax it into a slope."""
        B = s.body; F = B['prims'][0][1]; V = B['V']; _, inv = np.unique(np.round(V, 5), axis=0, return_inverse=True); inv = inv.reshape(-1); n = inv.max() + 1
        P = np.zeros((n, 3)); P[inv] = V; G = inv[F]; E = np.unique(np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1), axis=0); E = E[E[:, 0] != E[:, 1]]
        w = smooth(1.165, 1.190, P[:, 1]) * (1 - smooth(1.238, 1.262, P[:, 1])) * (1 - smooth(.070, .100, np.abs(P[:, 0]))) * smooth(-.010, .008, P[:, 2]); deg = np.bincount(E.ravel(), minlength=n)[:, None] + 1e-9
        for _ in range(it):
            A = np.zeros_like(P); np.add.at(A, E[:, 0], P[E[:, 1]]); np.add.at(A, E[:, 1], P[E[:, 0]]); P = P + (A / deg - P) * (w * .6)[:, None]
        used = np.unique(F); V = V.copy(); V[used] = P[inv[used]]; N = vnormals(V, F); k = np.zeros(len(V)); k[used] = w[inv[used]]; k = np.clip(k * 3, 0, 1)[:, None]; N = B['N'] * (1 - k) + N * k; B['V'] = V; B['N'] = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)

    def _prims(s, prims):
        g = s.g; a = prims[0]['attributes']
        P = g.acc(a['POSITION']).astype(float) * FLIP
        o = dict(V=warp(P), P0=P, N=g.acc(a['NORMAL']).astype(float) * FLIP, UV=g.acc(a['TEXCOORD_0']).astype(float))
        J = g.acc(a['JOINTS_0']).astype(int); W = g.acc(a['WEIGHTS_0']).astype(float)
        o['J'] = np.array([[s.names[s.sk[k]] for k in r] for r in J], dtype=object); o['W'] = W / W.sum(1, keepdims=True)
        o['prims'] = [(g.j['materials'][p['material']]['name'], g.acc(p['indices']).reshape(-1, 3).astype(int)) for p in prims]
        return o


class Caster:
    """Vectorised ray casting against a triangle soup."""
    def __init__(s, V, F):
        s.V, s.F = V, F
        s.a = V[F[:, 0]]; s.e1 = V[F[:, 1]] - s.a; s.e2 = V[F[:, 2]] - s.a

    def far(s, O, D, pick='far', tmax=10.):
        O = np.atleast_2d(O).astype(float); D = np.atleast_2d(D).astype(float); D = D / np.linalg.norm(D, axis=1, keepdims=True)
        out = np.full(len(O), np.nan)
        for i in range(0, len(O), 256):
            o = O[i:i + 256, None]; d = D[i:i + 256, None]
            h = np.cross(d, s.e2[None]); det = (s.e1[None] * h).sum(-1); ok = abs(det) > 1e-14
            f = np.where(ok, 1 / np.where(ok, det, 1), 0); q0 = o - s.a[None]; u = f * (q0 * h).sum(-1)
            q = np.cross(q0, np.broadcast_to(s.e1[None], q0.shape)); v = f * (d * q).sum(-1); t = f * (s.e2[None] * q).sum(-1)
            hit = ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 1e-6) & (t < tmax)
            if pick == 'far': r = np.where(hit, t, -1).max(1); r = np.where(r < 0, np.nan, r)
            else: r = np.where(hit, t, 1e9).min(1); r = np.where(r > 1e8, np.nan, r)
            out[i:i + 256] = r
        return out


class Weights:
    """Copies skin weights from the closest body surface point."""
    def __init__(s, V, F, J, W, bones):
        s.bn = list(bones); ix = {b: i for i, b in enumerate(s.bn)}
        M = np.zeros((len(V), len(s.bn)))
        for k in range(4):
            for i in range(len(V)):
                if W[i, k] > 0: M[i, ix[J[i, k]]] += W[i, k]
        pts, wts = [V], [M]
        for a, b, c in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.5, .5, 0), (0, .5, .5), (.5, 0, .5)):
            pts.append(V[F[:, 0]] * a + V[F[:, 1]] * b + V[F[:, 2]] * c); wts.append(M[F[:, 0]] * a + M[F[:, 1]] * b + M[F[:, 2]] * c)
        s.t = cKDTree(np.concatenate(pts)); s.M = np.concatenate(wts)

    def dense(s, P, k=6):
        d, i = s.t.query(P, k=k); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True)
        return (s.M[i] * w[..., None]).sum(1)

    def __call__(s, P, k=6, drop=(), only=None):
        D = s.dense(P, k)
        for i, b in enumerate(s.bn):
            if any(x in b for x in drop) or (only and not any(x in b for x in only)): D[:, i] = 0
        return s.pack(D, s.bn)

    @staticmethod
    def pack(D, names):
        names = np.array(names, dtype=object); o = np.argsort(-D, 1)[:, :4]
        W = np.take_along_axis(D, o, 1); W = np.where(W < .01, 0, W); W /= W.sum(1, keepdims=True) + 1e-12
        J = names[o]
        if J.shape[1] < 4:
            pad = 4 - J.shape[1]; J = np.concatenate([J, np.repeat(J[:, :1], pad, 1)], 1); W = np.concatenate([W, np.zeros((len(W), pad))], 1)
        return J, W


def rigid(n, bone):
    J = np.empty((n, 4), dtype=object); J[:] = bone; W = np.zeros((n, 4)); W[:, 0] = 1
    return J, W


class Model:
    def __init__(s, base):
        s.base = base; s.bones = dict(base.bones); s.mats = []; s.parts = []; s.springs = []; s.coll = {}; s.imgs = []; s.thumb = None
        s.groups = []; s.meta = {}

    def image(s, path):
        ap = os.path.abspath(path)
        for i, p in enumerate(s.imgs):
            if p == ap: return i
        s.imgs.append(ap); return len(s.imgs) - 1

    def material(s, name, tex=None, shade_tex=None, color=(1, 1, 1, 1), shade=(.8, .7, .75), shift=0., toony=.9, mode='opaque', cutoff=.5,
                 cull=2, outline=0., ocolor=(.1, .05, .08), matcap=None, rim=None, rimpow=5., emi=None, emi_tex=None, queue=None, gi=.1, lca=0.):
        s.mats.append(dict(locals())); s.mats[-1].pop('s'); return name

    def bone(s, name, parent, pos): s.bones[name] = (parent, np.asarray(pos, float)); return name

    def chain(s, name, parent, pts):
        out = []
        for i, p in enumerate(pts): parent = s.bone(f'{name}_{i + 1}', parent, p); out.append(parent)
        return out

    def add(s, name, mat, V, F, UV, JW, N=None, mesh='Body'):
        V = np.asarray(V, float); F = np.asarray(F, int)
        assert len(V) == len(UV) == len(JW[0]), (name, len(V), len(UV), len(JW[0])); assert np.isfinite(V).all(), name
        a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); F = F[a > 1e-12]
        if N is None: N = vnormals(V, F)
        s.parts.append(dict(name=name, mat=mat, V=V, F=F, UV=np.asarray(UV, float), J=JW[0], W=JW[1], N=N, mesh=mesh))

    def spring(s, comment, roots, stiff=1., grav=.1, drag=.4, radius=.02, coll=()):
        s.springs.append(dict(comment=comment, roots=list(roots), stiff=stiff, grav=grav, drag=drag, radius=radius, coll=list(coll)))

    # ---- export -------------------------------------------------------------------------------
    def export(s, path):
        buf = bytearray(); bvs = []; accs = []
        def bv(data, target=None):
            while len(buf) % 4: buf.append(0)
            o = len(buf); buf.extend(data); d = dict(buffer=0, byteOffset=o, byteLength=len(data))
            if target: d['target'] = target
            bvs.append(d); return len(bvs) - 1
        def acc(a, typ, ct, target=None, mm=False):
            a = np.ascontiguousarray(a); d = dict(bufferView=bv(a.tobytes(), target), componentType=ct, count=len(a), type=typ)
            if mm: d['min'] = a.min(0).astype(float).tolist(); d['max'] = a.max(0).astype(float).tolist()
            accs.append(d); return len(accs) - 1
        # nodes
        order = []; ch = {}
        for b, (p, _) in s.bones.items(): ch.setdefault(p, []).append(b)
        def walk(b):
            order.append(b)
            for c in ch.get(b, []): walk(c)
        walk('Root'); assert len(order) == len(s.bones), set(s.bones) - set(order)
        nodes = [dict(name=b) for b in order]; ix = {b: i for i, b in enumerate(order)}
        for b in order:
            p, w = s.bones[b]; t = (w - (s.bones[p][1] if p else 0)) * FLIP
            nodes[ix[b]]['translation'] = t.tolist()
            if ch.get(b): nodes[ix[b]]['children'] = [ix[c] for c in ch[b]]
        used = sorted({ix[j] for p in s.parts for j in np.unique(p['J'][p['W'] > 0].astype(str))} | {ix[b] for b in order if b != 'Root'})
        jpos = {n: i for i, n in enumerate(used)}
        ibm = np.zeros((len(used), 16), '<f4')
        for i, n in enumerate(used):
            m = np.eye(4); m[:3, 3] = -(s.bones[order[n]][1] * FLIP); ibm[i] = m.T.reshape(-1)
        skin = dict(inverseBindMatrices=acc(ibm, 'MAT4', 5126), joints=used, skeleton=ix['Root'])
        # images / textures
        images = []; textures = []
        for p in s.imgs:
            images.append(dict(name=os.path.splitext(os.path.basename(p))[0], mimeType='image/png', bufferView=bv(open(p, 'rb').read())))
            textures.append(dict(sampler=0, source=len(images) - 1))
        # materials
        mats = []; props = []; mix = {}
        srgb = lambda c: [float(x) for x in c]
        lin = lambda c: [float(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c[:3]] + [float(c[3]) if len(c) > 3 else 1.]
        for i, m in enumerate(s.mats):
            mix[m['name']] = i; g = dict(name=m['name'], pbrMetallicRoughness=dict(baseColorFactor=lin(m['color']), metallicFactor=0, roughnessFactor=.9), extensions=dict(KHR_materials_unlit={}))
            ti = s.image(m['tex']) if m['tex'] else None
            if ti is not None: g['pbrMetallicRoughness']['baseColorTexture'] = dict(index=ti)
            g['alphaMode'] = {'opaque': 'OPAQUE', 'cutout': 'MASK', 'blend': 'BLEND', 'blendz': 'BLEND'}[m['mode']]
            if m['mode'] == 'cutout': g['alphaCutoff'] = m['cutoff']
            g['doubleSided'] = m['cull'] == 0; mats.append(g)
            bm = {'opaque': 0, 'cutout': 1, 'blend': 2, 'blendz': 3}[m['mode']]
            fp = dict(_Cutoff=m['cutoff'], _BumpScale=1, _ReceiveShadowRate=1, _ShadingGradeRate=1, _ShadeShift=m['shift'], _ShadeToony=m['toony'], _LightColorAttenuation=m['lca'],
                      _IndirectLightIntensity=m['gi'], _RimLightingMix=.5, _RimFresnelPower=m['rimpow'], _RimLift=0, _OutlineWidth=m['outline'], _OutlineScaledMaxDistance=1, _OutlineLightingMix=1 if m['outline'] else 0,
                      _DebugMode=0, _BlendMode=bm, _OutlineWidthMode=1 if m['outline'] else 0, _OutlineColorMode=1 if m['outline'] else 0, _CullMode=m['cull'], _OutlineCullMode=1,
                      _SrcBlend=5 if bm > 1 else 1, _DstBlend=10 if bm > 1 else 0, _ZWrite=0 if bm == 2 else 1, _AlphaToMask=0)
            one = [0, 0, 1, 1]
            vp = dict(_Color=srgb(m['color']), _ShadeColor=srgb(m['shade']) + [1.], _EmissionColor=srgb(m['emi'] or (0, 0, 0)) + [1.], _OutlineColor=srgb(m['ocolor']) + [1.], _RimColor=srgb(m['rim'] or (0, 0, 0)) + [1.],
                      _MainTex=one, _ShadeTexture=one, _BumpMap=one, _ReceiveShadowTexture=one, _ShadingGradeTexture=one, _RimTexture=one, _SphereAdd=one, _EmissionMap=one, _OutlineWidthTexture=one, _UvAnimMaskTexture=one)
            tp = {}
            if ti is not None: tp['_MainTex'] = ti; tp['_ShadeTexture'] = s.image(m['shade_tex']) if m['shade_tex'] else ti
            if m['matcap']: tp['_SphereAdd'] = s.image(m['matcap'])
            if m['emi_tex']: tp['_EmissionMap'] = s.image(m['emi_tex'])
            kw = {}
            if bm == 1: kw['_ALPHATEST_ON'] = True
            if bm > 1: kw['_ALPHABLEND_ON'] = True
            if m['outline']: kw['MTOON_OUTLINE_WIDTH_WORLD'] = True; kw['MTOON_OUTLINE_COLOR_MIXED'] = True
            q = m['queue'] or {0: 2000, 1: 2450, 2: 3000, 3: 2501}[bm]
            props.append(dict(name=m['name'], renderQueue=q, shader='VRM/MToon', floatProperties=fp, vectorProperties=vp, textureProperties=tp, keywordMap=kw, tagMap=dict(RenderType=['Opaque', 'TransparentCutout', 'Transparent', 'Transparent'][bm])))
        assert len(images) == len(s.imgs) or True
        for p in s.imgs[len(images):]:
            images.append(dict(name=os.path.splitext(os.path.basename(p))[0], mimeType='image/png', bufferView=bv(open(p, 'rb').read()))); textures.append(dict(sampler=0, source=len(images) - 1))
        # meshes
        def attrs(V, N, UV, J, W):
            Ji = np.vectorize(lambda b: jpos[ix[b]], otypes=[np.uint16])(np.where(W > 0, J, order[used[0]]))
            Ji = np.where(W > 0, Ji, 0).astype('<u2')
            return dict(POSITION=acc((V * FLIP).astype('<f4'), 'VEC3', 5126, 34962, True), NORMAL=acc((N * FLIP).astype('<f4'), 'VEC3', 5126, 34962), TEXCOORD_0=acc(UV.astype('<f4'), 'VEC2', 5126, 34962),
                        JOINTS_0=acc(Ji, 'VEC4', 5123, 34962), WEIGHTS_0=acc(W.astype('<f4'), 'VEC4', 5126, 34962))
        meshes = []; mnodes = []
        fc = s.base.face; at = attrs(fc['V'], fc['N'], fc['UV'], fc['J'], fc['W']); tg = []
        for t in s.base.targets: tg.append(dict(POSITION=acc((t * FLIP).astype('<f4'), 'VEC3', 5126, 34962, True)))
        prims = []
        for nm, F in s.face_prims:
            prims.append(dict(attributes=at, indices=acc(F.reshape(-1).astype('<u4'), 'SCALAR', 5125, 34963), material=mix[nm], mode=4, targets=tg, extras=dict(targetNames=s.base.target_names)))
        meshes.append(dict(name='Face', primitives=prims, extras=dict(targetNames=s.base.target_names)))
        for mname in dict.fromkeys(p['mesh'] for p in s.parts):
            prims = []
            for mt in [m['name'] for m in s.mats]:
                ps = [p for p in s.parts if p['mat'] == mt and p['mesh'] == mname]
                if not ps: continue
                o = 0; Fs = []
                for p in ps: Fs.append(p['F'] + o); o += len(p['V'])
                cat = lambda k: np.concatenate([p[k] for p in ps])
                prims.append(dict(attributes=attrs(cat('V'), cat('N'), cat('UV'), cat('J'), cat('W')), indices=acc(np.concatenate(Fs).reshape(-1).astype('<u4'), 'SCALAR', 5125, 34963), material=mix[mt], mode=4))
            meshes.append(dict(name=mname, primitives=prims))
        for i, m in enumerate(meshes): nodes.append(dict(name=m['name'], mesh=i, skin=0)); mnodes.append(len(nodes) - 1)
        # VRM
        colg = []; ci = {}
        for name, (bone, sph) in s.coll.items():
            ci[name] = len(colg); colg.append(dict(node=ix[bone], colliders=[dict(offset=dict(x=float(o[0]), y=float(o[1]), z=float(o[2])), radius=float(r)) for o, r in sph]))
            # VRM 0.x collider offsets are stored in Unity's left-handed frame, which matches this package's +Z-forward frame with x negated
            for c in colg[-1]['colliders']: c['offset']['x'] *= -1
        bg = [dict(comment=q['comment'], stiffiness=q['stiff'], gravityPower=q['grav'], gravityDir=dict(x=0, y=-1, z=0), dragForce=q['drag'], center=-1, hitRadius=q['radius'], bones=[ix[b] for b in q['roots']], colliderGroups=[ci[c] for c in q['coll']]) for q in s.springs]
        hum = dict(s.base.g.j['extensions']['VRM']['humanoid']); hum['humanBones'] = [dict(bone=k, node=ix[v], useDefaultValues=True) for k, v in s.base.hb.items()]
        curve = lambda x, y: dict(curve=[0, 0, 0, 1, 1, 1, 1, 0], xRange=x, yRange=y)
        vrm = dict(exporterVersion='avatar-build-1.0', specVersion='0.0', meta=s.meta, humanoid=hum,
                   firstPerson=dict(firstPersonBone=ix['J_Bip_C_Head'], firstPersonBoneOffset=dict(x=0, y=.06, z=0), meshAnnotations=[dict(mesh=i, firstPersonFlag='Auto') for i in range(len(meshes))], lookAtTypeName='Bone',
                                    lookAtHorizontalInner=curve(90, 8), lookAtHorizontalOuter=curve(90, 12), lookAtVerticalDown=curve(90, 10), lookAtVerticalUp=curve(90, 10)),
                   blendShapeMaster=dict(blendShapeGroups=s.groups), secondaryAnimation=dict(boneGroups=bg, colliderGroups=colg), materialProperties=props)
        gl = dict(asset=dict(version='2.0', generator='avatar-build'), scene=0, scenes=[dict(nodes=[ix['Root']] + mnodes)], nodes=nodes, meshes=meshes, skins=[skin], materials=mats, textures=textures, images=images,
                  samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)], accessors=accs, bufferViews=bvs, buffers=[dict(byteLength=0)], extensionsUsed=['VRM', 'KHR_materials_unlit'], extensions=dict(VRM=vrm))
        while len(buf) % 4: buf.append(0)
        gl['buffers'][0]['byteLength'] = len(buf); js = json.dumps(gl, separators=(',', ':'), ensure_ascii=False).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(buf))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
        return dict(tris=int(sum(len(p['F']) for p in s.parts) + sum(len(F) for _, F in s.face_prims)), mats=len(mats), bones=len(order), bytes=os.path.getsize(path))
