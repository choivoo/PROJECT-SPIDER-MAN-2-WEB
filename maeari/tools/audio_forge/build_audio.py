"""Original score and sound effects, synthesised from scratch (no samples)."""
import os, numpy as np, soundfile as sf
from multiprocessing import Pool
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/audio'); R = 32000
f0 = lambda m: 440*2**((m-69)/12)
def env(n, a, d, p=2.2): t = np.arange(n)/R; return np.minimum(t/max(a, 1e-4), 1)*np.exp(-t*p/d)
def pluck(m, d, v=1.): n = int(R*d*1.6); t = np.arange(n)/R; f = f0(m); return v*sum(np.sin(2*np.pi*f*k*t*(1+.0004*k*k))*np.exp(-t*(1.6+k*1.3)/d)/k**1.25 for k in range(1, 8))*np.minimum(t/.004, 1)*.5
def flute(m, d, v=1.): n = int(R*(d+.18)); t = np.arange(n)/R; f = f0(m); ph = 2*np.pi*f*t+.12*np.sin(2*np.pi*5.1*t)*np.minimum(t/.4, 1)*1.6; e = np.minimum(t/.06, 1)*np.clip((d+.18-t)/.18, 0, 1); nz = np.random.default_rng(m).normal(size=n)*.018; return v*e*(np.sin(ph)+.22*np.sin(2*ph)+.07*np.sin(3*ph)+nz)*.42
def bell(m, d, v=1.): n = int(R*d*2.4); t = np.arange(n)/R; f = f0(m); return v*sum(a*np.sin(2*np.pi*f*q*t)*np.exp(-t*r/d) for q, a, r in ((.5, .3, .8), (1, 1, 1.2), (2.0, .5, 2), (2.76, .42, 2.8), (5.4, .2, 5)))*np.minimum(t/.003, 1)*.34
def pad(m, d, v=1.): n = int(R*(d+.6)); t = np.arange(n)/R; f = f0(m); e = np.minimum(t/.7, 1)*np.clip((d+.6-t)/.6, 0, 1); return v*e*sum(np.sin(2*np.pi*f*q*t+q)*a for q, a in ((1, .6), (1.004, .5), (2.003, .18), (.5, .35)))*.24
def drum(m, d, v=1.): n = int(R*.5); t = np.arange(n)/R; return v*(np.sin(2*np.pi*(f0(m)*t+9*(1-np.exp(-t*26))/2.6))*np.exp(-t*9))*.9
def shaker(m, d, v=1.): n = int(R*.09); t = np.arange(n)/R; x = np.random.default_rng(m).normal(size=n); return v*np.diff(x, prepend=0)*np.exp(-t*52)*.16
I = dict(p=pluck, f=flute, b=bell, a=pad, d=drum, s=shaker)
class Song:
    def __init__(s, bpm, beats): s.q = 60/bpm; s.L = int(R*s.q*beats); s.b = np.zeros((s.L, 2)); s.beats = beats
    def n(s, ins, beat, m, d, v=.5, pan=0.):
        w = I[ins](m, d*s.q, v); i = int(beat*s.q*R) % s.L; k = (i+np.arange(len(w))) % s.L   # wrap tails: seamless loop
        np.add.at(s.b, (k, 0), w*(1-max(pan, 0)*.7)); np.add.at(s.b, (k, 1), w*(1+min(pan, 0)*.7))
    def save(s, name, wet=.25):
        b = s.b.copy()
        for d, g in ((.137, .5), (.211, .4), (.307, .3), (.449, .2)): b += np.roll(s.b[:, ::-1], int(d*R), 0)*g*wet
        b = np.tanh(b/np.abs(b).max()*1.25)*.72; sf.write(f'{OUT}/{name}.ogg', b, R, format='OGG', subtype='VORBIS')
def melody(s, ins, start, notes, v, pan=0.):
    t = start
    for m, d in notes:
        if m: s.n(ins, t, m, d*.96, v, pan)
        t += d
