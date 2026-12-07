# 猜數字鍵帽的遮罩圖:白色 = 要刻進去再填漆的字,黑色 = 平的鍵帽頂面;給 tools/guess_scene.py 用
# 用法:python3 tools/guess_masks.py <輸出資料夾> [粗體字型檔]   →   mask_0..9.png、mask_back.png(倒退鍵的箭頭)、mask_blank.png
import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
FONT = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
N = 1024
os.makedirs(OUT, exist_ok=True)
font = ImageFont.truetype(FONT, 640)
for d in range(10):
    im = Image.new('L', (N, N), 0)
    ImageDraw.Draw(im).text((N / 2, N / 2 + 10), str(d), font=font, fill=255, anchor='mm')
    im.filter(ImageFilter.GaussianBlur(2.2)).save(os.path.join(OUT, f'mask_{d}.png'))
im = Image.new('L', (N, N), 0)  # 倒退鍵:往左的箭頭 + 一個小叉叉
dr = ImageDraw.Draw(im)
dr.polygon([(170, 512), (380, 300), (850, 300), (850, 724), (380, 724)], fill=255)
dr.polygon([(250, 512), (410, 352), (790, 352), (790, 672), (410, 672)], fill=0)
for a, b in [((500, 410), (690, 614)), ((690, 410), (500, 614))]:
    dr.line([a, b], fill=255, width=64)
im.filter(ImageFilter.GaussianBlur(2.2)).save(os.path.join(OUT, 'mask_back.png'))
Image.new('L', (N, N), 0).save(os.path.join(OUT, 'mask_blank.png'))
print('ok')
