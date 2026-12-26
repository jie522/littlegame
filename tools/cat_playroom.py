# 貓咪日常的第三個房間:貓咪遊戲室。工具函式、盆栽和匯出都跟 cat_room.py 共用
# 用法:python tools/cat_playroom.py <輸出資料夾>  → cat_playroom.bin
# 會動的部分(球、跑輪、隧道、跳床的布、軌道球、毛球)在 catplay.js,位置要一起改
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cat_room.py'), encoding='utf8').read(); cut = lambda a, b=None: src[src.index(a):src.index(b) if b else None]
exec(cut('import bpy', '# ---- 房間外殼')); exec(cut('def plant(', "plant(5.95"))
for k in 'mu1 mu2 mu3 rb1 rb2 rb3 rb4 rb5 sun cact cact2 mat1 pink pic1 pic2 pic3 pic4 pic5 pic6'.split(): M[k] = mat(k, '#ffffff')
random.seed(11); R5 = ['rb1', 'rb2', 'rb3', 'rb4', 'rb5']; T = 6.28319
X0, X1, Z0, Z1, HT = -7., 9.4, -5.2, 9.4, 9.2; WZ0, WZ1, WY0, WY1 = -2.0, 5.2, .22, 7.7
def ball(x, y, z, r, m, k=(1, 1, 1), n=0, u=20, v=14, amp=0): return grid(lambda a, b: (lambda p: (x + p[0] * r * k[0], y + p[1] * r * k[1], z + p[2] * r * k[2]))((lambda d: [c * (1 + amp * noise.noise(Vector(d) * 2.2 + Vector((n, n, n)))) for c in d])((math.cos(a * T) * math.sin(b * math.pi), math.cos(b * math.pi), math.sin(a * T) * math.sin(b * math.pi)))), u, v, m, 'b', flip=True)
rope = lambda P, r, m, cyc=False: tube([B(*p) for p in P], r, m, cyc=cyc)
# ---- 外殼:跟客廳一樣大,左邊也是落地窗
grid(lambda u, v: (X0 + (X1 - X0) * u, 0, Z1 + (Z0 - Z1) * v), 4, 4, 'floor', 'a', False)
wl = lambda f, m='wall': grid(f, 4, 4, m, 'c', False)
wl(lambda u, v: (X0 + (X1 - X0) * u, HT * v, Z0)); wl(lambda u, v: (X1, HT * v, Z0 + (Z1 - Z0) * u)); wl(lambda u, v: (X0 + (X1 - X0) * u, HT, Z0 + (Z1 - Z0) * v), 'ceil')
for (a, b, c, d) in ((Z1, WZ1, 0, HT), (WZ0, Z0, 0, HT), (WZ1, WZ0, 0, WY0), (WZ1, WZ0, WY1, HT)): wl(lambda u, v, a=a, b=b, c=c, d=d: (X0, c + (d - c) * v, a + (b - a) * u))
box((X0 + X1) / 2, .2, Z0 + .05, X1 - X0, .4, .1, 'wain', 'c'); box(X1 - .05, .2, (Z0 + Z1) / 2, .1, .4, Z1 - Z0, 'wain', 'c')
for a, b in ((Z0, WZ0), (WZ1, Z1)): box(X0 + .05, .2, (a + b) / 2, .1, .4, b - a, 'wain', 'c')
fr = lambda y, z, h, d: box(X0 - .02, y, z, .2, h, d, 'wain', 'c'); cy, cz = (WY0 + WY1) / 2, (WZ0 + WZ1) / 2
for y in (WY0, WY1): fr(y, cz, .16, WZ1 - WZ0 + .3)
for z in (WZ0, WZ0 + 2.4, WZ0 + 4.8, WZ1): fr(cy, z, WY1 - WY0, .14)
fr(WY1 - 1.7, cz, .1, WZ1 - WZ0); box(-8.3, .02, cz, 2.4, .06, 9.4, 'sisal', 'a', bev=0)
for y, h in ((2.55, .13), (.42, .08)): box(-9.25, y, cz, .13, h, 9.4, 'wain', 'c')
for i in range(20): cyl(-9.25, 1.45, cz - 4.5 + i * .474, .035, 2.1, 'wain', v=8, bev=0)
plant(-8.55, .05, -.9, 1.15, 10, 'leaf', 'pot'); plant(-8.7, .05, 4.3, .95, 9, 'leaf2', 'k3')
for z0, z1 in ((WZ0 - 1.2, WZ0 + .3), (WZ1 - .3, WZ1 + 1.2)): grid(lambda u, v, a=z0, b=z1: (X0 + .42 + .13 * math.sin(u * 40) * (.6 + .4 * v), .1 + v * 8.1, a + (b - a) * u), 100, 6, 'curt', 'b')
box(X0 + .42, 8.25, cz, .1, .1, 10.2, 'wood', 'b')
# ---- 牆上的畫:天空、彩虹、山坡、雲(薄薄一層,跟牆同一個編號,不描邊)
def hill(side, a, b, m, dp, f):  # side 0 後牆(沿 x)、1 右牆(沿 z)
    P_ = (lambda s, y: (s, y, Z0 + dp)) if side == 0 else (lambda s, y: (X1 - dp, y, s)); grid(lambda u, v: P_(a + (b - a) * u, .3 + (f(a + (b - a) * u) - .3) * v), 90, 1, m, 'c', False)
