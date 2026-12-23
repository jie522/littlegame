# 下樓梯的走路圖:原本去背得太乾淨,白色的地方破洞、邊緣有鋸齒,放在深色背景上很明顯
# 補回白色、放大 2 倍並加一圈白色貼紙邊。用法:python3 tools/walk_outline.py <原圖資料夾> <輸出資料夾>(只處理 walk_*.png;原圖在版本 2026.12.6 以前)
import sys, os, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PAD, Z = 4, 2  # 四周多留幾個像素(原圖大小)、放大倍數
for f in sorted(glob.glob(os.path.join(sys.argv[1], 'walk_*.png'))):
    im = Image.open(f).convert('RGBA'); b = Image.new('RGBA', (im.width + PAD * 2, im.height + PAD * 2)); b.paste(im, (PAD, PAD))
    a = np.array(b).astype(float); al = a[..., 3:] / 255
    on = Image.fromarray(((al[..., 0] > .5) * 255).astype('uint8')).copy()
    m = on.filter(ImageFilter.MaxFilter(3)).copy(); ImageDraw.floodfill(m, (0, 0), 128)  # 從外面進不去的洞都補起來
    m = Image.fromarray(((np.array(m) != 128) * 255).astype('uint8')).filter(ImageFilter.MinFilter(3))
    # 太小的碎屑(去背留下的線)拿掉:先縮再放
    core = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5)); m = Image.fromarray(np.minimum(np.array(m), np.array(core)))
    size = (b.width * Z, b.height * Z)
    rgb = Image.fromarray((a[..., :3] * al + 255 * (1 - al)).clip(0, 255).astype('uint8')).resize(size, Image.LANCZOS)
    s = m.resize(size, Image.BICUBIC).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
    s = s.point(lambda v: max(0, min(255, round((v - 70) * 2.4))))
    rgb.putalpha(s); rgb.save(os.path.join(sys.argv[2], os.path.basename(f)), optimize=True)
