"""The Ullimi: original creatures built from instruments, weather and stone."""
import numpy as np
from forge import Group, mesh_group, write_glb
from people import S, keys

def eyes(G, pts, r, bone='head', iris='#2b2230', look=(0, 0, 1)):
    e = Group('eye', iris, k=0, res=max(r/6, .0035), mat='eye'); h = Group('glint', '#ffffff', k=0, res=max(r/9, .003), mat='glint')
    for x, y, z in pts:
        e.ell((x, y, z), (r*.86, r*1.12, r*.8), bone); s = np.sign(x) or 1
        h.ell((x+s*r*.12-r*.22, y+r*.42, z+r*.62), r*.30, bone).ell((x+r*.26+s*r*.1, y-r*.38, z+r*.62), r*.15, bone)
    G += [e, h]

# ---------- rigs ----------
def quad_rig(H, L, W, hx, neck, head, tail):
    """H hip height, L half length, W half width"""
    b = {'root': (None, (0, 0, 0)), 'hips': ('root', (0, H, -L)), 'chest': ('hips', (0, H, L*.6)), 'neck': ('chest', neck), 'head': ('neck', head)}
    p = 'hips'
    for i, t in enumerate(tail): b[f'tail{i}'] = (p, t); p = f'tail{i}'
    for s, t in ((1, 'L'), (-1, 'R')):
        for z, n, par in ((L*.7, 'F', 'chest'), (-L, 'B', 'hips')):
            b[f'up{n}{t}'] = (par, (W*s, H*.92, z)); b[f'lo{n}{t}'] = (f'up{n}{t}', (W*s*1.05, H*.45, z))
        b[f'ear{t}'] = ('head', (hx*s, head[1]+.1, head[2]))
    return b
def quad_clips(b, sp=1.0, amp=30, tail_up=0):
    T = [n for n in b if n.startswith('tail')]; hl = b['hips'][1][1]
    def tl(p, t, a, f=1): 
        for i, n in enumerate(T): p[n] = (tail_up+2*S(t*f, i*.12), a*S(t*f, -i*.14), 0)
        return p
    def idle(t): return tl({'chest': (1.2*S(t), 0, 0), 'neck': (-2*S(t), 0, 0), 'head': (2*S(t, .1), 5*S(t, .3), 3*S(t, .2)), 'earL': (0, 0, 5*S(t*2)), 'earR': (0, 0, -5*S(t*2, .1))}, t, 10), {'hips': (0, hl*.012*S(t), 0)}
    def walk(k):
        def f(t):
            p = tl({'chest': (2*S(2*t), 3*S(t)*k, 0), 'neck': (3*S(2*t, .2), 0, 0), 'head': (-3*S(2*t, .2), 0, 0)}, t, 12)
            for n, ph in (('FL', 0), ('BR', .04), ('FR', .5), ('BL', .54)):
                p['up'+n] = (-amp*k*S(t, ph), 0, 0); p['lo'+n] = (amp*k*1.1*max(0, S(t, ph+.25))*(1 if n[0] == 'B' else 1), 0, 0)
            return p, {'hips': (0, hl*.05*k*abs(S(t)), 0)}
        return f
    def attack(t):
        a, z = keys(t, [(0, (0, 0)), (.28, (-1, -.14)), (.45, (1, .5)), (.62, (.6, .42)), (1, (0, 0))])
        p = tl({'hips': (10*a, 0, 0), 'neck': (-12*a, 0, 0), 'head': (18*a, 0, 0)}, t, 18, 2)
        for n in ('FL', 'FR'): p['up'+n] = (-34*max(a, 0)+16*min(a, 0), 0, 0)
        for n in ('BL', 'BR'): p['up'+n] = (24*a, 0, 0)
        return p, {'hips': (0, hl*.18*max(0, a)-hl*.1*max(0, -a), z*1.2)}
    def cast(t):
        u = keys(t, [(0, 0), (.3, 1), (.7, 1), (1, 0)]); return tl({'chest': (-14*u, 0, 0), 'neck': (-20*u, 0, 0), 'head': (-12*u, 0, 6*S(t*3)*u), 'upFL': (14*u, 0, 0), 'upFR': (14*u, 0, 0), 'earL': (0, 0, -18*u), 'earR': (0, 0, 18*u)}, t, 20, 2), {}
    def hit(t):
        u = keys(t, [(0, 0), (.2, 1), (1, 0)]); return {'hips': (-9*u, 7*u, 6*u), 'head': (16*u, -14*u, 0), 'neck': (8*u, 0, 0)}, {'hips': (0, -hl*.08*u, -.16*u)}
    def faint(t):
        u = keys(t, [(0, 0), (.7, 1), (1, 1)]); p = {'hips': (0, 0, 74*u), 'head': (10*u, 0, 14*u), 'neck': (14*u, 0, 0)}
        for n in ('FL', 'FR', 'BL', 'BR'): p['up'+n] = (-14*u, 0, 0)
        return p, {'hips': (0, -hl*.62*u, 0)}
    def joy(t):
        h = abs(S(t)); return tl({'head': (-10*h, 0, 9*S(t)), 'upFL': (-30*h, 0, 0), 'upFR': (-30*h, 0, 0), 'hips': (-8*h, 0, 0)}, t, 26, 2), {'hips': (0, hl*.35*h, 0)}
    return {'idle-loop': (2.8/sp, idle), 'walk-loop': (.9/sp, walk(1)), 'run-loop': (.5/sp, walk(1.5)), 'attack': (.8, attack), 'cast': (1.1, cast), 'hit': (.5, hit), 'faint': (1.1, faint), 'joy': (1.2, joy)}
