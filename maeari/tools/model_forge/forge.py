"""Model forge: shapes described as signed-distance parts -> meshed, skinned, animated GLB.
All geometry in this project is authored here; nothing is imported from another game."""
import json, struct
import numpy as np
from skimage.measure import marching_cubes

def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) / 255 for i in (0, 2, 4)])

def quat(rx, ry, rz):
    rx, ry, rz = np.radians([rx, ry, rz]) / 2
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    return [sx*cy*cz-cx*sy*sz, cx*sy*cz+sx*cy*sz, cx*cy*sz-sx*sy*cz, cx*cy*cz+sx*sy*sz]

def rotm(rx, ry, rz):
    x, y, z, w = quat(rx, ry, rz)
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                     [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

class Group:
    """One material. Parts inside melt together; separate groups meet in a crisp line."""
    def __init__(s, name, color, color2=None, k=0.03, res=0.015, mat='toon', grad=None):
        s.name, s.k, s.res, s.mat = name, k, res, mat
        s.color = hexc(color); s.color2 = hexc(color2) if color2 else s.color
        s.grad = grad; s.parts = []
    def cap(s, a, b, ra, rb=None, bone='root'):
        s.parts.append(('cap', np.array(a, float), np.array(b, float), ra, ra if rb is None else rb, bone)); return s
    def ell(s, c, r, bone='root', rot=(0, 0, 0)):
        r = np.array([r]*3 if np.isscalar(r) else r, float)
        s.parts.append(('ell', np.array(c, float), r, rotm(*rot), None, bone)); return s
    def tor(s, c, R, r, bone='root', rot=(0, 0, 0)):
        s.parts.append(('tor', np.array(c, float), (R, r), rotm(*rot), None, bone)); return s
    def chain(s, pts, radii, bone='root'):
        for i in range(len(pts)-1):
            s.cap(pts[i], pts[i+1], radii[i], radii[i+1], bone if isinstance(bone, str) else bone[i])
        return s
    def mirror(s, fn):
        for sx, tag in ((1, 'L'), (-1, 'R')): fn(s, sx, tag)
        return s

def part_sdf(p, P):
    t = p[0]
    if t == 'cap':
        a, b, ra, rb = p[1:5]; ab = b-a
        h = np.clip(((P-a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
        return np.linalg.norm(P-a-h[..., None]*ab, axis=-1) - (ra+(rb-ra)*h)
    if t == 'ell':
        q = (P-p[1]) @ p[3]; r = p[2]
        k0 = np.linalg.norm(q/r, axis=-1); k1 = np.linalg.norm(q/(r*r), axis=-1)
        return np.where(k1 > 1e-6, k0*(k0-1)/np.maximum(k1, 1e-6), -r.min())
    q = (P-p[1]) @ p[3]; R, r = p[2]
    return np.hypot(np.hypot(q[..., 0], q[..., 2])-R, q[..., 1]) - r

def part_box(p):
    if p[0] == 'cap':
        r = max(p[3], p[4]); return np.minimum(p[1], p[2])-r, np.maximum(p[1], p[2])+r
    e = p[2].max() if p[0] == 'ell' else sum(p[2])
    return p[1]-e, p[1]+e

def group_sdf(g, P):
    d = None
    for p in g.parts:
        e = part_sdf(p, P)
        if d is None: d = e; continue
        h = np.maximum(g.k-np.abs(d-e), 0)/g.k if g.k > 0 else 0
        d = np.minimum(d, e) - h*h*g.k*0.25
    return d

def mesh_group(g, bone_idx):
    lo = np.min([part_box(p)[0] for p in g.parts], 0) - g.res*3
    hi = np.max([part_box(p)[1] for p in g.parts], 0) + g.res*3
    ax = [np.arange(lo[i], hi[i]+g.res, g.res) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32)
    v, f, _, _ = marching_cubes(group_sdf(g, P), 0.0, spacing=(g.res,)*3)
    v = v + lo; e = g.res*0.5; n = np.zeros_like(v)
    for i in range(3):
        o = np.zeros(3); o[i] = e; n[:, i] = group_sdf(g, v+o) - group_sdf(g, v-o)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    tri = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]])
    if np.mean(np.sum(tri*n[f[:, 0]], 1)) < 0: f = f[:, ::-1]
    D = np.stack([part_sdf(p, v) for p in g.parts], 1); D -= D.min(1, keepdims=True)
    W = np.exp(-D/max(g.k*0.6, 0.008)); B = np.zeros((len(v), len(bone_idx)))
    for i, p in enumerate(g.parts): B[:, bone_idx[p[5]]] += W[:, i]
    top = np.argsort(-B, 1)[:, :4]; w = np.take_along_axis(B, top, 1); w /= w.sum(1, keepdims=True)
    y = v[:, 1]; a, b = g.grad or (y.min(), y.max())
    t = np.clip((y-a)/max(b-a, 1e-6), 0, 1)[:, None]; t = t*t*(3-2*t)
    return dict(v=v, n=n, f=f, c=g.color2*(1-t)+g.color*t, j=top, w=w, mat=g.mat, name=g.name)

def face_patch(skin, bone, size, z0, bone_idx, name, n=26):
    """Curved sheet laid over the head so that drawn eyes sit on the surface."""
    (x0, x1, y0, y1) = size
    U, V = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
    P = np.stack([x0+(x1-x0)*U, y1-(y1-y0)*V, np.full_like(U, z0)], -1).reshape(-1, 3)
    for _ in range(70): P[:, 2] -= np.clip(group_sdf(skin, P), -0.02, 0.02)*0.8
    P[:, 2] = np.maximum(P[:, 2], z0-0.16); N = np.zeros_like(P)
    for i in range(3):
        o = np.zeros(3); o[i] = .004; N[:, i] = group_sdf(skin, P+o)-group_sdf(skin, P-o)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); P = P + N*0.0022
    q = np.arange((n-1)*n).reshape(n-1, n)[:, :-1].ravel()
    f = np.concatenate([np.stack([q, q+n, q+1], 1), np.stack([q+1, q+n, q+n+1], 1)])
    j = np.zeros((len(P), 4), int); j[:, 0] = bone_idx[bone]; w = np.zeros((len(P), 4)); w[:, 0] = 1
    return dict(v=P, n=N, f=f, c=np.ones((len(P), 3)), uv=np.stack([U.ravel(), V.ravel()], 1), j=j, w=w, mat='face', name=name)

