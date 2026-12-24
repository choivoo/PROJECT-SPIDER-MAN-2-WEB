"""Lifts the ornamental motifs off the character sheet as crisp, upscaled alpha masks."""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, label

K = 2720 / 2000  # sheet pixels per layout unit


def crops(sheet):
    im = Image.open(sheet).convert('RGB')
    def c(x0, y0, x1, y1, s):
        a = im.crop([int(v * K) for v in (x0, y0, x1, y1)]); return a.resize((int(a.width * s), int(a.height * s)), Image.LANCZOS)
    return dict(front=c(55, 165, 400, 910, 2), back=c(405, 165, 745, 910, 2), left=c(770, 165, 1010, 910, 2), face=c(1600, 165, 1970, 610, 3), chest=c(675, 950, 1340, 1105, 2))


def crisp(m, up=6, blur=1.2, lo=.35, hi=.65, minarea=60):
    m = zoom(np.clip(m, 0, 1), up, order=3); m = gaussian_filter(m, blur * up / 2)
    b = m > (lo + hi) / 2; l, n = label(b)
    if n:
        a = np.bincount(l.ravel()); keep = a >= minarea * up; keep[0] = True; m = np.where(keep[l], m, 0)
    return np.clip((m - lo) / (hi - lo), 0, 1)


def run(sheet, out):
    os.makedirs(out, exist_ok=True); C = {k: np.asarray(v).astype(float) / 255 for k, v in crops(sheet).items()}
    def reg(n, x0, y0, x1, y1): return C[n][y0:y1, x0:x1]
    lum = lambda a: a @ [.3, .59, .11]
    def save(n, m, **k): 
        r = crisp(m, **k); Image.fromarray((r * 255).astype(np.uint8)).save(f'{out}/{n}.png'); print(n, r.shape, round(float(r.mean()), 3))
    ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
    # gold on dark: warm and bright
    gold = lambda a: ramp(lum(a), .30, .48) * ramp(a[..., 0] - a[..., 2], .06, .16)
    a = reg('back', 330, 425, 606, 668); hp = lum(a) - gaussian_filter(lum(a), 9); g = np.maximum(gold(a), ramp(hp, .02, .06) * ramp(a[..., 0] - a[..., 2], .05, .10)); g[:, :14] = 0; g[:, -14:] = 0; g = np.maximum(g, g[:, ::-1]); save('back_embroidery', g, minarea=40)
    a = reg('back', 308, 1085, 408, 1220); m = gold(a) * ramp(a[..., 1] - a[..., 2], .02, .08); save('panel_corner', m)
    a = reg('front', 496, 945, 612, 1133); m = np.maximum(gold(a), ramp(lum(a) - gaussian_filter(lum(a), 8), .03, .08)) * ramp(a[..., 1] - a[..., 2], .01, .05); m[:, 95:][150:] *= 0; m[:20] = 0; save('lion', m, minarea=50)
    a = reg('front', 366, 950, 462, 1128); save('flame_front', ramp(lum(a), .235, .30))
    a = reg('front', 72, 1235, 180, 1530); l = lum(a); m = ramp(l, .245, .315) * (l < .55); m[:60, :40] = 0; save('flame_tail', m, minarea=200)
    a = reg('front', 262, 768, 336, 1168); b = a[..., 2] - a[..., 0]; save('strap_front', ramp(lum(a) - gaussian_filter(lum(a), 7), .015, .06) * ramp(b, .05, .10) * (lum(a) < .7), blur=.8, minarea=15)
    a = reg('back', 176, 1345, 242, 1540); b = a[..., 2] - a[..., 0]; save('strap_back', ramp(b, .10, .2) * ramp(lum(a), .22, .32) * (lum(a) < .7), blur=.8, minarea=15)
    a = reg('left', 226, 888, 292, 1040); save('sleeve_flame', ramp(a[..., 0] - a[..., 1], .16, .32), minarea=20)
    a = reg('face', 1020, 1300, 1270, 1520); m = ramp(a[..., 0] - a[..., 1], .11, .22); m[:115, 130:] = 0; m[:35] = 0; m[:, :6] = 0; save('vine_upper', m, up=4, blur=.9)
    a = reg('face', 1125, 1580, 1300, 1800); save('vine_lower', ramp(a[..., 0] - a[..., 1], .18, .34), up=4)
    # tattoo: solid red flame and thin orange linework, face close-up; linework mirrored from the unobstructed half
    a = reg('face', 505, 1400, 985, 1800); red = ramp(a[..., 0] - a[..., 1], .34, .46) * ramp(.60 - a[..., 1], 0, .10); red[:62] = 0; red[345:, :] *= 0
    save('tattoo_red', red, up=4)
    g = a[..., 1] * .5 + a[..., 2] * .5; ln = ramp(gaussian_filter(g, 10) - g, .03, .085) * (1 - gaussian_filter(np.clip(red * 3, 0, 1), 2.5)) * ramp(g, .35, .5); ln[:50] = 0; ln[245:, :50] = 0; ln[262:] = 0
    h = ln.shape[1] // 2; mir = ln.copy(); mir[:, h:] = ln[:, :h][:, ::-1]; save('tattoo_line', mir, up=4, blur=.6, minarea=25)


if __name__ == '__main__': run(sys.argv[1], sys.argv[2])
