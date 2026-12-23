"""Area compiler: hand-written recipes -> height grid, ground paint, props, spawns (data/areas/*.json + SQLite index).
Coordinates are metres, x east, z south, origin at the area centre."""
import json, os, sys, sqlite3
import numpy as np
from scipy.ndimage import gaussian_filter, zoom
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
class Area:
    def __init__(s, id, name, n, seed, **meta):
        s.id, s.n, s.meta = id, n, dict(id=id, name=name, size=n, **meta); s.r = np.random.default_rng(seed)
        s.x, s.z = np.meshgrid(np.arange(n+1)-n/2, np.arange(n+1)-n/2); s.h = np.zeros((n+1, n+1)); s.paint = np.zeros((4, n+1, n+1))  # path, sand, rock, dark
        s.keep = np.zeros((n+1, n+1)); s.props, s.npcs, s.warps, s.stones, s.chests, s.wild, s.lights = [], [], [], [], [], [], []
    def noise(s, scale, amp):
        k = max(2, int(s.n/scale)); g = s.r.normal(size=(k+3, k+3)); f = zoom(g, (s.n+1)/(k), order=3)[:s.n+1, :s.n+1]; s.h += f*amp; return s
    def line(s, pts):
        d = np.full(s.h.shape, 1e9)
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            vx, vz = bx-ax, bz-az; t = np.clip(((s.x-ax)*vx+(s.z-az)*vz)/(vx*vx+vz*vz+1e-9), 0, 1); d = np.minimum(d, np.hypot(s.x-ax-t*vx, s.z-az-t*vz))
        return d
    def flat(s, x, z, r, h, soft=6): m = np.clip(1-(np.hypot(s.x-x, s.z-z)-r)/soft, 0, 1); m = m*m*(3-2*m); s.h = s.h*(1-m)+h*m; return s
    def path(s, pts, w=2.2, smooth=True):
        d = s.line(pts)
        if smooth: g = gaussian_filter(s.h, 4); m = np.clip(1-(d-w)/4, 0, 1); s.h = s.h*(1-m)+g*m
        s.paint[0] = np.maximum(s.paint[0], np.clip(1-(d-w*.62)/1.2, 0, 1)); s.keep = np.maximum(s.keep, d < w+1.3); return s
    def H(s, x, z):
        i, j = np.clip(z+s.n/2, 0, s.n-1e-6), np.clip(x+s.n/2, 0, s.n-1e-6); a, b = int(i), int(j); u, v = i-a, j-b
        return float((s.h[a, b]*(1-v)+s.h[a, b+1]*v)*(1-u)+(s.h[a+1, b]*(1-v)+s.h[a+1, b+1]*v)*u)
    def prop(s, kind, x, z, rot=0, sc=1., solid=None, dy=0., clear=0):
        s.props.append(dict(kind=kind, x=round(x, 2), z=round(z, 2), y=round(s.H(x, z)+dy, 3), rot=round(rot, 1), scale=round(sc, 3), **({'solid': solid} if solid else {})))
        if clear: s.keep = np.maximum(s.keep, np.hypot(s.x-x, s.z-z) < clear)
        return s
    def scatter(s, kinds, count, gap, ok, sc=(.85, 1.25), solid=None):
        pts, tries = [], 0
        while len(pts) < count and tries < count*40:
            tries += 1; x, z = s.r.uniform(-s.n/2+2, s.n/2-2, 2); i, j = int(round(z+s.n/2)), int(round(x+s.n/2))
            if s.keep[i, j] or not ok(x, z, s.H(x, z)) or any((x-a)**2+(z-b)**2 < gap*gap for a, b in pts): continue
            pts.append((x, z)); s.prop(str(s.r.choice(kinds)), x, z, s.r.uniform(0, 360), s.r.uniform(*sc), solid, -.08)
        return s
    def npc(s, id, person, x, z, face, scene, **k): s.npcs.append(dict(id=id, person=person, x=x, z=z, y=round(s.H(x, z), 3), face=face, scene=scene, **k)); s.keep = np.maximum(s.keep, np.hypot(s.x-x, s.z-z) < 2.5); return s
    def warp(s, id, x, z, r, to, at, face, **k): s.warps.append(dict(id=id, x=x, z=z, r=r, to=to, at=at, face=face, **k)); return s
    def stone(s, id, x, z, rot=0): s.stones.append(dict(id=id, x=x, z=z, y=round(s.H(x, z), 3), rot=rot)); s.keep = np.maximum(s.keep, np.hypot(s.x-x, s.z-z) < 4); return s
    def chest(s, id, x, z, item, n=1): s.chests.append(dict(id=id, x=x, z=z, y=round(s.H(x, z), 3), item=item, count=n)); s.keep = np.maximum(s.keep, np.hypot(s.x-x, s.z-z) < 1.5); return s
    def herd(s, x, z, r, n, table, lv): s.wild.append(dict(x=x, z=z, r=r, count=n, table=table, level=lv)); return s
    def out(s):
        if s.meta.get('indoor') is None:
            gy, gx = np.gradient(s.h); sl = np.hypot(gx, gy); s.paint[2] = np.maximum(s.paint[2], np.clip((sl-.62)*2.6, 0, 1)); w = s.meta.get('water')
            if w is not None: s.paint[1] = np.maximum(s.paint[1], np.clip(1-(s.h-w-.25)/.75, 0, 1)*(1-s.paint[2]))
        d = dict(s.meta, heights=np.round(s.h, 2).ravel().tolist(), paint=[(p*9).round().astype(int).ravel().tolist() for p in s.paint], keep=s.keep.astype(int).ravel().tolist(),
                 props=s.props, npcs=s.npcs, warps=s.warps, stones=s.stones, chests=s.chests, wild=s.wild, lights=s.lights)
        json.dump(d, open(f'{ROOT}/data/areas/{s.id}.json', 'w'), ensure_ascii=False, separators=(',', ':')); return d

