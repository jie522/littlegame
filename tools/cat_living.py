# 貓咪日常的第二個房間:客廳。工具函式、盆栽和匯出都跟 cat_room.py 共用,這裡只擺家具
# 用法:python tools/cat_living.py <輸出資料夾>  → cat_living.bin
# 飯碗、茶几、睡墊、跳台的位置跟原本的房間一樣,貓的習慣兩邊都能用(遊戲那邊的障礙物在 catliving.js,要一起改)
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cat_room.py'), encoding='utf8').read(); cut = lambda a, b=None: src[src.index(a):src.index(b) if b else None]
exec(cut('import bpy', '# ---- 房間外殼')); exec(cut('def plant(', "plant(5.95"))
for k in ('beam', 'beamz', 'post', 'pil3'): M[k] = mat(k, '#8a6242')  # 木梁:木紋沿著 x、z、y 走
X0, X1, Z0, Z1, HT = -7., 9.4, -5.2, 9.4, 9.2; WZ0, WZ1, WY0, WY1 = -2.0, 5.2, .22, 7.7
# ---- 外殼:左邊是落地窗,外面有陽台
grid(lambda u, v: (X0 + (X1 - X0) * u, 0, Z1 + (Z0 - Z1) * v), 4, 4, 'floor', 'a', False)
wl = lambda f, m='wall': grid(f, 4, 4, m, 'c', False)
wl(lambda u, v: (X0 + (X1 - X0) * u, HT * v, Z0)); wl(lambda u, v: (X1, HT * v, Z0 + (Z1 - Z0) * u))
for (a, b, c, d) in ((Z1, WZ1, 0, HT), (WZ0, Z0, 0, HT), (WZ1, WZ0, 0, WY0), (WZ1, WZ0, WY1, HT)): wl(lambda u, v, a=a, b=b, c=c, d=d: (X0, c + (d - c) * v, a + (b - a) * u))
box((X0 + X1) / 2, .2, Z0 + .05, X1 - X0, .4, .1, 'wain', 'c'); box(X1 - .05, .2, (Z0 + Z1) / 2, .1, .4, Z1 - Z0, 'wain', 'c')
for a, b in ((Z0, WZ0), (WZ1, Z1)): box(X0 + .05, .2, (a + b) / 2, .1, .4, b - a, 'wain', 'c')
fr = lambda y, z, h, d: box(X0 - .02, y, z, .2, h, d, 'wain', 'c')
cy, cz = (WY0 + WY1) / 2, (WZ0 + WZ1) / 2
for y in (WY0, WY1): fr(y, cz, .16, WZ1 - WZ0 + .3)
for z in (WZ0, WZ0 + 2.4, WZ0 + 4.8, WZ1): fr(cy, z, WY1 - WY0, .14)
for z in (WZ0 + 1.2, WZ0 + 3.6, WZ0 + 6.0): fr(cy, z, WY1 - WY0, .07)
for y, h in ((2.45, .07), (4.45, .13), (6.1, .07)): fr(y, cz, h, WZ1 - WZ0)
cyl(X0 + .16, 3.1, WZ0 + 2.62, .035, .7, 'brass')
# ---- 木屋:天花板的木板、橫梁、牆角的柱子和斜撐
W = (X1 - X0) / 20; grid(lambda u, v: (X0 + (X1 - X0) * u, HT + .03, Z0 + (Z1 - Z0) * v), 1, 1, 'beamz', 'c', False)
for i in range(20): grid(lambda u, v, i=i: (X0 + W * (i + u), HT - (.012 if i % 2 else 0), Z0 + (Z1 - Z0) * v), 1, 6, 'ceil', 'c', False)
for z in (-2.2, 1.4, 5.0): box((X0 + X1) / 2, HT - .24, z, X1 - X0, .46, .42, 'beam', 'c', bev=.04)
for z in (Z0 + .14, Z1 - .14): box((X0 + X1) / 2, HT - .3, z, X1 - X0, .6, .28, 'beam', 'c', bev=.03)
for x in (X0 + .14, X1 - .14): box(x, HT - .3, (Z0 + Z1) / 2, .28, .6, Z1 - Z0 - .5, 'beamz', 'c', bev=.03)
def stick(a, b, w, d, m):  # 兩點之間的方木條
    a, b = B(*a), B(*b); o = box(0, 0, 0, w, (b - a).length, d, m, 'c', bev=.03); o.location = (a + b) / 2; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (b - a).to_track_quat('Z', 'Y')
