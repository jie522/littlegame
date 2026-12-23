# 中城夜行的地圖:把 OpenStreetMap 的真實資料(台中七期)編成遊戲用的 assets/tc_map.json
# 資料來源:© OpenStreetMap contributors,以 ODbL 授權(https://www.openstreetmap.org/copyright);tc_map.json 是衍生資料庫,同樣以 ODbL 授權
# 用法:python3 tools/tc_map.py <overpass 的 out geom JSON> <assets 資料夾>
#   查詢範圍 24.1545,120.6335,24.1705,120.6525;單位是 0.1 公尺,x 往東、z 往南,原點在範圍中心
#   nodes [x, z, …];roads [{n:[節點編號…], w:路寬, c:等級 0~4, l:每個方向的車道, o:單行道, t:路名編號}];names;
#   b [{p:[x, z, …], h:高度, k:種類 0 大樓 1 商辦 2 透天厝 3 公共建築, r:1 是真實輪廓、0 是補上去的}];g 綠地;w 河;s 紅綠燈
import json, sys, math, random
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, polygonize
from shapely.strtree import STRtree
from shapely import affinity
E = json.load(open(sys.argv[1], encoding='utf-8'))['elements']
LAT, LON = 24.1625, 120.643; KX, KZ = 111320 * math.cos(math.radians(LAT)), 110574; HX, HZ = 940, 860
P = lambda g: ((g['lon'] - LON) * KX, -(g['lat'] - LAT) * KZ)
area = box(-HX, -HZ, HX, HZ); rnd = random.Random(404); q = lambda v: round(v * 10)
CLS = {'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 3, 'service': 4, 'primary_link': 1, 'secondary_link': 2}
nodes, idx, roads, names, lines = [], {}, [], [], []
for e in E:
    t = e.get('tags', {}); c = CLS.get(t.get('highway'))
    if c is None or e['type'] != 'way' or '陸橋' in t.get('name', '') or t.get('tunnel') == 'yes' or t.get('service') in ('parking_aisle', 'driveway', 'drive-through'): continue
    one = t.get('oneway') in ('yes', '1', '-1') or t.get('junction') == 'roundabout'; pts = list(zip(e['nodes'], map(P, e['geometry'])))
    if t.get('oneway') == '-1': pts.reverse()
    ln = int((t.get('lanes') or '0').split(';')[0]); per = (ln or [3, 2, 2, 1, 1][c] * (1 if one else 2)) / (1 if one else 2); per = max(1, min(4, round(per)))
    w = per * (1 if one else 2) * 3.3 + [1.6, 1.6, 1.4, 1.0, 0.4][c]
    if c >= 3: w = max(w, 7.6 if c == 3 else 6)
    name = t.get('name', ''); 
    if name and name not in names: names.append(name)
    run = []
    def flush():
        if len(run) > 1:
            ids = []
            for k, (x, z) in run:
                if k not in idx: idx[k] = len(nodes); nodes.append((x, z))
                ids.append(idx[k])
            roads.append(dict(n=ids, w=round(w, 1), c=c, l=per, o=int(one), t=names.index(name) if name else -1)); lines.append(LineString([p for _, p in run]))
    for k, (x, z) in pts:
        if abs(x) <= HX and abs(z) <= HZ: run.append((k, (x, z)))
        else: flush(); run = []
    flush()
# 只留下連得起來的路網
par = list(range(len(nodes)))
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for r in roads:
    for a, b in zip(r['n'], r['n'][1:]): par[find(a)] = find(b)
cnt = {}
for i in range(len(nodes)): cnt[find(i)] = cnt.get(find(i), 0) + 1
main = max(cnt, key=cnt.get); keep = [i for i, r in enumerate(roads) if find(r['n'][0]) == main]; roads = [roads[i] for i in keep]; lines = [lines[i] for i in keep]
road = unary_union([l.buffer(r['w'] / 2, cap_style=1) for l, r in zip(lines, roads)])
walk = unary_union([l.buffer(r['w'] / 2 + (3 if r['c'] < 3 else 1.4 if r['c'] == 3 else 0.5)) for l, r in zip(lines, roads)])
big = lambda g: max(g.geoms, key=lambda a: a.area) if isinstance(g, MultiPolygon) or g.geom_type == 'GeometryCollection' else g
def poly(e):
    if e['type'] == 'way': rs = [Polygon([P(g) for g in e['geometry']])] if len(e.get('geometry', [])) > 3 else []
    else: rs = list(polygonize(unary_union([LineString([P(g) for g in m['geometry']]) for m in e.get('members', []) if m.get('role') == 'outer' and len(m.get('geometry', [])) > 1] or [LineString([(0, 0), (0, 1)])])))
    rs = [r.buffer(0) for r in rs]; return big(unary_union(rs)) if rs else None
green, water = [], []
for e in E:
    t = e.get('tags', {})
    if t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'recreation_ground') or t.get('natural') == 'wood':
        g = poly(e); g = g and g.intersection(area).difference(walk)
        if g and not g.is_empty: green += [(a, 1 if t.get('leisure') == 'pitch' else 0) for a in (g.geoms if hasattr(g, 'geoms') else [g]) if a.geom_type == 'Polygon' and a.area > 60]
    if t.get('waterway') == 'river': water.append(LineString([P(g) for g in e['geometry']]).buffer(7).intersection(area))
