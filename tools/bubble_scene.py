# 泡泡龍對戰的素材:用 Blender Cycles 算「糖果泡泡」「大砲」「場地外框」
# 用法:python tools/bubble_scene.py -- <輸出資料夾> [balls|cannon|frame](用 bpy 套件,或 blender -b -P)
#   b00..b08.png  176 x 176 泡泡:0~5 六種顏色(星星、愛心、水滴、葉子、花、月亮),6 石頭,7 彩虹,8 炸彈;球的直徑佔 160
#   barrel.png    砲管(朝上,旋轉中心在圖的正中央),base.png 砲座
#   frame.png     場地外框:泡泡直徑 = 1 單位,場地 8 x 11.9,四周外框 0.5(要和 game.js 的 BUB 對得上)
# 算完用 tools/bubble_stitch.py 拼成 assets/bubble_*.webp,順便做卡片圖示
import bpy, math, sys, os

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0]) if argv else os.getcwd()
ONLY = argv[1] if len(argv) > 1 else ''
os.makedirs(OUT, exist_ok=True)
FW, FH, FB = 8.0, 11.9, 0.5


def rgb(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def reset(samples, world=0.7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*rgb('#e4f0ff'), 1)
    bg.inputs['Strength'].default_value = world
    return sc


def mat(c, rough=0.25, coat=0.6, metal=0.0, sss=0.0, emit=0.0):
    m = bpy.data.materials.new('m'); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb(c), 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = 0.06
    if sss:
        p.inputs['Subsurface Weight'].default_value = sss
        p.inputs['Subsurface Radius'].default_value = (0.3, 0.2, 0.2)
    if emit:
        p.inputs['Emission Color'].default_value = (*rgb(c), 1)
        p.inputs['Emission Strength'].default_value = emit
    return m


def area(loc, size, e, col='#ffffff'):  # 朝原點打的面光
    bpy.ops.object.light_add(type='AREA', location=loc)
    o = bpy.context.object
    o.data.size, o.data.energy, o.data.color = size, e, rgb(col)
    from mathutils import Vector
    o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def cam(sc, span, w, h):
    bpy.ops.object.camera_add(location=(0, 0, 40))
    c = bpy.context.object
    c.data.type = 'ORTHO'; c.data.ortho_scale = span
    sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = w, h


def render(sc, name):
    sc.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def smooth(o, m):
    o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth = True
    return o


def ball(r, m, loc=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=96, ring_count=48)
    return smooth(bpy.context.object, m)


def cyl(r, d, m, loc=(0, 0, 0), rot=(0, 0, 0), bev=0.05, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=96)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=d, location=loc, rotation=rot, vertices=96)
    o = bpy.context.object
    if bev:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 6; b.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='b')
    return smooth(o, m)


def torus(R, r, m, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=96, minor_segments=24)
    return smooth(bpy.context.object, m)


def soft(pts, k):  # 用 shapely 把尖角、凹角都磨圓(避免倒角時長出尖刺)
    from shapely.geometry import Polygon
    g = Polygon(pts).buffer(0).buffer(-k, 24).buffer(2 * k, 24).buffer(-k, 24)
    if g.geom_type != 'Polygon': g = max(g.geoms, key=lambda q: q.area)
    return list(g.simplify(.002).exterior.coords)[:-1]


def plate(pts, depth, bev, m, z):  # 平面圖形擠出成圓潤的浮雕
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    cu.extrude = depth; cu.bevel_depth = bev; cu.bevel_resolution = 6
    o = bpy.data.objects.new('p', cu); bpy.context.collection.objects.link(o)
    o.location.z = z; o.data.materials.append(m)
    return o


def shape(kind, s): return soft(shape0(kind, s), .1 * s)


def shape0(kind, s):
    T = [i / 120 * 2 * math.pi for i in range(120)]
    if kind == 'heart': return [(s * .062 * 16 * math.sin(t) ** 3, s * .062 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 2)) for t in T]
    if kind == 'flower': return [(s * (.72 + .26 * math.cos(5 * t)) * math.sin(t), s * (.72 + .26 * math.cos(5 * t)) * math.cos(t)) for t in T]
    if kind == 'star': return \
        [(s * (1.0 if i % 2 == 0 else .52) * math.sin(i * math.pi / 5), s * (1.0 if i % 2 == 0 else .52) * math.cos(i * math.pi / 5)) for i in range(10)]
    if kind == 'drop': return [(s * .72 * math.sin(t) * math.sin(t / 2) ** 1.3, s * (.95 * math.cos(t) - .02)) for t in T]
    if kind == 'leaf':  # 四葉草
        return [(s * (.62 + .36 * abs(math.sin(2 * t)) ** .7) * math.sin(t), s * (.62 + .36 * abs(math.sin(2 * t)) ** .7) * math.cos(t)) for t in T]
    if kind == 'moon':
        a = [(s * .92 * math.cos(math.radians(d)), s * .92 * math.sin(math.radians(d))) for d in range(50, 311, 5)]
        b = [(s * (.42 + .74 * math.cos(math.radians(d))), s * .74 * math.sin(math.radians(d))) for d in range(256, 103, -5)]
        return a + b
    if kind == 'diamond': return [(0, s), (s * .72, 0), (0, -s), (-s * .72, 0)]


