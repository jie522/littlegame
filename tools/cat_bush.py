# 陽台樓下的樹叢(四季),一筆一筆點出來 → cat_bush0~3.webp(1536×512,左右可以接起來)
# 用法:python tools/cat_bush.py assets
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter
D = sys.argv[1]; W, H, Q = 1536, 512, 2
P = [([(70,96,66),(104,134,84),(148,176,108),(190,206,140)], [(196,126,140),(226,160,172),(243,192,200),(253,226,228)]),
     ([(38,78,52),(62,112,62),(98,150,76),(150,190,100)], [(52,92,48),(88,136,62),(134,178,80),(184,210,118)]),
     ([(92,50,30),(150,74,34),(204,108,44),(236,158,72)], [(110,72,32),(168,116,42),(214,162,62),(240,202,112)]),
     ([(128,132,142),(190,196,206),(228,232,238),(252,252,252)], [(112,110,112),(178,180,186),(226,229,234),(250,250,250)])]
for n in range(4):
    R = random.Random(n * 7 + 3); im = Image.new('RGBA', (W * Q, H * Q), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def dab(x, y, r, a, c):
        k = 9; e = [(x + math.cos(t * 6.283 / k) * r * (.8 + .4 * R.random()), y + math.sin(t * 6.283 / k) * r * .72 * (.8 + .4 * R.random())) for t in range(k)]; ca, sa = math.cos(a), math.sin(a); e = [(x + (p - x) * ca - (q - y) * sa, y + (p - x) * sa + (q - y) * ca) for p, q in e]
        for o in (-W, 0, W):
            if -r * 2 < x + o < W + r * 2: d.polygon([((p + o) * Q, q * Q) for p, q in e], fill=c + (255,))
    B = [(R.random() * W, 95 + 420 * (i / 46) + R.uniform(-22, 22), R.uniform(70, 120) * (.75 + .5 * i / 46), R.random() < (.38 if n == 0 else .5)) for i in range(46)]
    for x, y, r, k in sorted(B, key=lambda q: q[1]):
        pal = P[n][k]; f = r / 100; m = int(260 * f); depth = .80 + .20 * min(1, y / 460)
        for t in range(26): dab(x + R.uniform(-.8, .8) * r, y + R.uniform(-.35, .8) * r, r * .32, R.random() * 3, tuple(int(v * depth + (1 - depth) * u) for v, u in zip(pal[0], (176, 196, 206))))
        for i in range(m): # 由暗到亮,光從左上來
            t = i / m; a = R.random() * 6.283; q = math.sqrt(R.random()) * (1 - .30 * t); px, py = math.cos(a) * q * r * 1.12, math.sin(a) * q * r * .82; li = -(px * .45 + py) / r + R.uniform(-.35, .35)
            if t > .35 and li < -.1 + .5 * (t - .35): continue
            c = pal[min(3, int(t * 2.2 + max(0, li) * 1.7))]; j = R.uniform(-9, 9); hz = 1 - depth; c = tuple(int(max(0, min(255, (v + j) * (1 - hz) + hz * u))) for v, u in zip(c, (176, 196, 206))); dab(x + px, y + py, R.uniform(4, 8.5) * (.8 + .5 * f) * (1.35 - .5 * t), R.random() * 3.1, c)
        if n == 3: # 雪堆在上面,露出幾枝樹枝
            for _ in range(5): a = R.uniform(-2.3, -.85); L = r * R.uniform(.8, 1.12); x1, y1 = x + math.cos(a) * L, y + math.sin(a) * L * .9; d.line([((x + math.cos(a) * r * .3) * Q, (y + math.sin(a) * r * .3) * Q), (x1 * Q, y1 * Q)], fill=(112, 96, 98, 255), width=4)
    im = im.resize((W, H), Image.LANCZOS); im.save(f'{D}/cat_bush{n}.webp', quality=80, method=6); print(n, os.path.getsize(f'{D}/cat_bush{n}.webp'))