wet = unary_union(water) if water else Polygon()
B = []
for e in E:
    t = e.get('tags', {})
    if 'building' not in t: continue
    g = poly(e)
    if g is None or g.is_empty: continue
    g = g.intersection(area)
    if g.is_empty: continue
    g = big(g.difference(walk).buffer(0))
    if g.is_empty or g.geom_type != 'Polygon' or g.area < 25: continue
    g = g.simplify(0.4)
    try: h = float(t['height'].split()[0])
    except Exception:
        lv = t.get('building:levels'); lv = float(lv.split(';')[0]) if lv else (rnd.choice([3, 4, 4, 5]) if g.area < 220 else rnd.randint(5, 12) if g.area < 1500 else rnd.randint(3, 7)); h = lv * 3.3 + 2
    k = 3 if t['building'] in ('public', 'government', 'civic', 'school', 'hospital', 'train_station', 'theatre') or t.get('amenity') else 2 if g.area < 220 and h < 22 else 0 if t['building'] in ('apartments', 'residential') or h > 70 and rnd.random() < 0.6 else 1
    B.append((g, h, k, 1))
real = len(B); solid = [b[0].buffer(2.5) for b in B]; tree = STRtree(solid); no = unary_union([walk, wet.buffer(4)] + [g.buffer(2) for g, _ in green]); 
from shapely.prepared import prep
nop = prep(no); newp = []; cell = {}
def near(g): x, z = g.centroid.x // 40, g.centroid.y // 40; return [p for a in (-1, 0, 1) for b in (-1, 0, 1) for p in cell.get((x + a, z + b), [])]
for l, r in sorted(zip(lines, roads), key=lambda a: -a[1]['c'] if a[1]['c'] == 3 else -1):  # 沿著巷弄補連棟透天厝
    if r['c'] == 4 or r['c'] < 2: continue
    off = r['w'] / 2 + (1.8 if r['c'] == 3 else 3.4)
    for side in (1, -1):
        s, hh, col = 2, rnd.randint(3, 5), 0
        while s < l.length - 4:
            w = rnd.uniform(4.6, 6.4); d = rnd.uniform(11, 16); a, b = l.interpolate(s), l.interpolate(min(l.length, s + w)); dx, dz = b.x - a.x, b.y - a.y; L = math.hypot(dx, dz) or 1; nx, nz = -dz / L * side, dx / L * side
            g = Polygon([(a.x + nx * off, a.y + nz * off), (b.x + nx * off, b.y + nz * off), (b.x + nx * (off + d), b.y + nz * (off + d)), (a.x + nx * (off + d), a.y + nz * (off + d))])
            gap = rnd.random() < 0.05
            if not gap and g.is_valid and area.contains(g) and L > w * 0.8 and not nop.intersects(g.buffer(-0.3)) and not any(solid[i].intersects(g) for i in tree.query(g)) and not any(p.intersection(g).area > 0.6 for p in near(g)):
                cell.setdefault((g.centroid.x // 40, g.centroid.y // 40), []).append(g); newp.append((g, hh * 3.2 + 1.5, 2, 0))
                if rnd.random() < 0.3: hh = max(2, min(6, hh + rnd.choice([-1, 1])))
            else: hh = rnd.randint(3, 5)
            s += w + (rnd.uniform(6, 26) if gap else 0.02)
B += newp
def ring(g): c = list(g.exterior.coords)[:-1]; a = sum(c[i][0] * c[(i + 1) % len(c)][1] - c[(i + 1) % len(c)][0] * c[i][1] for i in range(len(c))); c = c if a > 0 else c[::-1]; return [q(v) for p in c for v in p]
sig = []
for e in E:
    if e.get('tags', {}).get('highway') == 'traffic_signals' and e['id'] in idx and find(idx[e['id']]) == main: sig.append(idx[e['id']])
used = sorted({n for r in roads for n in r['n']}); re = {n: i for i, n in enumerate(used)}
for r in roads: r['n'] = [re[n] for n in r['n']]
out = dict(src='© OpenStreetMap contributors (ODbL)', hx=HX, hz=HZ, nodes=[q(v) for n in used for v in nodes[n]], roads=roads, names=names, b=[dict(p=ring(g), h=round(h, 1), k=k, r=r) for g, h, k, r in B], g=[dict(p=ring(g.simplify(0.6)), k=k) for g, k in green], w=[ring(g.simplify(1)) for g in (wet.geoms if hasattr(wet, 'geoms') else [wet]) if not g.is_empty], s=[re[n] for n in sig])
json.dump(out, open(sys.argv[2] + '/tc_map.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('節點', len(used), '路', len(roads), '路長km', round(sum(l.length for l in lines) / 1000, 1), '真實建築', real, '補的透天', len(newp), '綠地', len(green), '紅綠燈', len(sig), '最高', max(b[1] for b in B))
