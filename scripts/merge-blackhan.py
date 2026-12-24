"""Black Han Sans 유니코드 조각들에서 필요한 글자만 골라 하나의 woff2 로 합친다."""
import glob, os, sys, tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

chars = set(open(sys.argv[1], encoding="utf8").read()) | {chr(c) for c in range(0x20, 0x7F)}
need, parts, tmp = {ord(c) for c in chars}, [], tempfile.mkdtemp()
D = "node_modules/@fontsource/black-han-sans/files/"
files = [D + "black-han-sans-latin-400-normal.woff2"] + sorted(glob.glob(D + "black-han-sans-[0-9]*-400-normal.woff2"))
got = set()
for i, f in enumerate(files):
    font = TTFont(f)
    want = (set(font.getBestCmap()) & need) - got
    if not want:
        continue
    o = subset.Options(); o.layout_features = []; o.hinting = False; o.glyph_names = False; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=want); s.subset(font)
    for t in ("GSUB", "GPOS", "GDEF", "vhea", "vmtx", "VORG", "DSIG", "gasp"):
        if t in font: del font[t]
    font.flavor = None
    p = os.path.join(tmp, f"{i}.ttf"); font.save(p); parts.append(p); got |= want
m = Merger().merge(parts)
m.flavor = "woff2"; m.save(sys.argv[2])
print("black han sans:", len(got), "glyphs; hangul missing:", "".join(sorted(chr(c) for c in need - got if 0xAC00 <= c <= 0xD7A3)) or "none")