def neoul():       # 너울목: harbour village, sea to the south-west
    a = Area('neoul', '너울목 마을', 112, 11, music='village', water=0.0, spawn=[-8, 16, 180], sky='day', grass=.8)
    a.h += 3.2; a.noise(26, .7); coast = a.x*.55-a.z*.84+31; a.h = np.where(coast < 14, a.h*np.clip(coast/14, 0, 1)-2.6*np.clip(1-coast/9, 0, 1), a.h)
    edge = np.clip((np.maximum(a.x, -a.z)-41)/9, 0, 1)*(coast > 10); a.h += edge**1.4*9; a.h = gaussian_filter(a.h, 1.3)
    a.flat(0, 0, 11, 3.2).flat(-19, -9, 6, 3.6).flat(-5, -24, 6.5, 4.2).flat(16, -22, 6, 4.4).flat(19, 3, 6, 3.6).flat(-23, 9, 5, 2.9)
    d = np.abs(a.z+4-3*np.sin(a.x*.09)); m = np.clip(1-(d-3)/6, 0, 1)*(a.x > 14); a.h = a.h*(1-m)+3.5*m
    a.path([(0, 5), (0, -4), (-5, -17)]).path([(0, 0), (-13, -6)]).path([(-2, 6), (-17, 9)]).path([(4, -2), (14, -15)]).path([(4, 1), (13, 2.5), (24, -2), (38, -4.2), (55, -3)], 2.5).path([(-2, 6), (-7, 17), (-10, 24)])
    a.prop('bell_tower', 0, -7.5, 0, 1.1, 'box:2.4,3,2.4', clear=5).prop('hall', -6, -25.5, 8, 1, 'box:3.4,3,4.2', clear=7).prop('house_teal', -21, -10, 68, 1, 'box:2.7,3,3.2', clear=6).prop('house_rust', 18, -23, -28, 1, 'box:2.7,3,3.2', clear=6).prop('house_plum', 21, 7.5, -72, 1, 'box:2.7,3,3.2', clear=6).prop('house_rust', -25, 9, 95, 1, 'box:2.7,3,3.2', clear=6)
    for x, z in [(3.8, 3.5), (-4.2, 3.5), (12, -.6), (-10, -8), (25, .6), (-5.5, 13), (36, -7)]: a.prop('lantern', x, z, a.r.uniform(0, 360), 1, 'cyl:.15'); a.lights.append([x, z])
    a.prop('willow', 9.5, 10, 30, 1.15, 'cyl:.5', clear=4).prop('willow', -14, -20, 0, 1, 'cyl:.5', clear=3)
    for i in range(4): t = i*3.7; a.prop('pier', -11.4-t*.55, 26.5+t*.84, 146.8, 1, None); a.props[-1]['y'] = .62; a.props[-1]['solid'] = 'box:1.2,.05,2.0'
    a.prop('boat', -21, 30, 40, 1); a.props[-1]['y'] = -.18; a.prop('boat', -9.5, 35.5, 160, 1); a.props[-1]['y'] = -.18
    for x, z, r in [(-14, -13, 10), (-11, -14.5, 25), (25, -17, 60), (24, -13, 80), (27, 11, 12), (30, 10, 30)]: a.prop('fence', x, z, r, 1, 'box:1,.6,.1')
    a.prop('sign', 27, -5.5, 20, 1, 'cyl:.15').prop('listening_stone', 6.5, -6, -30, .55, 'cyl:.5')
    a.shore = min(((x, z) for x in range(-20, -4) for z in range(16, 32) if .75 < a.H(x, z) < 1.5), key=lambda q: np.hypot(q[0]+13, q[1]-25))
    a.npc('haewon', 'haewon', 2.2, -2.2, 200, 'haewon').npc('dodam', 'dodam', 33, -2.2, 270, 'dodam', tuner='dodam').npc('elder', 'elder', -2.5, -18.5, 170, 'elder').npc('mira', 'mira', 15.5, 3.5, 250, 'mira').npc('child', 'child', -8, 7, 90, 'child', roam=3).npc('fisher', 'fisher', *a.shore, 215, 'fisher', tuner='fisher')
    a.spring = dict(x=-5.2, z=-4.6); a.meta['spring'] = dict(x=-5.2, z=-4.6, y=round(a.H(-5.2, -4.6), 3)); a.keep = np.maximum(a.keep, np.hypot(a.x+5.2, a.z+4.6) < 2.5)
    a.chest('n1', 24, -29, 'honey_tea', 2).chest('n2', -31, 2, 'clear_drop')
    a.warp('east', 53.5, -3, 3.2, 'galdae', [-57, 22], 90, need='beat_dodam', deny='도담이 할 말이 있는 것 같다.')
    land = lambda x, z, h: h > 1.6 and abs(x) < 54 and abs(z) < 54
    a.scatter(['tree_a', 'tree_b', 'tree_a', 'tree_c'], 72, 3.7, lambda x, z, h: land(x, z, h) and (h > 4.6 or np.hypot(x, z) > 30), solid='cyl:.35').scatter(['rock_a', 'rock_b'], 24, 4, lambda x, z, h: h > .5 and np.hypot(x, z) > 24, (.5, 1.2), 'cyl:.6').scatter(['reeds'], 46, 1.3, lambda x, z, h: .15 < h < 1.1, (.8, 1.2)); return a.out()

