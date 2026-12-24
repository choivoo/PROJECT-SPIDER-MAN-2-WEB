"""누리결 에셋 파이프라인 공용 모듈 — Blender(bpy) + numpy.
모든 텍스처는 사진이 아니라 여기서 만든 3D 지오메트리를 Cycles 로 구운 결과물이다."""
import bpy, numpy as np, os, math, OpenEXR
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'tex')
TMP = os.environ.get('NURI_TMP', '/tmp')
N = 1024

# ---------------------------------------------------------------- 주기 노이즈
def spec(seed, beta=2.0, lo=1, hi=512, ax=1.0, ay=1.0, n=N):
    """스펙트럼 합성 fBm. 완전 주기(이음새 없음). ax/ay 로 이방성(늘어짐) 조절."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    ky = np.fft.fftfreq(n) * n; kx = np.fft.fftfreq(n) * n
    k = np.sqrt((kx[None, :] * ax) ** 2 + (ky[:, None] * ay) ** 2)
    a = np.zeros_like(k); m = (k >= lo) & (k <= hi); a[m] = k[m] ** (-beta / 2)
    h = np.real(np.fft.ifft2(f * a)); h -= h.mean()
    return h / (h.std() + 1e-9)

def u01(h): # 순위 정규화 → 균등 0..1
    o = np.argsort(np.argsort(h.ravel(), kind='stable'), kind='stable')
    return (o / (h.size - 1)).reshape(h.shape)

def grid(n=N):
    c = (np.arange(n) + .5) / n
    return np.meshgrid(c, c)  # X, Y in 0..1

def voro(seed, cells, wx=None, wy=None, sx=1, sy=1, n=N, jitter=None):
    """주기 보로노이. sx, sy 정수배로 세포를 늘린다. 반환 F1, F2, id, dx, dy(중심까지 벡터)."""
    r = np.random.default_rng(seed)
    X, Y = grid(n)
    if wx is not None: X = X + wx; Y = Y + wy
    P = r.random((cells, 2)) * [sx, sy]
    t = cKDTree(P, boxsize=[sx, sy])
    q = np.stack([(X * sx) % sx, (Y * sy) % sy], -1).reshape(-1, 2)
    q = np.minimum(q, np.array([sx, sy]) - 1e-9)
    d, i = t.query(q, k=2, workers=-1)
    dv = q - P[i[:, 0]]
    dv = (dv + np.array([sx, sy]) / 2) % np.array([sx, sy]) - np.array([sx, sy]) / 2
    f = lambda a: a.reshape(n, n)
    return f(d[:, 0]), f(d[:, 1]), f(i[:, 0]), f(dv[:, 0]), f(dv[:, 1])

def warp(h, dx, dy):
    n = h.shape[0]; y, x = np.mgrid[0:n, 0:n]
    return map_coordinates(h, [(y + dy * n), (x + dx * n)], order=1, mode='grid-wrap')

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t); 
    if np.ndim(a) and np.shape(a)[-1] == 3 or np.ndim(b) and np.shape(b)[-1] == 3:
        if t.ndim and t.shape[-1] not in (1, 3): t = t[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t
def rgb(h): # #hex(sRGB) → linear
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([rgb(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1)
def srgb(l):
    l = np.clip(l, 0, 1); return np.where(l <= .0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - .055)

# ---------------------------------------------------------------- Blender 장면
def reset(res=N, samples=int(os.environ.get('NURI_SPP', 24)), ao=.12):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples
    s.cycles.use_denoising = False; s.cycles.max_bounces = 0
    s.cycles.use_adaptive_sampling = False
    s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('NURI_THREADS', os.cpu_count()))
    s.render.resolution_x = s.render.resolution_y = res; s.render.film_transparent = True
    s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; s.cycles.filter_width = 1.3
    w = bpy.data.worlds.new('w'); s.world = w
    try: w.light_settings.distance = ao
    except Exception: pass
    vl = s.view_layers[0]
    vl.use_pass_z = True; vl.use_pass_normal = True; vl.use_pass_diffuse_color = True
    vl.use_pass_ambient_occlusion = True
    return s

def ortho_cam(T):
    s = bpy.context.scene
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = T; c.clip_end = 100
    o = bpy.data.objects.new('c', c); o.location = (T / 2, T / 2, 10); s.collection.objects.link(o); s.camera = o

def mesh(name, V, F, col=None, rest=None, mat=None, smooth=True, uv=None):
    """numpy 배열 → Blender 메시. F: (m,3) 또는 (m,4)."""
    V = np.asarray(V, np.float32); F = np.asarray(F, np.int32); k = F.shape[1]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * k)
    me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if col is not None:
        a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT')
        c = np.ones((len(V), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel())
    if rest is not None:
        a = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.asarray(rest, np.float32).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def mat_attr(name='m', speck=0, scale=40, bump=0, two=None):
    """정점색 + 오브젝트 공간 프로시저럴 반점/범프 재질"""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); L = nt.links
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfDiffuse')
    L.new(b.outputs[0], out.inputs[0])
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'
    c = a.outputs['Color']
    if speck or bump:
        r = nt.nodes.new('ShaderNodeAttribute'); r.attribute_name = 'rest'
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 8
        n.inputs['Roughness'].default_value = .7
        L.new(r.outputs['Vector'], n.inputs['Vector'])
        if speck:
            mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .7
            mr.inputs[3].default_value = 1 - speck; mr.inputs[4].default_value = 1 + speck
            L.new(n.outputs[0], mr.inputs[0])
            v = nt.nodes.new('ShaderNodeVectorMath'); v.operation = 'SCALE'
            L.new(c, v.inputs[0]); L.new(mr.outputs[0], v.inputs['Scale']); c = v.outputs[0]
        if bump:
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = bump
            L.new(n.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    L.new(c, b.inputs[0])
    return m

def render_passes(tag='r'):
    s = bpy.context.scene; p = os.path.join(TMP, f'nuri_{tag}.exr')
    s.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; s.render.image_settings.color_depth = '32'
    s.render.filepath = p
    bpy.ops.render.render(write_still=True)
    ch = {}
    with OpenEXR.File(p, separate_channels=True) as f:
        for part in f.parts:
            for k, v in part.channels.items(): ch[k.split('.', 1)[1]] = np.array(v.pixels, np.float32)
    os.remove(p)
    g = lambda part, cs: np.stack([ch[f'{part}.{c}'] for c in cs], -1)
    ao = g('Ambient Occlusion', 'RGB')[..., 0]
    return dict(col=g('Diffuse Color', 'RGB'), nor=g('Normal', 'XYZ'), ao=gaussian_filter(ao, .8, mode='wrap'),
                a=ch['Combined.A'], z=ch['Depth.Z'])

def heightfield(T, H, C, pad=.12):
    """주기 높이맵(미터)을 실제 디스플레이스 메시로. 가장자리는 감싸서 AO 이음새 제거."""
    n = H.shape[0]; p = int(n * pad); idx = np.arange(-p, n + p + 1); m = len(idx)
    I = idx % n; x = (idx + .5) / n * T
    XX, YY = np.meshgrid(x, x)
    V = np.stack([XX, YY, H[np.ix_(I, I)]], -1).reshape(-1, 3)
    col = C[np.ix_(I, I)].reshape(-1, 3)
    a = np.arange((m - 1) * m).reshape(m - 1, m)[:, :-1].ravel()
    F = np.stack([a, a + 1, a + m + 1, a + m], -1)
    return mesh('hf', V, F, col=col, mat=mat_attr('hf'))

def bake(name, T, zlo=None, zhi=None, ao_albedo=.55, sharpen=0, post=None, sat=1.0):
    """렌더 → name_a(albedo) , name_n(nx, ny, height)"""
    ortho_cam(T); R = render_passes(name)
    z = 10 - R['z']
    if zlo is None: zlo, zhi = np.percentile(z, [.2, 99.8])
    h = np.clip((z - zlo) / (zhi - zlo), 0, 1)
    ao = np.clip(R['ao'], 0, 1)
    col = R['col'] * (1 - ao_albedo + ao_albedo * ao[..., None])
    if post: col = post(col, h, ao, R['nor'])
    l = col @ np.array([.2126, .7152, .0722]); col = l[..., None] + (col - l[..., None]) * sat
    nor = R['nor']; nor = nor / (np.linalg.norm(nor, axis=-1, keepdims=True) + 1e-6)
    save(name, col, nor, h)
    print(f'[bake] {name}: z {zlo:.3f}..{zhi:.3f} mean {srgb(col.mean((0,1)))}', flush=True)
    return zhi - zlo

def save(name, col, nor, h):
    # EXR 는 위→아래, 텍스처 v 는 위쪽이 +. 노멀 y 는 그대로 위(+v) 기준.
    A = (srgb(col) * 255 + .5).astype(np.uint8)
    B = (np.clip(np.stack([nor[..., 0] * .5 + .5, nor[..., 1] * .5 + .5, h], -1), 0, 1) * 255 + .5).astype(np.uint8)
    for sz, d in ((1024, '1k'), (512, '512')):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
        a = Image.fromarray(A).resize((sz, sz), Image.LANCZOS) if sz != A.shape[0] else Image.fromarray(A)
        b = Image.fromarray(B).resize((sz, sz), Image.BOX) if sz != B.shape[0] else Image.fromarray(B)
        a.save(os.path.join(OUT, d, name + '_a.webp'), quality=84 if sz == 1024 else 88, method=6)
        b.save(os.path.join(OUT, d, name + '_n.jpg'), quality=84 if sz == 1024 else 88, subsampling=0)