def ball_lights():
    area((-4, 6, 9), 3.2, 1050, '#fff8ec')
    area((7, -3, 5), 5, 70, '#cfe0ff')
    area((0, -9, 1.5), 7, 340, '#ffffff')


def balls():
    spec = [('#ff3d55', '#ffc2c4', 'heart'), ('#ffb400', '#fff3b8', 'star'), ('#22b84e', '#c9ffc4', 'leaf'),
            ('#1f8dff', '#c4ecff', 'drop'), ('#9a4dff', '#ead0ff', 'moon'), ('#ff7ac4', '#fff0f8', 'flower')]
    for i in range(9):
        sc = reset(110, 0.5)
        if i < 6:
            c, l, k = spec[i]
            ball(1, mat(c, .22, .8, sss=.25))
            plate(shape(k, .54), .03, .06, mat(l, .3, .5, emit=.12), .93)
        elif i == 6:  # 石頭:凹凸表面 + 裂痕
            m = mat('#98a3b8', .7, .15)
            o = ball(.97, m)
            tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = .6
            d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = .16; d.mid_level = .5
            for (x, y, rr) in [(-.38, .3, .2), (.42, .2, .13), (.12, -.42, .24), (-.45, -.3, .1)]:  # 坑洞:深色圓盤 + 圓邊
                z = math.sqrt(1 - x * x - y * y) + .02
                n = (math.asin(-y), math.asin(x / math.sqrt(1 - y * y)), 0)
                cyl(rr, .05, mat('#6a7488', .8, 0), (x, y, z), n, 0); torus(rr, .04, m, (x, y, z + .01), n)
        elif i == 7:  # 彩虹:直條漸層
            m = mat('#ffffff', .18, .9); nt = m.node_tree
            tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); add = nt.nodes.new('ShaderNodeMath'); ramp = nt.nodes.new('ShaderNodeValToRGB')
            add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = .5; add.inputs[2].default_value = .5
            nt.links.new(tc.outputs['Object'], sep.inputs[0]); nt.links.new(sep.outputs['Y'], add.inputs[0]); nt.links.new(add.outputs[0], ramp.inputs[0])
            cols = ['#a04dff', '#2f7dff', '#1fd0c0', '#55d63c', '#ffdf2e', '#ff9a1f', '#ff3d55']
            e = ramp.color_ramp.elements
            while len(e) < 7: e.new(.5)
            for j, cc in enumerate(cols): e[j].position = .06 + j * .147; e[j].color = (*rgb(cc), 1)
            nt.links.new(ramp.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
            ball(1, m); plate(shape('star', .56), .03, .06, mat('#ffffff', .2, .6, emit=.25), .93)
        else:  # 炸彈
            ball(.93, mat('#39456e', .18, .9), (-.05, -.07, 0))
            cyl(.27, .3, mat('#c9d2e4', .25, .4, .8), (.56, .58, .25), (math.radians(-50), math.radians(35), 0), .05)
            for j, (x, y) in enumerate([(.68, .72), (.76, .78), (.83, .8)]): ball(.085, mat('#e8c48a', .6, 0), (x, y, .4))
            ball(.15, mat('#ffb21f', .4, 0, emit=3), (.86, .82, .5)); ball(.08, mat('#fff6c0', .4, 0, emit=6), (.86, .82, .62))
            plate(shape('star', .44), .03, .05, mat('#ff5a4d', .3, .5), .93).location.xy = (-.05, -.07)
        ball_lights()
        cam(sc, 2.2, 176, 176)
        render(sc, 'b%02d.png' % i)


def cannon():
    white, gold, blue, pink = ('#fbf7ff', '#ffb81f', '#5a6cff', '#ff6f9c')
    sc = reset(110, .4)  # 砲管:軸心在原點,往上(+Y)指,鏡頭從 +Z 看
    X = (math.radians(-90), 0, 0)
    cyl(.70, 1.5, mat(blue, .25, .8), (0, .62, 0), X, .1, .60)
    torus(.64, .13, mat(gold, .22, .6, .35), (0, 1.36, 0), X)
    torus(.71, .10, mat(gold, .22, .6, .35), (0, .15, 0), X)
    cyl(.655, .3, mat(white, .3, .6), (0, .8, 0), X, .03)
    cyl(.50, .1, mat('#1c2350', .6, 0), (0, 1.42, 0), X, .02)
    ball(.78, mat(blue, .25, .8), (0, -.18, 0))
    plate(shape('star', .4), .04, .06, mat(gold, .25, .6, .2), .78).location.y = -.18
    area((-6, 7, 9), 5, 1150, '#fff4e2'); area((7, 0, 6), 6, 200, '#cfe0ff'); area((0, -8, 5), 6, 130)
    cam(sc, 4, 384, 384); render(sc, 'barrel.png')
    sc = reset(110, .4)  # 砲座:半圓底座 + 兩顆輪子
    m = mat(white, .3, .6)
    pts = [(-1.5, -.75)] + [(1.5 * math.cos(math.radians(a)), -.35 + 1.05 * math.sin(math.radians(a))) for a in range(180, -1, -6)] + [(1.5, -.75)]
    plate(pts, .35, .12, m, 0)
    plate([(x * .78, y * .78 - .02) for x, y in pts], .36, .06, mat(pink, .3, .7), .12)
    for x in (-1.45, 1.45):
        cyl(.5, .5, mat(blue, .3, .7), (x, -.55, .3), (0, 0, 0), .1)
        cyl(.32, .56, mat(gold, .25, .6, .3), (x, -.55, .32), (0, 0, 0), .06); ball(.13, m, (x, -.55, .6))
    area((-6, 7, 9), 5, 1150, '#fff4e2'); area((7, 0, 6), 6, 200, '#cfe0ff'); area((0, -8, 5), 6, 130)
    cam(sc, 4.4, 440, 300); render(sc, 'base.png')


def frame():
    sc = reset(100, .5)

    def rr(w, h, r, n=14):
        out = []
        for cx, cy, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
            out += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
        return out

    def tube(w, h, r, th, m, z):
        o = plate(rr(w, h, r), 0, th, m, z); o.data.dimensions = '3D'; o.data.fill_mode = 'FULL'; return o
    back = mat('#2b3f8f', .55, .15)
    nt = back.node_tree  # 背板:上亮下暗的漸層
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); mp = nt.nodes.new('ShaderNodeMapRange'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    mp.inputs['From Min'].default_value = -FH / 2; mp.inputs['From Max'].default_value = FH / 2
    nt.links.new(tc.outputs['Object'], sep.inputs[0]); nt.links.new(sep.outputs['Y'], mp.inputs['Value']); nt.links.new(mp.outputs[0], ramp.inputs[0])
    ramp.color_ramp.elements[0].color = (*rgb('#2c2a78'), 1); ramp.color_ramp.elements[1].color = (*rgb('#3d74d8'), 1)
    nt.links.new(ramp.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -.3)); o = bpy.context.object; o.scale = (FW + .3, FH + .3, 1)
    bpy.ops.object.transform_apply(scale=True); o.data.materials.append(back)
    dots = mat('#5b83e6', .5, .2)  # 背板上淡淡的圓點
    for r in range(8):
        for c in range(5):
            x, y = -3.6 + c * 1.8 + (r % 2) * .9 - .45, 5.2 - r * 1.5
            if abs(x) < 3.9: cyl(.13, .03, dots, (x, y, -.29), bev=0)
    tube(FW + .5, FH + .5, .5, .25, mat('#fdf8ff', .25, .8), 0)
    tube(FW + .5, FH + .5, .5, .09, mat('#ffb81f', .22, .6, .35), .22)
    for x in (-1, 1):
        for y in (-1, 1):
            q = (x * (FW / 2 + .17), y * (FH / 2 + .17), .2)
            ball(.29, mat('#ff6f9c', .22, .8), q); plate(shape('star', .15), .02, .025, mat('#fff3b8', .3, .4), .5).location.xy = q[:2]
    area((-8, 12, 16), 10, 3000, '#fff4e2'); area((12, 0, 10), 10, 650, '#cfe0ff')
    cam(sc, FH + 2 * FB, 72 * 9, int(round(72 * (FH + 2 * FB))))
    render(sc, 'frame.png')


for n, f in (('balls', balls), ('cannon', cannon), ('frame', frame)):
    if ONLY in ('', n): f()
print('done')