for x, sx_ in ((X0, 1), (X1, -1)):
    for z, sz_ in ((Z0, 1), (Z1, -1)):
        box(x + sx_ * .19, (HT - .5) / 2, z + sz_ * .19, .38, HT - .5, .38, 'post', 'c', bev=.04)
        stick((x + sx_ * .3, 7.0, z + sz_ * .16), (x + sx_ * 1.75, 8.7, z + sz_ * .16), .28, .2, 'post')
        if x > 0 or z < 0 and False: stick((x + sx_ * .16, 7.0, z + sz_ * .3), (x + sx_ * .16, 8.7, z + sz_ * 1.75), .2, .28, 'post')
box(-8.3, .02, cz, 2.4, .06, 9.4, 'sisal', 'a', bev=0)
for y, h in ((2.55, .13), (.42, .08)): box(-9.25, y, cz, .13, h, 9.4, 'wain', 'c')
for i in range(20): cyl(-9.25, 1.45, cz - 4.5 + i * .474, .035, 2.1, 'wain', v=8, bev=0)
plant(-8.55, .05, -.9, 1.15, 10, 'leaf', 'pot'); plant(-8.7, .05, 4.3, .95, 9, 'leaf2', 'pot2'); plant(-8.8, .05, 3.2, .6, 8, 'leaf', 'k2')
def curtain(e, s):  # e:外側的邊,s:往窗戶中間的方向;中間用布帶綁起來
    def f(u, v):
        y = .15 + v * 7.85; k = (y - 2.7) / 5.3; w = .78 + 2.0 * max(0, k) ** .62 if y > 2.7 else .78 + .5 * ((2.7 - y) / 2.55) ** .8; a = .07 + .055 * min(1, abs(y - 2.7) / 2)
        return (X0 + .42 + a * math.sin(u * 46 + .6 * math.sin(v * 3)) * (1 + .3 * math.sin(u * 13)), y, e + s * w * u)
    grid(f, 88, 16, 'curt', 'b'); grid(lambda u, v: (X0 + .42 + .2 * math.sin(u * 6.283), 2.58 + .3 * v + .1 * math.cos(u * 6.283), e + s * (.39 - .45 * math.cos(u * 6.283))), 40, 3, 'curt', 'b')
    cyl(X0 + .1, 2.8, e - s * .08, .07, .2, 'brass')
    for i in range(9):
        z = e + s * (.08 + i * .33); bpy.ops.mesh.primitive_torus_add(major_radius=.13, minor_radius=.025, major_segments=20, minor_segments=8, location=B(X0 + .42, 8.07, z), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.shade_smooth(); add(o, 'wood', 'b')
curtain(WZ0 - 1.25, 1); curtain(WZ1 + 1.25, -1)
tube([B(X0 + .42, 8.14, cz - 5.1), B(X0 + .42, 8.14, cz + 5.1)], .075, 'wood', cyc=False)
for s in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=.14, location=B(X0 + .42, 8.14, cz + s * 5.15)); o = bpy.context.object; o.data.shade_smooth(); add(o, 'wood', 'b')
# ---- 圓的編織地毯:一圈一圈,中間有鋸齒花紋,最外圈是粗麻花
RX, RZ = .55, 1.15; tri = lambda t: abs((t % 1) * 2 - 1) * 2 - 1
def band(f0, f1, m, y=.031, nu=120): grid(lambda u, v: (RX + (f0(u) + (f1(u) - f0(u)) * v) * math.cos(u * 6.28319), y, RZ - (f0(u) + (f1(u) - f0(u)) * v) * math.sin(u * 6.28319)), nu, 1, m, 'a', False)
C = lambda r: (lambda u: r); Zg = lambda r, a, n, p=0: (lambda u: r + a * tri(u * n + p))
band(C(.001), C(3.2), 'rug', .024); band(C(.78), C(.98), 'rug3'); band(C(1.3), C(1.38), 'rug2')
for r, m in ((1.5, 'rug2'), (1.66, 'rug4')): band(Zg(r, .08, 30), Zg(r + .09, .08, 30), m)
band(C(1.9), C(2.08), 'rug3')
for p, m in ((0, 'rug2'), (.5, 'rug3')): band(Zg(2.36, .15, 40, p), Zg(2.45, .15, 40, p), m, .031 + p * .008)
band(C(2.74), C(2.92), 'rug3'); band(C(2.97), C(3.03), 'rug2')
def braid(R, w, h, m, n, ph): grid(lambda u, v: (RX + (R + w * math.cos(v * 3.14159) * (1 + .1 * math.sin(u * 6.28319 * n + ph))) * math.cos(u * 6.28319), .005 + h * math.sin(v * 3.14159) * (.8 + .3 * math.sin(u * 6.28319 * n + ph + v * 4)), RZ - (R + w * math.cos(v * 3.14159) * (1 + .1 * math.sin(u * 6.28319 * n + ph))) * math.sin(u * 6.28319)), 360, 4, m, 'a')
braid(3.14, .1, .05, 'rug4', 90, 0); braid(3.32, .1, .05, 'rug', 90, 2)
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
for x, y, w, h, a in ((7.6, 6.1, 1.5, 2.0, 'art1'), (-2.35, 5.3, 1.25, 1.65, 'art3')): box(x, y, Z0 + .07, w, h, .1, 'frame', bev=.015); box(x, y, Z0 + .12, w - .14, h - .14, .03, 'cream', bev=0); duv(box(x, y, Z0 + .135, w - .5, h - .55, .03, a, bev=0), lambda v, c, w=w - .5, h=h - .55: (v.x / w + .5, v.z / h + .5))
# ---- 右後角的矮書櫃,上面放茶壺、水壺和盆栽;牆上掛鐘(指針和鐘擺在 catroom 的程式裡會動)
bx, bz = 7.75, -4.6; BH = 3.5; box(bx, BH / 2, bz - .46, 2.9, BH, .06, 'wood', bev=0); box(bx, BH, bz + .03, 3.1, .13, 1.12, 'wood', bev=.03)
for x in (-1.42, 1.42): box(bx + x, BH / 2, bz, .12, BH, 1.0, 'wood', bev=.02)
for i, y in enumerate((.2, 1.3, 2.4)):
    box(bx, y, bz, 2.8, .1, .95, 'wood', bev=.015); xx = bx - 1.32
    while xx < bx + (.45, 1.15, .1)[i]: w = random.uniform(.12, .2); h = random.uniform(.62, .88); box(xx + w / 2, y + .05 + h / 2, bz + .08, w * .94, h, .66, random.choice(['k1', 'k2', 'k4', 'k5', 'k4']), bev=.012, seg=1); xx += w + .004
    if i == 0: box(bx + .92, y + .36, bz + .08, .8, .6, .7, 'sisal', bev=.03); box(bx + .92, y + .7, bz + .08, .86, .1, .74, 'sisal', bev=.02)
    if i == 2: plant(bx + .8, y + .05, bz + .1, .42, 8, 'leaf', 'pot')
