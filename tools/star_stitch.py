# 把 8 顆星球拼成 assets/star_planets.webp(4 x 2 格,每格 256 x 256)
# 用法:python3 tools/star_stitch.py <star_00.png 所在的資料夾> <assets 資料夾>
import sys, os
from PIL import Image
s = Image.new('RGBA', (1024, 512), (0, 0, 0, 0))
for i in range(8): s.paste(Image.open(os.path.join(sys.argv[1], 'star_%02d.png' % i)).convert('RGBA'), (i % 4 * 256, i // 4 * 256))
s.save(os.path.join(sys.argv[2], 'star_planets.webp'), quality=92, method=6)
