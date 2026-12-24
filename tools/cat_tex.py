# 貓咪日常房間的布料細節貼圖:用 Blender 真的排出毛線圈、織線、針織、絨毛、麻繩,從正上方算出法線和凹處的陰影(四邊可以無縫接起來);木紋、灰泥、葉脈用週期雜訊算
# 用法:python tools/cat_tex.py <輸出資料夾>  → cat_detail.webp(8 張 512 直排;R、G 法線,B 明暗)
import bpy, sys, os, math, random, numpy as np
from mathutils import Vector, Matrix
from PIL import Image
OUT = sys.argv[1]; N = 512; random.seed(5); rs = np.random.RandomState(5); TMP = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'cat_tex.exr')


def scene(aod=.05):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = False; s.render.resolution_x = s.render.resolution_y = N; s.render.threads_mode = 'FIXED'; s.render.threads = 4; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'
    m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear(); g = n.new('ShaderNodeNewGeometry'); mu = n.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = (.5, .5, 0); mu.inputs[2].default_value = (.5, .5, 0); l.new(g.outputs['Normal'], mu.inputs[0])
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = aod; ao.samples = 4; sp = n.new('ShaderNodeSeparateXYZ'); l.new(mu.outputs[0], sp.inputs[0]); cb = n.new('ShaderNodeCombineXYZ'); l.new(sp.outputs[0], cb.inputs[0]); l.new(sp.outputs[1], cb.inputs[1]); oi = n.new('ShaderNodeObjectInfo'); r = n.new('ShaderNodeMath'); r.operation = 'MULTIPLY_ADD'; r.inputs[1].default_value = .2; r.inputs[2].default_value = .8; l.new(oi.outputs['Random'], r.inputs[0]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(r.outputs[0], k.inputs[0]); l.new(ao.outputs['AO'], k.inputs[1]); l.new(k.outputs[0], cb.inputs[2])
    e = n.new('ShaderNodeEmission'); l.new(cb.outputs[0], e.inputs[0]); o = n.new('ShaderNodeOutputMaterial'); l.new(e.outputs[0], o.inputs[0]); c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = 1; c.location = (.5, .5, 3)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .5, .22, 1); return s, m


def render(s):
    s.render.filepath = TMP; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(TMP); im.colorspace_settings.name = 'Non-Color'; a = np.empty(N * N * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(N, N, 4)[::-1, :, :3].copy()


def blobs(L, m, s):  # L:(x, y, z, 長, 寬, 高, 轉角)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1); b = bpy.context.object; b.data.shade_smooth(); b.data.materials.append(m); b.hide_render = True
    for x, y, z, a, c, h, r in L:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if -.12 < x + dx < 1.12 and -.12 < y + dy < 1.12: o = bpy.data.objects.new('b', b.data); o.matrix_world = Matrix.Translation((x + dx, y + dy, z)) @ Matrix.Rotation(r, 4, 'Z') @ Matrix.Diagonal((a, c, h, 1)); s.collection.objects.link(o)


def tubes(P, r, m, s):  # P:每條線的點,(x, y, z, 粗細)
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    for q in P: sp = cu.splines.new('POLY'); sp.points.add(len(q) - 1); [setattr(sp.points[i], 'co', (*v[:3], 1)) or setattr(sp.points[i], 'radius', v[3] if len(v) > 3 else 1) for i, v in enumerate(q)]; sp.use_smooth = True
    o = bpy.data.objects.new('t', cu); cu.materials.append(m); s.collection.objects.link(o)


R = []
# 0 羊毛地毯:一圈一圈的毛線頭
s, m = scene(.06); n = 24; L = []
for i in range(n):
    for j in range(n):
        x, y = (i + .5 * (j % 2) + random.uniform(-.2, .2)) / n, (j + random.uniform(-.2, .2)) / n; r = random.uniform(0, 3.14); h = random.uniform(0, .02)
        for t in (-1, 0, 1): L.append((x + math.cos(r) * t * .012, y + math.sin(r) * t * .012, h - abs(t) * .008, .019, .013, .02, r + .9))
blobs(L, m, s); R.append(render(s))
# 1 平織布(沙發):一上一下的織線
s, m = scene(.03); n = 22; P = []
for i in range(n):
    c = (i + .5) / n; w = random.uniform(.85, 1.12); ph = random.uniform(-.08, .08)
    P.append([(t / 160 * 1.2 - .1, c + .0025 * math.sin(6.28318 * (t / 160 * 1.2 - .1) * 3 + ph * 20), .012 * math.cos(math.pi * ((t / 160 * 1.2 - .1) * n - .5 + i)), w) for t in range(161)]); P.append([(c + .0025 * math.sin(6.28318 * (t / 160 * 1.2 - .1) * 2 + ph * 30), t / 160 * 1.2 - .1, -.012 * math.cos(math.pi * ((t / 160 * 1.2 - .1) * n - .5 + i)), w) for t in range(161)])
tubes(P, .0195, m, s); R.append(render(s))
# 2 針織(毯子、抱枕):一個個 V
s, m = scene(.05); nx, ny = 12, 16; L = []
for i in range(nx):
    for j in range(ny):
        for t in (-1, 1): L.append(((i + .5 + t * .23) / nx, (j + .5) / ny, random.uniform(0, .004), .043, .0185, .024, 1.5708 - t * .5))
blobs(L, m, s); R.append(render(s))
# 3 絨毛(貓跳台、貓窩):短短的彎毛
s, m = scene(.05); P = []
for i in range(7000):
    x, y, a, l = random.random(), random.random(), random.gauss(-1.2, .8), random.uniform(.04, .085); b = a + random.uniform(-1.1, 1.1); z = random.uniform(0, .05); q = [(0, 0, z, 1.1), (math.cos(a) * l * .5, math.sin(a) * l * .5, z + .02, .9), (math.cos(a) * l * .5 + math.cos(b) * l * .5, math.sin(a) * l * .5 + math.sin(b) * l * .5, z + .015, .25)]
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            if -.1 < x + dx < 1.1 and -.1 < y + dy < 1.1: P.append([(v[0] + x + dx, v[1] + y + dy, v[2], v[3]) for v in q])
tubes(P, .0052, m, s); R.append(render(s))


def fn(lo, hi, p):  # 四邊接得起來的雜訊(各方向均勻)
    F = np.fft.fft2(rs.randn(N, N)); f = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)); F *= np.where((f > lo) & (f < hi), 1 / np.maximum(f, 1) ** p, 0); o = np.fft.ifft2(F).real; return o / o.std()