def village():     # D major-ish pentatonic lilt, 6/8 feel
    s = Song(92, 48); C = [(50, 57, 62, 66), (47, 54, 62, 66), (43, 55, 59, 62), (45, 57, 61, 64), (50, 57, 62, 66), (52, 59, 62, 67), (43, 55, 59, 66), (45, 57, 62, 64)]
    for r in range(2):
        for i, c in enumerate(C):
            t = r*24+i*3; [s.n('a', t, m, 3, .3, (-.4, .4, 0, .2)[k]) for k, m in enumerate(c)]; [s.n('p', t+k*.5, c[[0, 1, 2, 3, 2, 1][k]]+(12 if k else 0), .9, .34, -.3) for k in range(6)]; s.n('d', t, 38, 1, .22); s.n('s', t+1, 5, 1, .5, .4); s.n('s', t+2, 6, 1, .4, .4)
    A = [(74, 1.5), (76, .5), (78, 1), (81, 2), (78, 1), (76, 1), (74, 1), (71, 1), (73, 2), (69, 1), (74, 1.5), (78, .5), (83, 1), (81, 1.5), (79, .5), (78, 1), (76, 1.5), (74, .5), (71, 1), (74, 3)]
    melody(s, 'f', 0, A, .42, .15); melody(s, 'b', 24, [(m and m+(0 if i % 3 else 12), d) for i, (m, d) in enumerate(A)], .22, -.2); melody(s, 'f', 24, [(0, 6), (69, 3), (0, 3), (66, 2), (69, 1), (0, 3), (71, 3), (69, 3)], .26, .4); s.save('village', .4)
def trail():       # striding G mixolydian
    s = Song(116, 64); C = [(43, 55, 59, 62), (41, 53, 57, 60), (48, 55, 60, 64), (43, 55, 59, 62), (40, 55, 59, 64), (45, 57, 60, 64), (41, 53, 57, 60), (50, 57, 60, 66)]
    for r in range(2):
        for i, c in enumerate(C):
            t = r*32+i*4; [s.n('a', t, m, 4, .22, (k-1.5)*.3) for k, m in enumerate(c)]; [s.n('p', t+k*.5, c[(0, 2, 3, 1, 2, 3, 1, 3)[k]]+(12 if k % 4 else 0), .7, .36, .3) for k in range(8)]
            for b, v in ((0, .55), (1.5, .3), (2, .42), (3.5, .28)): s.n('d', t+b, 36 if b != 2 else 43, 1, v)
            [s.n('s', t+k*.5, k, 1, .5 if k % 2 else .28, -.4) for k in range(8)]
    A = [(67, 1), (71, 1), (74, 1.5), (76, .5), (77, 2), (74, 1), (72, 1), (76, 1.5), (74, .5), (72, 1), (71, 1), (74, 4), (71, 1), (74, 1), (79, 1.5), (78, .5), (76, 2), (72, 1), (76, 1), (77, 1.5), (76, .5), (74, 1), (72, 1), (74, 2), (69, 1), (66, 1)]
    melody(s, 'f', 0, A, .46, .1); melody(s, 'p', 32, [(m+12, d) for m, d in A], .32, -.2); melody(s, 'f', 32, [(62, 4), (60, 4), (64, 4), (62, 4), (67, 4), (69, 4), (65, 4), (66, 4)], .28, .4); s.save('trail', .28)
def cave():        # sparse whole-tone drift
    s = Song(60, 32); r = np.random.default_rng(8)
    for i, c in enumerate([(38, 50, 57), (36, 48, 58), (41, 53, 56), (38, 50, 60)]*2): [s.n('a', i*4, m, 5, .5, (k-1)*.5) for k, m in enumerate(c)]
    for i in range(22): s.n('b', r.integers(0, 64)/2, int(r.choice([74, 77, 80, 81, 86, 89])), 1.6, r.uniform(.1, .3), r.uniform(-.8, .8))
    melody(s, 'f', 8, [(69, 3), (68, 1), (65, 4), (0, 4), (62, 2), (65, 2), (64, 4)], .22, .2); s.save('cave', .9)
