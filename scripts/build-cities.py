"""Pack the GeoNames city list into public/data/cities.json, for finding a place by name.

Source: GeoNames (https://www.geonames.org), CC BY 4.0. From
https://download.geonames.org/export/dump/ take cities15000.zip (unzipped),
countryInfo.txt and admin1CodesASCII.txt.
Usage: python scripts/build-cities.py path/to/geonames-folder

Kept: every place of at least MIN_POPULATION people, and every capital.
Each entry is [name, region, country, latitude, longitude], largest first,
so the first match for a name is the one most people mean. Two decimals of
a degree (about a kilometre) is far finer than a pass prediction needs.
"""
import json
import os
import sys

MIN_POPULATION = 100_000

folder = sys.argv[1]
countries = {}
for line in open(os.path.join(folder, "countryInfo.txt"), encoding="utf-8"):
    if line.startswith("#"):
        continue
    f = line.rstrip("\n").split("\t")
    countries[f[0]] = f[4]

regions = {}
for line in open(os.path.join(folder, "admin1CodesASCII.txt"), encoding="utf-8"):
    code, name = line.rstrip("\n").split("\t")[:2]
    regions[code] = name

cities = []
for line in open(os.path.join(folder, "cities15000.txt"), encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    name, lat, lon, feature, country, admin1, population = f[1], f[4], f[5], f[7], f[8], f[10], int(f[14] or 0)
    if population < MIN_POPULATION and feature != "PPLC":
        continue
    region = regions.get(f"{country}.{admin1}", "")
    cities.append((population, [name, region if region != name else "", countries.get(country, country), round(float(lat), 2), round(float(lon), 2)]))

cities.sort(key=lambda c: -c[0])
with open("public/data/cities.json", "w", encoding="utf-8") as out:
    json.dump([c[1] for c in cities], out, ensure_ascii=False, separators=(",", ":"))
print(f"{len(cities)} places written")