def pn(fx, fy, oct=5, g=.5):  # 有方向的雜訊
    yy, xx = np.mgrid[0:N, 0:N] / N; o = np.zeros((N, N)); a = 1
    for k in range(oct):
        for _ in range(9): u, v = rs.randint(-fx * 2 ** k, fx * 2 ** k + 1), rs.randint(-fy * 2 ** k, fy * 2 ** k + 1); o += a * np.cos(2 * np.pi * (u * xx + v * yy) + rs.rand() * 6.283) / 3
        a *= g
    return o


def hmap(h, k, alb):  # 高度 → 法線
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k; z = np.sqrt(1 + dx * dx + dy * dy); return np.stack([.5 - dx / z * .5, .5 - dy / z * .5, alb.clip(0, 1)], 2).astype('f4')


# 4 木紋(紋路沿著 u)
yy, xx = np.mgrid[0:N, 0:N] / N; wp = pn(2, 2, 3); ring = .5 + .5 * np.sin(2 * np.pi * (yy * 9 + wp * .55)); fine = pn(3, 90, 2, .7); pore = np.clip(pn(5, 120, 1) - .7, 0, 1); h = ring ** 3 * .5 + fine * .25 - pore * .8; R.append(hmap(h, 1.4, .8 + .1 * fine - .22 * ring ** 4 - .35 * pore))
# 5 灰泥牆
h = fn(4, 170, 1.15); R.append(hmap(h, .8, .82 + .03 * h))
# 6 麻繩:橫的一圈圈,每圈有斜的股
s, m = scene(.05); n = 9; L = []; k = 16
for j in range(n):
    for i in range(k):
        for q in range(3): L.append(((i + .33 * (q - 1) + .37 * j) / k, (j + .5) / n + (q - 1) * .004, .02 - abs(q - 1) * .003, .07, .0165, .05, .62 + random.uniform(-.06, .06)))
blobs(L, m, s); R.append(render(s))
# 7 葉脈(u 橫、v 由葉柄到葉尖)
u = np.abs(xx - .5) * 2; v = yy; mid = np.exp(-(u / .035) ** 2); sv = (v - u * .22) * 11; side = np.exp(-((sv - np.round(sv)) / .07) ** 2) * (1 - u * .5); h = -mid * 1.4 - side * .5 + .1 * fn(20, 120, .8) + .35 * np.cos((sv - np.round(sv)) * 6.283); R.append(hmap(h, 2.2, .78 + .2 * mid + .1 * side))
o = np.concatenate(R, 0); f = os.path.join(OUT, 'cat_detail.webp'); Image.fromarray((o * 255).clip(0, 255).round().astype('u1')).save(f, quality=76, method=6); print('detail', os.path.getsize(f), [np.round(r.mean((0, 1)), 2).tolist() for r in R])