def disc(side, s, y, r, m, dp, k=1., n=40): P_ = (lambda p, q: (p, q, Z0 + dp)) if side == 0 else (lambda p, q: (X1 - dp, q, p)); grid(lambda u, v: P_(s + r * v * math.cos(u * T), y + r * k * v * math.sin(u * T)), n, 1, m, 'c', False)
def cloud(side, s, y, r, dp=.03):
    for dx, dy, q in ((0, 0, 1), (-.95, -.22, .72), (.95, -.18, .78), (.35, .42, .7), (-1.6, -.42, .4), (1.65, -.4, .42)): disc(side, s + dx * r, y + dy * r, r * q, 'cream', dp, .78)
for i, m in enumerate(R5): grid(lambda u, v, r=4.0 - i * .36: (1.0 + (r - .36 * v) * math.cos(u * math.pi), 3.3 + (r - .36 * v) * math.sin(u * math.pi), Z0 + .012), 70, 1, m, 'c', False)
disc(0, 6.2, 7.3, .62, 'sun', .012); [grid(lambda u, v, a=a: (6.2 + math.cos(a) * (.78 + .26 * v) - math.sin(a) * .055 * (u - .5) * 2, 7.3 + math.sin(a) * (.78 + .26 * v) + math.cos(a) * .055 * (u - .5) * 2, Z0 + .012), 1, 1, 'sun', 'c', False) for a in [i * T / 12 for i in range(12)]]
hill(0, X0, X1, 'mu1', .018, lambda s: 3.0 + .75 * math.sin(s * .62 + 1.1) + .2 * math.sin(s * 1.7)); hill(0, X0, X1, 'mu2', .026, lambda s: 2.0 + .55 * math.sin(s * .8 + 3.4) + .12 * math.sin(s * 2.3)); hill(0, X0, X1, 'mu3', .034, lambda s: 1.15 + .3 * math.sin(s * .95 + .4))
hill(1, Z0, Z1, 'mu1', .018, lambda s: 2.9 + .7 * math.sin(s * .62 + 2.6) + .2 * math.sin(s * 1.7)); hill(1, Z0, Z1, 'mu2', .026, lambda s: 1.9 + .5 * math.sin(s * .8 + .6)); hill(1, Z0, Z1, 'mu3', .034, lambda s: 1.1 + .28 * math.sin(s * .95 + 2))
cloud(0, -2.7, 3.55, .62); cloud(0, 4.75, 3.6, .62); cloud(0, 7.9, 5.5, .55); cloud(0, -5.0, 7.6, .5); cloud(1, -2.9, 5.9, .62); cloud(1, 6.9, 7.1, .55)
for x, y in ((5.3, 1.55), (5.75, 1.9), (-1.0, 2.0), (8.3, 1.8), (7.9, 1.45)): [disc(0, x + .09 * math.cos(a), y + .09 * math.sin(a), .065, 'cream', .038, n=12) for a in [i * T / 5 for i in range(5)]]; disc(0, x, y, .05, 'sun', .042, n=12)
for z, y, m in ((-1.6, 4.3, 'rb1'), (6.75, 5.75, 'rb5')):  # 右牆的熱氣球
    disc(1, z, y, .62, m, .046, 1.12); disc(1, z, y, .3, 'cream', .052, 2.3); box(X1 - .06, y - 1.16, z, .05, .24, .34, 'wood', bev=.02); [rope([(X1 - .05, y - .5, z + s * .34), (X1 - .05, y - 1.05, z + s * .14)], .012, 'wood') for s in (-1, 1)]