def soft_clips(b, core='body', limbs=(), hover=.0, wing=(), size=1.0, flap=30, fspeed=1):
    """floaters, birds, shells: one core with secondary limbs"""
    heads = 'head' if 'head' in b else core
    def lim(p, t, a, f=1):
        for i, n in enumerate(limbs): p[n] = (a*S(t*f, i*.17), 0, a*.7*S(t*f, i*.23+.2))
        return p
    def wg(p, t, a, up=0):
        for n in wing: s = 1 if n.endswith('L') else -1; p[n] = (0, 0, s*(up+a*S(t)))
        return p
    def idle(t): return wg(lim({heads: (3*S(t, .2), 5*S(t), 2*S(t, .4))}, t, 7), t*fspeed, flap if hover else 3), {core: (0, size*(.05 if hover else .012)*S(t), 0)}
    def walk(t): return wg(lim({core: (6, 3*S(t), 4*S(t)), heads: (-3, 0, 0)}, t, 15, 2), t*max(fspeed, 2), flap*1.1 if hover else 8), {core: (0, size*.06*abs(S(t)), 0)}
    def attack(t):
        a, z = keys(t, [(0, (0, 0)), (.3, (-1, -.2)), (.46, (1, .7)), (.6, (.7, .6)), (1, (0, 0))])
        return wg(lim({core: (20*a, 0, 0), heads: (8*a, 0, 0)}, t, 20, 2), t*3, flap*.8), {core: (0, size*.12*max(a, 0), z*size)}
    def cast(t):
        u = keys(t, [(0, 0), (.3, 1), (.7, 1), (1, 0)]); return wg(lim({core: (-12*u, 0, 4*S(4*t)*u), heads: (-10*u, 0, 0)}, t, 7+18*u, 2), t*3, flap*.5, 35*u), {core: (0, size*.14*u, 0)}
    def hit(t):
        u = keys(t, [(0, 0), (.2, 1), (1, 0)]); return lim({core: (-16*u, 9*u, 9*u)}, t, 20*u), {core: (0, 0, -.2*size*u)}
    def faint(t):
        u = keys(t, [(0, 0), (.7, 1), (1, 1)]); return lim({core: (10*u, 0, 62*u), heads: (14*u, 0, 0)}, 0, 0), {core: (0, -u*max(b[core][1][1]-.24*size, 0), 0)}
    def joy(t): h = abs(S(t)); return wg(lim({core: (0, 14*S(t), 10*S(t))}, t, 22, 2), t*3, flap), {core: (0, size*.24*h, 0)}
    return {'idle-loop': (2.6, idle), 'walk-loop': (1.0, walk), 'run-loop': (.6, walk), 'attack': (.8, attack), 'cast': (1.1, cast), 'hit': (.5, hit), 'faint': (1.1, faint), 'joy': (1.2, joy)}

