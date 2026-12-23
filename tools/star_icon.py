# 星軌郵差的卡片圖示:用 assets/star_planets.webp 的星球拼一張夜空,貼到 assets/game_icons.webp 的第 23 格(第 3 欄、第 6 列)
# 用法:python3 tools/star_icon.py <assets 資料夾>
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter
A = sys.argv[1]; S = 3; W, H = 336 * S, 240 * S
im = Image.new('RGBA', (W, H))
d = ImageDraw.Draw(im)
for y in range(H):
    t = y / H; d.line([(0, y), (W, y)], fill=(int(38 + 76 * t), int(30 + 42 * t), int(104 + 76 * t), 255))
def glow(x, y, r, c, a):
    l = Image.new('RGBA', im.size, c + (0,)); ImageDraw.Draw(l).ellipse([x - r, y - r, x + r, y + r], fill=c + (a,)); im.alpha_composite(l.filter(ImageFilter.GaussianBlur(r * .45)))
glow(W * .74, H * .3, 210, (225, 100, 200), 110); glow(W * .2, H * .75, 230, (70, 130, 255), 120)
rnd = random.Random(4); d = ImageDraw.Draw(im)
for _ in range(70):
    x, y, r = rnd.random() * W, rnd.random() * H, rnd.uniform(1, 4); d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 246, 220, rnd.randint(120, 255)))
P = Image.open(os.path.join(A, 'star_planets.webp')).convert('RGBA')
def planet(k, x, y, size): p = P.crop((k % 4 * 256, k // 4 * 256, k % 4 * 256 + 256, k // 4 * 256 + 256)).resize((size, size), Image.LANCZOS); im.alpha_composite(p, (int(x - size / 2), int(y - size / 2)))
planet(3, W * .3, H * .6, 660); planet(4, W * .83, H * .24, 290); planet(5, W * .9, H * .86, 210)
d = ImageDraw.Draw(im)
pts = [(W * .3 + 290 * math.cos(a), H * .6 + 290 * math.sin(a)) for a in [math.radians(v) for v in range(-150, -38, 8)]]
for i, (x, y) in enumerate(pts): r = 4 + i * .55; d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 226, 122, 90 + i * 11))
glow(W * .6, H * .36, 120, (255, 240, 180), 150)
q = Image.open(os.path.join(A, 'star_plane.webp')).convert('RGBA'); q = q.resize((q.width * 17 // 10, q.height * 17 // 10), Image.LANCZOS).rotate(28, expand=True, resample=Image.BICUBIC)
im.alpha_composite(q, (int(W * .59 - q.width / 2), int(H * .36 - q.height / 2)))
f = os.path.join(A, 'game_icons.webp'); sh = Image.open(f).convert('RGB'); assert sh.size == (1344, 1440), sh.size
sh.paste(im.convert('RGB').resize((336, 240), Image.LANCZOS), (2 * 336, 5 * 240)); sh.save(f, quality=93, method=6)