# ---- 圓地毯:彩虹圈
RX, RZ = .35, .75
for k, y, m in ((1, .020, 'rug2'), (.93, .025, 'rug4'), (.80, .029, 'rug3'), (.70, .032, 'rug4'), (.52, .035, 'rug')): cyl(RX, y / 2, RZ, 3.3 * k, y, m, 'a', v=120, bev=0)
# ---- 靠牆的長椅:三個貓洞,上面有軟墊(面高 1.26)
bx, bz, bh = 1.35, -3.95, 1.06; box(bx, bh / 2 + .02, bz, 6.3, bh - .04, 1.96, 'cream', bev=.09, seg=3); box(bx, .06, bz + .02, 6.1, .12, 1.9, 'wood')
for i, m in enumerate(('rb5', 'rb3', 'rb1')): cushion(bx - 2.1 + i * 2.1, 1.14, bz + .02, 2.06, .24, 1.94, m, 1, r=.11, bulge=.012, n=16, seed=i, pipe=False)
for i, m in enumerate(('rb1', 'rb5', 'rb3')):
    hx = bx - 2.1 + i * 2.1; o = cyl(hx, .56, bz + .985, .4, .03, 'soil', v=40, bev=0); o.rotation_euler = (math.pi / 2, 0, 0); rope([(hx + .42 * math.cos(a), .56 + .42 * math.sin(a), bz + 1.0) for a in [j * T / 40 for j in range(40)]], .055, m, True)
    for s in (-1, 1): grid(lambda u, v, s=s, hx=hx: (hx + s * (.2 + .13 * (u - .5) * 2 * (1 - v)) + s * .05 * v, .98 + .17 * v, bz + 1.0 + .02 * math.sin(u * 3.14)), 6, 4, m, 'b')
# ---- 雲朵層板和吊橋
def shelf(x, y, m):
    for dx, dz, r in ((0, 0, .56), (-.5, -.06, .42), (.5, -.06, .42), (.24, .14, .44), (-.24, .14, .44)): cyl(x + dx, y - .13, -4.62 + dz, r, .14, 'cream', v=36, bev=.05)
    cyl(x, y - .035, -4.58, .54, .09, m, v=40, bev=.04); [tube([B(x + s * .42, y - .9, Z0 + .04), B(x + s * .42, y - .24, -4.72)], .045, 'wood', cyc=False) for s in (-1, 1)]
for x, y, m in ((4.0, 2.55, 'rb4'), (2.6, 3.6, 'rb5'), (-.6, 3.6, 'rb2'), (-2.2, 4.3, 'rb1')): shelf(x, y, m)
sag = lambda t: 3.55 - .30 * math.sin(math.pi * t)
for i in range(11): t = (i + .5) / 11; o = box(2.15 - 2.3 * t, sag(t) - .05, -4.6, .17, .07, .96, 'wood', bev=.02); o.rotation_euler = (0, -.30 * math.pi / 2.3 * math.cos(math.pi * t) * -1, 0)
for z in (-5.03, -4.17):
    rope([(2.2 - 2.4 * i / 20, sag(i / 20) + .48 + .02 * math.sin(i), z) for i in range(21)], .032, 'sisal'); rope([(2.2 - 2.4 * i / 20, sag(i / 20) - .06, z) for i in range(21)], .026, 'sisal')
    for i in range(12): t = i / 11; rope([(2.2 - 2.4 * t, sag(t) - .05, z), (2.2 - 2.4 * t, sag(t) + .48, z)], .014, 'sisal')
    for x, y in ((2.2, 3.55), (-.2, 3.55)): cyl(x, y + .22, z, .05, .7, 'wood'); ball(x, y + .62, z, .085, 'rb3')
# ---- 角落的大樹:樹幹、三片圓墊、樹葉到天花板
rope([(-4.75, 0, -4.35), (-4.68, 1.6, -4.3), (-4.8, 3.4, -4.35), (-4.65, 5.2, -4.3), (-4.75, 7.2, -4.25)], .36, 'wood'); [rope([(-4.75, .5, -4.35), (-4.75 + math.cos(a) * .55, .1, -4.35 + math.sin(a) * .5), (-4.75 + math.cos(a) * .85, .02, -4.35 + math.sin(a) * .72)], .13, 'wood') for a in (.3, 1.4, 2.6, 5.6)]
for x, z, h, r, m in ((-3.98, -3.2, 1.86, .66, 'mu3'), (-5.25, -4.0, 3.27, .8, 'mu2'), (-3.95, -4.0, 4.87, .85, 'mu1')):
    cyl(x, h - .16, z, r, .12, 'wood', v=40, bev=.03); cyl(x, h - .05, z, r * .93, .11, m, v=40, bev=.05); rope([(-4.75, h - .75, -4.35), (x * .6 - 4.75 * .4, h - .4, z * .6 - 4.35 * .4), (x, h - .2, z)], .1, 'wood')