def galdae():      # 갈대고개: golden reed highland with a stream
    a = Area('galdae', '갈대고개', 136, 23, music='trail', water=0.6, spawn=[-57, 22, 90], sky='day', grass=1.3, golden=1)
    a.h += 4.5; a.noise(30, 1.5).noise(12, .35); a.h += np.clip((a.x+30)/90, 0, 1)*5.5
    s = a.line([(-20, -68), (-14, -34), (-24, -8), (-10, 16), (-16, 42), (-8, 68)]); m = np.clip(1-(s-2.5)/7, 0, 1); m = m*m*(3-2*m); a.h = a.h*(1-m)+(-.3)*m
    e = np.clip((np.maximum(np.abs(a.x), np.abs(a.z))-54)/11, 0, 1); a.h += e**1.5*11; a.h = gaussian_filter(a.h, 1.2)
    a.flat(-57, 22, 6, 4.6).flat(-34, -28, 8, 5.4).flat(26, 30, 8, 7.4).flat(44, -26, 10, 9.0)
    m = np.clip(1-(np.abs(a.z-22)-3)/5, 0, 1)*(a.x < -50); a.h = a.h*(1-m)+4.6*m
    P = [(-66, 22), (-48, 20), (-34, 12), (-24, 9)]; Q = [(-3, 8), (8, 12), (22, 24)]
    a.path(P).path([(-34, 12), (-40, -8), (-34, -24)], 1.9).path(Q).path([(8, 12), (18, -4), (32, -14), (44, -24)]); c = 2.2
    t = np.clip((a.x+25)/22, 0, 1); d = np.abs(a.z-9+t*1.2); m = np.clip(1-(d-1.9)/2.4, 0, 1)*((a.x > -27) & (a.x < -1)); a.h = a.h*(1-m)+c*m*1.0+0*m; a.h = np.where((a.x > -30) & (a.x < 2), gaussian_filter(a.h, .8), a.h)
    a.paint[0] = np.maximum(a.paint[0], m*.9); a.keep = np.maximum(a.keep, m > .1)
    a.stone('stone_1', -34, -29, 10).stone('stone_2', 26, 31, 200)
    a.prop('cave_gate', 46, -36, -10, 1.15, None, -.4, clear=9)
    for q in (-1, 1): a.props.append(dict(kind='rock_c', x=46+q*4.6, z=-36.4, y=a.H(46, -36), rot=40*q, scale=2.4, solid='cyl:1.0'))
    a.prop('willow', -30, 24, 0, 1.2, 'cyl:.5', clear=4).prop('willow', 36, 20, 50, 1.25, 'cyl:.5', clear=4).prop('sign', -46, 24, -30, 1, 'cyl:.15').prop('sign', 11, 7, 60, 1, 'cyl:.15')
    for x, z in [(-52, 24.5), (-31, 14.8), (10, 15), (35, -11), (41, -29), (51, -29)]: a.prop('lantern', x, z, 0, 1, 'cyl:.15'); a.lights.append([x, z])
    a.npc('keeper', 'keeper', 44.5, -27, 200, 'keeper', tuner='keeper'); a.meta['spring'] = dict(x=37, z=-22, y=round(a.H(37, -22), 3)); a.keep = np.maximum(a.keep, np.hypot(a.x-37, a.z+22) < 2.5)
    a.warp('west', -64.5, 22, 3.2, 'neoul', [49, -3], 270).warp('cave', 46, -34.6, 2.6, 'jongbawi', [0, 44], 180, need='beat_keeper', deny='서린이 동굴 앞을 지키고 있다.')
    a.chest('g1', -48, -36, 'honey_tea', 2).chest('g2', 40, 42, 'warm_broth').chest('g3', 6, -30, 'wake_bell').chest('g4', -40, 44, 'clear_drop', 2)
    a.herd(-44, 6, 9, 3, {'solpiri': 5, 'silnabi': 3, 'bukdeung': 2}, [2, 3]).herd(-32, -14, 8, 3, {'silnabi': 5, 'solpiri': 3, 'yeongrong': 2}, [3, 4]).herd(8, 24, 9, 3, {'bukdeung': 5, 'yeongrong': 3, 'solpiri': 2}, [4, 5]).herd(28, 4, 9, 3, {'yeongrong': 4, 'silnabi': 3, 'jongge': 3}, [5, 6]).herd(6, -22, 8, 2, {'jongge': 5, 'bukdeung': 3}, [5, 6])
    ins = lambda x, z, h: h > 1.4 and abs(x) < 62 and abs(z) < 62
    a.scatter(['reeds'], 620, 1.15, lambda x, z, h: ins(x, z, h) and np.sin(x*.13+1)*np.cos(z*.11)+.35*np.sin(x*.31+z*.27) > -.05, (.85, 1.35)).scatter(['tree_c', 'tree_a', 'tree_c'], 46, 5.5, lambda x, z, h: ins(x, z, h) and max(abs(x), abs(z)) > 34, solid='cyl:.35').scatter(['rock_a', 'rock_b'], 34, 5, ins, (.5, 1.5), 'cyl:.65'); return a.out()