# ---------- species ----------
def daerong(bl):   # reed-pipe marten; bloom: wind-organ mane
    b = quad_rig(.27, .2, .075, .06, (0, .33, .2), (0, .47, .27), [(0, .3, -.24), (0, .36, -.38), (0, .47, -.5), (0, .60, -.56)]); G = []
    f = Group('fur', '#8fd0c4', '#4f9d9c', k=.05, res=.011); f.chain([(0, .29, -.2), (0, .285, 0), (0, .31, .14)], [.095, .088, .10], ['hips', 'chest']).cap((0, .33, .17), (0, .44, .24), .075, .07, 'neck')
    f.ell((0, .50, .285), (.092, .083, .088), 'head').ell((0, .475, .36), (.044, .037, .05), 'head')
    f.chain([(0, .30, -.24), (0, .34, -.36), (0, .46, -.48), (0, .60, -.54), (0, .72, -.52)], [.05, .062, .08, .085, .02], ['tail0', 'tail1', 'tail2', 'tail3'])
    for s, t in ((1, 'L'), (-1, 'R')):
        for z, n in ((.14, 'F'), (-.2, 'B')): f.cap((.075*s, .25, z), (.08*s, .13, z+(-.02 if n == 'B' else 0)), .045, .03, f'up{n}{t}').cap((.08*s, .13, z), (.08*s, .035, z+.01), .03, .028, f'lo{n}{t}')
    G.append(f); c = Group('cream', '#fff4dc', k=.03, res=.009)
    c.ell((0, .462, .365), (.04, .03, .046), 'head').ell((0, .33, .225), (.06, .085, .05), 'neck').ell((0, .73, -.52), (.03, .05, .03), 'tail3')
    for s, t in ((1, 'L'), (-1, 'R')):
        for z, n in ((.155, 'F'), (-.195, 'B')): c.ell((.08*s, .027, z+.012), (.034, .028, .043), f'lo{n}{t}')
    G.append(c); r = Group('reed', '#e4b866', '#a8743a', k=.004, res=.006, mat='wood')
    for s, t in ((1, 'L'), (-1, 'R')): r.cap((.055*s, .56, .27), (.10*s, .73+.05*bl, .22), .026, .034, f'ear{t}')   # hollow pipe ears
    for i, (y, z) in enumerate([(.36, -.36), (.47, -.47), (.60, -.54)]): r.tor((0, y, z), .073+.008*i, .012, f'tail{i+1}', (50-25*i, 0, 0))
    if bl:
        for i in range(7): a = np.radians(-72+24*i); r.cap((np.sin(a)*.09, .37+np.cos(a)*.08, .13), (np.sin(a)*(.2+.02*(i % 2)), .39+np.cos(a)*(.25+.04*(i % 2)), .02), .018, .024, 'neck')
    G.append(r); d = Group('dark', '#2d3b45', k=0, res=.005); d.ell((0, .487, .408), (.013, .010, .010), 'head')
    for s, t in ((1, 'L'), (-1, 'R')): d.ell((.101*s, .737+.05*bl, .218), (.024, .010, .024), f'ear{t}', (18, 0, -14*s))
    G.append(d); eyes(G, [(.05, .515, .35), (-.05, .515, .35)], .022, iris='#1f3f4c'); return b, G, quad_clips(b, 1.2, 34, 4)

def geumjuri(bl):  # harp-antlered fawn, strings of light between the horns
    b = quad_rig(.5, .2, .075, .07, (0, .62, .2), (0, .86, .30), [(0, .60, -.27)]); G = []
    f = Group('fur', '#e9c27a', '#b57f45', k=.05, res=.012); f.ell((0, .56, -.16), (.115, .125, .15), 'hips').ell((0, .57, .1), (.108, .13, .14), 'chest').chain([(0, .62, .17), (0, .78, .25), (0, .88, .29)], [.085, .056, .055], 'neck')
    f.ell((0, .91, .31), (.075, .072, .085), 'head').cap((0, .90, .35), (0, .87, .42), .046, .032, 'head').cap((0, .62, -.28), (0, .60, -.36), .04, .018, 'tail0')
    for s, t in ((1, 'L'), (-1, 'R')):
        f.cap((.07*s, .95, .28), (.17*s, .98, .25), .024, .008, f'ear{t}')
        for z, n in ((.14, 'F'), (-.2, 'B')): f.cap((.072*s, .48, z), (.076*s, .27, z-(.03 if n == 'B' else -.01)), .058 if n == 'B' else .042, .023, f'up{n}{t}').cap((.076*s, .27, z-(.03 if n == 'B' else -.01)), (.078*s, .07, z), .022, .018, f'lo{n}{t}')
    G.append(f); c = Group('cream', '#fff1d2', k=.03, res=.01); c.ell((0, .53, .185), (.06, .09, .05), 'chest').ell((0, .60, -.345), (.026, .03, .03), 'tail0')
    for x, y, z in [(.105, .62, -.12), (.108, .57, -.2), (.10, .65, -.2), (.105, .60, -.03)]:
        for s in (1, -1): c.ell((x*s, y, z), (.012, .017, .017), 'hips')
    G.append(c); h = Group('horn', '#8c4a3c', '#5d2c2c', k=.012, res=.008, mat='wood'); W = .20+.07*bl; T = 1.36+.14*bl
    for s in (1, -1):
        h.chain([(.03*s, .965, .29), (.10*s, 1.04, .24), (W*s, 1.18, .22), (W*.95*s, T, .25), (W*.62*s, T+.05, .29)], [.022, .021, .018, .013, .005], 'head')
        for z in (.14, -.2): h.cap((.078*s, .06, z), (.078*s, .02, z+.012), .022, .028, f"lo{'F' if z > 0 else 'B'}{'L' if s > 0 else 'R'}")
    G.append(h); g = Group('string', '#fff3a8', k=0, res=.0045, mat='glow')
    for i in range(5+2*bl):
        y = 1.09+i*.046; x = np.interp(y, [1.04, 1.18, T], [.10, W, W*.95]); g.cap((-x, y, .23), (x, y, .23), .0042, bone='head')
    G.append(g); d = Group('dark', '#3a2622', k=0, res=.005); d.ell((0, .876, .447), (.016, .012, .012), 'head'); G.append(d)
    eyes(G, [(.056, .925, .365), (-.056, .925, .365)], .022, iris='#4a2a3a'); return b, G, quad_clips(b, 1, 24)