tube([B(-3.96, .05, -3.2), B(-3.96, .9, -3.2), B(-3.98, 1.68, -3.2)], .2, 'sisal', cyc=False); cyl(-3.96, .06, -3.2, .5, .1, 'wood', v=36)
for i, (x, y, z, r) in enumerate(((-4.9, 7.9, -4.1, 1.35), (-3.6, 7.5, -4.3, 1.0), (-6.0, 7.2, -4.2, .95), (-4.6, 7.1, -3.3, .95), (-5.6, 8.3, -3.5, 1.0), (-3.8, 8.3, -3.6, .95))): ball(x, y, z, r, 'leaf' if i % 2 else 'leaf2', n=i * 3.1, u=30, v=20, amp=.22, k=(1, .85, 1) if z > -4.15 else (1, .85, .8))
for x, y, z in ((-3.35, 6.75, -3.55), (-4.35, 6.3, -2.7), (-5.5, 6.45, -3.4), (-3.0, 7.4, -3.5)): ball(x, y, z, .15, 'rb1'); rope([(x, y + .12, z), (x + .02, y + .3, z)], .015, 'wood')
# ---- 球池:一段一段顏色的軟圍牆,底下先鋪一層球
px, pz, N = 6.6, 1.6, 10
for i in range(N):
    def wall(u, v, a0=i / N * T): a = a0 + u * T / N; q = v * T; e = .035 * math.sin(u * math.pi) ** .5; return (px + (1.62 + (.14 + e) * math.cos(q)) * math.cos(a), .38 + (.37 + e) * math.sin(q) * (1 if math.sin(q) > 0 else 1.02), pz + (1.62 + (.14 + e) * math.cos(q)) * math.sin(a))
    grid(wall, 14, 20, R5[i % 5] if i % 2 else 'cream', 'b', flip=False)
cyl(px, .07, pz, 1.55, .1, 'rb5', v=60, bev=0)
for i in range(46): r = 1.32 * math.sqrt((i + .5) / 46); a = i * 2.39996; ball(px + r * math.cos(a), .3 + random.uniform(-.03, .03), pz + r * math.sin(a), .2, R5[i % 5], u=12, v=8)
# ---- 跑輪的架子、跳床的框、軌道塔
wx, wz = 6.7, -3.75; box(wx, .1, wz, 2.3, .16, 1.5, 'wood', bev=.05); [rope([(wx + s * .85, .14, wz - .62), (wx, 1.82, wz - .66)], .085, 'wood') for s in (-1, 1)]; o = cyl(wx, 1.82, wz - .6, .2, .22, 'rb3', v=30); o.rotation_euler = (math.pi / 2, 0, 0); [box(wx + s * .78, .23, wz + .55, .3, .12, .3, 'rb3', bev=.04) for s in (-1, 1)]
tx, tz = -5.0, 3.7; rope([(tx + 1.0 * math.cos(a), .4, tz + 1.0 * math.sin(a)) for a in [i * T / 48 for i in range(48)]], .085, 'rb5', True); [cyl(tx + .98 * math.cos(a), .18, tz + .98 * math.sin(a), .05, .36, 'wood') for a in [i * T / 6 + .3 for i in range(6)]]
kx, kz = 3.0, 2.3
for r, y, m in ((.56, .06, 'rb5'), (.45, .26, 'rb3'), (.34, .46, 'rb1')):
    cyl(kx, y, kz, r, .07, m, v=44, bev=.025); rope([(kx + r * math.cos(a), y + .08, kz + r * math.sin(a)) for a in [i * T / 44 for i in range(44)]], .035, m, True); cyl(kx, y + .08, kz, r - .19, .15, 'cream', v=40, bev=.02)
ball(kx, .66, kz, .13, 'rb4'); [grid(lambda u, v, s=s: (kx + s * (.045 + .05 * (u - .5) * 2 * (1 - v)) + s * .03 * v, .76 + .1 * v, kz), 4, 3, 'rb4', 'b') for s in (-1, 1)]
# ---- 仙人掌抓柱
def cactus(x, z, h, r, arms):
    cyl(x, .09, z, r * 1.75, .16, 'sisal', v=40, bev=.05)
    def body(u, v, x=x, z=z, h=h, r=r): a = u * T; t = min(1, v / .8); q = max(0, (v - .8) / .2); R_ = r * (1 + .055 * math.cos(a * 11)) * math.sqrt(max(0, 1 - q * q)); return (x + R_ * math.cos(a), .15 + (h - .15 - r) * t + r * q, z + R_ * math.sin(a))
    grid(body, 88, 26, 'cact', 'b', flip=True); rope([(x + math.cos(i * T / 26) * (r + .025), .55 + i * .0052, z + math.sin(i * T / 26) * (r + .025)) for i in range(0, 26 * 6)], .055, 'sisal')
    for s, y, l in arms: rope([(x + s * r * .8, y, z), (x + s * (r + .28), y + .02, z), (x + s * (r + .34), y + .2, z), (x + s * (r + .34), y + l, z)], .13, 'cact'); ball(x + s * (r + .34), y + l, z, .135, 'cact'); ball(x + s * (r + .34), y + l + .15, z, .09, 'pink')
    [ball(x + .11 * math.cos(a), h + .05, z + .11 * math.sin(a), .1, 'pink', k=(1, .6, 1)) for a in [i * T / 5 for i in range(5)]]; ball(x, h + .1, z, .065, 'sun')
