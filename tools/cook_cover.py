# 用 6 位廚師的立繪合成忙翻天食堂的封面(cover.webp)和遊戲圖示(game_icons.webp 的最後一格):python3 tools/cook_cover.py
from PIL import Image, ImageFilter, ImageDraw
V = lambda n, k='v': Image.open(f'assets/cook/{k}_{n}.webp').convert('RGBA')
def put(o, im, cx, foot, s):
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); x, y = round(cx - im.width / 2), round(foot - im.height * 372 / 384)
    sh = Image.new('RGBA', o.size); ImageDraw.Draw(sh).ellipse((cx - 62 * s, foot - 12 * s, cx + 62 * s, foot + 14 * s), fill=(40, 20, 10, 130)); o.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6 * s))); o.alpha_composite(im, (max(0, x), max(0, y)) , (max(0, -x), max(0, -y)))
bg = Image.open('assets/cook/w1.webp').convert('RGBA')
o = bg.copy()
for n, x, y, s, k in [('yue', 210, 655, .92, 'v'), ('hai', 1070, 655, .98, 'v'), ('leo', 385, 672, .98, 'v'), ('nana', 895, 672, .98, 'v'), ('tan', 725, 692, 1.06, 'v'), ('mai', 555, 692, 1.06, 'v')]: put(o, V(n, k), x, y, s)
o.convert('RGB').save('assets/cook/cover.webp', quality=84, method=6)
g = Image.open('assets/game_icons.webp').convert('RGB'); W, H = g.width // 4, g.height // 6
t = bg.crop((330, 60, 330 + 620, 60 + 443)).resize((W * 2, H * 2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3)); t = Image.blend(t, Image.new('RGBA', t.size, (255, 190, 90, 255)), .38)
for n, x, y, s in [('hai', 128, 700, 1.62), ('leo', 548, 700, 1.62), ('mai', 338, 760, 1.85)]: put(t, V(n), x, y, s)
g.paste(t.resize((W, H), Image.LANCZOS).convert('RGB'), (3 * W, 5 * H)); g.save('assets/game_icons.webp', quality=93, method=6)