def lathe(x, y, z, pr, m, n=36):  # 轉一圈的形狀:pr 是 (半徑, 高度)
    grid(lambda u, v: (lambda i, f: (x + (pr[i][0] + (pr[i + 1][0] - pr[i][0]) * f) * math.cos(u * 6.28319), y + pr[i][1] + (pr[i + 1][1] - pr[i][1]) * f, z - (pr[i][0] + (pr[i + 1][0] - pr[i][0]) * f) * math.sin(u * 6.28319)))(min(int(v * (len(pr) - 1)), len(pr) - 2), v * (len(pr) - 1) - min(int(v * (len(pr) - 1)), len(pr) - 2)), n, (len(pr) - 1) * 2, m, 'b')
TY = BH + .065; plant(bx - 1.05, TY, bz + .1, .55, 11, 'leaf2', 'pot'); box(bx + .02, TY + .03, bz + .12, 1.15, .06, .75, 'wood', bev=.02)
lathe(bx + .02, TY + .06, bz + .12, [(.01, 0), (.2, 0), (.32, .14), (.33, .27), (.24, .42), (.1, .47), (.05, .5), (.06, .56), (.01, .6)], 'pot2')
tube([B(bx - .24, TY + .22, bz + .15), B(bx - .42, TY + .3, bz + .16), B(bx - .5, TY + .5, bz + .17)], .045, 'pot2', cyc=False); tube([B(bx + .3, TY + .42, bz + .12), B(bx + .5, TY + .44, bz + .12), B(bx + .52, TY + .26, bz + .12), B(bx + .33, TY + .17, bz + .12)], .03, 'pot2', cyc=False)
lathe(bx + 1.0, TY, bz + .1, [(.01, 0), (.2, 0), (.3, .22), (.29, .42), (.17, .7), (.16, .84), (.22, .95), (.18, .93), (.01, .8)], 'pot2'); tube([B(bx + 1.17, TY + .82, bz + .1), B(bx + 1.42, TY + .8, bz + .1), B(bx + 1.45, TY + .5, bz + .1), B(bx + 1.28, TY + .32, bz + .1)], .032, 'pot2', cyc=False)
kx, ky, kz = 5.35, 5.75, Z0 + .22  # 掛鐘
box(kx, ky, kz, 1.05, 2.0, .38, 'wood', bev=.03); box(kx, ky - 1.05, kz + .03, 1.25, .14, .48, 'wood', bev=.03); box(kx, ky - 1.2, kz, .8, .2, .36, 'wood', bev=.06); box(kx, ky + 1.03, kz + .03, 1.25, .12, .48, 'wood', bev=.03)
o = cyl(kx, ky + 1.06, kz, .5, .34, 'wood', v=48, bev=.02); o.rotation_euler = (math.pi / 2, 0, 0); o = cyl(kx, ky + .45, kz + .2, .43, .05, 'brass', v=48, bev=.01); o.rotation_euler = (math.pi / 2, 0, 0); o = cyl(kx, ky + .45, kz + .215, .38, .05, 'cream', v=48, bev=0); o.rotation_euler = (math.pi / 2, 0, 0)
for i in range(12): a = i * math.pi / 6; r = .32; box(kx + r * math.sin(a), ky + .45 + r * math.cos(a), kz + .245, .035 if i % 3 else .055, .035 if i % 3 else .055, .01, 'dark', bev=0)
box(kx, ky - .5, kz + .185, .7, .78, .03, 'soil', bev=0)
# ---- 木框沙發:靠右牆,面向房間中間(坐墊面高 1.55)
sx, sz, sl = 8.1, 1.3, 6.2; box(sx - .02, .86, sz, 2.2, .26, sl + .1, 'wood', bev=.04); box(sx + 1.0, 1.75, sz, .14, 1.9, sl + .1, 'wood', bev=.04)
for s in (-1, 1):
    z = sz + s * (sl / 2 + .12); box(sx - .05, 2.0, z, 2.45, .13, .36, 'wood', bev=.04)
    for x in (-1.0, .98): box(sx + x, .98, z, .18, 1.96, .2, 'wood', bev=.03)
