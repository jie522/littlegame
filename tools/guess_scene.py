# 猜數字(1A2B)的素材:用 Blender Cycles 算「奶油色機械鍵帽、寶石燈號、胡桃木框絨布紀錄板」
# 用法:先 python3 tools/guess_masks.py <輸出資料夾>/masks,再 blender -b -P tools/guess_scene.py -- <輸出資料夾> [keys,pegs,board]
#   guess_keys.png   1024 x 960    4 x 3 格(每格 256 x 320):0~9、空白鍵帽、倒退鍵;斜著往下看,看得到鍵帽的側面
#   guess_pegs.png    768 x 256    3 格:A 燈(綠寶石)、B 燈(琥珀寶石)、空的燈座
#   guess_board.png  1024 x 1024   紀錄板:胡桃木框 + 深藍絨布,正上方俯視(畫面用 CSS border-image 九宮格拉伸,框寬約 9%)
# 字是遮罩圖 + 真實位移(adaptive subdivision)刻進鍵帽頂面再填漆;順序要和 game.js 的 GUESS 對得上
import bpy, math, sys, os

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.getcwd()
ONLY = set(argv[1].split(',')) if len(argv) > 1 else None
MASKS = os.path.join(OUT, 'masks')


def hexrgb(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def reset(samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = int(os.environ.get('GUESS_SAMPLES', samples))
    sc.cycles.use_denoising = True
    sc.cycles.dicing_rate = 0.6
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (*hexrgb('#fff6ea'), 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.5
    return sc


def area(loc, rot, size, e, col='#ffffff'):
    bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
    l = bpy.context.object; l.data.size, l.data.energy = size, e; l.data.color = hexrgb(col)


def camera(w_units, px_w, px_h, tilt=0.0, z=20.0, cy=0.0):
    sc = bpy.context.scene
    t = math.radians(tilt)
    bpy.ops.object.camera_add(location=(0, cy - z * math.sin(t), z * math.cos(t)), rotation=(t, 0, 0))
    c = bpy.context.object
    c.data.type = 'ORTHO'; c.data.ortho_scale = w_units
    sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = px_w, px_h
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'


def render(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def principled(m):
    return m.node_tree.nodes['Principled BSDF']


def mat(hexc, rough=0.35, coat=0.3, sss=0.0, metal=0.0):
    m = bpy.data.materials.new('m' + hexc); m.use_nodes = True
    p = principled(m)
    p.inputs['Base Color'].default_value = (*hexrgb(hexc), 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = 0.12
    p.inputs['Metallic'].default_value = metal
    if sss:
        p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (0.5, 0.35, 0.2)
    return m


def rbox(loc, size, m, bevel, seg=6):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bv')
    o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth = True
    return o


# ================= 1) 鍵帽 =================
KW, KH = 1.0, 0.46  # 鍵帽寬、高


def keycap_body(cx, cy, m):
    """鍵帽:下面一層寬的「裙邊」+ 上面一層窄一點的頂,兩層都是大圓角"""
    rbox((cx, cy, KH * 0.32), (KW, KW, KH * 0.64), m, 0.12, 7)
    return rbox((cx, cy, KH * 0.72), (KW * 0.88, KW * 0.88, KH * 0.56), m, 0.14, 8)


def face_mat(mask_path):
    """鍵帽頂面:遮罩白色的地方刻進去、填深藍色的漆;其他地方是奶油色塑膠,有細細的磨砂顆粒"""
    m = bpy.data.materials.new('face'); m.use_nodes = True
    m.displacement_method = 'DISPLACEMENT'
    nt = m.node_tree; p = principled(m); out = nt.nodes['Material Output']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(mask_path); img.image.colorspace_settings.name = 'Non-Color'
    img.extension = 'CLIP'; img.interpolation = 'Cubic'
    nt.links.new(tc.outputs['Generated'], img.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs['A'].default_value = (*hexrgb('#f3ebd9'), 1); mix.inputs['B'].default_value = (*hexrgb('#22314d'), 1)
    nt.links.new(img.outputs['Color'], mix.inputs['Factor'])
    nt.links.new(mix.outputs['Result'], p.inputs['Base Color'])
    rg = nt.nodes.new('ShaderNodeMapRange'); rg.inputs['To Min'].default_value = 0.42; rg.inputs['To Max'].default_value = 0.2
    nt.links.new(img.outputs['Color'], rg.inputs['Value']); nt.links.new(rg.outputs['Result'], p.inputs['Roughness'])
    dp = nt.nodes.new('ShaderNodeDisplacement'); dp.inputs['Midlevel'].default_value = 0.0; dp.inputs['Scale'].default_value = -0.03
    nt.links.new(img.outputs['Color'], dp.inputs['Height']); nt.links.new(dp.outputs['Displacement'], out.inputs['Displacement'])
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 160; no.inputs['Detail'].default_value = 6
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.05; bump.inputs['Distance'].default_value = 0.01
    nt.links.new(no.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    p.inputs['Coat Weight'].default_value = 0.25; p.inputs['Coat Roughness'].default_value = 0.2
    p.inputs['Subsurface Weight'].default_value = 0.08; p.inputs['Subsurface Radius'].default_value = (0.4, 0.3, 0.2)
    return m


def keys():
    sc = reset(96)
    body = mat('#efe6d2', 0.4, 0.25, 0.08)
    names = [f'mask_{d}.png' for d in range(10)] + ['mask_blank.png', 'mask_back.png']
    TILT, PX = 26, 1.4
    PY = 1.75 / math.cos(math.radians(TILT))  # 斜著看之後,每列在畫面上剛好佔 1.75 = 320 像素
    for i, nm in enumerate(names):
        cx, cy = (i % 4 - 1.5) * PX, (1 - i // 4) * PY
        keycap_body(cx, cy, body)
        top = rbox((cx, cy, KH + 0.0), (KW * 0.74, KW * 0.74, 0.02), face_mat(os.path.join(MASKS, nm)), 0.008, 3)  # 頂面(刻字的地方),和鍵帽頂差不多平
        sd = top.modifiers.new('sub', 'SUBSURF'); sd.subdivision_type = 'SIMPLE'; sd.levels = 1; sd.render_levels = 1
        sd.use_adaptive_subdivision = True; sd.adaptive_pixel_size = 0.7
    area((-4, -8, 11), (math.radians(38), 0, math.radians(-18)), 12, 1500, '#fff3e2')
    area((8, -3, 5), (math.radians(60), 0, math.radians(62)), 8, 300, '#dfe8ff')
    area((0, 9, 5), (math.radians(-60), 0, 0), 14, 380, '#ffffff')
    # 每格 256 x 320:畫面寬 4 格 = 4 * PX,高 3 格 = 3 * PY * cos(tilt)
    camera(4 * PX, 1024, 960, tilt=TILT, cy=0.0)
    render('guess_keys.png')


# ================= 2) 燈號(寶石) =================
def gem_mat(hexc, glow):
    m = bpy.data.materials.new('gem' + hexc); m.use_nodes = True
    p = principled(m)
    p.inputs['Base Color'].default_value = (*hexrgb(hexc), 1)
    p.inputs['Roughness'].default_value = 0.08
    p.inputs['Coat Weight'].default_value = 0.8; p.inputs['Coat Roughness'].default_value = 0.03
    p.inputs['Subsurface Weight'].default_value = 0.5; p.inputs['Subsurface Radius'].default_value = (0.6, 0.6, 0.6)
    p.inputs['Emission Color'].default_value = (*hexrgb(hexc), 1); p.inputs['Emission Strength'].default_value = glow
    return m


def pegs():
    sc = reset(110)
    brass = mat('#c9a14e', 0.28, 0.1, 0, 0.9)
    hole = mat('#0d1424', 0.7, 0.0)
    for i, (kind, col) in enumerate([('A', '#26d07c'), ('B', '#ffb020'), ('E', None)]):
        cx = (i - 1) * 1.0
        bpy.ops.mesh.primitive_cylinder_add(radius=0.36, depth=0.12, location=(cx, 0, 0.06), vertices=64)  # 黃銅燈座
        o = bpy.context.object
        b = o.modifiers.new('bv', 'BEVEL'); b.width = 0.04; b.segments = 5; b.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='bv')
        o.data.materials.append(brass)
        for f in o.data.polygons: f.use_smooth = True
        bpy.ops.mesh.primitive_cylinder_add(radius=0.27, depth=0.02, location=(cx, 0, 0.121), vertices=64)  # 燈座裡面的洞
        bpy.context.object.data.materials.append(hole)
        if col:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, location=(cx, 0, 0.12))
            g = bpy.context.object
            g.scale = (0.27, 0.27, 0.2)
            bpy.ops.object.transform_apply(scale=True)
            g.data.materials.append(gem_mat(col, 0.6))
            for f in g.data.polygons: f.use_smooth = True
    area((-2, -3, 5), (math.radians(35), 0, math.radians(-25)), 4, 260, '#ffffff')
    area((2, 2, 4), (math.radians(-30), math.radians(25), 0), 3, 80, '#ffe9c8')
    camera(3.0, 768, 256, tilt=18)
    render('guess_pegs.png')


# ================= 3) 紀錄板 =================
def board():
    sc = reset(110)
    S = 10.0
    m = bpy.data.materials.new('Walnut'); m.use_nodes = True
    nt = m.node_tree; p = principled(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.1, 1.0, 1.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    wave = nt.nodes.new('ShaderNodeTexWave'); wave.inputs['Scale'].default_value = 5; wave.inputs['Distortion'].default_value = 6; wave.inputs['Detail'].default_value = 5
    nt.links.new(mp.outputs['Vector'], wave.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*hexrgb('#3a2212'), 1); ramp.color_ramp.elements[1].color = (*hexrgb('#7a4a26'), 1)
    nt.links.new(wave.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.35; p.inputs['Coat Weight'].default_value = 0.5; p.inputs['Coat Roughness'].default_value = 0.15
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.1
    nt.links.new(wave.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    frame = rbox((0, 0, 0.25), (S, S, 0.5), m, 0.5, 8)
    cutter = rbox((0, 0, 0.55), (S - 1.7, S - 1.7, 0.7), m, 0.3, 6)  # 從 z=0.2 往上挖空
    cm = frame.modifiers.new('cut', 'BOOLEAN'); cm.operation = 'DIFFERENCE'; cm.object = cutter; cm.solver = 'EXACT'
    bpy.context.view_layer.objects.active = frame; bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(cutter, do_unlink=True)
    # 深藍絨布
    felt = bpy.data.materials.new('Felt'); felt.use_nodes = True
    nt = felt.node_tree; p = principled(felt)
    no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 260; no.inputs['Detail'].default_value = 8
    big = nt.nodes.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 1.5
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    mx.inputs['A'].default_value = (*hexrgb('#22355e'), 1); mx.inputs['B'].default_value = (*hexrgb('#2c4475'), 1)
    nt.links.new(big.outputs['Fac'], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.95; p.inputs['Sheen Weight'].default_value = 0.6
    b2 = nt.nodes.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.35; b2.inputs['Distance'].default_value = 0.02
    nt.links.new(no.outputs['Fac'], b2.inputs['Height']); nt.links.new(b2.outputs['Normal'], p.inputs['Normal'])
    rbox((0, 0, 0.26), (S - 1.66, S - 1.66, 0.12), felt, 0.03, 3)  # 絨布:頂在 z=0.32,比木框低
    # 框內側一圈細細的黃銅線
    brass = mat('#c9a14e', 0.25, 0.1, 0, 0.9)
    edge = rbox((0, 0, 0.335), (S - 1.66, S - 1.66, 0.03), brass, 0.01, 2)
    inner = rbox((0, 0, 0.335), (S - 1.9, S - 1.9, 0.1), brass, 0.01, 2)
    cm = edge.modifiers.new('cut', 'BOOLEAN'); cm.operation = 'DIFFERENCE'; cm.object = inner; cm.solver = 'EXACT'
    bpy.context.view_layer.objects.active = edge; bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(inner, do_unlink=True)
    area((-4, 5, 9), (math.radians(25), math.radians(-22), 0), 7, 900, '#fff1d8')
    area((6, -5, 5), (math.radians(-35), math.radians(40), 0), 6, 160, '#ffe2b8')
    camera(S, 1024, 1024)
    render('guess_board.png')


for k, fn in {'keys': keys, 'pegs': pegs, 'board': board}.items():
    if ONLY is None or k in ONLY:
        fn()
print('done')
