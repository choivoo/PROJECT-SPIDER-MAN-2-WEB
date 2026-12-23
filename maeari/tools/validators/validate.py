"""Checks data references, walkability of every required place, and model files. Exit code 1 on any problem."""
import json, os, struct, sys, glob
from collections import deque
import numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); J = lambda n: json.load(open(f'{R}/data/{n}.json')); bad = []; n_ok = 0
def ck(c, m):
    global n_ok
    if c: n_ok += 1
    else: bad.append(m)
T, S, C, I, U, ST = (J(n) for n in ('tones', 'skills', 'creatures', 'items', 'tuners', 'story')); tones = set(T['tones'])
ck(set(T['order']) == tones, 'tone order'); ck(sorted(c['no'] for c in C.values()) == list(range(1, len(C)+1)), 'creature numbers are not 1..n')
for k, s in S.items(): ck(s['tone'] in tones | {''}, f'{k}: tone'); ck(s['target'] in ('enemy', 'enemies', 'ally', 'allies'), f'{k}: target'); ck(s['beat'] > 0 and any(q in s for q in ('power', 'heal', 'status')), f'{k}: does nothing')
for k, c in C.items():
    ck(c['tone'] in tones, f'{k}: tone'); ck('1' in c['learn'], f'{k}: no starting skill'); ck(all(s in S for s in c['learn'].values()), f'{k}: unknown skill'); ck(os.path.exists(f'{R}/assets/models/creatures/{k}.glb'), f'{k}: no model')
    if 'bloom' in c: ck(c['bloom']['to'] in C, f'{k}: bloom target')
for k, t in U.items(): ck(all(p[0] in C or p[0] == '$rival' for p in t['party']), f'tuner {k}: party')
A = {os.path.basename(p)[:-5]: json.load(open(p)) for p in glob.glob(f'{R}/data/areas/*.json')}; flags = set()
def reach(a, start):
    n = a['size']; H = np.array(a['heights']).reshape(n+1, n+1); wl = a.get('water', -99); B = np.zeros((n+1, n+1), bool)
    for p in a['props']:
        if 'solid' in p:
            k, v = p['solid'].split(':'); v = [float(q) for q in v.split(',')]
            if k == 'box' and v[1] < .1: continue
            i0, j0 = p['z']+n/2, p['x']+n/2; r = v[0] if k == 'cyl' else max(v[0], v[2]); r = r*p['scale']+.3; an = np.radians(p['rot'])
            for i in range(int(i0-r-1), int(i0+r+2)):
                for j in range(int(j0-r-1), int(j0+r+2)):
                    if not (0 <= i <= n and 0 <= j <= n): continue
                    dx, dz = j-j0, i-i0
                    if k == 'cyl': hit = np.hypot(dx, dz) < r
                    else: lx, lz = dx*np.cos(an)-dz*np.sin(an), dx*np.sin(an)+dz*np.cos(an); hit = abs(lx) < v[0]*p['scale']+.3 and abs(lz) < v[2]*p['scale']+.3
                    if hit: B[i, j] = 1
    s = (int(round(start[1]+n/2)), int(round(start[0]+n/2))); seen = np.zeros_like(B); seen[s] = 1; q = deque([s])
    while q:
        i, j = q.popleft()
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a2, b2 = i+di, j+dj
            if 1 <= a2 < n and 1 <= b2 < n and not seen[a2, b2] and not B[a2, b2] and H[a2, b2] > wl-.4 and abs(H[a2, b2]-H[i, j]) < 1.0: seen[a2, b2] = 1; q.append((a2, b2))
    return lambda x, z, r: any(seen[i, j] for i in range(n+1) for j in range(n+1) if np.hypot(j-n/2-x, i-n/2-z) <= r)