def battle(boss=False):
    s = Song(148 if not boss else 126, 64); C = [(40, 52, 55, 59), (36, 48, 55, 60), (38, 50, 57, 62), (35, 47, 54, 63)] if not boss else [(38, 50, 53, 57), (34, 46, 53, 58), (39, 51, 55, 58), (33, 45, 52, 61)]
    for i in range(16):
        c = C[i % 4]; t = i*4; [s.n('a', t, m, 4, .22, (k-1.5)*.35) for k, m in enumerate(c)]; [s.n('p', t+k*.5, c[0]+(12 if k in (3, 6) else 0), .5, .55) for k in range(8)]; [s.n('p', t+k*.5+.25, c[1+(k*2+i) % 3]+12, .4, .28, .5 if k % 2 else -.5) for k in range(8)]
        for b, m, v in ((0, 34, .8), (1, 46, .4), (1.5, 34, .45), (2, 34, .7), (3, 46, .5), (3.5, 46, .3)): s.n('d', t+b, m, 1, v)
        [s.n('s', t+k*.5, k+20, 1, .7 if k % 2 else .4, .3) for k in range(8)]
    A = [(76, 1.5), (79, .5), (83, 1), (81, 1), (79, 1), (76, 1), (74, 2), (76, .5), (78, .5), (81, 1), (78, 1), (74, 1), (75, 1), (78, 1), (71, 2)] if not boss else [(69, 2), (74, 1), (77, 1), (76, 3), (74, 1), (70, 2), (75, 1), (79, 1), (73, 3), (0, 1)]
    for r in range(4): melody(s, 'fpfb'[r] if not boss else 'bfbf'[r], r*16, [(m and m+(12 if r == 3 else 0), d) for m, d in A], .44 if r != 3 else .26, (-.15, .2)[r % 2])
    s.save('boss' if boss else 'battle', .3)
def boss(): battle(True)
def fx():
    T = lambda d: np.arange(int(R*d))/R; rn = np.random.default_rng(1); W = lambda n, x: sf.write(f'{OUT}/sfx_{n}.wav', np.clip(x/max(np.abs(x).max(), 1e-6)*.7, -1, 1), R, subtype='PCM_16')
    seq = lambda L, g: (lambda N: [N.__setitem__(slice(int(i*g*R), int(i*g*R)+len(w)), N[int(i*g*R):int(i*g*R)+len(w)]+w) for i, w in enumerate(L)] and N)(np.zeros(int(R*g*len(L))+max(len(w) for w in L)))
    lp = lambda x, k: np.convolve(x, np.ones(k)/k, 'same')
    W('move', bell(88, .06)); W('ok', seq([bell(81, .1), bell(88, .16)], .05)); W('back', seq([bell(81, .1), bell(74, .14)], .05)); W('step', lp(rn.normal(size=int(R*.09)), 14)*np.exp(-T(.09)*48)); W('splash', lp(rn.normal(size=int(R*.3)), 6)*np.exp(-T(.3)*14))
    W('hit', lp(rn.normal(size=int(R*.25)), 5)*np.exp(-T(.25)*26)+np.sin(2*np.pi*(70*T(.25)+5*(1-np.exp(-T(.25)*30))))*np.exp(-T(.25)*13)*1.3); W('crack', seq([bell(93, .1), bell(97, .12), bell(90, .2)], .035)); W('open', seq([bell(m, .4) for m in (74, 81, 86, 93)], .06))
    W('breath', lp(rn.normal(size=int(R*.6)), 9)*np.sin(np.pi*T(.6)/.6)**2); W('string', seq([pluck(m, .3) for m in (69, 74, 78)], .05)); W('drum', drum(33, 1)+np.pad(drum(45, 1), (0, 0))*.4); W('glass', seq([bell(m, .15) for m in (98, 93, 101, 96)], .04)); W('deep', np.sin(2*np.pi*(62*T(.9)-18*T(.9)**2))*np.sin(np.pi*T(.9)/.9))
    W('heal', seq([bell(m, .3) for m in (74, 78, 81, 86, 90)], .08)); W('chord', seq([bell(62, .8)+np.pad(pluck(74, .5), (0, 10**6))[:len(bell(62, .8))], bell(69, .8), bell(78, .9)], .05)); W('tune', seq([bell(69, .6), bell(76, .8)], .2)); W('join', seq([bell(m, .5) for m in (69, 74, 78, 81, 86)], .11)); W('level', seq([bell(m, .3) for m in (74, 79, 83, 86)], .08)); W('faint', seq([pluck(m, .3) for m in (62, 58, 53)], .13))
    W('bell', bell(50, 2.2)+.35*np.pad(bell(51, 2.0), (0, 10**6))[:len(bell(50, 2.2))]); W('win', seq([bell(m, .4) for m in (74, 78, 81, 81, 86)], .14)); W('chest', seq([drum(45, 1), bell(81, .3), bell(86, .4)], .1))
if __name__ == '__main__':
    with Pool(4) as p: [x.get() for x in [p.apply_async(f) for f in (village, trail, cave, battle, boss, fx)]]
    print(len(os.listdir(OUT)), 'audio files')
