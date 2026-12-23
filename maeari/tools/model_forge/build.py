"""python3 build.py [creatures|people|props] [name...]  - regenerate GLB assets in parallel."""
import sys, os
from multiprocessing import Pool
import people, creatures, props
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/models')
MODS = {'people': (people, people.CAST), 'creatures': (creatures, creatures.SPEC), 'props': (props, props.SPEC)}
def job(a): return a, MODS[a[0]][0].make(a[1], OUT)
if __name__ == '__main__':
    kinds = [a for a in sys.argv[1:] if a in MODS] or list(MODS); names = [a for a in sys.argv[1:] if a not in MODS]
    with Pool(max(1, min(4, os.cpu_count() or 1))) as p:
        for a, n in p.imap_unordered(job, [(k, m) for k in kinds for m in MODS[k][1] if not names or m in names]): print(f'{a[0]}/{a[1]}: {n} tris', flush=True)