def jongbawi():    # 종바위 동굴: glowing cavern, three chambers
    a = Area('jongbawi', '종바위 동굴', 104, 37, music='cave', water=-1.1, spawn=[0, 44, 180], sky='cave', indoor=1, grass=0)
    L = [(0, 48), (0, 36), (-10, 26), (-14, 12), (2, 2), (14, 4), (6, -14), (0, -30)]; d = a.line(L)-4.3
    for x, z, r in [(0, 38, 8), (-13, 16, 10.5), (16, 5, 10), (0, -30, 16.5), (-32, 14, 6.5)]: d = np.minimum(d, np.hypot(a.x-x, a.z-z)-r)
    d = np.minimum(d, a.line([(-14, 14), (-32, 14)])-2.8); d += gaussian_filter(a.r.normal(size=d.shape), 2.2)*5
    a.h = np.clip(d, 0, 6)**1.25*1.6+gaussian_filter(a.r.normal(size=d.shape), 3)*2.2+gaussian_filter(a.r.normal(size=d.shape), 1.2)*np.clip(d, 0, 1)*3
    p = np.hypot(a.x-19, (a.z-8)*1.2); a.h -= 2.4*np.clip(1-(p-2.2)/3.5, 0, 1); q = np.hypot(a.x+18, a.z-20); a.h -= 2.2*np.clip(1-(q-1.5)/3, 0, 1); a.h = gaussian_filter(a.h, .9)
    a.flat(0, -30, 11, 0, 4); a.paint[2] = np.clip(d*.6+.15, 0, 1); a.paint[3] = np.clip(d/4, 0, 1); a.path([(0, 48), (0, 36), (-9, 26), (-12, 13), (2, 3), (11, 0), (6, -14), (0, -24)], 1.7, False)
    a.stone('stone_3', 12, -2.4, 220).npc('boss', '', 0, -34, 0, 'boss'); a.keep = np.maximum(a.keep, np.hypot(a.x, a.z+31) < 10)
    a.warp('out', 0, 48.5, 2.8, 'galdae', [45.2, -29.5], 0).chest('j1', -34, 15, 'warm_broth', 2).chest('j2', 22, -1, 'wake_bell').chest('j3', -5, 38, 'honey_tea', 2); a.meta['spring'] = dict(x=9, z=-17, y=round(a.H(9, -17), 3))
    a.herd(-13, 15, 7, 3, {'dallang': 5, 'ungdorong': 4, 'jongge': 2}, [6, 7]).herd(14, 6, 6, 3, {'ungdorong': 5, 'dallang': 4, 'yeongrong': 2}, [7, 8])
    near = lambda lo, hi: (lambda x, z, h: lo < d[int(round(z+52)), int(round(x+52))] < hi)
    a.scatter(['crystal'], 46, 3.4, near(-1.6, .9), (.45, 1.15)); a.lights += [[p['x'], p['z']] for p in a.props if p['kind'] == 'crystal'][:14]
    a.scatter(['stalagmite'], 64, 2.4, near(-.7, 2.2), (.5, 1.5), 'cyl:.5').scatter(['rock_c'], 40, 2.2, near(-1.4, 1.5), (.35, 1.1), 'cyl:.5'); return a.out()

