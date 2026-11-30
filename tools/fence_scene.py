# 圍籬笆(Slitherlink)的素材:用 Blender Cycles 算「草地木框棋盤、木頭欄杆(橫 / 直)、圍籬柱、數字木牌、叉叉、小羊」
# 用法:blender -b -P tools/fence_scene.py -- <輸出資料夾> [只算哪幾個,用逗號分開,例如 rail_h,post]
#   fence_board.png  1024 x 1024  草地 + 深色木框(點的格線由程式畫在上面:第一個點離邊 9.5%、格距 = (邊長 - 兩邊各 9.5%) / 格數)
#   fence_rail_h.png 420 x 150    橫的木欄杆,畫面寬 1.4 個「格子」、高 0.5 格;木頭本體長 1.12 格,兩端蓋在柱子下面;陰影烤在透明背景裡
#   fence_rail_v.png 150 x 420    直的木欄杆(同一盞燈,所以不是橫的轉 90 度)
#   fence_post.png   150 x 150    圍籬柱的頂面(畫面 0.5 格)
#   fence_x.png      150 x 150    叉叉(這裡沒有線):兩根交叉的紅漆木條(畫面 0.5 格)
#   fence_clue.png   300 x 300    數字木牌(畫面 1 格,牌本身 0.8 格),數字由程式畫在上面
#   fence_sheep.png  420 x 420    小羊(斜著看),解開之後跑出來(畫面 1.4 格)
# 光從左上方來,陰影往右下;座標、比例要和 game.js 的 vFence 對得上
import bpy, bmesh, math, sys, os, random

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.getcwd()
ONLY = set(argv[1].split(',')) if len(argv) > 1 else None
UNIT = 300  # 每「格」的像素數(欄杆、牌子、小羊)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def reset(samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (*hexrgb('#fff6e6'), 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.55
    return sc


def lights(strength=1.0):
    for loc, rot, size, e, col in [((-4, 5, 9), (math.radians(25), math.radians(-22), 0), 7, 900 * strength, '#fff1d8'), ((6, -5, 5), (math.radians(-35), math.radians(40), 0), 6, 160 * strength, '#ffe2b8')]:
        bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
        l = bpy.context.object; l.data.size, l.data.energy = size, e; l.data.color = hexrgb(col)


def ortho(w_units, h_units, px_per_unit, tilt=0.0, cx=0.0, cy=0.0, z=20.0):
    sc = bpy.context.scene
    t = math.radians(tilt)
    bpy.ops.object.camera_add(location=(cx, cy - z * math.sin(t), z * math.cos(t)), rotation=(t, 0, 0))
    c = bpy.context.object
    c.data.type = 'ORTHO'
    c.data.ortho_scale = max(w_units, h_units)
    sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = int(w_units * px_per_unit), int(h_units * px_per_unit)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'


def shadow_floor(size=8.0):  # 只接陰影的地板:輸出裡只會多出半透明的影子
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    o = bpy.context.object
    o.is_shadow_catcher = True
    return o


def render(name):
    sc = bpy.context.scene
    sc.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def principled(m):
    return m.node_tree.nodes['Principled BSDF']


