"""World props: hull-roofed houses, lantern willows, reeds, bells, listening stones."""
import numpy as np
from PIL import Image, ImageDraw
from forge import Group, mesh_group, write_glb, hexc, rotm
BI = {'root': 0}
class Hard:
    """flat-shaded polygon builder for architecture"""
    def __init__(s, name, color, mat='toon', color2=None): s.name, s.mat, s.c, s.c2, s.T = name, mat, hexc(color), hexc(color2 or color), []
    def quad(s, a, b, c, d): s.T += [(a, b, c), (a, c, d)]; return s
    def box(s, c, sz, rot=(0, 0, 0), top=1.0):
        c = np.array(c, float); h = np.array(sz, float)/2; R = rotm(*rot); P = []
        for y in (-1, 1):
            for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)): k = top if y > 0 else 1; P.append(c+R@np.array([x*h[0]*k, y*h[1], z*h[2]*k]))
        for i in range(4): j = (i+1) % 4; s.quad(P[j], P[i], P[i+4], P[j+4])
        return s.quad(P[0], P[1], P[2], P[3]).quad(P[7], P[6], P[5], P[4])
    def cyl(s, c, r, h, n=16, r2=None):
        r2 = r if r2 is None else r2; c = np.array(c, float); A = np.linspace(0, 2*np.pi, n+1)
        lo = [c+[r*np.sin(a), 0, r*np.cos(a)] for a in A]; hi = [c+[r2*np.sin(a), h, r2*np.cos(a)] for a in A]
        for i in range(n): s.quad(lo[i], lo[i+1], hi[i+1], hi[i]); s.T.append((c+[0, h, 0], hi[i], hi[i+1]))
        return s
    def mesh(s):
        T = np.array(s.T, float); n = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        v = T.reshape(-1, 3); y = v[:, 1]; t = ((y-y.min())/max(np.ptp(y), 1e-6))[:, None]
        return dict(v=v, n=np.repeat(n, 3, 0), f=np.arange(len(v)).reshape(-1, 3), c=s.c2*(1-t)+s.c*t, mat=s.mat, name=s.name)
def soft(*G): return [mesh_group(g, BI) for g in G]