cactus(8.35, 5.75, 2.3, .34, ((-1, 1.35, .45), (1, 1.1, .4))); cactus(8.45, 7.35, 1.3, .25, ()); plant(8.75, 0, 8.8, .55, 9, 'leaf2', 'k3', 1.1)
# ---- 熱氣球吊燈、天花板的雲、星星、小燈串、三角旗
lx, lz = 6.0, -1.4; grid(lambda u, v: (lx + .92 * math.sin(v * math.pi * .86) ** .9 * (1 + .03 * math.cos(u * T * 8)) * math.cos(u * T), 5.95 + 1.0 * math.cos(v * math.pi * .86) - .12 * v, lz + .92 * math.sin(v * math.pi * .86) ** .9 * (1 + .03 * math.cos(u * T * 8)) * math.sin(u * T)), 64, 24, 'shade', 'b', flip=True)
rope([(lx + .42 * math.cos(a), 4.98, lz + .42 * math.sin(a)) for a in [i * T / 30 for i in range(30)]], .05, 'rb1', True); cyl(lx, 4.42, lz, .22, .28, 'wood', r2=.27); rope([(lx, 6.9, lz), (lx, HT, lz)], .018, 'wood'); [rope([(lx + .4 * math.cos(a), 4.97, lz + .4 * math.sin(a)), (lx + .23 * math.cos(a), 4.54, lz + .23 * math.sin(a))], .013, 'wood') for a in (0.78, 2.36, 3.93, 5.5)]; ball(lx, 4.64, lz, .16, 'rb3'); [ball(lx + s * .1, 4.79, lz, .05, 'rb3') for s in (-1, 1)]
for x, y, z, s in ((-1.6, 7.7, 1.2, .62), (3.0, 7.9, 3.0, .72), (.9, 8.1, -2.0, .5), (7.6, 7.8, 4.6, .55)): [ball(x + dx * s, y + dy * s, z, r * s, 'cream', k=(1, .82, .8)) for dx, dy, r in ((0, 0, 1), (-.95, -.18, .7), (.95, -.15, .75), (.3, .4, .65))]; rope([(x, y + s * .6, z), (x, HT, z)], .012, 'wood')
def star(x, y, z, r, m):
    vs = [(x + (r if i % 2 == 0 else r * .5) * math.sin(i * math.pi / 5), y + (r if i % 2 == 0 else r * .5) * math.cos(i * math.pi / 5)) for i in range(10)]; grid(lambda u, v: (lambda p, w: (x + (p[0] - x) * w, y + (p[1] - y) * w, z + .055 * math.cos(v * math.pi)))(vs[int(round(u * 10)) % 10], math.sin(v * math.pi) ** .5 if 0 < v < 1 else 0), 10, 6, m, 'b', False); rope([(x, y + r, z), (x, HT, z)], .01, 'wood')
for x, y, z, r in ((-.2, 6.9, 2.2, .24), (1.5, 7.2, .3, .28), (4.6, 7.1, .9, .24), (-3.2, 7.3, 2.9, .26), (2.0, 6.8, 4.6, .22)): star(x, y, z, r, 'sun')
def string(a, b, drop, n, bulb):
    q = lambda t: tuple(a[i] + (b[i] - a[i]) * t - (drop * math.sin(math.pi * t) if i == 1 else 0) for i in range(3)); rope([q(i / 40) for i in range(41)], .014, 'wood')
    for i in range(n): p = q((i + .5) / n); bulb(p, i)
