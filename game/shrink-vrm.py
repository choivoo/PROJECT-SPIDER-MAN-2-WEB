"""Makes the web copy of the avatar: same model, textures re-encoded as WebP so phones download less.  usage: shrink-vrm.py in.vrm out.vrm"""
import io, json, struct, sys
from PIL import Image
d = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + n]); B = d[28 + n:]; V = J['bufferViews']; img = {im['bufferView']: im for im in J['images']}; out = bytearray(); a = b = 0
for i, v in enumerate(V):
    q = B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    if i in img:
        im = Image.open(io.BytesIO(q)); f = io.BytesIO(); im.save(f, 'WEBP', quality=90, method=6, alpha_quality=95); a += len(q)
        if f.tell() < len(q): q = f.getvalue(); img[i]['mimeType'] = 'image/webp'
        b += len(q)
    out += b'\0' * (-len(out) % 4); v['byteOffset'] = len(out); v['byteLength'] = len(q); out += q
out += b'\0' * (-len(out) % 4); J['buffers'][0]['byteLength'] = len(out); j = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(out), len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + bytes(out)); print(f'textures {a/1e6:.1f} -> {b/1e6:.1f} MB, file {len(d)/1e6:.1f} -> {(28+len(j)+len(out))/1e6:.1f} MB')
