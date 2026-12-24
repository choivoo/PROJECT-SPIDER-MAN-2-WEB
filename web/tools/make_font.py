"""화면에 실제로 쓰는 글자만 담은 제목용 글꼴(Black Han Sans, OFL)을 만듭니다.
   사용: python tools/make_font.py <@fontsource/black-han-sans 패키지 폴더>"""
import glob, os, re, sys, tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

web = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = "".join(open(p, encoding="utf-8").read() for p in [web + "/index.html", *glob.glob(web + "/src/*.js")])
need = {ord(c) for c in re.sub(r"[^가-힣]", "", text)} | set(range(0x20, 0x7F)) | {0xB0, 0x2190, 0x2191, 0x2192, 0x2193}
tmp, parts, have = tempfile.mkdtemp(), [], set()
for i, path in enumerate(sorted(glob.glob(sys.argv[1] + "/files/*-400-normal.woff2"))):
    font = TTFont(path)
    use = (need & set(font.getBestCmap())) - have
    if not use:
        continue
    have |= use
    s = subset.Subsetter(subset.Options(layout_features=[], hinting=False, notdef_outline=True))
    s.populate(unicodes=use); s.subset(font)
    font.flavor = None
    parts.append(f"{tmp}/{i}.ttf"); font.save(parts[-1])
out = Merger().merge(parts)
out.flavor = "woff2"
out.save(web + "/public/display.woff2")
print(len(have), "글자,", os.path.getsize(web + "/public/display.woff2"), "bytes, 없는 글자:", "".join(map(chr, sorted(need - have))))