def dungduri(bl):  # round drum-bellied armoured fellow, upright
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .16, 0)), 'head': ('body', (0, .52, .02)), 'armL': ('body', (.2, .42, .04)), 'armR': ('body', (-.2, .42, .04)), 'legL': ('body', (.11, .15, .02)), 'legR': ('body', (-.11, .15, .02)), 'tail': ('body', (0, .2, -.2))}; G = []
    f = Group('hide', '#d9694a', '#a23c33', k=.05, res=.013); f.ell((0, .34, -.01), (.225, .235, .2), 'body').ell((0, .62, .03), (.145, .125, .13), 'head').cap((0, .2, -.17), (0, .12, -.33), .07, .025, 'tail')
    for s, t in ((1, 'L'), (-1, 'R')):
        f.cap((.19*s, .43, .05), (.29*s, .30, .12), .055, .058, 'arm'+t).cap((.115*s, .16, .02), (.125*s, .055, .04), .075, .066, 'leg'+t)
    G.append(f); c = Group('drumhead', '#fdeccb', '#f3d6a2', k=.02, res=.01); c.ell((0, .35, .125), (.158, .158, .085), 'body').ell((0, .59, .125), (.066, .046, .05), 'head'); G.append(c)
    r = Group('rim', '#5e2f35', k=.004, res=.007, mat='wood'); r.tor((0, .35, .125), .16, .015, 'body', (90, 0, 0))
    for i in range(10): a = 2*np.pi*i/10; r.ell((.163*np.sin(a), .35+.163*np.cos(a), .14), .017, 'body')
    G.append(r); p = Group('plate', '#6c4a5e', '#44304a', k=.012, res=.01)
    for i in range(4+bl): p.tor((0, .19+.1*i, -.035-.012*i), .19-.018*abs(i-1.4), .036, 'body', (-14+6*i, 0, 0))
    for i in range(3): p.ell((0, .70+.022*(1-abs(i-1)), .06-.065*i), (.075, .03, .045), 'head')
    if bl:
        for s, t in ((1, 'L'), (-1, 'R')): p.ell((.225*s, .47, .03), (.085, .075, .085), 'arm'+t).cap((.26*s, .53, .02), (.33*s, .63, .0), .032, .004, 'arm'+t)
        p.cap((0, .73, .08), (0, .86, .06), .032, .004, 'head')
    k = Group('mallet', '#e8a94d', '#a8683a', k=.004, res=.007, mat='wood'); q = Group('felt', '#fdeccb', '#e9b9a0', k=0, res=.008)
    for s in (1, -1): k.cap((.06*s, .70, .03), (.17*s, .86, -.02), .013, .011, 'head'); q.ell((.185*s, .885, -.026), (.046, .043, .046), 'head')
    G += [k, q]
    G.append(p); d = Group('dark', '#3a2024', k=0, res=.005); d.ell((0, .607, .177), (.02, .014, .012), 'head'); G.append(d)
    m = Group('mark', '#e8a94d', k=0, res=.006)
    for i in range(3): a = 2*np.pi*i/3; m.ell((.055*np.sin(a), .35+.055*np.cos(a), .207-.004), (.026, .026, .009), 'body')
    G.append(m); eyes(G, [(.07, .655, .135), (-.07, .655, .135)], .024, iris='#33202a')
    cl = soft_clips(b, 'body', ('armL', 'armR', 'tail'), size=.6)
    def walk(t): return {'body': (4, 6*S(t), 7*S(t)), 'legL': (-34*S(t), 0, 0), 'legR': (34*S(t), 0, 0), 'armL': (30*S(t), 0, 0), 'armR': (-30*S(t), 0, 0), 'head': (0, 0, -5*S(t))}, {'body': (0, .03*abs(S(t)), 0)}
    def cast(t):
        u = keys(t, [(0, 0), (.15, 1), (.85, 1), (1, 0)]); q = S(t*3); return {'armL': (-20*u-26*q*u, 0, -30*u), 'armR': (-20*u+26*q*u, 0, 30*u), 'body': (-5*u, 0, 3*q*u), 'head': (-6*u, 0, 0)}, {}
    cl['walk-loop'] = (.8, walk); cl['run-loop'] = (.46, walk); cl['cast'] = (1.1, cast); return b, G, cl