if __name__ == '__main__':
    A = [f() for f in (neoul, galdae, jongbawi)]; db = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/data/index.sqlite'
    if os.path.exists(db): os.remove(db)
    c = sqlite3.connect(db); c.executescript('create table area(id text primary key,name text,size int);create table npc(area text,id text,person text,x real,z real);create table warp(area text,id text,dest text,x real,z real);create table wild(area text,creature text,weight int,lo int,hi int);create table creature(id text primary key,no int,name text,tone text,hp int,power int,guard int,tempo int);create table skill(id text primary key,name text,tone text,power int,beat int)')
    for a in A:
        c.execute('insert into area values(?,?,?)', (a['id'], a['name'], a['size'])); c.executemany('insert into npc values(?,?,?,?,?)', [(a['id'], n['id'], n['person'], n['x'], n['z']) for n in a['npcs']]); c.executemany('insert into warp values(?,?,?,?,?)', [(a['id'], w['id'], w['to'], w['x'], w['z']) for w in a['warps']])
        for w in a['wild']: c.executemany('insert into wild values(?,?,?,?,?)', [(a['id'], k, v, *w['level']) for k, v in w['table'].items()])
        print(a['id'], a['size'], 'props', len(a['props']), 'h', min(a['heights']), max(a['heights']))
    J = lambda n: json.load(open(f'{ROOT}/data/{n}.json')); c.executemany('insert into creature values(?,?,?,?,?,?,?,?)', [(k, v['no'], v['name'], v['tone'], *v['base']) for k, v in J('creatures').items()]); c.executemany('insert into skill values(?,?,?,?,?)', [(k, v['name'], v['tone'], v.get('power', 0), v['beat']) for k, v in J('skills').items()]); c.commit()
