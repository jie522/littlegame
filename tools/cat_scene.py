# 臥室的湖(l)和遊戲室的海(s):把 2×2 四季拼圖切開,算出晚上、天空、水面和樹的遮罩
# 用法:python tools/cat_scene.py <湖.jpg> <海.jpg> assets [只做哪幾張,例如 l0,s2]  → cat_{l,s}{view,night,sky,mask}0~3.webp;mask:紅=樹搖多少、綠=水面、透明度=車船前面有沒有東西
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as G, gaussian_filter1d as G1, label
W, H = 1440, 810; D = sys.argv[3]; only = sys.argv[4].split(',') if len(sys.argv) > 4 else None; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); K = np.array([.3, .59, .11], np.float32)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * t
def poly(P, f=0): i = Image.new('L', (W, H)); d = ImageDraw.Draw(i); [d.polygon(p, fill=255) for p in P]; m = np.asarray(i).astype(np.float32) / 255; return G(m, f) if f else m
def fill(im, w): # 由近到遠把沒有天空的地方補起來
    o = im * w[..., None]; c = w.copy(); out = o.copy(); a = c.copy()
    for s in (4, 12, 36, 110, 260): g = G(w, s); v = np.stack([G(im[..., j] * w, s) for j in range(3)], -1) / (g + 1e-6)[..., None]; k = ((1 - a) * ss(.02, .25, g))[..., None]; out += v * k; a += k[..., 0]
    return out + v * (1 - a)[..., None]
S = {'l': dict(ridge=[(0,340),(440,336),(480,330),(530,318),(610,306),(680,320),(740,337),(800,326),(850,316),(890,301),(920,295),(1000,308),(1080,318),(1440,330)], amb=[[(0,0),(645,0),(645,60),(560,290),(530,345),(0,345)],[(925,345),(1030,290),(1100,150),(1440,140),(1440,345)]], tree=1,
    win=[(966,467,8,11,1),(977,467,7,11,.9),(1007,467,8,9,.8),(1085,470,6,15,.7),(1106,472,17,17,1),(1145,466,9,11,.9)], lamp=[(966,486,.35)], mir=507,
    water=[[(565,474),(852,474),(838,498),(960,512),(1080,512),(1200,520),(1440,535),(1440,600),(1290,560),(1160,585),(1150,665),(1040,700),(930,700),(900,745),(700,765),(640,740),(620,738),(560,705),(500,690),(480,680),(370,670),(330,590),(215,560),(180,545),(300,540),(440,532),(575,522),(585,512),(560,500)]],
    sway=[(150,560,330,560,.8),(560,130,120,140,.7),(280,480,120,230,.5),(490,520,75,180,.45),(1360,560,150,400,.8),(285,690,95,130,1),(545,740,75,90,1),(970,750,90,100,1),(1225,700,95,130,1),(1365,640,75,100,.9),(90,810,130,140,1),(850,790,90,70,1),(1350,810,130,80,1),(890,480,45,100,.3),(1200,500,60,140,.35)], occ=[]),
  's': dict(ridge=[(0,293),(60,291),(120,298),(180,305),(250,313),(310,328),(350,323),(400,330),(440,341),(460,341),(1040,341),(1090,341),(1110,334),(1145,328),(1200,322),(1260,315),(1320,313),(1400,310),(1440,312)], amb=[[(1147,330),(1149.5,302),(1148,299),(1150,294),(1150,290),(1154,285),(1158,290),(1158,294),(1160,299),(1158.5,302),(1161,330)]], tree=0,
    win=[(707,717,28,18,1),(763,722,27,17,.8),(808,714,9,18,.9),(820,705,6,14,.6),(580,763,31,21,.9),(526,753,16,20,.5),(630,753,12,20,1),(655,742,10,20,.8),(285,765,24,36,1),(342,742,24,32,.9),(343,800,30,20,.7),(1080,711,11,25,.8),(1107,730,15,30,1),(1171,742,32,24,1),(1228,742,28,18,.8),
      (493,577,9,7,1),(507,577,9,7,1),(524,578,8,7,.7),(541,590,5,8,.8),(588,593,8,7,.8),(606,595,8,7,1),(633,596,6,9,.9),(772,612,9,7,1),(788,612,9,7,.8),(823,605,5,9,.9),(834,629,7,6,1),(847,629,7,6,.8),(860,630,6,6,.6),(899,614,8,8,1),(913,614,8,8,.8),(926,614,8,8,1),(970,632,9,8,.9),(1028,608,7,8,1),(1047,608,8,8,.8),(1065,602,6,8,.7),(1123,594,8,7,1),(1139,594,8,7,1),(1160,591,8,7,.7),(1184,579,5,7,.8),(1231,591,8,8,1),(1248,577,7,7,.7),(1275,595,8,8,1),(1075,629,8,7,.8),(1092,630,9,7,1),(1108,628,6,7,.7),
      (325,544,7,7,1),(347,543,6,8,.8),(217,577,8,8,1),(235,577,8,8,1),(251,575,7,8,.6),(173,545,8,9,1),(148,525,6,8,.8),(16,558,9,7,1),(37,556,9,7,.9),(58,555,9,7,1),(98,526,7,8,1),(110,522,6,8,.7),(80,497,6,5,.9),(305,638,9,9,.9),(325,632,9,9,.7),(500,655,8,9,1),(480,666,8,9,.7),(430,692,14,12,.9),(1285,470,6,6,.8),(1303,470,6,7,1),(1372,521,7,6,1),(1386,521,6,6,.7),(1322,560,8,6,.8),(1346,563,7,6,1),
      (50,438,5,4,1),(85,421,4,4,.8),(95,457,4,4,1),(60,473,5,4,.9),(130,425,4,4,.9),(160,434,4,4,1),(188,430,4,4,.8),(205,421,3,4,1),(232,414,3,4,.8),(255,411,3,4,1),(135,481,5,5,1),(122,450,4,4,.7),(30,472,4,4,1),(22,502,5,4,.8),(100,440,4,3,.9),(75,452,4,3,.7)],
    lamp=[(555,552,.45),(699,562,.45),(838,571,.45),(1090,563,.45),(1225,443,.35),(934,466,.3),(910,640,.9),(567,592,.7),(380,578,.4)], mir=0,
    water=[[(460,343),(1050,343),(1080,362),(1200,372),(1440,379),(1440,428),(1400,420),(1350,440),(1300,462),(1240,464),(1050,468),(1050,488),(1160,492),(1290,512),(1240,540),(1130,550),(1010,512),(1000,522),(1060,551),(900,560),(700,553),(560,540),(460,522),(380,505),(320,482),(298,462),(320,444),(400,434),(500,414),(500,395)]],
    sway=[(90,820,190,260,1),(1360,810,160,230,1),(450,810,95,120,1),(660,810,70,60,.9),(1040,800,90,80,.9),(220,500,60,40,.4),(690,620,70,60,.5),(560,660,60,50,.6),(870,700,60,60,.7),(1130,625,45,45,.5),(1400,500,90,90,.5),(80,600,90,50,.6),(1000,725,50,50,.7),(1200,800,60,50,.8)],
    occ=[[(1058,690),(1056,676),(1068,662),(1096,640),(1180,640),(1200,760),(1058,760)],[(565,585),(569,585),(569,655),(565,655)],[(908,634),(913,634),(913,700),(908,700)],[(676,663),(700,650),(812,658),(830,680),(676,700)]])}