for i in (-1, 0, 1): cushion(sx - .1, 1.22, sz + i * 2.02, 2.05, .6, 1.98, 'sofa', 1, r=.2, bulge=.07, n=16, seed=4 + i); cushion(sx + .62, 2.2, sz + i * 2.02, .55, 1.5, 1.96, 'sofa', 0, r=.22, bulge=.13, n=16, rot=(0, .1, 0), seed=8 + i)
pillow(sx + .2, 2.12, sz - 2.35, 1.25, 'pil1', (-.3, .0, -1.35)); pillow(sx + .02, 2.0, sz - 1.55, 1.05, 'pil3', (-.4, .1, -1.75)); pillow(sx + .16, 2.1, sz + 2.3, 1.2, 'pil3', (-.3, .0, -1.75))
TH = [(sx - 1.22, .75), (sx - 1.21, 1.2), (sx - 1.13, 1.55), (sx - .85, 1.66), (sx - .2, 1.68), (sx + .22, 1.68)]
def thr(u, v): k = min(len(TH) - 1.001, v * (len(TH) - 1)); i = int(k); f = k - i; a, b = TH[i], TH[i + 1]; w = math.sin(u * 19) * .018 * (1.4 - v); return (a[0] + (b[0] - a[0]) * f - w, a[1] + (b[1] - a[1]) * f + abs(w) * .5, sz + .15 + 1.25 * u + .03 * math.sin(v * 5))
grid(thr, 40, 30, 'throw', 'b')
for i in range(20): z = sz + .17 + i * 1.21 / 19; tube([B(sx - 1.23, .76, z), B(sx - 1.25, .6, z + random.uniform(-.02, .02))], .012, 'throw', cyc=False)
# ---- 沙發上面的大畫(三隻貓)
for z, y, w, h, a in ((1.3, 5.6, 2.75, 1.97, 'art2'),): box(X1 - .07, y, z, .1, h, w, 'frame', bev=.015); box(X1 - .12, y, z, .03, h - .14, w - .14, 'cream', bev=0); duv(box(X1 - .135, y, z, .03, h - .5, w - .5, a, bev=0), lambda v, c, w=w - .5, h=h - .5: (.5 - v.y / w, v.z / h + .5))
# ---- 三腳落地燈、大盆栽、木框單人椅、小圓桌
lx, lz = 6.0, -1.4
for i in range(3): a = i * 2.094 + .5; tube([B(lx + .55 * math.cos(a), .02, lz + .55 * math.sin(a)), B(lx + .06 * math.cos(a), 4.7, lz + .06 * math.sin(a))], .045, 'wood', cyc=False)
cyl(lx, 4.72, lz, .12, .12, 'brass'); cyl(lx, 5.35, lz, .85, 1.05, 'shade', r2=.62, bev=0, v=40)
plant(5.75, 0, -4.15, 1.6, 13, 'leaf', 'pot2', 1.15)
CX, CZ, TT = 7.65, 6.35, -2.034; L_ = lambda x, z: (CX + x * math.cos(TT) + z * math.sin(TT), CZ - x * math.sin(TT) + z * math.cos(TT))  # 椅子自己的座標 → 房間(z 是椅子前面)
def cb(x, y, z, w, h, d, m, **k): a, b = L_(x, z); return box(a, y, b, w, h, d, m, rot=TT, **k)
for s in (-1, 1):
    cb(s * 1.08, .98, .98, .15, 1.96, .15, 'wood', bev=.03); cb(s * 1.08, 1.0, -.86, .15, 2.0, .15, 'wood', bev=.03); cb(s * 1.08, 2.0, .06, .3, .12, 2.35, 'wood', bev=.04); cb(s * 1.08, .88, .06, .12, .22, 1.8, 'wood', bev=.03)
