# 把 tools/guess_scene.py 算出來的圖裁成遊戲用的素材(把每顆鍵帽 / 燈號四周多餘的透明邊裁掉,排成整齊的格子)
# 用法:python3 tools/guess_stitch.py <guess_scene.py 的輸出資料夾> <assets 資料夾>
#   guess_keys.webp   6 x 2 格:0~9、空白鍵帽、倒退鍵(每格大小一樣,鍵帽置中)
#   guess_pegs.webp   3 x 1 格:A 燈、B 燈、空的燈座
#   guess_board.webp  紀錄板(原樣縮小成 512 x 512,CSS 用 border-image 九宮格)
import sys, os
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]


def cells(im, cols, rows):
    cw, ch = im.width // cols, im.height // rows
    return [im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)) for r in range(rows) for c in range(cols)]


def tight(cs, pad=4):  # 每格都裁成同樣大小:以每顆的不透明範圍為中心,大小取所有格子裡最大的
    boxes = [c.getbbox() for c in cs]
    w = max(b[2] - b[0] for b in boxes) + pad * 2
    h = max(b[3] - b[1] for b in boxes) + pad * 2
    out = []
    for c, b in zip(cs, boxes):
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        t = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        t.alpha_composite(c, (int(round(w / 2 - cx)), int(round(h / 2 - cy))))
        out.append(t)
    return out, w, h


def sheet(cs, w, h, cols, path, q=92):
    rows = (len(cs) + cols - 1) // cols
    s = Image.new('RGBA', (w * cols, h * rows), (0, 0, 0, 0))
    for i, c in enumerate(cs): s.alpha_composite(c, ((i % cols) * w, (i // cols) * h))
    s.save(path, quality=q, method=6)
    print(os.path.basename(path), s.size, 'cell', w, 'x', h, os.path.getsize(path) // 1024, 'KB')


keys, kw, kh = tight(cells(Image.open(os.path.join(SRC, 'guess_keys.png')).convert('RGBA'), 4, 3))
sheet(keys, kw, kh, 6, os.path.join(OUT, 'guess_keys.webp'))
pegs, pw, ph = tight(cells(Image.open(os.path.join(SRC, 'guess_pegs.png')).convert('RGBA'), 3, 1), 2)
sheet(pegs, pw, ph, 3, os.path.join(OUT, 'guess_pegs.webp'))
b = Image.open(os.path.join(SRC, 'guess_board.png')).convert('RGBA').resize((512, 512), Image.LANCZOS)
b.save(os.path.join(OUT, 'guess_board.webp'), quality=90, method=6)
print('guess_board.webp', os.path.getsize(os.path.join(OUT, 'guess_board.webp')) // 1024, 'KB')
