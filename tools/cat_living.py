# 貓咪日常的第二個房間:客廳。工具函式、盆栽和匯出都跟 cat_room.py 共用,這裡只擺家具
# 用法:python tools/cat_living.py <輸出資料夾>  → cat_living.bin
# 飯碗、茶几、睡墊、跳台的位置跟原本的房間一樣,貓的習慣兩邊都能用(遊戲那邊的障礙物在 catliving.js,要一起改)
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cat_room.py'), encoding='utf8').read(); cut = lambda a, b=None: src[src.index(a):src.index(b) if b else None]
exec(cut('import bpy', '# ---- 房間外殼')); exec(cut('def plant(', "plant(5.95"))
X0, X1, Z0, Z1, HT = -7., 9.4, -5.2, 9.4, 9.2; WZ0, WZ1, WY0, WY1 = -2.0, 5.2, .22, 7.7
# ---- 外殼:左邊是落地窗,外面有陽台
grid(lambda u, v: (X0 + (X1 - X0) * u, 0, Z1 + (Z0 - Z1) * v), 4, 4, 'floor', 'a', False)
wl = lambda f, m='wall': grid(f, 4, 4, m, 'c', False)
wl(lambda u, v: (X0 + (X1 - X0) * u, HT * v, Z0)); wl(lambda u, v: (X1, HT * v, Z0 + (Z1 - Z0) * u)); wl(lambda u, v: (X0 + (X1 - X0) * u, HT, Z0 + (Z1 - Z0) * v), 'ceil')
for (a, b, c, d) in ((Z1, WZ1, 0, HT), (WZ0, Z0, 0, HT), (WZ1, WZ0, 0, WY0), (WZ1, WZ0, WY1, HT)): wl(lambda u, v, a=a, b=b, c=c, d=d: (X0, c + (d - c) * v, a + (b - a) * u))
box((X0 + X1) / 2, .2, Z0 + .05, X1 - X0, .4, .1, 'wain', 'c'); box(X1 - .05, .2, (Z0 + Z1) / 2, .1, .4, Z1 - Z0, 'wain', 'c')
for a, b in ((Z0, WZ0), (WZ1, Z1)): box(X0 + .05, .2, (a + b) / 2, .1, .4, b - a, 'wain', 'c')
fr = lambda y, z, h, d: box(X0 - .02, y, z, .2, h, d, 'wain', 'c')
cy, cz = (WY0 + WY1) / 2, (WZ0 + WZ1) / 2
for y in (WY0, WY1): fr(y, cz, .16, WZ1 - WZ0 + .3)
for z in (WZ0, WZ0 + 2.4, WZ0 + 4.8, WZ1): fr(cy, z, WY1 - WY0, .14)
fr(WY1 - 1.7, cz, .1, WZ1 - WZ0); cyl(X0 + .16, 3.1, WZ0 + 2.62, .035, .7, 'brass')
box(-8.3, .02, cz, 2.4, .06, 9.4, 'sisal', 'a', bev=0)
for y, h in ((2.55, .13), (.42, .08)): box(-9.25, y, cz, .13, h, 9.4, 'wain', 'c')
for i in range(20): cyl(-9.25, 1.45, cz - 4.5 + i * .474, .035, 2.1, 'wain', v=8, bev=0)
plant(-8.55, .05, -.9, 1.15, 10, 'leaf', 'pot'); plant(-8.7, .05, 4.3, .95, 9, 'leaf2', 'pot2'); plant(-8.8, .05, 3.2, .6, 8, 'leaf', 'k2')
for z0, z1 in ((WZ0 - 1.3, WZ0 + .35), (WZ1 - .35, WZ1 + 1.3)): grid(lambda u, v, a=z0, b=z1: (X0 + .42 + .13 * math.sin(u * 40) * (.6 + .4 * v), .1 + v * 8.1, a + (b - a) * u), 100, 6, 'curt', 'b')
box(X0 + .42, 8.25, cz, .1, .1, 10.2, 'brass', 'b')
# ---- 方地毯:邊框一圈,兩頭有流蘇
RX, RZ, RW, RD = .55, 1.15, 3.95, 2.45
for k, y, m in ((1, .022, 'rug2'), (.955, .029, 'rug4'), (.90, .035, 'rug')): e = (1 - k) * RW; box(RX, y / 2, RZ, 2 * (RW - e), y, 2 * (RD - e), m, 'a', bev=.008, seg=1)
for s in (-1, 1):
    for i in range(33): z = RZ - RD + .08 + i * (2 * RD - .16) / 32; tube([B(RX + s * RW, .015, z), B(RX + s * (RW + .16), .008, z + random.uniform(-.03, .03))], .013, 'rug4', cyc=False)