for z in (-.86, .98): cb(0, .88, z, 2.1, .22, .12, 'wood', bev=.03)
for i in range(5): cb(-.7 + i * .35, 1.75, -1.0 - .02, .12, 1.6, .07, 'wood', bev=.02)
cb(0, 2.55, -1.04, 2.1, .16, .1, 'wood', bev=.03)
a, b = L_(0, .08); cushion(a, 1.2, b, 1.96, .55, 1.95, 'sofa', 1, rot=(0, 0, TT), r=.2, bulge=.08, n=13, seed=21); a, b = L_(0, -.68); cushion(a, 2.2, b, 1.9, 1.75, .5, 'sofa', 2, rot=(-.16, 0, TT), r=.2, bulge=.13, n=13, seed=22)
a, b = L_(-.25, -.2); pillow(a, 2.0, b, 1.15, 'pil3', (-.35, .12, TT + .1))
AR = [(.86, 1.5), (.89, 1.86), (.95, 2.08), (1.08, 2.1), (1.22, 2.08), (1.27, 1.9), (1.29, 1.4), (1.3, .75)]
def drape(u, v): k = min(len(AR) - 1.001, v * (len(AR) - 1)); i = int(k); f = k - i; p, q = AR[i], AR[i + 1]; w = .02 * math.sin(u * 21) * (.4 + v); a, b = L_(p[0] + (q[0] - p[0]) * f + abs(w), -.2 + 1.15 * u + .02 * math.sin(v * 6)); return (a, p[1] + (q[1] - p[1]) * f, b)
for i in range(14): grid(lambda u, v, i=i: drape(u, (i + v + .32 * tri(u * 7) * (0 < i + v < 14)) / 14), 56, 3, ('throw', 'pil1', 'throw', 'k1', 'throw', 'k4', 'throw')[i % 7], 'b')
for i in range(18): a, b, c = drape(i / 17, 1); tube([B(a, b, c), B(a + .01, b - .17, c + random.uniform(-.02, .02))], .012, 'throw', cyc=False)
qx, qz = 8.62, 8.6; cyl(qx, 1.2, qz, .6, .1, 'wood', v=48, bev=.03)
for i in range(4): a = i * 1.571 + .5; tube([B(qx + .5 * math.cos(a), .02, qz + .5 * math.sin(a)), B(qx + .32 * math.cos(a), 1.17, qz + .32 * math.sin(a))], .055, 'wood', cyc=False)
box(qx - .15, 1.31, qz + .2, .62, .12, .42, 'k2', bev=.02, rot=.25); box(qx - .13, 1.43, qz + .2, .58, .12, .4, 'k5', bev=.02, rot=.1); lathe(qx + .02, 1.26, qz - .28, [(.01, 0), (.13, 0), (.15, .05), (.15, .3), (.125, .3), (.12, .24), (.01, .24)], 'pot2', 28); tube([B(qx - .12, 1.5, qz - .3), B(qx - .25, 1.48, qz - .32), B(qx - .25, 1.36, qz - .32), B(qx - .13, 1.33, qz - .3)], .022, 'pot2', cyc=False)
# ---- 牆角的吊籃:藤蔓垂下來
hx, hy, hz = -5.75, 6.75, -4.2; lathe(hx, hy, hz, [(.01, -.42), (.24, -.4), (.42, -.12), (.46, .08), (.4, .08), (.01, .02)], 'sisal')
for i in range(3): a = i * 2.094 + .4; tube([B(hx + .44 * math.cos(a), hy + .06, hz + .44 * math.sin(a)), B(hx, HT - .85, hz)], .018, 'wood', cyc=False)
tube([B(hx, HT - .85, hz), B(hx, HT, hz)], .022, 'wood', cyc=False)
def ivy(x, y, z, s, a, m):  # 心形小葉子,往外垂
    c, d = math.cos(a), math.sin(a); grid(lambda u, v: (lambda w: (x + c * v * s * .55 - d * w, y - v * s * .85 + .12 * s * math.sin(v * 3), z + d * v * s * .55 + c * w))((u - .5) * 1.5 * s * math.sin(math.pi * min(1, .12 + v * .9) ** .6) * (1 - .1 * v)), 2, 5, m, 'b')