def yeongrong(bl): # glass-shell snail with a chandelier spiral
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .1, -.05)), 'head': ('body', (0, .2, .24)), 'shell': ('body', (0, .22, -.08)), 'stL': ('head', (.04, .36, .28)), 'stR': ('head', (-.04, .36, .28))}; G = []
    f = Group('flesh', '#d9c8ef', '#9a85c4', k=.06, res=.011); f.chain([(0, .06, -.36), (0, .075, -.1), (0, .08, .14), (0, .18, .25), (0, .28, .29)], [.02, .09, .09, .075, .072], ['body', 'body', 'body', 'head']).ell((0, .30, .30), (.08, .072, .078), 'head')
    for s, t in ((1, 'L'), (-1, 'R')): f.cap((.042*s, .34, .30), (.085*s, .46, .34), .018, .015, 'st'+t).ell((.09*s, .475, .345), .034, 'st'+t)
    G.append(f); g = Group('glass', '#bdf0ff', '#8f8df0', k=.02, res=.01, mat='glass'); n = 34
    P = []
    for i in range(n): a = i/n*4.4*np.pi; r = .2*(1-i/n)**.85+.012; P.append((.12*(i/n), .30+r*np.sin(a-1.2), -.09+r*np.cos(a-1.2), .105*(1-i/n)**.8+.02))
    for q, w in zip(P, P[1:]): g.cap(q[:3], w[:3], q[3], w[3], 'shell')
    G.append(g); k = Group('crystal', '#f2fcff', '#9fd4ff', k=0, res=.007, mat='glow')
    for i in range(6): a = np.radians(20+28*i); k.cap((0, .30+.27*np.sin(a), -.09-.27*np.cos(a)), (0, .30+.37*np.sin(a), -.09-.37*np.cos(a)), .024, .003, 'shell')
    G.append(k); eyes(G, [(.09, .478, .368), (-.09, .478, .368)], .021, 'head', '#3b2a66')
    return b, G, soft_clips(b, 'body', ('stL', 'stR'), size=.5)

def jongge(bl):    # crab that lives beneath a cracked bronze bell
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .16, 0)), 'bell': ('body', (0, .25, -.04)), 'clL': ('body', (.2, .18, .13)), 'clR': ('body', (-.2, .18, .13))}
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(3): b[f'lg{i}{t}'] = ('body', (.15*s, .15, .06-.09*i))
    G = []; f = Group('chitin', '#5b7f9c', '#2f4766', k=.03, res=.011); f.ell((0, .17, .03), (.19, .085, .17), 'body')
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(3): z = .08-.10*i; f.chain([(.15*s, .15, z), (.28*s, .21, z*1.5), (.35*s, .02, z*1.9)], [.034, .028, .008], f'lg{i}{t}')
        m = 1.25 if s > 0 else .85; f.cap((.18*s, .17, .13), (.26*s, .17, .25), .036, .036, 'cl'+t).ell((.25*s, .18, .33), (.065*m, .058*m, .085*m), 'cl'+t).cap((.28*s, .18, .38), (.235*s, .18, .38+.10*m), .03*m, .006, 'cl'+t).cap((.215*s, .18, .38), (.205*s, .18, .37+.08*m), .022*m, .005, 'cl'+t)
        f.cap((.055*s, .20, .17), (.065*s, .29, .215), .013, .013, 'body')
    G.append(f); m = Group('bell', '#c89a4a', '#5f8a78', k=.015, res=.011, mat='metal')
    m.chain([(0, .27, -.04), (0, .38, -.05), (0, .50, -.06)], [.215, .175, .125], 'bell').tor((0, .23, -.035), .225, .024, 'bell').tor((0, .43, -.055), .153, .012, 'bell').tor((0, .63, -.065), .038, .014, 'bell', (90, 0, 0)); G.append(m)
    k = Group('crack', '#8ff0e0', k=0, res=.006, mat='glow'); k.chain([(.07, .56, .045), (.03, .49, .085), (.09, .42, .11), (.05, .34, .15)], [.005, .008, .008, .004], 'bell'); G.append(k)
    eyes(G, [(.066, .305, .22), (-.066, .305, .22)], .027, 'body', '#1e2b3d'); L = [n for n in b if n.startswith('lg')]
    cl = soft_clips(b, 'body', ['clL', 'clR'], size=.5)
    def walk(t): return {**{n: (0, 13*S(t, i*.31), 13*S(t, i*.31+.25)) for i, n in enumerate(L)}, 'body': (0, 0, 3*S(t)), 'clL': (-14, 8*S(t), 0), 'clR': (-14, 8*S(t), 0), 'bell': (0, 0, 5*S(t, .2))}, {'body': (0, .015*S(2*t), 0)}
    cl['walk-loop'] = (.7, walk); cl['run-loop'] = (.42, walk); return b, G, cl