def write_glb(path, meshes, bones=None, clips=None):
    """bones: {name: (parent, world_pos)}; clips: {name: (seconds, fn(t01)->({bone: euler}, {bone: offset}))}"""
    buf = bytearray(); views, acc = [], []
    def add(arr, ctype, typ, target=None, norm=False, mm=False):
        while len(buf) % 4: buf.append(0)
        raw = arr.tobytes(); v = dict(buffer=0, byteOffset=len(buf), byteLength=len(raw))
        if target: v['target'] = target
        buf.extend(raw); views.append(v)
        a = dict(bufferView=len(views)-1, componentType=ctype, count=len(arr), type=typ)
        if norm: a['normalized'] = True
        if mm:
            m = arr.reshape(len(arr), -1); a['min'] = m.min(0).tolist(); a['max'] = m.max(0).tolist()
        acc.append(a); return len(acc)-1
    prims, mats = [], []
    for m in meshes:
        V = m['v'].astype('<f4'); col = np.c_[np.clip(m['c'], 0, 1), np.ones(len(V))]
        at = dict(POSITION=add(V, 5126, 'VEC3', 34962, mm=True), NORMAL=add(m['n'].astype('<f4'), 5126, 'VEC3', 34962),
                  COLOR_0=add((col*255).round().astype('u1'), 5121, 'VEC4', 34962, True))
        if 'uv' in m: at['TEXCOORD_0'] = add(m['uv'].astype('<f4'), 5126, 'VEC2', 34962)
        if bones:
            at['JOINTS_0'] = add(m['j'].astype('u1'), 5121, 'VEC4', 34962)
            w = (m['w']*255).round().astype(int); w[:, 0] += 255-w.sum(1)
            at['WEIGHTS_0'] = add(w.astype('u1'), 5121, 'VEC4', 34962, True)
        mats.append(dict(name=f"{m['mat']}__{m['name']}", doubleSided=m['mat'] in ('leaf', 'face'),
                         pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.8)))
        prims.append(dict(attributes=at, indices=add(m['f'].astype('<u4').ravel(), 5125, 'SCALAR', 34963), material=len(mats)-1))
    g = dict(asset=dict(version='2.0', generator='maeari model forge'), scene=0, scenes=[dict(nodes=[0])],
             meshes=[dict(name='mesh', primitives=prims)], materials=mats)
    if not bones: g['nodes'] = [dict(name='Model', mesh=0)]
    else:
        names = list(bones); off = 2
        nodes = [dict(name='Model', children=[1, off]), dict(name='Body', mesh=0, skin=0)]
        for b in names:
            par, pos = bones[b]; pp = np.array(bones[par][1]) if par else np.zeros(3)
            nd = dict(name=b, translation=(np.array(pos)-pp).astype(float).tolist())
            ch = [off+i for i, c in enumerate(names) if bones[c][0] == b]
            if ch: nd['children'] = ch
            nodes.append(nd)
        ibm = np.array([np.eye(4) for _ in names]); ibm[:, 3, :3] = [-np.array(bones[b][1]) for b in names]
        g['nodes'] = nodes
        g['skins'] = [dict(joints=[off+i for i in range(len(names))], skeleton=off, inverseBindMatrices=add(ibm.astype('<f4').reshape(-1, 16), 5126, 'MAT4'))]
        g['animations'] = []
        for cn, (dur, fn) in (clips or {}).items():
            N = max(int(dur*24), 4); T = np.linspace(0, 1, N+1); fr = [fn(t) for t in T]
            ti = add((T*dur).astype('<f4'), 5126, 'SCALAR', mm=True); ch, sm = [], []
            for b in names:   # every clip keys every bone, so blending never leaves a stale pose
                R = np.array([quat(*f[0].get(b, (0, 0, 0))) for f in fr])
                sm.append(dict(input=ti, output=add(R.astype('<f4'), 5126, 'VEC4'), interpolation='LINEAR'))
                ch.append(dict(sampler=len(sm)-1, target=dict(node=off+names.index(b), path='rotation')))
                if any(b in f[1] for f in [x for k, (d, q) in clips.items() for x in (q(0), q(.5), q(.25))]):
                    base = np.array(nodes[off+names.index(b)]['translation'])
                    O = np.array([base+np.array(f[1].get(b, (0, 0, 0))) for f in fr])
                    sm.append(dict(input=ti, output=add(O.astype('<f4'), 5126, 'VEC3'), interpolation='LINEAR'))
                    ch.append(dict(sampler=len(sm)-1, target=dict(node=off+names.index(b), path='translation')))
            g['animations'].append(dict(name=cn, channels=ch, samplers=sm))
    while len(buf) % 4: buf.append(0)
    g.update(buffers=[dict(byteLength=len(buf))], bufferViews=views, accessors=acc)
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, 28+len(js)+len(buf))+struct.pack('<II', len(js), 0x4E4F534A)+js+struct.pack('<II', len(buf), 0x004E4942)+bytes(buf))
    return sum(len(m['f']) for m in meshes)
