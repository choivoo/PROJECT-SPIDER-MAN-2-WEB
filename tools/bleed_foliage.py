"""잎 텍스처의 투명 픽셀에 주변 색을 번지게 해, 축소(mipmap)될 때 검은·흰 테두리가 생기지 않게 한다."""
import glob, os, numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex', 'fol')
for p in sorted(glob.glob(os.path.join(D, '*.webp'))):
    a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255; al = a[..., 3:]; w = (al > .5).astype(np.float32); pyr = [(a[..., :3] * w, w)]
    while pyr[-1][0].shape[0] > 1: c, k = pyr[-1]; n = c.shape[0] // 2; pyr.append((c.reshape(n, 2, n, 2, 3).mean((1, 3)), k.reshape(n, 2, n, 2, 1).mean((1, 3))))
    c, k = pyr[-1]; out = c / np.maximum(k, 1e-6)
    for c, k in reversed(pyr[:-1]): up = out.repeat(2, 0).repeat(2, 1); t = np.clip(k * 2, 0, 1); out = np.where(k > 0, c / np.maximum(k, 1e-6), up) * t + up * (1 - t)
    rgb = np.where(al > .5, a[..., :3], out); Image.fromarray((np.concatenate([rgb, al], -1) * 255 + .5).clip(0, 255).astype(np.uint8), 'RGBA').save(p, quality=88, method=6, exact=True); print(os.path.basename(p), os.path.getsize(p) // 1024, 'KB')