def solpiri(bl):   # reed-billed wader with fan tail
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .42, 0)), 'head': ('body', (0, .66, .14)), 'wL': ('body', (.10, .50, .02)), 'wR': ('body', (-.10, .50, .02)), 'tail': ('body', (0, .45, -.16)), 'lgL': ('body', (.05, .36, .01)), 'lgR': ('body', (-.05, .36, .01))}; G = []
    f = Group('down', '#f4efe2', '#9fc6cf', k=.05, res=.011); f.ell((0, .46, 0), (.115, .12, .175), 'body', (-18, 0, 0)).chain([(0, .52, .1), (0, .62, .15), (0, .71, .15)], [.075, .042, .045], ['body', 'head']).ell((0, .74, .16), (.062, .06, .068), 'head'); G.append(f)
    w = Group('wing', '#4f97a8', '#2c5a77', k=.015, res=.009)
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(5): w.cap((.105*s, .53-.012*i, .06-.03*i), (.135*s, .47-.03*i, -.14-.045*i), .034, .011, 'w'+t)
    for i in range(5): a = np.radians(-44+22*i); w.cap((0, .47, -.14), (np.sin(a)*.2, .50+np.cos(a)*.17, -.32), .022, .032, 'tail')
    for i in range(3): w.cap((0, .79, .14), ((i-1)*.045, .91-.02*abs(i-1), .05), .016, .009, 'head')
    G.append(w); o = Group('reed', '#e8a24a', '#bd6a32', k=.006, res=.006, mat='wood'); o.cap((0, .735, .21), (0, .70, .42), .02, .012, 'head').ell((0, .698, .432), (.02, .017, .013), 'head')
    for s, t in ((1, 'L'), (-1, 'R')):
        o.chain([(.05*s, .37, .01), (.055*s, .2, -.025), (.055*s, .03, .01)], [.018, .012, .012], 'lg'+t)
        for q in (-.035, 0, .035): o.cap((.055*s, .015, .01), (.055*s+q, .01, .075), .010, .007, 'lg'+t)
    G.append(o); eyes(G, [(.045, .755, .198), (-.045, .755, .198)], .018, iris='#27323f')
    cl = soft_clips(b, 'body', ('tail',), wing=('wL', 'wR'), size=.5, flap=12); W = cl['walk-loop'][1]
    def walk(t): p, o = W(t); p.update(lgL=(-32*S(t), 0, 0), lgR=(32*S(t), 0, 0), head=(9*S(2*t), 0, 0)); return p, o
    cl['walk-loop'] = (.8, walk); cl['run-loop'] = (.45, walk); return b, G, cl

def silnabi(bl):   # string moth: wings strung like zithers
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .62, 0)), 'head': ('body', (0, .72, .09)), 'wL': ('body', (.05, .68, 0)), 'wR': ('body', (-.05, .68, 0)), 'anL': ('head', (.03, .8, .12)), 'anR': ('head', (-.03, .8, .12))}; G = []
    f = Group('fuzz', '#fff0cf', '#d9a566', k=.04, res=.01); f.ell((0, .66, .01), (.075, .085, .08), 'body').chain([(0, .62, -.02), (0, .53, -.07), (0, .44, -.08)], [.07, .06, .02], 'body').ell((0, .755, .08), (.074, .068, .068), 'head').tor((0, .70, .03), .06, .036, 'body')
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(5): f.cap((.026*s+.012*s*i, .81+.026*i, .12+.006*i), (.026*s+.012*s*i+.032*s, .83+.03*i, .12), .008, .005, 'an'+t)
        f.chain([(.026*s, .80, .115), (.085*s, .95, .14)], [.009, .006], 'an'+t)
    G.append(f); w = Group('wing', '#e98f5a', '#a8466a', k=.02, res=.010)
    for s, t in ((1, 'L'), (-1, 'R')):
        w.ell((.27*s, .80, -.03), (.215, .125, .012), 'w'+t, (0, 0, 24*s)).ell((.20*s, .57, -.045), (.145, .105, .011), 'w'+t, (0, 0, -34*s)).cap((.2*s, .50, -.05), (.23*s, .34, -.06), .03, .008, 'w'+t)
    G.append(w); g = Group('string', '#ffe98f', k=0, res=.005, mat='glow')
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(4): g.cap((.11*s+.02*s*i, .70+.02*i, -.008), (.36*s+.025*s*i, .81+.045*i-.03, -.012), .004, bone='w'+t)
        g.tor((.20*s, .57, -.036), .045, .006, 'w'+t, (90, 0, 0))
    G.append(g); eyes(G, [(.04, .765, .132), (-.04, .765, .132)], .025, iris='#472344')
    return b, G, soft_clips(b, 'body', ('anL', 'anR'), hover=1, wing=('wL', 'wR'), size=.6, flap=34, fspeed=4)

