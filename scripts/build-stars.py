"""Pack the Yale Bright Star Catalogue into public/data/stars.bin.

Source: Hoffleit & Warren, The Bright Star Catalogue, 5th Revised Ed.,
http://tdc-www.harvard.edu/catalogs/bsc5.html (bsc5.dat, decompressed).
Usage: python scripts/build-stars.py path/to/bsc5.dat
Record layout is documented in lib/stars.ts.
"""
import struct
import sys

stars = []
for line in open(sys.argv[1], encoding="latin-1"):
    line = line.rstrip("\n").ljust(197)
    ra, de, vmag, bv = line[75:83], line[83:90], line[102:107], line[109:114]
    if not ra.strip() or not vmag.strip():
        continue  # a few entries (novae, non-stellar objects) have no position or magnitude
    ra_deg = (int(ra[0:2]) + int(ra[2:4]) / 60 + float(ra[4:8]) / 3600) * 15
    dec_deg = (-1 if de[0] == "-" else 1) * (int(de[1:3]) + int(de[3:5]) / 60 + int(de[5:7]) / 3600)
    bv_val = float(bv) if bv.strip() else 0.6
    stars.append((round(ra_deg * 100) % 36000, round(dec_deg * 100), round(float(vmag) * 100), round(bv_val * 1000)))

stars.sort(key=lambda s: s[2])  # brightest first
with open("public/data/stars.bin", "wb") as f:
    for s in stars:
        f.write(struct.pack("<Hhhh", *s))
print(f"{len(stars)} stars written")