bulb = lambda p, i: (cyl(p[0], p[1] - .05, p[2], .035, .07, 'wood', bev=0, v=10), ball(p[0], p[1] - .15, p[2], .085, 'shade', k=(1, 1.15, 1), u=12, v=8))
string((X0 + .1, 8.6, Z0 + .3), (2.2, 8.8, 4.0), .9, 13, bulb); string((2.2, 8.8, 4.0), (X1 - .1, 8.6, Z0 + .3), .9, 13, bulb); string((X1 - .1, 8.5, 8.8), (2.2, 8.8, 4.0), .7, 9, bulb)
flagz = lambda p, i: grid(lambda u, v: (p[0] - .03 * math.sin(v * 3), p[1] - .02 - .5 * v, p[2] + (u - .5) * .5 * (1 - v)), 6, 6, R5[i % 5], 'b'); string((X1 - .16, 7.9, Z0 + .3), (X1 - .16, 7.9, 8.9), .75, 21, flagz)
# ---- 牆上的字和貓臉
bpy.ops.object.text_add(); o = bpy.context.object; o.data.body = 'MEOW'; o.data.align_x = 'CENTER'; o.data.size = .95; o.data.extrude = .05; o.data.bevel_depth = .02; o.data.offset = .012; o.data.space_character = 1.15; bpy.ops.object.convert(target='MESH'); o.location = B(1.0, 7.55, Z0 + .1); o.rotation_euler = (math.pi / 2, 0, 0); o.data.uv_layers.new(name='D'); add(o, 'rb1', 'b')
fx, fy = 6.7, 4.95; f1 = lambda x, y, r, m, d, k=1.: setattr(cyl(x, y, Z0 + d, r, .06, m, v=48, bev=.02), 'rotation_euler', (math.pi / 2, 0, 0))
f1(fx, fy, .66, 'cream', .1); [grid(lambda u, v, s=s: (fx + s * (.44 + (.24 * (1 - v)) * (u - .5) * 2 + .06 * v), fy + .42 + .46 * v - .1 * abs(u - .5), Z0 + .11), 4, 4, 'cream', 'b') for s in (-1, 1)]; [ball(fx + s * .24, fy + .05, Z0 + .14, .06, 'soil', k=(1, 1.2, .4)) for s in (-1, 1)]; ball(fx, fy - .1, Z0 + .15, .05, 'pink', k=(1.2, .8, .5)); [ball(fx + s * .4, fy - .14, Z0 + .13, .1, 'pink', k=(1, .7, .25)) for s in (-1, 1)]; [rope([(fx + s * .04, fy - .14, Z0 + .15), (fx + s * .1, fy - .23, Z0 + .15), (fx + s * .18, fy - .18, Z0 + .15)], .014, 'soil') for s in (-1, 1)]
# ---- 圓睡墊、餐墊(位置跟其他房間一樣)
bx, bz = -3.2, -1.35; cyl(bx, .1, bz, .92, .16, 'bed', v=40, bev=.05)
bpy.ops.mesh.primitive_torus_add(major_radius=.88, minor_radius=.25, major_segments=96, minor_segments=18, location=B(bx, .26, bz)); o = bpy.context.object; ring(o, .88, .25)
for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); c = Vector((math.cos(a) * .88, math.sin(a) * .88, 0)); v.co = c + (v.co - c) * (.98 + .035 * math.sin(a * 24) + .05 * noise.noise(v.co * 4)); v.co.z *= .95
o.data.shade_smooth(); add(o, 'bed', 'b')
grid(lambda u, v: (bx + .82 * v * math.cos(u * T), .2 + .09 * (1 - v * v) + .03 * noise.noise(Vector((v * math.cos(u * T) * 2.6, v * math.sin(u * T) * 2.6, 3))), bz - .82 * v * math.sin(u * T)), 48, 14, 'bedin', 'b', flip=True)
box(3.75, .025, -1.0, 2.1, .05, 1.15, 'rb3', 'a', bev=.02)
# ---- 前面:玩具櫃、貓臉懶骨頭、角落盆栽
qx, qz = -5.0, 8.8; box(qx, .72, qz, 2.9, 1.36, .95, 'cream', bev=.05)
for i in range(3):
    for j in range(2): box(qx - .93 + i * .93, .4 + j * .62, qz - .46, .8, .5, .06, R5[(i + j * 2) % 5], bev=.03); ball(qx - .93 + i * .93, .4 + j * .62, qz - .52, .05, 'wood')