def bukdeung(bl):  # boulder tortoise with a taiko-like back
    b = quad_rig(.24, .2, .19, .07, (0, .26, .26), (0, .34, .38), [(0, .2, -.32)]); G = []
    f = Group('skin', '#b89a72', '#75604d', k=.04, res=.013); f.ell((0, .23, 0), (.22, .1, .3), 'chest').cap((0, .25, .24), (0, .33, .37), .075, .075, 'neck').ell((0, .355, .41), (.09, .078, .095), 'head').cap((0, .2, -.28), (0, .13, -.42), .05, .012, 'tail0')
    for s, t in ((1, 'L'), (-1, 'R')):
        for z, n in ((.16, 'F'), (-.2, 'B')): f.cap((.17*s, .21, z), (.215*s, .12, z), .078, .072, f'up{n}{t}').cap((.215*s, .12, z), (.22*s, .055, z+.01), .072, .068, f'lo{n}{t}')
    G.append(f); r = Group('stone', '#8d8f96', '#565a68', k=.03, res=.014, mat='rock'); r.ell((0, .33, -.02), (.275, .15, .32), 'chest')
    for i in range(9): a = 2*np.pi*i/9; r.ell((.255*np.sin(a), .30, -.02+.30*np.cos(a)), (.062, .055, .062), 'chest')
    G.append(r); d = Group('drumhead', '#f6e2b8', '#e6c78e', k=.01, res=.011); d.cap((0, .43, -.02), (0, .492, -.02), .185, .17, 'chest'); d.parts = []; d.ell((0, .465, -.02), (.19, .035, .19), 'chest'); G.append(d)
    m = Group('rim', '#a8402f', k=.005, res=.009, mat='wood'); m.tor((0, .455, -.02), .192, .022, 'chest')
    for i in range(12): a = 2*np.pi*i/12; m.ell((.205*np.sin(a), .47, -.02+.205*np.cos(a)), .02, 'chest')
    m.cap((-.07, .505, -.09), (.07, .505, .05), .010, bone='chest').cap((.07, .505, -.09), (-.07, .505, .05), .010, bone='chest'); G.append(m)
    n = Group('moss', '#7fa85a', '#55793f', k=.03, res=.012)
    for x, y, z, q in [(.2, .37, .15, .05), (.24, .34, .08, .045), (-.22, .36, -.17, .055), (-.16, .38, -.23, .045), (.05, .42, .42, .035)]: n.ell((x, y, z), (q, q*.6, q), 'chest' if z < .4 else 'head')
    G.append(n); eyes(G, [(.063, .375, .468), (-.063, .375, .468)], .021, iris='#2c2620'); return b, G, quad_clips(b, .7, 20)

def dallang(bl):   # wind-chime jelly
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, .75, 0))}; N = 6
    for i in range(N): a = 2*np.pi*i/N; b[f't{i}'] = ('body', (.12*np.sin(a), .66, .12*np.cos(a)))
    G = []; g = Group('bellglass', '#d6f4ff', '#a9a2ee', k=.03, res=.011, mat='glass'); g.ell((0, .77, 0), (.2, .15, .2), 'body').tor((0, .69, 0), .182, .028, 'body')
    for i in range(10): a = 2*np.pi*i/10; g.ell((.195*np.sin(a), .675, .195*np.cos(a)), .034, 'body')
    G.append(g); c = Group('core', '#ffd9a8', '#f59ac0', k=.03, res=.01, mat='glow'); c.ell((0, .87, 0), (.045, .035, .045), 'body'); G.append(c)
    t = Group('chime', '#c5e6f7', '#8a86d8', k=.004, res=.007, mat='metal'); s = Group('cord', '#f0d7ee', k=0, res=.005)
    for i in range(N):
        a = 2*np.pi*i/N; x, z = .12*np.sin(a), .12*np.cos(a); y = .46-.05*(i % 3); s.cap((x, .67, z), (x, y, z), .005, bone=f't{i}'); t.cap((x, y, z), (x, y-.15-.03*(i % 2), z), .019, bone=f't{i}')
    s.cap((0, .67, 0), (0, .36, 0), .005, bone='body'); t.ell((0, .33, 0), (.045, .04, .045), 'body'); G += [t, s]
    eyes(G, [(.062, .755, .187), (-.062, .755, .187)], .026, 'body', '#3a2c6e'); return b, G, soft_clips(b, 'body', [f't{i}' for i in range(N)], hover=1, size=.7)

def ungdorong(bl): # cavern newt whose throat hums
    b = quad_rig(.13, .22, .10, .08, (0, .16, .24), (0, .19, .36), [(0, .13, -.3), (0, .12, -.46), (0, .11, -.62)]); G = []
    f = Group('skin', '#4f5fa8', '#2b2f63', k=.05, res=.011); f.chain([(0, .13, -.28), (0, .145, 0), (0, .15, .22)], [.085, .115, .095], ['hips', 'chest']).ell((0, .20, .38), (.135, .078, .115), 'head').chain([(0, .13, -.28), (0, .12, -.46), (0, .12, -.62), (0, .14, -.74)], [.08, .055, .04, .008], ['tail0', 'tail1', 'tail2'])
    for s, t in ((1, 'L'), (-1, 'R')):
        for z, n in ((.154, 'F'), (-.22, 'B')): f.cap((.09*s, .12, z), (.17*s, .08, z+.02), .036, .028, f'up{n}{t}').cap((.17*s, .08, z+.02), (.20*s, .02, z+.05), .026, .026, f'lo{n}{t}')
    G.append(f); g = Group('gill', '#ff9fb0', '#c55a9a', k=.01, res=.007, mat='glow')
    for s, t in ((1, 'L'), (-1, 'R')):
        for i in range(3): g.chain([(.11*s, .22, .32-.02*i), (.18*s, .28+.035*(1-i), .28-.035*i), (.23*s, .33+.05*(1-i), .24-.05*i)], [.014, .014, .005], f'ear{t}')
    for i in range(6): 
        for s in (1, -1): g.ell((.058*s*(1-.08*i), .225-.012*i+(0 if i < 4 else -.03), .1-.11*i), (.013, .012, .018), 'chest' if i < 2 else 'hips' if i < 4 else 'tail0')
    G.append(g); c = Group('throat', '#cfe0ff', '#8fb4f2', k=.03, res=.01); c.ell((0, .15, .37), (.105, .062, .098), 'head'); G.append(c)
    eyes(G, [(.085, .245, .43), (-.085, .245, .43)], .026, iris='#14142c'); return b, G, quad_clips(b, 1, 26)