for i in range(26): a = i * 2.4; r = random.uniform(.05, .45); ivy(hx + r * math.cos(a), hy + random.uniform(.12, .42), hz + r * math.sin(a), random.uniform(.24, .34), a, random.choice(['leaf', 'leaf2', 'leaf']))
for i in range(9):
    a = i * .698 + .2; ln = random.uniform(.9, 1.75); Pt = [(hx + (.4 + .14 * math.sin(t / 9 * 2.2)) * math.cos(a) + .04 * math.sin(t * 1.3 + i), hy + .12 + .1 * math.sin(t / 9 * 3) - ln * (t / 9) ** 1.25, hz + (.4 + .14 * math.sin(t / 9 * 2.2)) * math.sin(a) + .04 * math.cos(t * 1.7 + i)) for t in range(10)]; tube([B(*p) for p in Pt], .012, 'leaf', cyc=False)
    for t in range(1, 10): ivy(*Pt[t], random.uniform(.17, .27), a + (.9 if t % 2 else -.9), random.choice(['leaf', 'leaf2', 'leaf']))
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
# ---- 前面:書桌(唱機、筆筒、攤開的本子)、小凳子、門墊、拖鞋、盆栽
qx, qz = -5.0, 8.72; box(qx, 1.93, qz, 3.1, .13, 1.25, 'wood', bev=.03); box(qx, 1.7, qz, 2.8, .34, 1.0, 'wood', bev=.02)
for x in (-1.36, 1.36):
    for z in (-.46, .46): box(qx + x, .93, qz + z, .17, 1.86, .17, 'wood', bev=.03)