for i, (x, m) in enumerate(((-1.05, 'rb3'), (-.62, 'rb1'), (-.82, 'rb5'))): ball(qx + x, 1.56 + (.28 if i == 2 else 0), qz, .19, m)
ball(qx + .35, 1.62, qz, .24, 'k2', k=(1.5, .85, .9)); [ball(qx + .66, 1.84, qz + s * .14, .09, 'pink', k=(.5, 1, 1)) for s in (-1, 1)]; ball(qx + .72, 1.62, qz, .035, 'soil'); rope([(qx + .02, 1.58, qz), (qx - .18, 1.6, qz + .05), (qx - .3, 1.5, qz + .1)], .02, 'pink'); plant(qx + 1.12, 1.4, qz, .45, 8, 'leaf2', 'pot')
bx, bz = -2.3, 8.35; ball(bx, .56, bz, .98, 'pil2', k=(1, .6, 1), u=40, v=24, n=5, amp=.08); [(lambda o: setattr(o, 'rotation_euler', (0, s * .32, 0)))(cyl(bx + s * .5, 1.16, bz - .1, .27, .5, 'pil2', r2=.03, v=28, bev=.02)) for s in (-1, 1)]; [ball(bx + s * .52, .56, bz - .82, .13, 'pink', k=(1, .7, .4)) for s in (-1, 1)]; [rope([(bx + s * .02, .56, bz - .97), (bx + s * .1, .48, bz - .96), (bx + s * .2, .53, bz - .95)], .016, 'soil') for s in (-1, 1)]; [ball(bx + s * .3, .75, bz - .86, .06, 'soil', k=(1, 1.3, .5)) for s in (-1, 1)]; ball(bx, .62, bz - .94, .05, 'pink', k=(1.2, .8, .5))
plant(8.6, 0, -4.45, 1.0, 11, 'leaf', 'k3', 1.2)
# ---- 樓中樓:右邊球池上面的閣樓(板面高 4.2)、木樓梯、欄杆、跳板、小帳篷(走的路線在 catlife.js 的 LOFT)
LX, LY, LA, LB = 7.0, 4.2, -.35, 9.35; box((LX + X1) / 2, LY - .09, (LA + LB) / 2, X1 - LX, .18, LB - LA, 'floor', 'a', bev=0); box(LX + .02, LY - .14, (LA + LB) / 2, .14, .34, LB - LA + .1, 'wood', bev=.03); box((LX + X1) / 2, LY - .14, LA + .02, X1 - LX, .34, .14, 'wood', bev=.03)
for i in range(7): box((LX + X1) / 2, LY - .27, LA + 1.3 + i * 1.35, X1 - LX - .1, .18, .14, 'wood', bev=.02)
for z in (LA + .12, 3.62, LB - .16):
    rope([(LX + .16, .02, z), (LX + .16, LY - .2, z)], .12, 'wood')
    for s in (-1, 1):
        if LA < z + s * .8 < LB: rope([(LX + .16, LY - .95, z), (LX + .16, LY - .25, z + s * .72)], .07, 'wood')
def rail(P): # 柱子頭上有貓耳朵,中間拉兩條繩子
    n = len(P)
    for i, (x, z) in enumerate(P):
        cyl(x, LY + .38, z, .055, .78, 'wood', v=16, bev=.015); ball(x, LY + .84, z, .1, R5[i % 5]); [cyl(x + (s * .055 if P[0][1] == P[-1][1] else 0), LY + .94, z + (0 if P[0][1] == P[-1][1] else s * .055), .035, .09, R5[i % 5], r2=.004, v=10, bev=0) for s in (-1, 1)]
        if i < n - 1:
            for h, d in ((.62, .05), (.32, .05)): rope([(x + (P[i + 1][0] - x) * t, LY + h - d * math.sin(math.pi * t), z + (P[i + 1][1] - z) * t) for t in [k / 8 for k in range(9)]], .028, 'sisal')
rail([(X1 - .1, LA + .08), (8.2, LA + .08), (LX + .08, LA + .08)]); rail([(LX + .08, LA + .08), (LX + .08, 1.08)]); rail([(LX + .08, 2.12), (LX + .08, 3.1), (LX + .08, 4.0), (LX + .08, 4.86)]); rail([(LX + .08, 6.0), (LX + .08, 7.1), (LX + .08, 8.2), (LX + .08, 9.25)])
box(6.72, LY - .02, 1.6, .86, .09, .8, 'rb1', bev=.04); box(6.72, LY + .035, 1.6, .7, .03, .22, 'cream', bev=.01) # 跳板
N = 8 # 樓梯:從前面往後面走上去
for i in range(N): t = (i + .5) / N; box(6.55, LY * (i + 1) / N - .06, 8.75 - 3.25 * t, .84, .11, .5, 'wood', bev=.03); box(6.55, LY * (i + 1) / N + .005, 8.75 - 3.25 * t, .56, .035, .36, R5[i % 5], bev=.012)
for s in (-1, 1): rope([(6.55 + s * .43, .06, 8.98), (6.55 + s * .43, LY - .22, 5.52)], .075, 'wood')
rope([(6.12, .75, 8.75), (6.12, LY + .6, 5.5)], .045, 'sisal'); [rope([(6.12, LY * k - .05, 8.75 - 3.25 * k), (6.12, LY * k + .68, 8.75 - 3.25 * k)], .04, 'wood') for k in (.02, .34, .67, 1)]
for k, y, m in ((1, .02, 'rug2'), (.86, .028, 'rug4'), (.62, .034, 'rug')): o = cyl(0, 0, 0, 1.0 * k, y, m, 'a', v=70, bev=0); o.location = B(8.2, LY + y / 2, 3.3); o.scale = (.98, 1.5, 1)
cushion(8.62, LY + .16, .75, 1.2, .3, 1.2, 'rb3', 1, r=.14, bulge=.03, n=16, seed=3, pipe=False)
tx, tz = 8.32, 8.25 # 小帳篷:四根棍子、兩片布,前面開口
for s in (-1, 1):
    rope([(tx + s * .92, LY, tz - .85), (tx - s * .16, LY + 2.25, tz - .05)], .045, 'wood'); rope([(tx + s * .92, LY, tz + .85), (tx - s * .16, LY + 2.25, tz + .12)], .045, 'wood')
    grid(lambda u, v, s=s: (tx + s * (.95 * (1 - v) + .03), LY + .02 + 1.95 * v, tz + (-.9 + 1.8 * u) * (1 - v * .92)), 10, 12, 'cream', 'b'); grid(lambda u, v, s=s: (tx + s * (.95 * (1 - v) * (1 - .58 * u * (1 - v) ** .5) + .02), LY + .02 + 1.95 * v, tz - .92 * (1 - v * .92) - .02), 10, 12, 'rb5', 'b')
