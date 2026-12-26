# 遊戲室牆上的六幅貓畫:把 3 欄 × 2 列的圖(白色間隔)裁開,排成一長條給 cat_playroom.bin 用
# 用法:python tools/cat_playroom_art.py <圖.jpg> assets  → cat_art3.webp
import sys, os, numpy as np
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); a = np.asarray(im).astype(int); N = 384
def runs(m, k): # 連續不是白色的範圍,取最長的 k 段
    e = np.flatnonzero(np.diff(np.r_[0, m.astype(int), 0])); r = sorted(zip(e[::2], e[1::2]), key=lambda q: q[0] - q[1])[:k]; return sorted(r)
ink = a.min(2) < 243; X, Y = runs(ink.mean(0) > .3, 3), runs(ink.mean(1) > .3, 2); print(im.size, X, Y); assert len(X) == 3 and len(Y) == 2
out = Image.new('RGB', (N * 6, N)); p = round(im.width * .003)
for i in range(6): (x0, x1), (y0, y1) = X[i % 3], Y[i // 3]; out.paste(im.crop((x0 + p, y0 + p, x1 - p, y1 - p)).resize((N, N), Image.LANCZOS), (i * N, 0))
out.save(os.path.join(sys.argv[2], 'cat_art3.webp'), quality=86)