def wood(name, light, dark, scale=5.0, stretch=0.1, rough=0.5, bump=0.18, rot=False):  # rot=True:木紋順著 y 軸(直的欄杆);否則順著 x 軸
    """木紋:波紋雜訊在兩種顏色之間混合 + 一點凹凸;stretch 小 = 紋路拉得長"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = principled(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.0, stretch, 1.0) if rot else (stretch, 1.0, 1.0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    wave = nt.nodes.new('ShaderNodeTexWave'); wave.bands_direction = 'X' if rot else 'Y'; wave.inputs['Scale'].default_value = scale; wave.inputs['Distortion'].default_value = 6; wave.inputs['Detail'].default_value = 5
    nt.links.new(mp.outputs['Vector'], wave.inputs['Vector'])
    noi = nt.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value = 45; noi.inputs['Detail'].default_value = 6
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'FLOAT'; mx.inputs['Factor'].default_value = 0.3
    nt.links.new(wave.outputs['Fac'], mx.inputs['A']); nt.links.new(noi.outputs['Fac'], mx.inputs['B'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*hexrgb(dark), 1); ramp.color_ramp.elements[1].color = (*hexrgb(light), 1)
    nt.links.new(mx.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = 0.12
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump
    nt.links.new(wave.outputs['Fac'], b.inputs['Height']); nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def plain(name, hexc, rough=0.5, coat=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = principled(m)
    p.inputs['Base Color'].default_value = (*hexrgb(hexc), 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Metallic'].default_value = metal
    return m


def rbox(loc, size, m, bevel=0.03, rot=(0, 0, 0), seg=5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bv')
    o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth = True
    return o


def sphere(loc, scale, m, seg=48, ring=24, smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=ring, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    if smooth:
        for f in o.data.polygons: f.use_smooth = True
    return o


# ================= 1) 棋盤:深色木框 + 草地 =================
def board():
    sc = reset(110)
    S = 10.0
    lights(1.15)
    frame_m = wood('Frame', '#8a5326', '#4a2810', 6, 0.08, 0.4)
    frame = rbox((0, 0, 0.25), (S, S, 0.5), frame_m, 0.42, seg=8)
    cutter = rbox((0, 0, 0.55), (S - 0.9, S - 0.9, 0.5), frame_m, 0.22, seg=6)  # 木框中間挖一塊,草地放在裡面(比木框低一階)
    cm = frame.modifiers.new('cut', 'BOOLEAN'); cm.operation = 'DIFFERENCE'; cm.object = cutter; cm.solver = 'EXACT'
    bpy.context.view_layer.objects.active = frame
    bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(cutter, do_unlink=True)
    # 草地:比木框低一階
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=220, y_subdivisions=220, size=S - 0.8, location=(0, 0, 0.345))  # 比木框挖出來的凹槽大一點點,邊緣塞在木框下面
    lawn = bpy.context.object
    lawn.name = 'Lawn'
    m = bpy.data.materials.new('Grass'); m.use_nodes = True
    nt = m.node_tree; p = principled(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    # 割草的條紋:兩種綠色一條一條交錯,再用雜訊弄得不規則
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(12))
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    bands = nt.nodes.new('ShaderNodeTexWave'); bands.wave_type = 'BANDS'; bands.inputs['Scale'].default_value = 0.7; bands.inputs['Distortion'].default_value = 0.8; bands.inputs['Detail'].default_value = 1
    nt.links.new(mp.outputs['Vector'], bands.inputs['Vector'])
    big = nt.nodes.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 2.2; big.inputs['Detail'].default_value = 4
    fine = nt.nodes.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 70; fine.inputs['Detail'].default_value = 8; fine.inputs['Roughness'].default_value = 0.7
    nt.links.new(tc.outputs['Object'], big.inputs['Vector']); nt.links.new(tc.outputs['Object'], fine.inputs['Vector'])
    r1 = nt.nodes.new('ShaderNodeMapRange'); r1.inputs['From Min'].default_value = 0.3; r1.inputs['From Max'].default_value = 0.7
    nt.links.new(bands.outputs['Fac'], r1.inputs['Value'])
    c1 = nt.nodes.new('ShaderNodeMix'); c1.data_type = 'RGBA'
    c1.inputs['A'].default_value = (*hexrgb('#74b73f'), 1); c1.inputs['B'].default_value = (*hexrgb('#9ad45f'), 1)
    nt.links.new(r1.outputs['Result'], c1.inputs['Factor'])
    c2 = nt.nodes.new('ShaderNodeMix'); c2.data_type = 'RGBA'; c2.inputs['Factor'].default_value = 0.45
    c2.inputs['B'].default_value = (*hexrgb('#4f8f2c'), 1)
    nt.links.new(c1.outputs['Result'], c2.inputs['A'])
    r2 = nt.nodes.new('ShaderNodeMapRange'); r2.inputs['From Min'].default_value = 0.4; r2.inputs['From Max'].default_value = 0.68
    nt.links.new(fine.outputs['Fac'], r2.inputs['Value'])
    nt.links.new(r2.outputs['Result'], c2.inputs['Factor'])
    c3 = nt.nodes.new('ShaderNodeMix'); c3.data_type = 'RGBA'; c3.inputs['Factor'].default_value = 0.22
    c3.inputs['B'].default_value = (*hexrgb('#b6d96a'), 1)
    nt.links.new(c2.outputs['Result'], c3.inputs['A']); nt.links.new(big.outputs['Fac'], c3.inputs['Factor'])
    nt.links.new(c3.outputs['Result'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.85
    p.inputs['Subsurface Weight'].default_value = 0.2; p.inputs['Subsurface Radius'].default_value = (0.3, 0.6, 0.2)
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.9; bump.inputs['Distance'].default_value = 0.04
    nt.links.new(fine.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    lawn.data.materials.append(m)
    disp = lawn.modifiers.new('d', 'DISPLACE'); disp.strength = 0.02
    tex = bpy.data.textures.new('clouds', 'CLOUDS'); tex.noise_scale = 0.35; disp.texture = tex
    ortho(S, S, 102.4)
    sc.cycles.samples = 110
    render('fence_board.png')


# ================= 2) 欄杆(橫 / 直) =================
def rail(vertical):
    sc = reset(80)
    lights(0.9)
    shadow_floor()
    m = wood('Rail', '#d99a52', '#8a5226', 14, 0.07, 0.42, 0.22, rot=vertical)
    L, T, Hh = 1.12, 0.17, 0.09
    rot = (0, 0, math.radians(90)) if vertical else (0, 0, 0)
    rbox((0, 0, Hh / 2 + 0.02), (L, T, Hh), m, 0.035, rot)
    # 欄杆上的兩個小釘子(兩端,會被柱子蓋住一部分)
    nail = plain('Nail', '#4a4a52', 0.35, 0.0, 0.9)
    for sx in (-1, 1):
        loc = (0, sx * (L / 2 - 0.1), Hh + 0.025) if vertical else (sx * (L / 2 - 0.1), 0, Hh + 0.025)
        sphere(loc, (0.03, 0.03, 0.012), nail, 24, 12)
    if vertical: ortho(0.5, 1.4, UNIT)
    else: ortho(1.4, 0.5, UNIT)
    render('fence_rail_v.png' if vertical else 'fence_rail_h.png')


# ================= 3) 圍籬柱(頂面) =================
def post():
    sc = reset(80)
    lights(0.9)
    shadow_floor()
    m = wood('PostTop', '#c98a45', '#7a4620', 9, 0.9, 0.45, 0.12)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.13, depth=0.16, location=(0, 0, 0.1), vertices=48)
    o = bpy.context.object
    b = o.modifiers.new('bv', 'BEVEL'); b.width = 0.04; b.segments = 6; b.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bv')
    o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth = True
    # 頂面一圈年輪
    ring = wood('Ring', '#e0b070', '#6a3a18', 22, 1.0, 0.5, 0.35)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.095, depth=0.02, location=(0, 0, 0.185), vertices=48)
    r = bpy.context.object
    r.data.materials.append(ring)
    nail = plain('Nail', '#3d3d45', 0.3, 0.0, 0.9)
    sphere((0, 0, 0.2), (0.032, 0.032, 0.014), nail, 24, 12)
    ortho(0.5, 0.5, 300)
    render('fence_post.png')


# ================= 4) 叉叉 =================
def cross():
    sc = reset(80)
    lights(0.9)
    shadow_floor()
    m = wood('RedWood', '#e0624a', '#9c2f1e', 10, 0.12, 0.38, 0.12)
    for ang, z in ((45, 0.05), (-45, 0.062)):
        rbox((0, 0, z), (0.34, 0.075, 0.06), m, 0.02, (0, 0, math.radians(ang)))
    ortho(0.5, 0.5, 300)
    render('fence_x.png')


# ================= 5) 數字木牌 =================
def clue():
    sc = reset(90)
    lights(1.0)
    shadow_floor()
    m = wood('Plaque', '#f3dba6', '#d9b87a', 7, 0.1, 0.4, 0.1)
    rbox((0, 0, 0.04), (0.78, 0.78, 0.08), m, 0.1, seg=8)
    # 木牌邊緣內側一圈淺淺的凹線
    groove = plain('Groove', '#f7e8c2', 0.55)
    rbox((0, 0, 0.083), (0.64, 0.64, 0.004), groove, 0.002, seg=2)
    ortho(1.0, 1.0, UNIT)
    render('fence_clue.png')


# ================= 6) 小羊 =================
def sheep():
    sc = reset(110)
    lights(1.0)
    shadow_floor()
    random.seed(7)
    wool = bpy.data.materials.new('Wool'); wool.use_nodes = True
    nt = wool.node_tree; p = principled(wool)
    p.inputs['Base Color'].default_value = (*hexrgb('#fbf8ee'), 1)
    p.inputs['Roughness'].default_value = 0.95
    p.inputs['Sheen Weight'].default_value = 1.0
    p.inputs['Subsurface Weight'].default_value = 0.35; p.inputs['Subsurface Radius'].default_value = (0.6, 0.5, 0.4)
    noi = nt.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value = 40; noi.inputs['Detail'].default_value = 5
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6; bump.inputs['Distance'].default_value = 0.03
    nt.links.new(noi.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    dark = plain('Face', '#3b3a42', 0.55, 0.15)
    white = plain('Eye', '#ffffff', 0.2, 0.3)
    pink = plain('Pink', '#f0a9a0', 0.5)
    # 身體:一團蓬蓬的羊毛(很多顆小球疊起來)
    for _ in range(110):
        x, y, z = random.uniform(-0.3, 0.3), random.uniform(-0.2, 0.2), random.uniform(0.2, 0.46)
        r = random.uniform(0.09, 0.15)
        sphere((x, y, z), (r, r * 0.95, r * 0.95), wool, 32, 16)
    sphere((0, 0, 0.33), (0.38, 0.26, 0.26), wool, 48, 24)
    # 腿
    for lx, ly in [(-0.2, -0.13), (-0.2, 0.13), (0.2, -0.13), (0.2, 0.13)]:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.04, depth=0.2, location=(lx, ly, 0.1), vertices=20)
        l = bpy.context.object; l.data.materials.append(dark)
        for f in l.data.polygons: f.use_smooth = True
    # 頭(朝向畫面右前方):深色的臉 + 耳朵 + 眼睛 + 鼻子 + 頭頂一團毛
    hx, hy, hz = 0.4, -0.14, 0.36
    sphere((hx, hy, hz), (0.2, 0.17, 0.2), dark, 40, 20)
    sphere((hx - 0.02, hy, hz + 0.16), (0.12, 0.12, 0.09), wool, 32, 16)
    for sy in (-1, 1):  # 耳朵
        sphere((hx - 0.09, hy + sy * 0.17, hz + 0.03), (0.1, 0.035, 0.05), dark, 24, 12).rotation_euler = (math.radians(20 * sy), 0, math.radians(-10 * sy))
    pupil = plain('Pupil', '#1a1a20', 0.2, 0.3)
    for ang in (-58, -14):  # 眼睛:頭的表面上、朝向鏡頭(-y)偏右(+x)的兩個位置
        a = math.radians(ang)
        ex, ey = hx + 0.19 * math.cos(a), hy + 0.17 * math.sin(a)
        sphere((ex, ey, hz + 0.06), (0.045, 0.045, 0.05), white, 24, 12)
        sphere((ex + 0.022 * math.cos(a), ey + 0.022 * math.sin(a), hz + 0.065), (0.026, 0.026, 0.034), pupil, 16, 8)
    na = math.radians(-34)
    sphere((hx + 0.2 * math.cos(na), hy + 0.18 * math.sin(na), hz - 0.045), (0.05, 0.05, 0.04), pink, 24, 12)
    # 尾巴
    sphere((-0.4, 0.0, 0.34), (0.1, 0.1, 0.1), wool, 24, 12)
    # 斜著看:從右前方偏上往下看
    cam_t = 58
    ortho(1.4, 1.4, UNIT, tilt=cam_t, cx=0.0, cy=0.0)
    cam = bpy.context.scene.camera
    cam.rotation_euler = (math.radians(cam_t), 0, math.radians(0))
    cam.location = (0.06, -20 * math.sin(math.radians(cam_t)), 20 * math.cos(math.radians(cam_t)) + 0.28)
    render('fence_sheep.png')


JOBS = {'board': board, 'rail_h': lambda: rail(False), 'rail_v': lambda: rail(True), 'post': post, 'x': cross, 'clue': clue, 'sheep': sheep}
for k, fn in JOBS.items():
    if ONLY is None or k in ONLY:
        fn()
print('done')
