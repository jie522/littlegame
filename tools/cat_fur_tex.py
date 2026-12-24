# 貓毛的毛束貼圖:用 Blender 做出 8 束毛(前 4 束長毛、後 4 束短毛),每束十幾根有粗細、有捲度的細毛,正交算圖
# 用法:python tools/cat_fur_tex.py <assets>  → cat_fur.webp(R 每根的亂數、G 前後深度 x 圓柱的明暗、B 形狀;不用透明通道,Safari 會把透明處的顏色弄丟)
import bpy, sys, random, math, os, numpy as np
from PIL import Image
OUT = sys.argv[1]; random.seed(11); W, H = 1024, 512
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'
m = bpy.data.materials.new('h'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; N.clear(); L = nt.links.new
oi, ge, cb, em, ou = [N.new('ShaderNode' + k) for k in ('ObjectInfo', 'NewGeometry', 'CombineColor', 'Emission', 'OutputMaterial')]; sp, sn = N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeSeparateXYZ'); L(ge.outputs['Position'], sp.inputs[0]); L(ge.outputs['Normal'], sn.inputs[0])
def mad(s, a, b): q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.use_clamp = True; L(s, q.inputs[0]); q.inputs[1].default_value = a; q.inputs[2].default_value = b; return q.outputs[0]
col = N.new('ShaderNodeSeparateColor'); L(oi.outputs['Color'], col.inputs[0]); L(col.outputs[0], cb.inputs[0]); L(mad(sp.outputs[2], 1.6, .5), cb.inputs[1]); L(mad(sn.outputs[0], .5, .5), cb.inputs[2]); L(cb.outputs[0], em.inputs[0]); L(em.outputs[0], ou.inputs[0])
def strand(x0, x1, ln, r, z, bow, wv):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 3; s = cu.splines.new('POLY'); n = 26; s.points.add(n - 1); ph = random.uniform(0, 6)
    for i in range(n):
        t = i / (n - 1); e = t * t * (3 - 2 * t); s.points[i].co = (x0 + (x1 - x0) * e + bow * math.sin(math.pi * t) + wv * math.sin(ph + t * 7) * t, t * ln * 4, z + .06 * math.sin(ph + t * 4), 1); s.points[i].radius = r * (1 - t ** 2.2) ** .8 * (.75 + .25 * min(1, t * 6)) + .0012
    cu.materials.append(m); o = bpy.data.objects.new('s', cu); v = random.random(); o.color = (v, v, v, 1); sc.collection.objects.link(o)
for k in range(8):
    lng = k < 4; n = 10 if lng else 9; tips = [random.uniform(.36, .64) for _ in range(2)]
    for i in range(n):
        x = .15 + .7 * (i + random.uniform(.15, .85)) / n; tp = min(tips, key=lambda q: abs(q - x)); c = random.uniform(.45, .95) if lng else random.uniform(.1, .5); x1 = min(.93, max(.07, x + (tp - x) * c + random.uniform(-.05, .05))); ed = 1 - abs(x - .5) * .5  # 旁邊的毛比較短,整束往尖端收
        strand(k + x, k + x1, random.uniform(.5, 1) * ed ** .5 * .985, random.uniform(.034, .052) if lng else random.uniform(.036, .055), random.uniform(-.2, .2), random.uniform(-.05, .05), random.uniform(0, .02))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 8; cam.location = (4, 2, 5); sc.render.resolution_x = W * 2; sc.render.resolution_y = H * 2; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
fp = os.path.abspath('fur_raw.exr'); sc.render.filepath = fp; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(fp); a = np.empty(W * H * 16, 'f4'); im.pixels.foreach_get(a); a = a.reshape(H * 2, W * 2, 4)  # 第 0 列是最下面(毛根)
a = a.reshape(H, 2, W, 2, 4).mean((1, 3)); al = a[..., 3:]; c = a[..., :3] / np.maximum(al, 1e-4); w = (al > .02).astype('f4'); c = c * w  # 空白處填附近的顏色,縮小時邊緣才不會變黑
for _ in range(60):
    s = sum(np.roll(c, d, ax) for d in (1, -1) for ax in (0, 1)); sw = sum(np.roll(w, d, ax) for d in (1, -1) for ax in (0, 1)); f = (w < .5) & (sw > .5); c = np.where(f, s / np.maximum(sw, 1), c); w = np.where(f, 1, w)
nz = np.sqrt(np.clip(1 - (c[..., 2:] * 2 - 1) ** 2, 0, 1)); o = np.concatenate([c[..., :1], c[..., 1:2] * (.5 + .5 * nz), al], 2).clip(0, 1); f = os.path.join(OUT, 'cat_fur.webp'); Image.fromarray((o * 63).round().astype('u1') * 4 + 3).save(f, lossless=True, method=6); print(os.path.getsize(f), 'coverage', round(float(al.mean()), 2))