grid(lambda u, v: (tx + (-.95 + 1.9 * u) * (1 - v), LY + .02 + 1.95 * v, tz + .9 * (1 - v * .92)), 10, 12, 'cream', 'b'); cushion(tx, LY + .1, tz + .05, 1.35, .16, 1.3, 'pink', 1, r=.08, bulge=.02, n=12, seed=8, pipe=False)
for s in (-1, 1): [grid(lambda u, v, s=s, k=k: (tx + s * (.95 * (1 - k) + .035 * u) + s * .05, LY + .02 + 1.95 * k + (u - .5) * .3 * (1 - v) * .9, tz - .92 * (1 - k * .92) - .05 - .22 * v), 4, 4, R5[int(k * 5) % 5], 'b') for k in (.25, .45, .65)]
box(9.16, LY + .5, 4.75, .42, 1.0, 1.5, 'cream', bev=.04); [box(8.99, LY + .27 + .47 * j, 4.75, .12, .38, 1.34, 'soil', bev=.01) for j in (0, 1)] # 小書櫃
for j in range(2):
    z = 4.14
    while z < 5.3: w = random.uniform(.07, .13); h = random.uniform(.24, .34); box(8.98, LY + .09 + .47 * j + h / 2, z + w / 2, .2, h, w * .9, random.choice(R5 + ['cream']), bev=.01); z += w + random.choice((0, 0, .01, .12))
plant(9.12, LY + 1.0, 4.4, .42, 8, 'leaf2', 'pot'); ball(9.12, LY + 1.17, 5.15, .17, 'k2'); [cyl(9.12, LY + 1.35, 5.15 + s * .1, .05, .1, 'k2', r2=.005, v=10, bev=0) for s in (-1, 1)]; plant(9.0, LY, 6.35, .62, 9, 'leaf', 'k3')
string((LX - .06, LY - .3, LA), (LX - .06, LY - .3, 5.4), .16, 11, bulb); string((LX - .06, LY - .3, 6.1), (LX - .06, LY - .3, 9.3), .16, 6, bulb)
# ---- 六幅貓畫(cat_art3.webp,由 cat_playroom_art.py 裁好):side r 右牆、l 左牆、f 前牆;s 是沿著牆的位置
def pic(i, side, s, y, w, m='wood'):
    n = -1 if side != 'l' else 1; c = {'r': X1, 'l': X0, 'f': Z1}[side]
    for dp, k, q in ((.07, 0, m), (.12, .16, 'cream'), (.135, .34, f'pic{i}')):
        d = .1 if not k else .03; e = w - k; o = box(s, y, c + n * dp, e, e, d, q, bev=0 if k else .02) if side == 'f' else box(c + n * dp, y, s, d, e, e, q, bev=0 if k else .02)
        if q[:3] == 'pic': duv(o, lambda v, _, e=e: ({'r': .5 - v.y / e, 'l': .5 + v.y / e, 'f': .5 - v.x / e}[side], v.z / e + .5))
pic(6, 'r', 1.5, 5.95, 2.1); pic(1, 'r', 3.45, 6.15, 1.4, 'rb5'); pic(5, 'r', 5.1, 6.05, 1.4, 'rb1'); pic(2, 'l', 7.85, 4.5, 1.9, 'rb3'); pic(4, 'f', -2.4, 4.4, 2.2); pic(3, 'f', .3, 4.4, 2.2, 'rb4')
exec(cut('# ---- 匯出').split('at = Image.new')[0].replace("'cat_room.bin'", "'cat_playroom.bin'").replace("ART = {'art1': (0, 256, 376), 'art2': (256, 300, 196), 'art3': (556, 240, 340)}", "ART = {f'pic{i + 1}': (384 * i, 384, 384) for i in range(6)}").replace('/ 796', '/ 2304').replace('/ 376', '/ 384').replace("k = mn if mn.startswith('rug') else 0; k = 'rug' if k else k", "k = 'rug' if mn.startswith('rug') else 'wall' if mn == 'wall' or o in GROUPS['c'] and mn[:2] in ('mu', 'rb', 'su', 'cr') else 0"))
