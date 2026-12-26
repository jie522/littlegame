# 客廳的圖:把 AI 產的九宮格裁成春夏窗景、電視背景、掛畫
# 用法:python tools/cat_living_art.py <九宮格.jpg> assets
import sys
from PIL import Image, ImageFilter
im = Image.open(sys.argv[1]).convert('RGB'); out = sys.argv[2]; X = ((12, 855), (866, 1710), (1720, 2564)); Y = ((12, 479), (490, 958), (970, 1436)); assert im.size == (2576, 1449)
def cell(c, r): return im.crop((X[c][0] + 4, Y[r][0] + 4, X[c][1] - 4, Y[r][1] - 4))
def fit(a, w, h, cx=.5):  # 裁成比例再縮放
    k = min(a.width / w, a.height / h); cw, ch = w * k, h * k; x = min(max(a.width * cx - cw / 2, 0), a.width - cw); y = max((a.height - ch) / 2, 0); return a.resize((w, h), Image.LANCZOS, (x, y, min(x + cw, a.width), min(y + ch, a.height)))
for i in (0, 1): fit(cell(i, 0), 1440, 810).filter(ImageFilter.UnsharpMask(1.6, 60, 2)).save(f'{out}/cat_view{i}.webp', quality=84, method=6)
tv = Image.new('RGB', (1664, 928))  # 左上海底、右上小鳥、左下毛線球、右下壁爐
for i, (c, r) in enumerate(((2, 0), (0, 1), (1, 1), (2, 1))): tv.paste(fit(cell(c, r), 832, 464), (i % 2 * 832, i // 2 * 464))
tv.save(f'{out}/cat_tv.webp', quality=84, method=6)
at = Image.new('RGB', (1592, 752), '#f6e6d2')  # 位置跟 cat_room.py 的 ART 一樣,放大兩倍
for (c, cx), (x, w, h) in zip(((2, .37), (0, .48), (1, .505)), ((0, 256, 376), (256, 300, 196), (556, 240, 340))): at.paste(fit(cell(c, 2), w * 2, h * 2, cx), (x * 2, 0))
at.save(f'{out}/cat_art2.webp', quality=86, method=6)
