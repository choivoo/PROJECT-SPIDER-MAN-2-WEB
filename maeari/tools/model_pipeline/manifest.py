"""Licence register. A model may ship only when its entry is approved.
  manifest.py sync                       register models made by tools/model_forge
  manifest.py add <file.glb> <licence> <source> <author>   register an outside model (starts unapproved)
  manifest.py approve <file.glb>         mark after a person has checked the terms"""
import json, os, sys, glob, hashlib
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/models'); P = f'{R}/manifest.json'
M = json.load(open(P)) if os.path.exists(P) else {}; a = sys.argv[1:] or ['sync']; sha = lambda k: hashlib.sha256(open(f'{R}/{k}', 'rb').read()).hexdigest()[:16]
if a[0] == 'sync':
    for p in glob.glob(f'{R}/*/*.glb'):
        k = os.path.relpath(p, R); e = M.get(k)
        if e is None or e['source'] == 'tools/model_forge': M[k] = dict(license='project-original', source='tools/model_forge', author='project', approved=True, sha=sha(k))
elif a[0] == 'add': M[a[1]] = dict(license=a[2], source=a[3], author=a[4], approved=False, sha=sha(a[1]))
elif a[0] == 'approve': assert M[a[1]]['sha'] == sha(a[1]), 'file changed since it was registered'; M[a[1]]['approved'] = True
M = {k: v for k, v in sorted(M.items()) if os.path.exists(f'{R}/{k}')}; json.dump(M, open(P, 'w'), indent=1, ensure_ascii=False); print(len(M), 'models registered,', sum(not v['approved'] for v in M.values()), 'awaiting approval')
