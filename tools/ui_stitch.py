# 把 tools/ui_scene.py 算好的圖拼成介面用的 webp
# 背景稍微模糊(像鏡頭景深),前面的卡片才會跳出來
# 用法:python3 tools/ui_stitch.py <算圖資料夾> <assets 資料夾>
#   ui_icons.webp  6 x 4 格(每格 192):順序要和 game.js 的 UI_ICON 一樣
#   ui_count.webp  4 格(每格 480 x 360):3、2、1、GO!
#   ui_title.webp  直的 4 格(每格 960 x 300 縮成 720 x 225):勝利!、遊戲結束、平手、再接再厲
#   ui_podium.webp 頒獎台、ui_sky.webp 天空島背景
import sys, os
from PIL import Image, ImageFilter
SRC, DST = sys.argv[1:3]
op = lambda n: Image.open(os.path.join(SRC, n)).convert('RGBA')
im = Image.new('RGBA', (192 * 6, 192 * 4))
for k in range(24): im.paste(op('icon_%02d.png' % k).resize((192, 192), Image.LANCZOS), (k % 6 * 192, k // 6 * 192))
im.save(os.path.join(DST, 'ui_icons.webp'), quality=88, method=6)
im = Image.new('RGBA', (480 * 4, 360))
for k in range(4): im.paste(op('count_%d.png' % k).resize((480, 360), Image.LANCZOS), (480 * k, 0))
im.save(os.path.join(DST, 'ui_count.webp'), quality=88, method=6)
im = Image.new('RGBA', (720, 225 * 4))
for k in range(4): im.paste(op('title_%d.png' % k).resize((720, 225), Image.LANCZOS), (0, 225 * k))
im.save(os.path.join(DST, 'ui_title.webp'), quality=88, method=6)
op('podium.png').save(os.path.join(DST, 'ui_podium.webp'), quality=88, method=6)
Image.open(os.path.join(SRC, 'bg.png')).convert('RGB').filter(ImageFilter.GaussianBlur(2.6)).save(os.path.join(DST, 'ui_sky.webp'), quality=84, method=6)
op('cloud.png').save(os.path.join(DST, 'ui_cloud.webp'), quality=88, method=6)
