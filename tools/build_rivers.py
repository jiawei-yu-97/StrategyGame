"""Build the separate ODbL river layer from an Overpass JSON extract.
Query: [out:json][timeout:90];way["waterway"="river"](29,103,35,109.8);out geom;
Save as dist/geo/riverways.json, then run this script with Shapely 2.
"""
import json
from pathlib import Path
from shapely import LineString, box, get_parts

source = json.loads(Path('dist/geo/riverways.json').read_text(encoding='utf8'))
assert not source.get('remark')
area = box(103, 29, 109.8, 35)
main = set('汉江 汉水 长江 嘉陵江 岷江 白龙江 涪江 沱江 渠江 乌江 渭河 泾河 大渡河 西汉水 青衣江 洮河 巴河 州河 任河 褒河 湑水河 牧马河'.split())
rows = []
for e in source['elements']:
    tags = e['tags']
    name = tags.get('name:zh') or tags.get('name') or '未命名河道'
    points = [(p['lon'], p['lat']) for p in e['geometry']]
    for line in get_parts(LineString(points).intersection(area)):
        if line.geom_type != 'LineString' or line.is_empty:
            continue
        coords = []
        for x, y in line.simplify(.00045).coords:
            coords.extend((round((x-103)*360, 1), round((35-y)*360, 1)))
        rows.append([1 if name in main else 2, name, coords])
header = '// © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright\n'
header += '// Clipped and simplified; source ' + source['osm3s']['timestamp_osm_base'] + '\n'
Path('rivers.js').write_text(header+'window.RIVERS='+json.dumps(rows, ensure_ascii=False, separators=(',',':'))+';\n', encoding='utf8')
print(len(rows),sum(t==1 for t,_,_ in rows))