def ridge(L, pts, R=6):
    p = np.array(pts, float); g = np.interp(np.arange(W), p[:, 0], p[:, 1]); E = np.abs(np.gradient(G(L, 1.), axis=0)); c = np.stack([E[np.clip(np.round(g + k).astype(int), 0, H - 1), np.arange(W)] for k in range(-R, R + 1)]); c = c / (c.max(0) + 1e-5) - np.abs(np.arange(-R, R + 1))[:, None] * .012; s = c.copy(); T = np.zeros_like(c, int)
    for x in range(1, W): q = np.stack([np.r_[[-9] * (max(0, -j)), s[max(0, j):len(s) + min(0, j), x - 1], [-9] * max(0, j)] - abs(j) * .12 for j in (-2, -1, 0, 1, 2)]); T[:, x] = q.argmax(0) - 2; s[:, x] += q.max(0)
    k = np.zeros(W, int); k[-1] = s[:, -1].argmax()
    for x in range(W - 1, 0, -1): k[x - 1] = np.clip(k[x] + T[k[x], x], 0, 2 * R)
    return G1(g + k - R, .9)
def wheel(a): # 把畫裡的摩天輪拿掉(轉動的由畫面即時畫)
    c = ((X - 431) ** 2 + (Y - 520) ** 2 < 53 ** 2) | ((np.abs(X - 431) < 14 + np.maximum(Y - 530, 0) * .62) & (Y > 520) & (Y < 580)); m = G(c.astype(np.float32), 1.2); o = a.copy(); xl, xr = 374, 489; lc, rc = a[:, xl - 5:xl + 1].mean(1), a[:, xr:xr + 6].mean(1); rng = np.random.default_rng(3)
    for x in range(xl, xr):
        t = ss(0, 1, (x - xl) / (xr - xl)); yy = np.arange(H); s = .20; f = lambda q, y: np.stack([np.interp(y, yy, q[:, j]) for j in range(3)], -1); o[:, x] = mix(f(lc, yy - s * (x - xl)), f(rc, yy + s * (xr - x)), t)
    o += G(rng.normal(size=(H, W)), (.8, 3))[..., None] * .05; return mix(a, o, m[..., None])