def hull(cx, y0, L, W, H, color, color2, seg=30, ring=18):
    """an upturned boat used as a roof - the signature of the archipelago"""
    v, f, uv = [], [], []
    for i in range(seg+1):
        u = -1+2*i/seg; w = W*(.42+.58*(1-abs(u)**3.4)**.7); rise = .34*H*abs(u)**2.4; h = H*(1-.22*abs(u)**4)
        for j in range(ring+1):
            a = np.pi*j/ring; v.append((cx+w*np.cos(a)*(1.06 if j in (0, ring) else 1), y0+rise*np.sin(a)+h*(np.sin(a)**.75)*(1-.5*max(0,abs(u)-.9)/.1)+(.16 if j == ring//2 else 0), u*L))
    v = np.array(v); r = ring+1
    for i in range(seg):
        for j in range(ring): a = i*r+j; f += [(a, a+1, a+r), (a+1, a+r+1, a+r)]
    f = np.array(f); n = np.zeros_like(v); fn = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if n[len(n)//2, 1] < 0: n, f = -n, f[:, ::-1]
    for e in (0, seg):
        q = v[e*r:e*r+r]; m = len(v); v = np.r_[v, q, [q[[0, -1]].mean(0)]]; n = np.r_[n, np.tile([0, .15, 1. if e else -1.], (r+1, 1))]
        f = np.r_[f, [(m+j, m+j+1, m+r) if e else (m+j+1, m+j, m+r) for j in range(ring)]]
    band = (np.arange(len(v)) % r) % 3 == 0; c = np.where(band[:, None], hexc(color2), hexc(color))
    return dict(v=v, n=n, f=f, c=c, mat='hull2', name='roof')

def house(roof='#2f6f7a', roof2='#1f4b5a', wall='#f4ead8', big=0):
    W, D, H = 2.5+.7*big, 3.0+1.0*big, 2.7+.9*big; M = []
    w = Hard('wall', wall, 'plaster', '#d8c7ab').box((0, H/2, 0), (W*2, H, D*2), top=.965); base = Hard('stone', '#9a948c', 'rock', '#6f6a68').box((0, .14, 0), (W*2+.3, .5, D*2+.3), top=.98)
    t = Hard('timber', '#7a5138', 'wood', '#5a3a2b')
    for x in (-1, 1):
        for z in (-1, 1): t.box((x*W*.975, H/2, z*D*.975), (.24, H, .24))
        t.box((x*W*.97, H-.1, 0), (.22, .22, D*2+.9))
    for z in (-1, 1): t.box((0, H-.1, z*D*.97), (W*2+.5, .22, .22))
    t.box((0, H+1.0+.2*big, 0), (.16, .16, D*2+1.6))
    dr = Hard('door', '#b5562f', 'wood', '#843a24').box((0, 1.08, D+.01), (1.12, 1.95, .12)); t.box((0, 2.12, D+.06), (1.5, .18, .28)).box((-.66, 1.1, D+.04), (.16, 2.1, .2)).box((.66, 1.1, D+.04), (.16, 2.1, .2))
    g = Hard('window', '#ffdf9c', 'window')
    for x in (-1, 1): 
        for y in ([1.55, 3.0] if big else [1.55]):
            g.box((x*W*.6, y, D*.985), (.72, .8, .1)); t.box((x*W*.6, y, D*.985+.05), (.07, .84, .07)).box((x*W*.6, y, D*.985+.05), (.76, .07, .07)).box((x*W*.6, y-.46, D+.06), (.95, .1, .26))
            for z in (-.45, .45): g.box((x*W*.985, y, z*D), (.1, .8, .74)); t.box((x*W*.985+x*.05, y, z*D), (.07, .84, .07)).box((x*W*.985+x*.05, y-.46, z*D), (.26, .1, .95))
    st = Hard('step', '#b7aea1', 'rock', '#8a827a').box((0, .16, D+.55), (1.7, .32, .7)).box((0, .07, D+.95), (2.1, .16, .8))
    M += [m.mesh() for m in (w, base, t, dr, g, st)]; M.append(hull(0, H-.12, D+1.05, W+.62, 1.75+.35*big, roof, roof2))
    k = Group('ball', '#ffe2a1', k=0, res=.03, mat='glow'); k.ell((.95, 2.05, D+.32), (.13, .17, .13)); M += soft(k); return M

def leaf_cloud(blobs, n, size, c1, c2, seed, droop=0):
    r = np.random.default_rng(seed); V, N, F, C, U = [], [], [], [], []
    for (c, R) in blobs:
        c = np.array(c, float); R = np.array(R, float)
        for _ in range(int(n*R.mean())):
            d = r.normal(size=3); d /= np.linalg.norm(d); d[1] = d[1]*.9+.1; p = c+d*R*r.uniform(.72, 1.0); a = r.normal(size=3); x = np.cross(d, a); x /= np.linalg.norm(x); y = np.cross(d, x)
            tilt = r.uniform(-.7, .7); y = y*np.cos(tilt)+d*np.sin(tilt); s = size*r.uniform(.7, 1.25); i = len(V)
            for q, w, uv in ((-1, -1, (0, 1)), (1, -1, (1, 1)), (1, 1, (1, 0)), (-1, 1, (0, 0))): V.append(p+x*q*s+y*w*s); N.append(d*.85+np.array([0, .35, 0])); U.append(uv)
            t = np.clip(.5+.5*d[1]+r.uniform(-.2, .2), 0, 1); C += [hexc(c2)*(1-t)+hexc(c1)*t]*4; F += [(i, i+1, i+2), (i, i+2, i+3)]
    N = np.array(N); N /= np.linalg.norm(N, axis=1, keepdims=True); return dict(v=np.array(V), n=N, f=np.array(F), c=np.array(C), uv=np.array(U), mat='leaf', name='leaf')
def tree(seed, c1, c2, h=4.6, spread=1.7, blobs=6):
    r = np.random.default_rng(seed); g = Group('bark', '#8a6650', '#5a4038', k=.16, res=.06, mat='bark'); top = np.array([r.uniform(-.3, .3), h*.62, r.uniform(-.3, .3)])
    g.chain([(0, -.3, 0), (top[0]*.3, h*.3, -top[2]*.3), top], [.34, .22, .15]); B = [((top[0], h*.88, top[2]), (spread*.85, spread*.66, spread*.85))]
    for i in range(4): a = i*np.pi/2+.4; g.cap((0, .05, 0), (np.cos(a)*.55, -.25, np.sin(a)*.55), .16, .06)
    for i in range(blobs-1): a = 2*np.pi*i/(blobs-1)+r.uniform(-.3, .3); q = top+np.array([np.cos(a)*spread*.75, r.uniform(-.1, .75), np.sin(a)*spread*.75]); g.cap(top*np.array([1, .85, 1]), q, .1, .05); B.append((q, np.array([.95, .72, .95])*spread*r.uniform(.5, .66)))
    return soft(g)+[leaf_cloud(B, 78, .40, c1, c2, seed)]
def willow():      # lantern willow: hanging lights like slow rain
    g = Group('bark', '#7d6a78', '#4d3f52', k=.2, res=.06, mat='bark'); g.chain([(0, -.3, 0), (.25, 1.6, .1), (-.1, 3.2, 0), (.1, 4.3, 0)], [.46, .3, .24, .14]); L = Group('fruit', '#fff0b0', '#ffb45e', k=0, res=.035, mat='glow'); c = Group('vine', '#9fbf86', '#6f9a7c', k=0, res=.03); B = []
    r = np.random.default_rng(4)
    for i in range(9):
        a = 2*np.pi*i/9; R = 1.7+.35*(i % 2); p = np.array([np.cos(a)*R, 4.3+.3*(i % 3), np.sin(a)*R]); g.chain([(0, 3.3, 0), (p[0]*.5, 4.35, p[2]*.5), p], [.13, .09, .04]); B.append((p, (.85, .5, .85)))
        for k in range(2): q = p+[r.uniform(-.5, .5), 0, r.uniform(-.5, .5)]; l = r.uniform(1.0, 2.1); c.cap(q, q-[0, l, 0], .014); L.ell(q-[0, l+.08, 0], (.075, .10, .075))
    B.append(((0, 4.8, 0), (1.5, .7, 1.5))); return soft(g, c, L)+[leaf_cloud(B, 90, .36, '#c9e39a', '#5f9a86', 9)]
def rock(seed, moss=True):
    r = np.random.default_rng(seed); g = Group('rock', '#a39e9c', '#6b6672', k=.12, res=.07, mat='rock')
    for i in range(5): g.ell(r.uniform([-.5, 0, -.5], [.5, .45, .5]), r.uniform(.35, .7, 3), rot=r.uniform(-40, 40, 3))
    M = soft(g); n = M[0]['n'][:, 1:2]; t = np.clip((n-.55)*4, 0, 1) if moss else 0; M[0]['c'] = M[0]['c']*(1-t)+hexc('#87a65e')*t; return M
def crystal():
    g = Hard('gem', '#d3fbff', 'glow', '#5f7fe0'); r = np.random.default_rng(3)
    for i in range(6):
        h = r.uniform(.5, 1.5) if i else 1.9; R = rotm(*([0, 0, 0] if not i else [r.uniform(-32, 32), 0, r.uniform(-32, 32)])); w = .13+.06*h; A = np.linspace(0, 2*np.pi, 7); o = np.array([r.uniform(-.35, .35), -.1, r.uniform(-.35, .35)])*(i > 0)
        p = lambda a, k, y: o+R@np.array([np.sin(a)*w*k, y, np.cos(a)*w*k])
        for a, b in zip(A, A[1:]): g.quad(p(a, .8, 0), p(b, .8, 0), p(b, 1, h*.75), p(a, 1, h*.75)); g.T.append((p(a, 1, h*.75), p(b, 1, h*.75), p(0, 0, h)))
    return [g.mesh()]
def stone_ring():  # listening stone: hollow standing stone holding a chime
    g = Group('rock', '#b9b3ab', '#77717c', k=.12, res=.035, mat='rock'); g.tor((0, 1.45, 0), .72, .23, rot=(90, 0, 0)).ell((0, .25, 0), (.75, .45, .5)).cap((-.4, .4, 0), (-.62, 1.1, 0), .26, .22).cap((.4, .4, 0), (.62, 1.1, 0), .26, .22)
    m = Group('chime', '#e2bb62', '#8f6a35', k=.01, res=.018, mat='metal'); m.cap((0, 2.0, 0), (0, 1.7, 0), .014).chain([(0, 1.66, 0), (0, 1.5, 0), (0, 1.36, 0)], [.05, .12, .17]).tor((0, 1.33, 0), .175, .024).ell((0, 1.27, 0), .045)
    r = Group('rune', '#8ff3e2', k=0, res=.02, mat='rune')
    for i in range(7): a = np.radians(200+23*i); r.ell((.74*np.cos(a), 1.45+.74*np.sin(a), .225), (.045, .045, .03))
    return soft(g, m, r)
def lantern():
    t = Hard('post', '#6d4a36', 'wood', '#4a3226').box((0, 1.2, 0), (.13, 2.5, .13), top=.8).box((.26, 2.35, 0), (.66, .09, .09)).box((0, .1, 0), (.34, .3, .34), top=.8); g = Group('light', '#ffe9b8', '#ffb75e', k=0, res=.02, mat='glow'); g.ell((.48, 2.0, 0), (.14, .18, .14)); c = Hard('cap', '#2f6f7a', 'metal').cyl((.48, 2.14, 0), .19, .12, 10, .04).cyl((.48, 1.79, 0), .08, .05, 10)
    return [t.mesh(), c.mesh()]+soft(g)
def bell_tower():
    s = Hard('stone', '#c9bfae', 'rock', '#8c8478').box((0, .5, 0), (4.2, 1.2, 4.2), top=.9); t = Hard('timber', '#8a4a34', 'wood', '#5f3228')
    for x in (-1, 1):
        for z in (-1, 1): t.box((x*1.25, 3.3, z*1.25), (.3, 4.8, .3), rot=(z*3, 0, -x*3))
    for y in (2.4, 5.3):
        for q in (-1, 1): t.box((0, y, q*1.2), (2.9, .2, .2)).box((q*1.2, y, 0), (.2, .2, 2.9))
    b = Group('bell', '#d2a650', '#7d6a3c', k=.05, res=.05, mat='metal'); b.chain([(0, 4.7, 0), (0, 4.2, 0), (0, 3.6, 0)], [.32, .58, .72]).tor((0, 3.42, 0), .76, .09).tor((0, 4.98, 0), .16, .05, rot=(90, 0, 0)); return [s.mesh(), t.mesh()]+soft(b)+[hull(0, 5.4, 2.7, 2.15, 1.5, '#2f6f7a', '#1f4b5a')]
def boat():
    M = [hull(0, 0, 2.4, .85, .8, '#c9683f', '#f2e3c4')]; v = M[0]['v']; v[:, 1] = .75-v[:, 1]; M[0]['n'][:, 1] *= -1; M[0]['f'] = M[0]['f'][:, ::-1]; w = Hard('seat', '#8d6545', 'wood').box((0, .5, .7), (1.4, .07, .35)).box((0, .5, -.7), (1.4, .07, .35)).box((0, 1.6, .1), (.1, 2.6, .1)); return M+[w.mesh()]
def fence(): 
    t = Hard('timber', '#a57f5d', 'wood', '#75553f')
    for x in (-1, 0, 1): t.box((x, .45, 0), (.13, 1.1, .13), top=.8)
    return [t.box((0, .75, 0), (2.1, .1, .07)).box((0, .4, 0), (2.1, .1, .07)).mesh()]
def pier(): 
    t = Hard('plank', '#b08a63', 'wood', '#7d5d45')
    for i in range(10): t.box((0, 0, -1.8+.4*i), (2.4, .1, .36))
    for x in (-1, 1):
        for z in (-1.6, 1.6): t.box((x*1.1, -1.0, z), (.2, 2.6, .2))
    return [t.mesh()]
def sign(): return [Hard('sign', '#a57f5d', 'wood', '#6b4d38').box((0, .6, 0), (.12, 1.3, .12)).box((.05, 1.12, .06), (1.0, .46, .08), rot=(0, 0, 3)).mesh(), Hard('ink', '#f4e6c2', 'toon').box((.05, 1.18, .11), (.7, .05, .02), rot=(0, 0, 3)).box((.0, 1.05, .11), (.55, .05, .02), rot=(0, 0, 3)).mesh()]
def chest(): 
    b = Hard('box', '#a0623c', 'wood', '#6d3f2b').box((0, .24, 0), (.8, .48, .52), top=1.04); m = Hard('band', '#e2bb62', 'metal').box((-.27, .3, 0), (.09, .63, .57)).box((.27, .3, 0), (.09, .63, .57)).box((0, .46, .28), (.16, .18, .06)); g = Hard('lid', '#b87348', 'wood', '#8a5133').box((0, .56, 0), (.84, .18, .56), top=.8); return [b.mesh(), m.mesh(), g.mesh()]
def stal():
    g = Group('rock', '#7f7c96', '#4a4763', k=.14, res=.07, mat='rock'); r = np.random.default_rng(6)
    for i in range(5): a = 2*np.pi*i/5; h = 3.6 if i == 0 else r.uniform(1.0, 2.4); x, z = (0, 0) if i == 0 else (np.cos(a)*.6, np.sin(a)*.6); g.cap((x, -.3, z), (x*1.1, h, z*1.1), .42 if i == 0 else .3, .05)
    return soft(g)
def reeds():
    r = np.random.default_rng(1); V, F, C, N = [], [], [], []
    for i in range(16):
        x, z = r.uniform(-.55, .55, 2); h = r.uniform(1.1, 1.9); a = r.uniform(0, 6.28); lx, lz = np.cos(a), np.sin(a); b = r.uniform(.1, .35)
        for k in range(4):
            for q in (-1, 1): t = k/3; w = .028*(1-t*.75); V.append((x+lx*b*t*t+q*w*-lz, h*t, z+lz*b*t*t+q*w*lx)); N.append((0, 1, 0)); C.append(hexc('#7e8f4c')*(1-t)+hexc('#dcc67e')*t)
        o = len(V)-8; F += [(o+2*k+p, o+2*k+q, o+2*k+s) for k in range(3) for p, q, s in ((0, 1, 2), (1, 3, 2))]
        tip = np.array(V[-1]); m = len(V)
        for q in ((-.05, 0, 0), (.05, 0, 0), (0, .36, 0), (0, 0, -.05), (0, 0, .05)): V.append(tip+np.array(q)); N.append((0, 1, 0)); C.append(hexc('#f3dfb0'))
        F += [(m, m+1, m+2), (m+3, m+4, m+2)]
    F = np.array(F); return [dict(v=np.array(V), n=np.array(N, float), f=F, c=np.array(C), mat='sway', name='reed')]
def gate():        # bell cavern mouth
    g = Group('rock', '#8f8a94', '#57525f', k=.6, res=.14, mat='rock'); r = np.random.default_rng(2)
    for i in range(13): a = np.pi*i/12; g.ell((np.cos(a)*3.5, np.sin(a)*4.3-.2, r.uniform(-.3, .3)), r.uniform(1.1, 1.7, 3), rot=r.uniform(-30, 30, 3))
    d = Hard('void', '#0b0c16', 'void').box((0, 2, -.6), (6, 5, .2)); m = Group('bell', '#d2a650', '#7d6a3c', k=.03, res=.04, mat='metal'); m.chain([(0, 3.3, 1.1), (0, 3.0, 1.1), (0, 2.7, 1.1)], [.12, .24, .32]).cap((0, 4.2, 1.1), (0, 3.4, 1.1), .025); return soft(g, m)+[d.mesh()]
SPEC = {'house_teal': house, 'house_rust': lambda: house('#b4563a', '#7f3829'), 'house_plum': lambda: house('#6a5580', '#473a5e', '#efe6dd'), 'hall': lambda: house('#c08a3a', '#8a5c28', '#f7efdf', 1),
        'tree_a': lambda: tree(1, '#a9cf6a', '#4c8558'), 'tree_b': lambda: tree(5, '#8cc27a', '#3a7565', 5.6, 1.9, 7), 'tree_c': lambda: tree(8, '#f3b26a', '#b9583f', 4.2, 1.6), 'willow': willow, 'rock_a': lambda: rock(1), 'rock_b': lambda: rock(7), 'rock_c': lambda: rock(3, False), 'crystal': crystal, 'stalagmite': stal,
        'listening_stone': stone_ring, 'lantern': lantern, 'bell_tower': bell_tower, 'boat': boat, 'fence': fence, 'pier': pier, 'sign': sign, 'chest': chest, 'reeds': reeds, 'cave_gate': gate}
def leaf_texture(p):
    im = Image.new('RGBA', (256, 256), (255, 255, 255, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(2)
    for i in range(46):
        a = r.uniform(0, 6.28); q = 88*np.sqrt(r.uniform(0, 1)); x, y = 128+q*np.cos(a), 128+q*np.sin(a); t = a+r.uniform(-.7, .7); L, w = r.uniform(26, 38), r.uniform(9, 13); u = np.array([np.cos(t), np.sin(t)]); n = np.array([-u[1], u[0]]); c = np.array([x, y]); g = int(r.uniform(205, 255))
        d.polygon([tuple(c-u*L*.6), tuple(c+n*w), tuple(c+u*L*.6), tuple(c-n*w)], fill=(g, g, g, 255))
    im.save(p)
def make(name, out):
    if name == 'tree_a': leaf_texture(f'{out}/../textures/leaf.png')
    return write_glb(f'{out}/props/{name}.glb', SPEC[name]())