# ---- 電視櫃:貓會跳上來坐在電視前面(櫃面高 1.25)
tx, tz, th = 1.35, -3.95, 1.25; box(tx, th - .06, tz, 6.3, .12, 2.0, 'wood', bev=.03); box(tx, .18, tz, 6.3, .1, 1.95, 'wood', bev=.02); box(tx, .7, tz - .9, 6.2, 1.0, .08, 'wood', bev=0)
for x in (-3.1, -1.05, 1.05, 3.1): box(tx + x, .68, tz, .1, .95, 1.95, 'wood', bev=.015)
for x in (-2.08, 2.08): box(tx + x, .68, tz + .93, 1.92, .88, .07, 'cream', bev=.02); cyl(tx + x + (.75 if x < 0 else -.75), .72, tz + 1.0, .06, .06, 'brass')
for x in (-2.8, 2.8):
    for z in (-.75, .75): cyl(tx + x, .07, tz + z, .08, .14, 'dark', r2=.06)
box(tx - .45, .33, tz + .25, .95, .2, 1.0, 'soil', bev=.04); xx = tx + .2
for i in range(5): w = random.uniform(.09, .15); h = random.uniform(.5, .68); box(xx + w / 2, .23 + h / 2, tz + .35, w * .94, h, .6, f'k{i + 1}', bev=.01, seg=1); xx += w + .005
box(tx, 2.98, -4.62, 4.9, 2.86, .14, 'soil', bev=.05, seg=3); box(tx, 1.4, -4.6, .5, .4, .1, 'soil'); box(tx, 1.29, -4.5, 1.7, .06, .6, 'soil', bev=.02); box(tx, 1.36, -4.05, 2.3, .2, .24, 'dark', bev=.06, seg=3)
plant(tx - 2.75, 1.25, -4.45, .5, 9, 'leaf2', 'pot2'); cyl(tx + 2.72, 1.5, -4.4, .2, .5, 'k3', r2=.13); cyl(tx + 2.72, 1.84, -4.4, .13, .2, 'k3', r2=.17)
# ---- 電視上面的長層板、右邊的畫
box(tx, 5.55, Z0 + .4, 5.2, .13, .76, 'wood', bev=.02); xx = tx - 2.35
for i in range(9): w = random.uniform(.11, .19); h = random.uniform(.6, .9); box(xx + w / 2, 5.62 + h / 2, Z0 + .38, w * .94, h, .54, random.choice(['k1', 'k2', 'k3', 'k4', 'k5']), bev=.012, seg=1); xx += w + .004
plant(tx + 2.05, 5.62, Z0 + .4, .5, 9, 'leaf2', 'pot'); cyl(tx + .75, 5.82, Z0 + .4, .24, .4, 'pot2', r2=.16); box(tx - .1, 5.98, Z0 + .3, .74, .72, .06, 'wood', bev=.015); box(tx - .1, 5.98, Z0 + .34, .56, .54, .03, 'k3', bev=0)
for x, y, w, h, a in ((5.35, 5.35, 1.35, 1.8, 'art1'), (-2.35, 5.3, 1.25, 1.65, 'art3')): box(x, y, Z0 + .07, w, h, .1, 'frame', bev=.015); box(x, y, Z0 + .12, w - .14, h - .14, .03, 'cream', bev=0); duv(box(x, y, Z0 + .135, w - .5, h - .55, .03, a, bev=0), lambda v, c, w=w - .5, h=h - .55: (v.x / w + .5, v.z / h + .5))
# ---- 右後角的高書櫃
bx, bz = 7.85, -4.65; box(bx, 3.1, bz - .42, 2.7, 6.1, .06, 'wood', bev=0)
for x in (-1.35, 1.35): box(bx + x, 3.1, bz, .1, 6.2, .95, 'wood', bev=.015)
for i, y in enumerate((.12, 1.35, 2.55, 3.75, 4.95, 6.2)):
    box(bx, y, bz, 2.7, .1, .95, 'wood', bev=.015)
    if i == 5: break
    xx = bx - 1.22; lim = bx + (1.15 if i % 2 else .1)
    while xx < lim: w = random.uniform(.1, .19); h = random.uniform(.62, .95); box(xx + w / 2, y + .05 + h / 2, bz + .05, w * .94, h, .62, random.choice(['k1', 'k2', 'k3', 'k4', 'k5']), bev=.01, seg=1); xx += w + .004
    if not i % 2: [lambda: plant(bx + .72, y + .05, bz + .05, .42, 8, 'leaf', 'pot'), lambda: cyl(bx + .7, y + .32, bz + .05, .3, .5, 'pot2', r2=.2), lambda: cyl(bx + .72, y + .3, bz, .26, .44, 'k2', r2=.3)][i // 2]()
# ---- 大沙發:靠右牆,面向房間中間(坐墊面高 1.55)
sx, sz, sl = 8.1, 1.3, 6.2; box(sx, .7, sz, 2.2, .76, sl, 'sofa', bev=.14, seg=4); box(sx + .95, 1.7, sz, .5, 2.0, sl, 'sofa', bev=.2, seg=4)
for s in (-1, 1): cushion(sx, 1.15, sz + s * (sl / 2 - .05), 2.3, 1.7, .6, 'sofa', 2, r=.24, bulge=.035, n=14, seed=s)
for i in (-1, 0, 1): cushion(sx - .16, 1.26, sz + i * 1.72, 1.85, .54, 1.68, 'sofa', 1, r=.17, bulge=.07, n=16, seed=4 + i); cushion(sx + .56, 2.16, sz + i * 1.72, .5, 1.4, 1.66, 'sofa', 0, r=.2, bulge=.12, n=16, rot=(0, .1, 0), seed=8 + i)
for z in (-1, 1):
    for x in (-.85, .85): cyl(sx + x, .16, sz + z * (sl / 2 - .3), .09, .32, 'dark', r2=.07)
pillow(sx + .2, 2.12, sz - 2.25, 1.2, 'pil1', (-.3, .0, -1.35)); pillow(sx + .16, 2.1, sz + 2.2, 1.15, 'pil2', (-.3, .0, -1.75))
TH = [(sx - 1.25, .75), (sx - 1.23, 1.2), (sx - 1.16, 1.58), (sx - .85, 1.70), (sx - .2, 1.715), (sx + .22, 1.70)]
def thr(u, v): k = min(len(TH) - 1.001, v * (len(TH) - 1)); i = int(k); f = k - i; a, b = TH[i], TH[i + 1]; w = math.sin(u * 19) * .018 * (1.4 - v); return (a[0] + (b[0] - a[0]) * f - w, a[1] + (b[1] - a[1]) * f + abs(w) * .5, sz + .15 + 1.25 * u + .03 * math.sin(v * 5))
grid(thr, 40, 30, 'throw', 'b')
for i in range(20): z = sz + .17 + i * 1.21 / 19; tube([B(sx - 1.26, .76, z), B(sx - 1.28, .6, z + random.uniform(-.02, .02))], .012, 'throw', cyc=False)
# ---- 沙發上面的兩幅畫、一片小層板
for z, y, w, h, a in ((.1, 5.45, 2.0, 1.5, 'art2'), (2.75, 5.45, 1.3, 1.7, 'art1')): box(X1 - .07, y, z, .1, h, w, 'frame', bev=.015); box(X1 - .12, y, z, .03, h - .14, w - .14, 'cream', bev=0); duv(box(X1 - .135, y, z, .03, h - .5, w - .5, a, bev=0), lambda v, c, w=w - .5, h=h - .5: (.5 - v.y / w, v.z / h + .5))
# ---- 三腳落地燈、大盆栽、懶骨頭
lx, lz = 6.0, -1.4
for i in range(3): a = i * 2.094 + .5; tube([B(lx + .55 * math.cos(a), .02, lz + .55 * math.sin(a)), B(lx + .06 * math.cos(a), 4.7, lz + .06 * math.sin(a))], .045, 'wood', cyc=False)
cyl(lx, 4.72, lz, .12, .12, 'brass'); cyl(lx, 5.35, lz, .85, 1.05, 'shade', r2=.62, bev=0, v=40)
plant(5.75, 0, -4.15, 1.6, 13, 'leaf', 'pot2', 1.15)
def bean(u, v): a = u * 6.28319; p = v * math.pi; r = 1.12 * math.sin(p) ** .8 * (1 + .025 * math.sin(a * 7)); y = .7 - .68 * math.cos(p) * (1.25 if v > .5 else 1); return (8.0 + r * math.cos(a), max(.01, y + (.22 * math.cos(a - .3) * math.sin(p) if v > .45 else 0)), 6.2 + r * math.sin(a))
grid(bean, 48, 24, 'pil2', 'b', flip=True)
# ---- 原木貓跳台:樹幹、三片圓墊
cyl(-4.55, .1, -3.7, 1.5, .2, 'wood', v=48, bev=.05)
for x, z, h, r, t in ((-3.98, -3.2, 1.86, .66, 'sisal'), (-5.25, -4.0, 3.27, .8, 'wood'), (-3.95, -4.0, 4.87, .85, 'wood')):
    tube([B(x + .02, .15, z), B(x + (.1 if t == 'wood' else 0), h * .5, z + .02), B(x, h - .2, z)], .2 if t == 'sisal' else .17, t, cyc=False); cyl(x, h - .16, z, r, .12, 'wood', v=40, bev=.03); cyl(x, h - .05, z, r * .93, .11, 'plush', v=40, bev=.05)
tube([B(-4.0, 3.3, -4.0), B(-4.5, 3.9, -4.1), B(-4.75, 4.35, -4.05)], .06, 'wood', cyc=False); grid(lambda u, v: (-4.8 + .3 * math.cos(u * 6.28) * math.sin(v * 3.14), 4.45 + .2 * math.cos(v * 3.14), -4.05 + .3 * math.sin(u * 6.28) * math.sin(v * 3.14)), 18, 10, 'leaf2', 'b', flip=True)
# ---- 窗邊的圓睡墊(跟貓窩同一個位置)、餐墊
bx, bz = -3.2, -1.35; cyl(bx, .1, bz, .92, .16, 'bed', v=40, bev=.05)
bpy.ops.mesh.primitive_torus_add(major_radius=.88, minor_radius=.25, major_segments=96, minor_segments=18, location=B(bx, .26, bz)); o = bpy.context.object; ring(o, .88, .25)
for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); c = Vector((math.cos(a) * .88, math.sin(a) * .88, 0)); v.co = c + (v.co - c) * (.98 + .035 * math.sin(a * 24) + .05 * noise.noise(v.co * 4)); v.co.z *= .95
o.data.shade_smooth(); add(o, 'bed', 'b')
grid(lambda u, v: (bx + .82 * v * math.cos(u * 6.28319), .2 + .09 * (1 - v * v) + .03 * noise.noise(Vector((v * math.cos(u * 6.28319) * 2.6, v * math.sin(u * 6.28319) * 2.6, 3))), bz - .82 * v * math.sin(u * 6.28319)), 48, 14, 'bedin', 'b', flip=True)
box(3.75, .025, -1.0, 2.1, .05, 1.15, 'k4', 'a', bev=.02)
# ---- 前面:唱片櫃和唱機、門墊、盆栽
qx, qz = -5.0, 8.85; box(qx, .68, qz, 2.9, 1.2, .95, 'wood', bev=.04)
for x in (-.71, .71): box(qx + x, .68, qz - .47, 1.3, 1.0, .04, 'soil', bev=.01)
for j in range(16): box(qx - 1.28 + j * .165 + (.07 if j > 7 else 0), .64, qz - .3, .05, .8, .5, f'k{j % 5 + 1}', bev=0)
box(qx - .4, 1.36, qz, 1.1, .16, .85, 'cream', bev=.03); cyl(qx - .48, 1.46, qz, .36, .03, 'soil', v=40, bev=0); cyl(qx - .48, 1.48, qz, .12, .02, 'k1', bev=0); tube([B(qx + .02, 1.52, qz + .25), B(qx - .05, 1.53, qz - .1), B(qx - .28, 1.5, qz - .15)], .018, 'brass', cyc=False)
plant(qx + .95, 1.28, qz, .5, 8, 'leaf2', 'pot'); box(-1.7, .03, 8.35, 2.3, .06, 1.15, 'sisal', 'a', bev=.02); plant(8.5, 0, 8.45, .7, 9, 'leaf', 'pot2', 1.1)
for r, y in ((1.25, 9.1), (1.05, 8.98)): cyl(1.2, y, 1.4, r, .14, 'cream' if r > 1.1 else 'shade', v=48)
exec(cut('# ---- 匯出').split('at = Image.new')[0].replace("'cat_room.bin'", "'cat_living.bin'"))
