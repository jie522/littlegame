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
px, py, a, k = W * .585, H * .36, math.radians(-28), 9.5
def tri(c, *q): d.polygon([(px + k * (u * math.cos(a) - v * math.sin(a)), py + k * (u * math.sin(a) + v * math.cos(a))) for u, v in q], fill=c)
glow(px, py, 90, (255, 240, 180), 150); d = ImageDraw.Draw(im)
tri('#ffffff', (17, 0), (-13, -13), (-7, -1)); tri('#c6d2f4', (17, 0), (-13, 13), (-7, 1)); tri('#8596cc', (17, 0), (-7, -2), (-10, 0), (-7, 2)); tri('#ff7a59', (-13, -13), (-6, -9.4), (-5.4, -5), (-9.6, -6.6)); tri('#e8603f', (-13, 13), (-6, 9.4), (-5.4, 5), (-9.6, 6.6))
f = os.path.join(A, 'game_icons.webp'); sh = Image.open(f).convert('RGB'); assert sh.size == (1344, 1440), sh.size
sh.paste(im.convert('RGB').resize((336, 240), Image.LANCZOS), (2 * 336, 5 * 240)); sh.save(f, quality=93, method=6)