for si, src in (('l', sys.argv[1]), ('s', sys.argv[2])):
    sheet = Image.open(src).convert('RGB'); q = S[si]; fx = sheet.width / 2000
    for n in range(4):
        if only and f'{si}{n}' not in only: continue
        x0, y0 = n % 2 * 1000, n // 2 * 562.5; im = sheet.resize((W, H), Image.LANCZOS, box=[v * fx for v in (x0 + 3, y0 + 2.5, x0 + 997, y0 + 560)]).filter(ImageFilter.UnsharpMask(1.2, 55, 2)); a = np.asarray(im).astype(np.float32) / 255
        if si == 's': a = wheel(a)
        a = a.clip(0, 1); L = a @ K; r = ridge(L, q['ridge']); base = ss(-1.1, 1.1, Y - r); land = base.copy(); am = poly(q['amb']) > .5
        if q['tree']: # 樹葉縫裡的天空:先用顏色分,再跟補出來的天空比
            f = np.dstack([a, a[..., 0:1] - a[..., 1:2], a[..., 2:3] - a[..., 1:2]]); f[..., 3:] *= 2.; F = np.dstack([f, np.abs(L - G(L, 2.5))[..., None] * 4]); sk = F[(~am) & (Y < r - 8)][::37]; ld = F[(Y > 345) & (Y < 455) & ((X < 470) | (X > 1090))][::23]; ld = np.vstack([ld, F[(Y < 200) & (X < 330)][::29]]); from scipy.spatial import cKDTree as T
            pt = F[am]; d1 = T(sk).query(pt, k=3)[0].mean(1); d2 = T(ld).query(pt, k=3)[0].mean(1); p = np.zeros((H, W), np.float32); p[am] = ss(.95, 1.9, d1 / (d2 + .012)); w0 = np.where(am, (p < .15) & (d1f := (lambda z: (z.__setitem__(am, d1), z)[1])(np.zeros((H, W), np.float32)) < .055), Y < r - 6).astype(np.float32)
            for _ in range(2): bg = fill(a, w0); df = np.sqrt((((a - bg) * np.array([1, 1, 1.])) ** 2).sum(-1)); al = ss(.045, .13, df); al = np.maximum(al * ss(.0, .5, p + .35), p * ss(.02, .06, df)); land = np.where(am, np.maximum(al, base), base); w0 = np.where(am, land < .05, Y < r - 6).astype(np.float32)
            if n == 3: land = np.where(am & (X < 640), np.maximum(land, ss(.035, .085, L - bg @ K)), land) # 樹枝上的雪比天空亮
            lb, k = label(land > .25); z = np.bincount(lb.ravel()); land = np.where((lb > 0) & (z[lb] < 500), 0, land); land = np.where(Y > 343, np.maximum(land, (X < 540) | (X > 1000)), land) # 雲的邊不算樹
        else: land = np.maximum(base, poly(q['amb'], .5))
        w0 = ((G(land, 1.) < .06) & (Y < r - 4)).astype(np.float32); bg = fill(a, w0); water = poly(q['water'], 3.)
        far = land * (ss(440, 540, X) * ss(1090, 1000, X) * (1 - ss(0, 130, Y - r)) if si == 'l' else 1 - ss(0, 75, Y - r)); snow = n == 3; L2 = L
        if n == 2: L2 = mix(L, L * .42 / (G(L, 46) + .05), water * .9 * ss(.40, .60, L)) # 晚上沒有夕陽的倒影
        a2 = a * (L2 / (L + .01))[..., None]; t = np.clip(L2, 0, 1)[..., None]; v = L2[..., None] + (a2 - L2[..., None]) * (.22 if snow else .30); kk = (t ** 1.55) * (1. if snow else .80); c = np.array([.016, .032, .085]) + kk * np.array([.36, .50, .80]) * (.94 if snow else .74) * (.55 + .45 * v / (L2[..., None] + .08)); c = mix(c, np.array([.125, .185, .345]) + (c - .1) * .35, (far * (.72 if si == 'l' else .62))[..., None])
        h = np.clip(Y / r, 0, 1)[..., None]; sky = mix(mix(np.array([.030, .050, .135]), np.array([.075, .125, .285]), ss(0, .72, h)), np.array([.215, .285, .455]), ss(.55, 1.05, h) ** 1.4); ls = bg @ K; cl = G(ls, 1.5) - G(ls, 90); cl = (np.clip(cl / (.10 if n in (0, 3) else .22), -1, 1) * ss(.02, .30, Y / r))[..., None]; sky = sky + np.where(cl > 0, cl * np.array([.10, .125, .175]), cl * np.array([.018, .022, .038])) * (.75 if n else .55)
        o = mix(sky, c, land[..., None]); win = np.zeros((H, W), np.float32); em = np.zeros((H, W, 3), np.float32); sp = np.zeros((H, W), np.float32); Ls = G(L, .6)
        for i, (x, y, w_, h_, b) in enumerate(q['win']): # 每個季節差一兩點,找最暗的位置
            best = (-9, x, y); R = 3 if w_ > 5 else 2
            for dy in range(-R, R + 1):
                for dx in range(-R, R + 1): x1, x2, y1, y2 = max(3, int(x + dx - w_ / 2)), min(W - 4, int(x + dx + w_ / 2) + 1), int(y + dy - h_ / 2), min(H - 4, int(y + dy + h_ / 2) + 1); z = Ls[y1:y2, x1:x2]; u = Ls[y1 - 3:y2 + 3, x1 - 3:x2 + 3]; e = (u.sum() - z.sum()) / max(1, u.size - z.size) - z.mean() - .004 * (abs(dx) + abs(dy)); best = max(best, (e, x + dx, y + dy))
            _, x, y = best; g = a[int(min(H - 1, y)), int(x)]; leaf = max(g[1] - max(g[0], g[2]), (g[0] - g[1]) - .12 if n != 2 else 0); 
            if best[0] < -.02 or leaf > .08: continue # 被樹擋住了
            m = ss(.9, -.4, np.abs(X - x) - w_ / 2) * ss(.9, -.4, np.abs(Y - y) - h_ / 2); hue = np.array([[1., .74, .36], [1., .82, .50], [1., .66, .28]][i % 3]); b *= min(1, (90 / (w_ * h_)) ** .42); win = np.maximum(win, m); em += (m * b)[..., None] * hue
            if q['mir']: yy = 2 * q['mir'] - y + 10; em += (np.exp(-((X - x) / (w_ * .55)) ** 2 - ((Y - yy - 14) / 26) ** 2) * (.6 + .4 * np.sin(Y * 1.3 + np.sin(Y * .4) * 2)) * .30 * b * water)[..., None] * hue
        for x, y, b in q['lamp']: em += (np.exp(-((X - x) ** 2 + (Y - y) ** 2) / (2 * (1. + b) ** 2)) * 1.3)[..., None] * np.array([1., .86, .60]); sp += b * np.exp(-(((X - x) / (46 * b + 6)) ** 2 + ((Y - y - 40 * b) / (30 * b + 5)) ** 2))
        lit = em * (.62 + .55 * ss(.12, .75, L))[..., None]; o = mix(o, o * .25, win[..., None]) + lit; g1, g2, g3 = [np.stack([G(em[..., j], s) for j in range(3)], -1) for s in (3.2, 11, 34)]; al = (a ** 1.1) * land[..., None]; o = o + al * (g1 * 1.1 + g2 * 3.2 + g3 * 5.5) + (g1 * .34 + g2 * .55 + g3 * .55); o = o + al * sp[..., None] * np.array([.62, .44, .22]) * .72
        o = np.clip(o, 0, None); o = np.where(o > .8, .8 + .2 * (1 - np.exp(-(o - .8) / .2)), o); sv = lambda z: (z.clip(0, 1) * 255 + .5).astype(np.uint8); P = f'{D}/cat_{si}'
        Image.fromarray(sv(a)).save(f'{P}view{n}.webp', quality=82, method=6); Image.fromarray(sv(np.dstack([o, land])), 'RGBA').save(f'{P}night{n}.webp', quality=82, method=6, exact=True)
        def full(z): e = np.stack([G1(z[np.clip(r - 6, 0, H - 1).astype(int), np.arange(W), j], 34, mode='nearest') for j in range(3)], -1); return mix(z, e[None], ss(-40, -5, Y - r)[..., None])
        Image.fromarray(sv(np.vstack([full(bg)[:400], full(sky.astype(np.float32))[:400]]))).save(f'{P}sky{n}.webp', quality=84, method=6); sw = np.zeros((H, W), np.float32)
        for x, y, w_, h_, b in q['sway']: t2 = np.clip((y - Y) / h_, 0, 1.15); sw = np.maximum(sw, b * ss(1.15, .55, np.abs(X - x) / w_) * ss(0, .5, t2) * ss(1.15, .95, t2))
        sw = G(sw, 5) * (1 - water); Image.fromarray(sv(np.dstack([sw, water, sw * 0, poly(q['occ'], .6)])), 'RGBA').save(f'{P}mask{n}.webp', quality=78, method=6, exact=True); print(si, n, [os.path.getsize(f'{P}{k}{n}.webp') // 1024 for k in ('view', 'night', 'sky', 'mask')], flush=True)