def meokmeok(bl):  # The Muffled One: a vast bell-whale wrapped in felt silence
    b = {'root': (None, (0, 0, 0)), 'body': ('root', (0, 2.2, 0)), 'jaw': ('body', (0, 1.7, .9)), 'fL': ('body', (1.1, 1.9, .5)), 'fR': ('body', (-1.1, 1.9, .5)), 't0': ('body', (0, 2.2, -1.5)), 't1': ('t0', (0, 2.4, -2.5)), 't2': ('t1', (0, 2.7, -3.3)), 'clap': ('body', (0, 1.4, .2))}
    G = []; f = Group('hide', '#4d5068', '#23243a', k=.35, res=.05, mat='rock'); f.ell((0, 2.25, .1), (1.2, 1.1, 1.75), 'body').ell((0, 2.2, 1.3), (.95, .8, .8), 'body').chain([(0, 2.25, -1.3), (0, 2.4, -2.4), (0, 2.7, -3.3)], [.8, .42, .2], ['t0', 't1'])
    for s, t in ((1, 'L'), (-1, 'R')): f.chain([(1.0*s, 1.9, .6), (1.9*s, 1.6, .2), (2.5*s, 1.5, -.35)], [.3, .24, .06], 'f'+t).chain([(0, 2.7, -3.3), (.7*s, 2.9, -3.8), (1.15*s, 3.0, -4.15)], [.2, .17, .04], 't2')
    G.append(f); m = Group('bell', '#a88a56', '#4f7568', k=.05, res=.045, mat='metal'); m.tor((0, 1.75, .25), 1.13, .13, 'body', (4, 0, 0)).tor((0, 2.3, .15), 1.22, .07, 'body', (4, 0, 0)).tor((0, 2.9, .05), .98, .08, 'body', (4, 0, 0)).tor((0, 3.55, .0), .3, .1, 'body', (90, 0, 0)).cap((0, 1.6, .25), (0, 1.0, .25), .07, .07, 'clap').ell((0, .9, .25), (.26, .24, .26), 'clap'); G.append(m)
    c = Group('felt', '#c9c3d4', '#8d879f', k=.08, res=.045)
    for i in range(5): y = 1.95+.34*i; q = np.sqrt(max(0, 1-((y-2.25)/1.15)**2)); c.tor((0, y, .1), 1.2*q+.02, .085, 'body', (18*(-1)**i, 0, 11*(-1)**i))
    for s in (1, -1):
        for i in range(3): c.chain([(1.0*s, 2.2+.3*i, -.6-.3*i), (1.35*s, 1.6+.2*i, -1.0-.35*i), (1.3*s, .9+.3*i, -1.25-.4*i)], [.09, .08, .02], 'body')
    G.append(c); g = Group('eyeglow', '#ffd36b', k=0, res=.025, mat='glow')
    for s in (1, -1): g.ell((.66*s, 2.42, 1.86), (.12, .055, .09), 'body', (0, 25*s, 14*s))
    for i in range(4): g.ell((0, 2.95+.02*i, 1.45-.42*i), (.08, .04, .13), 'body')
    G.append(g); return b, G, soft_clips(b, 'body', ('fL', 'fR', 't0', 't1', 'clap'), hover=1, size=2.6)

SPEC = {'daerong': (daerong, 0), 'daerong_b': (daerong, 1), 'geumjuri': (geumjuri, 0), 'geumjuri_b': (geumjuri, 1), 'dungduri': (dungduri, 0), 'dungduri_b': (dungduri, 1), 'yeongrong': (yeongrong, 0), 'jongge': (jongge, 0),
        'solpiri': (solpiri, 0), 'silnabi': (silnabi, 0), 'bukdeung': (bukdeung, 0), 'dallang': (dallang, 0), 'ungdorong': (ungdorong, 0), 'meokmeok': (meokmeok, 0)}
def make(name, out):
    fn, bl = SPEC[name]; b, G, C = fn(bl); bi = {n: i for i, n in enumerate(b)}
    return write_glb(f'{out}/creatures/{name}.glb', [mesh_group(g, bi) for g in G], b, C)
