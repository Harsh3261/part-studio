#!/usr/bin/env python3
# Makes pdffonts.js: the letters that drawings in a PDF are written with. Needs fonttools and brotli, and DejaVu Sans on this computer.
import base64, io, json, zlib, sys
from fontTools.ttLib import TTFont
from fontTools import subset
def pack(src, name, keep=None):
    f = TTFont(src); f.flavor = None
    o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.glyph_names = False; o.name_IDs = [0, 1, 2, 4, 6, 13, 14]; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'DSIG', 'FFTM', 'MATH', 'kern']
    s = subset.Subsetter(o); s.populate(unicodes=[u for u in f.getBestCmap() if keep is None or keep(u)]); s.subset(f); b = io.BytesIO(); f.save(b); f = TTFont(io.BytesIO(b.getvalue()))
    k = 1000 / f['head'].unitsPerEm; order = f.getGlyphOrder(); gid = {n: i for i, n in enumerate(order)}; h = f['hhea']; os2 = f['OS/2']; hd = f['head']
    return dict(name=name, map={chr(u): gid[n] for u, n in sorted(f.getBestCmap().items())}, w=[round(f['hmtx'][n][0] * k) for n in order], up=round(h.ascent * k), down=round(h.descent * k), cap=round(getattr(os2, 'sCapHeight', 700) * k), box=[round(v * k) for v in (hd.xMin, hd.yMin, hd.xMax, hd.yMax)], len=len(b.getvalue()), z=base64.b64encode(zlib.compress(b.getvalue(), 9)).decode())
R = lambda *r: (lambda u: any(a <= u <= b for a, b in r))
L = [pack('fonts/ibm-plex-sans-latin-400-normal.woff2', 'IBMPlexSans'), pack('fonts/ibm-plex-sans-latin-600-normal.woff2', 'IBMPlexSans-SemiBold'),
     pack('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'DejaVuSans', R((0x20, 0x7e), (0xa0, 0x17f), (0x218, 0x21b), (0x370, 0x3ff), (0x400, 0x45f), (0x2010, 0x2027), (0x2030, 0x203a), (0x2070, 0x209c), (0x20ac, 0x20ac), (0x2100, 0x2126), (0x2190, 0x21a8), (0x2200, 0x226b), (0x2295, 0x2299), (0x22a5, 0x22a5), (0x2300, 0x2335), (0x23e4, 0x23e5), (0x2460, 0x24ff), (0x25a0, 0x25cf), (0x2713, 0x2717)))]
open('pdffonts.js', 'w').write('// Letters for drawings in a PDF: IBM Plex Sans (SIL Open Font License, fonts/LICENSE-ibm-plex.txt) and DejaVu Sans (fonts/LICENSE-dejavu.txt), each cut down. Made by tools/make-pdf-fonts.py\nexport const FONTS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ';\n')
for f in L: print(f['name'], len(f['map']), 'letters', len(f['z']) // 1024, 'KB')