for x in (-.65, .65): box(qx + x, 1.7, qz - .51, 1.1, .24, .03, 'wood', bev=.01); cyl(qx + x, 1.7, qz - .55, .045, .05, 'brass')
box(qx + .82, 2.08, qz + .08, 1.1, .17, .88, 'cream', bev=.03); cyl(qx + .9, 2.18, qz + .08, .37, .03, 'soil', v=40, bev=0); cyl(qx + .9, 2.2, qz + .08, .12, .02, 'k1', bev=0); tube([B(qx + .4, 2.24, qz + .33), B(qx + .47, 2.25, qz - .02), B(qx + .7, 2.22, qz - .07)], .018, 'brass', cyc=False)
for s in (-1, 1): grid(lambda u, v, s=s: (qx - .35 + s * .42 * u, 2.005 + .05 * math.sin(u * 3.14) ** .6 if 0 < u < 1 else 2.005, qz - .3 + .56 * v), 10, 2, 'cream', 'b')
tube([B(qx - .62, 2.04, qz - .42), B(qx - .1, 2.04, qz - .5)], .02, 'pil1', cyc=False); lathe(qx - 1.2, 2.0, qz + .2, [(.01, 0), (.14, 0), (.15, .32), (.13, .32), (.01, .1)], 'k2', 28)
for i in range(6): a = i * 1.05; tube([B(qx - 1.2 + .04 * math.cos(a), 2.05, qz + .2 + .04 * math.sin(a)), B(qx - 1.2 + .15 * math.cos(a), 2.55 + .05 * (i % 3), qz + .2 + .13 * math.sin(a))], .018, ('pil1', 'k1', 'wood')[i % 3], cyc=False)
box(qx - .55, 2.06, qz + .42, .62, .12, .3, 'k1', bev=.02, rot=.06)
ex, ez = -4.95, 7.6; box(ex, 1.12, ez, .95, .12, .72, 'wood', bev=.04)
for x in (-1, 1):
    for z in (-1, 1): tube([B(ex + x * .42, .02, ez + z * .3), B(ex + x * .33, 1.1, ez + z * .22)], .05, 'wood', cyc=False)
box(-1.7, .03, 8.35, 2.3, .06, 1.15, 'sisal', 'a', bev=.02)
for x, z, a in ((.35, 8.5, .25), (.95, 8.62, .1)):  # 拖鞋(鞋頭朝房間裡)
    c, d = math.cos(a), math.sin(a); sh = lambda t, k=1.: (.2 + .045 * math.sin(t * 3.3 - .6)) * math.sqrt(max(0, 1 - (2 * t - 1) ** 4)) * k
    def pt(lx_, ly_, lz_, x=x, z=z, c=c, d=d): return (x + lx_ * c - lz_ * d, ly_, z + lx_ * d + lz_ * c)
    grid(lambda u, v: pt(sh(v) * math.cos(u * 6.283), .055 + .05 * math.sin(u * 6.283), .42 - .84 * v), 20, 24, 'sofa', 'b')
    grid(lambda u, v: pt(sh(.45 + .55 * v, 1.06) * math.cos(u * 3.1416), .07 + (.2 - .1 * v) * math.sin(u * 3.1416) * math.sqrt(max(0, 1 - v ** 3)), .42 - .84 * (.45 + .55 * v)), 16, 12, 'pil3', 'b')
# ---- 吊燈:從中間那根橫梁垂下來
tube([B(1.2, 7.7, 1.4), B(1.2, 8.8, 1.4)], .03, 'dark', cyc=False); cyl(1.2, 7.72, 1.4, .16, .14, 'wood'); cyl(1.2, 7.35, 1.4, 1.0, .62, 'shade', r2=.5, bev=0, v=48); cyl(1.2, 7.03, 1.4, 1.03, .05, 'wood', v=48, bev=0)
exec(cut('# ---- 匯出').split('at = Image.new')[0].replace("'cat_room.bin'", "'cat_living.bin'"))