for k, a in A.items():
    ok = reach(a, a['spawn'][:2]); ids = [t['id'] for t in a['npcs']+a['stones']+a['chests']]; ck(len(ids) == len(set(ids)), f'{k}: duplicate ids')
    for t in a['npcs']: ck(ok(t['x'], t['z'], 6 if t['id'] == 'boss' else 2.2), f"{k}: cannot reach {t['id']}"); ck(not t['person'] or os.path.exists(f"{R}/assets/models/people/{t['person']}.glb"), f"{k}: {t['id']} model"); ck('tuner' not in t or t['tuner'] in U, f"{k}: {t['id']} tuner")
    for t in a['stones']: ck(ok(t['x'], t['z'], 2.6), f"{k}: cannot reach {t['id']}"); ck(t['id'] in ST['scenes'], f"{t['id']}: no scene")
    for t in a['chests']: ck(ok(t['x'], t['z'], 1.8), f"{k}: cannot reach chest {t['id']}"); ck(t['item'] in I, f"{k}: chest item")
    ck(ok(a['spring']['x'], a['spring']['z'], 2.2), f'{k}: cannot reach spring')
    for w in a['warps']: ck(w['to'] in A, f'{k}: warp to nowhere'); ck(ok(w['x'], w['z'], w['r']-.5), f"{k}: cannot reach warp {w['id']}"); B = A[w['to']]; ck(reach(B, B['spawn'][:2])(*w['at'], 1.5), f"{k}: warp {w['id']} lands somewhere cut off"); ck(all(np.hypot(w['at'][0]-v['x'], w['at'][1]-v['z']) > v['r']+.5 for v in B['warps']), f"{k}: warp {w['id']} lands on another warp")
    for h in a['wild']: ck(all(c in C for c in h['table']), f'{k}: wild table'); ck(ok(h['x'], h['z'], h['r']), f'{k}: herd out of reach')
for o in ST['objectives']: ck(o['at'] == '' or any(t['id'] == o['at'] for t in A[o['area']]['npcs']+A[o['area']]['stones']), f"objective {o['until']}: no such place")
def glb(p):
    b = open(p, 'rb').read(); m, v, L = struct.unpack('<III', b[:12]); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20+n]), b[28+n:], (m, v, L == len(b))
lic = json.load(open(f'{R}/assets/models/manifest.json')) if os.path.exists(f'{R}/assets/models/manifest.json') else {}; tris = {}
for p in sorted(glob.glob(f'{R}/assets/models/*/*.glb')):
    k = os.path.relpath(p, f'{R}/assets/models'); g, buf, hd = glb(p); ck(hd == (0x46546C67, 2, True), f'{k}: header'); e = lic.get(k, {}); ck(e.get('license') and e.get('approved') is True, f'{k}: no approved licence in manifest.json'); t = 0
    for pr in g['meshes'][0]['primitives']:
        q = g['accessors'][pr['attributes']['POSITION']]; ck(np.isfinite(q['min']+q['max']).all(), f'{k}: bad bounds'); t += g['accessors'][pr['indices']]['count']//3
        if 'WEIGHTS_0' in pr['attributes']: w = g['accessors'][pr['attributes']['WEIGHTS_0']]; o = g['bufferViews'][w['bufferView']]['byteOffset']; W = np.frombuffer(buf[o:o+w['count']*4], 'u1').reshape(-1, 4).sum(1); ck((W == 255).all(), f'{k}: weights do not sum to 1')
    tris[k] = t; ck(t < 160000, f'{k}: {t} triangles'); an = {a['name'].replace('-loop', '') for a in g.get('animations', [])}
    need = {'creatures': {'idle', 'walk', 'run', 'attack', 'cast', 'hit', 'faint', 'joy'}, 'people': {'idle', 'walk', 'run', 'cast', 'joy', 'talk'}}.get(k.split('/')[0], set()); ck(need <= an, f'{k}: missing clips {need-an}')
print(f'{n_ok} checks passed, {len(bad)} problems, {len(tris)} models'); [print('PROBLEM', b) for b in bad]; sys.exit(bool(bad))
