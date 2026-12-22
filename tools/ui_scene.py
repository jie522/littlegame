# 介面素材:用 Blender Cycles 算「立體圖示、段位徽章、倒數字、結算大字、頒獎台、天空島背景」
# 用法:python tools/ui_scene.py -- <輸出資料夾> <字型資料夾> [icons,bg,podium,count,title,cloud] [只算哪幾個圖示,例如 0,3]
#   字型資料夾要有 fredoka.ttf(Fredoka 可變字型)、goround.ttf(Chiron GoRound TC 可變字型),都在 Google Fonts(SIL OFL)
#   算完用 tools/ui_stitch.py 拼成 assets/ui_icons.webp、ui_count.webp、ui_title.webp、ui_podium.webp、ui_sky.webp
import bpy, math, sys, os, random
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT, FONTS = argv[0], argv[1]
PARTS = set(argv[2].split(',')) if len(argv) > 2 else {'icons', 'bg', 'podium', 'count', 'title', 'cloud'}
PICK = [int(x) for x in argv[3].split(',')] if len(argv) > 3 else None
SAMPLES = int(os.environ.get('UI_SAMPLES', 64))
SCALE = float(os.environ.get('UI_SCALE', 1))
os.makedirs(OUT, exist_ok=True)


def rgb(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def reset(world=1.0, top='#ffffff', bottom='#b9d4ff'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    nt = w.node_tree
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB')
    mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], mp.inputs[0]); nt.links.new(mp.outputs[0], rp.inputs[0])
    rp.color_ramp.elements[0].color = (*rgb(bottom), 1); rp.color_ramp.elements[1].color = (*rgb(top), 1)
    rp.color_ramp.elements[0].position = .3; rp.color_ramp.elements[1].position = .75
    nt.links.new(rp.outputs[0], nt.nodes['Background'].inputs['Color'])
    nt.nodes['Background'].inputs['Strength'].default_value = world
    return sc


MATS = {}


def mat(col, rough=.28, coat=.5, metal=0.0, sss=0.0, emit=0.0):
    k = (col, rough, coat, metal, sss, emit)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb(col), 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .12
    p.inputs['Metallic'].default_value = metal
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Scale'].default_value = .12; p.inputs['Subsurface Radius'].default_value = (1, .7, .6)
    if emit: p.inputs['Emission Color'].default_value = (*rgb(col), 1); p.inputs['Emission Strength'].default_value = emit
    MATS[k] = m
    return m


def gem(col, rough=.05):
    m = bpy.data.materials.new('gem'); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb(col), 1); p.inputs['Roughness'].default_value = rough
    p.inputs['Transmission Weight'].default_value = .35; p.inputs['IOR'].default_value = 1.6; p.inputs['Coat Weight'].default_value = 1
    p.inputs['Emission Color'].default_value = (*rgb(col), 1); p.inputs['Emission Strength'].default_value = .18
    return m


GOLD = lambda: mat('#ffce33', .2, .6, .12)
GOLD_D = lambda: mat('#ffa21a', .25, .5, .12)
WHITE = lambda: mat('#fffdf7', .3, .5)
NAVY = lambda: mat('#27407a', .3, .5)


def area(loc, target, size, e, col='#ffffff'):
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.object; l.data.size = size; l.data.energy = e; l.data.color = rgb(col)
    l.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


def put(o, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=None, parent=None, smooth=True):
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    if scale is not None: o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    if o.type != 'EMPTY':
        o.data.materials.clear(); o.data.materials.append(m)
    if smooth and o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True
    if parent: o.parent = parent
    return o


def bev(o, w, seg=5, ang=None):
    b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(ang or 35)
    b.harden_normals = False
    return o


def box(size, m, loc=(0, 0, 0), rot=(0, 0, 0), r=.08, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return bev(put(o, m, loc, rot, parent=parent), r)


def cyl(r, h, m, loc=(0, 0, 0), rot=(0, 0, 0), b=.05, r2=None, v=64, parent=None):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=v); o = bpy.context.object
    put(o, m, loc, rot, parent=parent)
    return bev(o, b, ang=50) if b else o


def ball(r, m, loc=(0, 0, 0), scale=None, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=48, ring_count=24)
    return put(bpy.context.object, m, loc, rot, scale, parent)


def torus(R, r, m, loc=(0, 0, 0), rot=(0, 0, 0), scale=None, parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=72, minor_segments=20)
    return put(bpy.context.object, m, loc, rot, scale, parent)


def poly(pts, depth, m, loc=(0, 0, 0), rot=(90, 0, 0), r=.07, parent=None, round_=0.0):
    """平面多邊形(x, z)往 y 方向長厚度,邊緣倒圓;round_ 是轉角的圓角半徑"""
    if round_:
        out = []; n = len(pts)
        for i in range(n):
            a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
            u, v = (a - b), (c - b); d = min(round_, u.length * .48, v.length * .48)
            p, q = b + u.normalized() * d, b + v.normalized() * d
            for k in range(9):
                t = k / 8; out.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t ** 2)
        pts = out
    cu = bpy.data.curves.new('p', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
    for i, p in enumerate(pts): s.points[i].co = (p[0], p[1], 0, 1)
    cu.extrude = max(.001, depth / 2 - r); cu.bevel_depth = r; cu.bevel_resolution = 6; cu.offset = -r
    o = bpy.data.objects.new('p', cu); bpy.context.collection.objects.link(o)
    return put(o, m, loc, rot, parent=parent)


def star_pts(R=1, k=.52, n=5):
    return [((R if i % 2 == 0 else R * k) * math.sin(math.pi * i / n), (R if i % 2 == 0 else R * k) * math.cos(math.pi * i / n)) for i in range(n * 2)]


def star(R, depth, m, loc=(0, 0, 0), rot=(90, 0, 0), r=.1, parent=None, k=.55):
    return poly(star_pts(R, k), depth, m, loc, rot, r, parent, round_=R * .2)


def tube(pts, r, m, cyclic=False, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_cyclic_u = cyclic; s.use_endpoint_u = True; s.order_u = 4; s.resolution_u = 16
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o)
    return put(o, m, loc, rot, parent=parent)


def static_font(src, wght, text):
    """可變字型 → 固定粗細、只留需要的字、合併重疊筆畫(不合併的話 Blender 會把重疊處挖空)"""
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    from fontTools import subset
    from fontTools.ttLib.removeOverlaps import removeOverlaps
    dst = os.path.join(OUT, '_%s_%d_%s.ttf' % (src, wght, '-'.join('%x' % ord(c) for c in sorted(set(text)))))
    if not os.path.exists(dst):
        f = TTFont(os.path.join(FONTS, src + '.ttf'))
        s = subset.Subsetter(); s.populate(text=text); s.subset(f)
        ax = {a.axisTag: a.defaultValue for a in f['fvar'].axes}; ax['wght'] = wght
        f = instancer.instantiateVariableFont(f, ax); removeOverlaps(f); f.save(dst)
    return bpy.data.fonts.load(dst)


def text3d(t, font, size, depth, m, loc=(0, 0, 0), rot=(90, 0, 0), r=.05, off=0.0, parent=None, sp=1.0):
    cu = bpy.data.curves.new('tx', 'FONT'); cu.body = t; cu.font = font; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = depth / 2; cu.bevel_depth = r; cu.bevel_resolution = 5; cu.offset = off; cu.space_character = sp
    o = bpy.data.objects.new('tx', cu); bpy.context.collection.objects.link(o)
    return put(o, m, loc, rot, parent=parent)


def cam_front(w, px, py, tilt=14, tz=0.0, persp=False):
    sc = bpy.context.scene; t = math.radians(tilt)
    bpy.ops.object.camera_add(location=(0, -12 * math.cos(t), tz + 12 * math.sin(t)), rotation=(math.pi / 2 - t, 0, 0))
    c = bpy.context.object; c.data.type = 'ORTHO'; c.data.ortho_scale = w; sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y = int(px * SCALE), int(py * SCALE)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'


def studio(k=1.0):
    area((-3.5, -5, 6), (0, 0, 0), 4, 330 * k, '#fff6e6')
    area((5, -4, 2), (0, 0, 0), 3, 110 * k, '#dfeaff')
    area((0, 5, 5), (0, 0, 0), 4, 260 * k, '#ffffff')


def render(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)


def grp(rot=(0, 0, 0), loc=(0, 0, 0), s=1):
    o = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(o)
    return put(o, None, loc, rot, s)


# ---------------------------------------------------------------- 圖示
def i_robot():
    g = grp((0, 0, -18), (0, 0, -.05))
    box((1.5, 1.1, 1.15), mat('#5fb4ff'), (0, 0, .08), r=.3, parent=g)
    box((1.18, .2, .72), mat('#1c2f5e', .12, 1), (0, -.52, .1), r=.18, parent=g)
    for x in (-.27, .27): ball(.13, mat('#8dfcff', .3, 0, emit=1.6), (x, -.62, .16), (1, .5, 1.25), g)
    tube([(-.16, -.64, -.08), (-.08, -.64, -.15), (.08, -.64, -.15), (.16, -.64, -.08)], .035, mat('#8dfcff', .3, 0, emit=1.6), parent=g)
    for x in (-.8, .8): cyl(.24, .2, GOLD(), (x, 0, .08), (0, 90, 0), .06, parent=g)
    cyl(.06, .3, WHITE(), (0, 0, .78), b=.02, parent=g); ball(.17, mat('#ff5d6c'), (0, 0, 1.0), parent=g)
    box((.9, .7, .35), mat('#e9f2ff'), (0, 0, -.72), r=.14, parent=g)


def i_mount():
    g = grp((0, 0, 0), (0, 0, -.1))
    cyl(1.0, 1.5, mat('#58c26a', .45, .2), (0, 0, -.2), b=.12, r2=.16, v=9, parent=g)
    cyl(.62, .95, mat('#8fe08a', .45, .2), (-.62, -.35, -.48), b=.1, r2=.1, v=8, parent=g)
    cyl(.45, .6, WHITE(), (0, 0, .27), b=.08, r2=.17, v=9, parent=g)
    cyl(.05, 1.0, mat('#fff1d0'), (0, -.05, .9), b=.01, parent=g); ball(.09, GOLD(), (0, -.05, 1.42), parent=g)
    poly([(0, 0), (.85, -.02), (.62, -.27), (.85, -.52), (0, -.5)], .12, mat('#ff4f5e'), (.03, -.05, 1.35), r=.05, parent=g, round_=.08)


def i_house():
    g = grp((0, 0, -24), (0, 0, -.12))
    box((1.35, 1.1, 1.0), mat('#fff3dc', .4, .2), (0, 0, -.32), r=.1, parent=g)
    poly([(-.98, 0), (0, .82), (.98, 0)], 1.4, mat('#ff6b4a'), (0, 0, .15), r=.12, parent=g, round_=.18)
    box((.42, .12, .62), mat('#a8683a'), (.0, -.56, -.5), r=.05, parent=g); ball(.045, GOLD(), (.12, -.64, -.5), parent=g)
    for x in (-.45, .45): box((.26, .1, .28), mat('#7fd4ff', .1, 1), (x, -.56, -.18), r=.05, parent=g)
    cyl(.17, .1, mat('#ffe27a', .3, .4, emit=.3), (0, -.72, .43), (90, 0, 0), .03, parent=g)
    box((.24, .24, .5), WHITE(), (.5, .1, .66), r=.05, parent=g)


def cup(g, s=1, m=None, d=None):
    m = m or GOLD(); d = d or GOLD_D()
    prof = [(0, -.32), (.2, -.3), (.42, -.14), (.58, .15), (.64, .5), (.66, .72), (.72, .76), (.66, .8), (.58, .74), (.5, .3), (0, .1)]
    me = bpy.data.meshes.new('c'); n = 72; v = []; f = []
    for i in range(n):
        a = math.tau * i / n; v += [(r * math.cos(a), r * math.sin(a), z) for r, z in prof]
    L = len(prof)
    for i in range(n):
        for j in range(L - 1): f.append((i * L + j, ((i + 1) % n) * L + j, ((i + 1) % n) * L + j + 1, i * L + j + 1))
    me.from_pydata(v, [], f); o = bpy.data.objects.new('c', me); bpy.context.collection.objects.link(o)
    su = o.modifiers.new('s', 'SUBSURF'); su.levels = su.render_levels = 2
    put(o, m, (0, 0, .1), parent=g)
    for sx in (-1, 1): tube([(sx * .58, 0, .72), (sx * .98, 0, .78), (sx * 1.02, 0, .35), (sx * .72, 0, .12), (sx * .42, 0, .05)], .085, d, parent=g)
    cyl(.13, .35, d, (0, 0, -.35), b=.03, parent=g); torus(.17, .06, m, (0, 0, -.3), parent=g)
    cyl(.42, .16, m, (0, 0, -.55), b=.05, r2=.3, parent=g)
    box((1.0, .8, .3), mat('#7a4325', .35, .6), (0, 0, -.78), r=.07, parent=g)
    box((.5, .05, .14), m, (0, -.4, -.78), r=.02, parent=g)


def i_trophy():
    g = grp((0, 0, -8), (0, 0, -.02)); cup(g); star(.3, .12, WHITE(), (0, -.68, .5), (84, 0, 0), .04, g)


def i_star():
    g = grp((0, 0, -14)); star(1.12, .55, GOLD(), r=.2, parent=g)
    star(.66, .2, mat('#ffe27a', .25, .6), (0, -.24, 0), r=.08, parent=g)


def medal(c, d, n):
    g = grp((0, 0, -10), (0, 0, -.12)); f = static_font('fredoka', 700, '1234')
    for x, a in ((-.32, 16), (.32, -16)): box((.44, .1, 1.1), mat('#ff5468' if x < 0 else '#4a8dff'), (x, .06, .72), (0, a, 0), .04, g)
    cyl(.82, .28, mat(c, .2, .6, .1), (0, 0, -.2), (90, 0, 0), .1, parent=g)
    torus(.66, .06, mat(d, .25, .5, .1), (0, -.14, -.2), (90, 0, 0), parent=g)
    cyl(.6, .06, mat(d, .3, .5, .1), (0, -.13, -.2), (90, 0, 0), .02, parent=g)
    text3d(n, f, 1.0, .1, WHITE(), (0, -.2, -.2), r=.03, off=.01, parent=g)


def i_rosette():
    g = grp((0, 0, -10), (0, 0, .12))
    for x, a in ((-.3, 14), (.3, -14)): poly([(-.2, .5), (.2, .5), (.2, -.5), (0, -.32), (-.2, -.5)], .08, mat('#ff8fb6'), (x, .08, -.75), (90, -a, 0), .03, g)
    poly(star_pts(.92, .84, 14), .24, mat('#ff6f9f'), r=.09, parent=g)
    cyl(.6, .12, WHITE(), (0, -.16, 0), (90, 0, 0), .05, parent=g)
    for s in (-1, 1): ball(.1, mat('#ff6f9f'), (0, 0, 0), parent=g).location = (s * .2, -.25, .08)
    tube([(-.22, -.25, -.12), (-.1, -.25, -.24), (.1, -.25, -.24), (.22, -.25, -.12)], .045, mat('#ff6f9f'), parent=g)


def i_dice():
    g = grp((18, 14, 30), (0, 0, 0)); box((1.35, 1.35, 1.35), WHITE(), r=.24, parent=g)
    q = .36; red, nv = mat('#ff4f5e'), NAVY()
    ball(.24, red, (0, -.66, 0), (1, .35, 1), g)
    for x, z in ((-q, -q), (q, q), (0, 0)): ball(.14, nv, (-.66, x, z), (.35, 1, 1), g)
    for x, y in ((-q, -q), (q, q), (-q, q), (q, -q)): ball(.14, nv, (x, y, .66), (1, 1, .35), g)
    for x, z in ((-q, -q), (q, q)): ball(.14, nv, (.66, x, z), (.35, 1, 1), g)


def i_glass():
    g = grp((0, 14, 0))
    wood = mat('#ff9f43')
    for z in (-.95, .95): cyl(.72, .2, wood, (0, 0, z), b=.07, parent=g)
    for s in (-1, 1): cyl(.42, .82, gem('#cdeeff'), (0, 0, s * .42), (0 if s > 0 else 180, 0, 0), b=.06, r2=.42, parent=g).scale = (1, 1, 1)
    for o in list(g.children)[-2:]: bpy.data.objects.remove(o)
    for s in (-1, 1):
        cyl(.1, .84, mat('#c9ecff', .08, 1), (0, .02, s * .43), (0 if s > 0 else 180, 0, 0), b=.04, r2=.54, parent=g)
        for x in (-.6, .6): cyl(.06, 1.75, mat('#ffd08a'), (x, 0, 0), b=0, parent=g)
    cyl(.1, .5, mat('#ffcf33', .6, 0), (0, -.09, .3), b=.03, r2=.42, parent=g)
    cyl(.5, .4, mat('#ffcf33', .6, 0), (0, -.09, -.62), b=.03, r2=.2, parent=g)


def i_watch():
    g = grp((0, 0, -12), (0, 0, -.1))
    cyl(.95, .36, mat('#ff5d6c'), rot=(90, 0, 0), b=.12, parent=g); cyl(.74, .08, WHITE(), (0, -.19, 0), (90, 0, 0), .03, parent=g)
    cyl(.14, .28, GOLD(), (0, 0, 1.05), b=.04, parent=g); cyl(.24, .16, mat('#ff5d6c'), (0, 0, 1.24), b=.05, parent=g)
    cyl(.1, .2, GOLD(), (.76, 0, .8), (0, 45, 0), .03, parent=g)
    for i in range(12): a = i * math.pi / 6; ball(.05 if i % 3 else .075, NAVY(), (.6 * math.sin(a), -.24, .6 * math.cos(a)), (1, .4, 1), g)
    box((.09, .06, .55), NAVY(), (.13, -.27, .2), (0, 32, 0), .03, g); ball(.09, mat('#ff5d6c'), (0, -.27, 0), parent=g)


def i_popper():
    g = grp((0, 0, 0), (-.1, 0, -.15))
    cyl(.1, 1.3, mat('#8a5cff'), (-.42, 0, -.42), (0, 45, 0), .05, r2=.52, parent=g)
    for t, r in ((-.12, .27), (.2, .39)): torus(r, .05, mat('#ffd23f'), (-.42 + t * .7, 0, -.42 + t * .7), (0, 45, 0), parent=g)
    random.seed(4); cs = ['#ff5d6c', '#ffd23f', '#4fc3ff', '#6fdc7a', '#ff8fd0']
    for i in range(16):
        a = math.radians(random.uniform(5, 85)); d = random.uniform(.6, 1.35)
        p = (-.1 + d * math.cos(a), random.uniform(-.4, .3), -.1 + d * math.sin(a))
        if i % 3 == 0: ball(.1, mat(cs[i % 5]), p, parent=g)
        else: box((.2, .05, .13), mat(cs[i % 5]), p, [random.uniform(0, 180) for _ in range(3)], .02, g)
    star(.27, .14, GOLD(), (.55, -.4, .75), r=.05, parent=g)
    tube([(0, -.1, .1), (.2, -.2, .5), (-.05, -.2, .75), (.2, -.2, 1.1)], .05, mat('#ff5d6c'), parent=g)


def shield(c, d, r=.12):
    g = grp((0, 0, -12), (0, 0, 0))
    P = [(-.85, .75), (0, 1.0), (.85, .75), (.85, -.1), (0, -1.05), (-.85, -.1)]
    poly(P, .36, mat(d, .22, .6, .1), r=.12, parent=g, round_=.32)
    poly([(x * .78, y * .78) for x, y in P], .2, mat(c, .22, .6, .08), (0, -.16, .0), r=.07, parent=g, round_=.26)
    return g


def i_sprout():
    g = grp((0, 0, -8), (0, 0, -.05))
    cyl(.5, .7, mat('#ff9a5c'), (0, 0, -.62), b=.08, r2=.68, parent=g); torus(.66, .1, mat('#ff8340'), (0, 0, -.28), parent=g)
    cyl(.6, .1, mat('#6b4226', .9, 0), (0, 0, -.25), b=.03, parent=g)
    tube([(0, 0, -.25), (.03, 0, .1), (-.02, 0, .42)], .07, mat('#5dbb4a'), parent=g)
    for s in (-1, 1): ball(.42, mat('#79d65b', .35, .5), (s * .42, -.02, .62), (1.05, .3, .62), g, (0, -s * 28, 0))


def i_tier(c, d, k):
    def f():
        g = shield(c, d)
        if k == 1: star(.42, .16, WHITE(), (0, -.3, .02), r=.05, parent=g)
        if k == 2:
            for x in (-.26, .26): star(.31, .14, WHITE(), (x, -.3, .06), r=.04, parent=g)
        if k == 3:
            for x, z in ((-.29, -.1), (.29, -.1), (0, .3)): star(.29, .14, WHITE(), (x, -.3, z), r=.04, parent=g)
        if k == 4:
            for x, z in ((0, .4), (0, -.4), (-.36, 0), (.36, 0)): star(.24, .12, WHITE(), (x, -.3, z), r=.03, parent=g)
            ball(.17, gem('#35e0d0'), (0, -.32, 0), parent=g)
    return f


def crown(g, z=0, s=1, m=None):
    m = m or GOLD(); h = grp(loc=(0, 0, z), s=s); h.parent = g
    P = [(-.95, .5), (-.48, .02), (0, .78), (.48, .02), (.95, .5), (.74, -.6), (-.74, -.6)]
    poly(P, .4, m, r=.12, parent=h, round_=.09)
    box((1.6, .52, .24), GOLD_D(), (0, 0, -.5), r=.09, parent=h)
    for (x, zz), c in zip([(-.95, .58), (0, .88), (.95, .58)], ['#ff5d6c', '#4fc3ff', '#ff5d6c']): ball(.15, mat(c, .12, 1), (x, 0, zz), parent=h)
    for x, c in ((-.45, '#4fc3ff'), (0, '#ff5d6c'), (.45, '#6fdc7a')): ball(.12, mat(c, .1, 1), (x, -.27, -.5), (1, .6, 1), h)


def diamond(g, s=1, c='#5fd4ff', z=0):
    n = 8; rings = [(.52, .42), (.95, .12)]; v = []; f = []
    for r, zz in rings: v += [(r * math.cos(math.tau * (i + .5) / n), r * math.sin(math.tau * (i + .5) / n), zz) for i in range(n)]
    v.append((0, 0, -.95))
    f.append(tuple(range(n)))
    for i in range(n): j = (i + 1) % n; f += [(i, n + i, n + j, j), (n + i, 2 * n, n + j)]
    me = bpy.data.meshes.new('d'); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT')
    m = mat(c, .06, 1, .15); put(o, m, (0, 0, z), (8, 0, 8), s, g, smooth=False); bev(o, .03, 2)


def i_diamond():
    g = grp((0, 0, -6), (0, 0, .02)); diamond(g, 1.1, '#46c6ff', .05)
    for x, z, r in ((.95, .85, .2), (-.9, -.6, .16)): poly(star_pts(r, .28, 4), .08, WHITE(), (x, -.7, z), r=.02, parent=g)


def i_legend():
    g = grp((0, 0, -4), (0, 0, -.1))
    for s in (-1, 1):
        for i, (l, a) in enumerate(((.95, 38), (.8, 12), (.6, -12))): ball(.5, mat('#fff3c4', .35, .4), (s * (.55 + l * .32), .2 + i * .06, .02 - i * .24 + (.2 if i == 0 else 0)), (l * 1.05, .22, .26), g, (0, -s * a, 0))
    crown(g, .2, .82); diamond(g, .36, '#c07bff', -.72)


def i_bus():
    g = grp((0, 0, -36), (0, 0, 0)); y = mat('#ffc02e')
    box((1.9, .85, .95), y, (0, 0, .1), r=.2, parent=g); box((1.93, .88, .14), mat('#ff7a2b'), (0, 0, -.14), r=.05, parent=g)
    for x in (-.62, -.12, .38): box((.4, .06, .36), mat('#5cc4ff', .1, 1), (x, -.42, .28), r=.06, parent=g)
    box((.06, .66, .4), mat('#5cc4ff', .1, 1), (.94, 0, .26), r=.06, parent=g); box((.06, .66, .4), mat('#5cc4ff', .1, 1), (-.94, 0, .26), r=.06, parent=g)
    for x in (-.55, .58): cyl(.24, .16, mat('#2b3350', .5, .2), (x, -.4, -.42), (90, 0, 0), .05, parent=g); cyl(.11, .18, WHITE(), (x, -.41, -.42), (90, 0, 0), .02, parent=g)
    for s in (-1, 1): ball(.08, WHITE(), (.96, s * .28, -.18), parent=g); ball(.08, mat('#ff4f5e'), (-.96, s * .28, -.18), parent=g)


def i_crown():
    g = grp((0, 0, -12), (0, 0, -.05)); crown(g, 0, 1.05)


def i_replay():
    g = grp((0, 0, -10)); m = mat('#ffffff', .3, .5)
    for k in (0, 1):
        a0 = math.radians(25 + 180 * k); pts = [(.68 * math.cos(a0 + math.radians(t)), 0, .68 * math.sin(a0 + math.radians(t))) for t in range(0, 116, 12)]
        tube(pts, .17, m, parent=g); a = a0 + math.radians(132)
        poly([(-.42, -.2), (.42, -.2), (0, .42)], .34, m, (.68 * math.cos(a), 0, .68 * math.sin(a)), (90, -math.degrees(a), 0), .08, g, .1)


def i_scroll():
    g = grp((0, 0, -12)); p = mat('#fff0cf', .5, .1)
    box((1.25, .1, 1.45), p, r=.04, parent=g)
    for z in (-.8, .8): cyl(.17, 1.5, mat('#ffd99a', .45, .2), (0, 0, z), (0, 90, 0), .05, parent=g); [ball(.17, mat('#ff6b4a'), (s * .82, 0, z), parent=g) for s in (-1, 1)]
    for i, w in enumerate((.8, .62, .74)): box((w, .04, .1), mat('#5b8def'), ((w - .85) / 2, -.07, .38 - i * .33), r=.03, parent=g)


ICONS = [i_robot, i_mount, i_house, i_trophy, i_star, lambda: medal('#ffd23f', '#ffa81f', '1'), lambda: medal('#cfdcf0', '#8fa6c9', '2'), lambda: medal('#e79a5b', '#b9682f', '3'),
         i_rosette, i_dice, i_glass, i_watch, i_popper, i_sprout, i_tier('#e08d55', '#a85a2c', 1), i_tier('#b9cbe6', '#7f95ba', 2),
         i_tier('#ffcf3a', '#ff9d14', 3), i_tier('#7fe3da', '#2fa7a4', 4), i_diamond, i_legend, i_bus, i_crown, i_replay, i_scroll]

if 'icons' in PARTS:
    for k in (PICK or range(len(ICONS))):
        reset(.75); studio(); ICONS[k](); cam_front(2.75, 256, 256); render('icon_%02d.png' % k)

# ---------------------------------------------------------------- 倒數字(3、2、1、GO!)和結算大字
def outline(font_file, wght, text, size, sp):
    """字 → 多邊形(shapely),之後可以用圓角往外擴,做出沒有尖刺的外框"""
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.pens.basePen import decomposeQuadraticSegment
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from shapely import affinity
    static_font(font_file, wght, text)
    f = TTFont(os.path.join(OUT, '_%s_%d_%s.ttf' % (font_file, wght, '-'.join('%x' % ord(c) for c in sorted(set(text))))))
    gs, cm, upm = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
    x, out = 0, []
    for ch in text:
        pen = DecomposingRecordingPen(gs); gs[cm[ord(ch)]].draw(pen); rings = []; cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo':
                for c, e in decomposeQuadraticSegment(a):
                    q = cur[-1]; cur += [((1 - t) ** 2 * q[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * q[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]) for t in (.125, .25, .375, .5, .625, .75, .875, 1)]
            elif op == 'closePath' and len(cur) > 2: rings.append(cur)
        shape = Polygon()
        for r in sorted((Polygon(r).buffer(0) for r in rings), key=lambda g: -g.area): shape = shape.symmetric_difference(r)
        out.append(affinity.translate(shape, x)); x += gs[cm[ord(ch)]].width * sp
    g = affinity.scale(unary_union(out), size / upm, size / upm, origin=(0, 0)); c = g.envelope.centroid
    return affinity.translate(g, -c.x, -c.y)


def solid(shape, depth, m, y, r, parent):
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = max(.001, depth / 2 - r); cu.bevel_depth = r; cu.bevel_resolution = 5
    shape = shape.buffer(-r, join_style='round').simplify(.004)
    for g in getattr(shape, 'geoms', [shape]):
        for ring in [g.exterior, *g.interiors]:
            pts = list(ring.coords)[:-1]
            if len(pts) < 3: continue
            s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
            for i, q in enumerate(pts): s.points[i].co = (q[0], q[1], 0, 1)
    o = bpy.data.objects.new('s', cu); bpy.context.collection.objects.link(o)
    return put(o, m, (0, y, 0), (90, 0, 0), parent=parent)


def bigtext(t, font, wght, face, side, size, w, px, py, name, sp=1.0, k=1.0):
    reset(.72); studio(1.35 if w < 6 else 1.2)
    if w > 6: area((-3, -5, 6), (3, 0, 0), 4, 260, '#fff6e6')
    g = grp(); sh = outline(font, wght, t, size, sp); rd = dict(join_style='round')
    solid(sh.buffer(.015 * k, **rd), .16, mat(face, .24, .6), -.42, .035 * k, g)
    solid(sh.buffer(.14 * k, **rd), .3, mat('#ffffff', .3, .5), -.16, .07 * k, g)
    solid(sh.buffer(.27 * k, **rd), .62, mat(side, .28, .6), .32, .12 * k, g)
    cam_front(w, px, py, 10); render(name)


if 'count' in PARTS:
    for i, (t, a, b) in enumerate((('3', '#ff5468', '#8f1238'), ('2', '#ffc928', '#a85200'), ('1', '#3fc46a', '#0d6138'), ('GO!', '#3f9bff', '#123f94'))):
        bigtext(t, 'fredoka', 700, a, b, 3.6 if i < 3 else 2.7, 4.8, 480, 360, 'count_%d.png' % i, sp=.96 if i == 3 else 1)
if 'title' in PARTS:
    for i, (t, a, b) in enumerate((('勝利!', '#ffae00', '#a03c00'), ('遊戲結束', '#2f86f0', '#173f94'), ('平手', '#8f62f5', '#46239a'), ('再接再厲', '#ff5c7e', '#96204a'))):
        bigtext(t, 'goround', 900, a, b, 1.8, 8.6, 960, 300, 'title_%d.png' % i, sp=1.1, k=.62)

# ---------------------------------------------------------------- 頒獎台(透明背景):角色圖片會疊在上面
if 'podium' in PARTS:
    reset(.8); area((-4, -6, 8), (0, 0, 0), 5, 900, '#fff4df'); area((6, -4, 4), (0, 0, 0), 4, 260, '#dbe6ff'); area((0, 6, 6), (0, 0, 0), 5, 500)
    f = static_font('fredoka', 700, '123')
    for x, h, c, d, n, tc in ((-2.35, 1.5, '#7fb6ff', '#3c78e0', '2', '#dfe8f5'), (2.35, 1.05, '#ffa877', '#ee6f3a', '3', '#ffd0a6'), (0, 2.15, '#ffd34a', '#ffa012', '1', '#fff0b0')):
        cyl(1.28, h, mat(c, .3, .5), (x, 0, h / 2), b=.12, r2=1.18); torus(1.2, .09, WHITE(), (x, 0, h - .05)); cyl(1.05, .05, mat(tc, .4, .4), (x, 0, h + .02), b=.02)
        torus(1.27, .1, mat(d, .3, .5), (x, 0, .12))
        cyl(.43, .12, WHITE(), (x, -1.24, h * .52), (90, 0, 0), .05); text3d(n, f, .74, .06, mat(d, .3, .5), (x, -1.33, h * .52), r=.03)
    cyl(4.1, .3, mat('#fff6e2', .4, .3), (0, .1, -.16), b=.12).scale = (1, .55, 1)
    cyl(4.35, .25, mat('#b48bff', .35, .5), (0, .1, -.42), b=.1).scale = (1, .55, 1)
    cam_front(9.0, 1170, 560, 18, tz=.75); render('podium.png')

# ---------------------------------------------------------------- 背景:天空、棉花雲、飄浮的玩具島(直式)
if 'bg' in PARTS:
    random.seed(11)
    sc = reset(1.05, '#4aa8ff', '#e9f7ff')
    sc.render.film_transparent = False
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(42), math.radians(-28), 0)); l = bpy.context.object.data; l.energy = 3.0; l.angle = .25; l.color = rgb('#fff0d2')
    cloudm = mat('#ffffff', .9, 0, sss=.35)

    def cloud(x, y, z, s, n=9):
        for i in range(n):
            t = i / (n - 1) * 2 - 1; r = (1 - abs(t) ** 1.6 * .62) * random.uniform(.8, 1.1)
            ball(s * r * .62, cloudm, (x + t * s * 1.6, y + random.uniform(-.35, .35) * s, z + r * s * .32 * random.uniform(.6, 1.3)), (1.1, 1, .92))

    def island(x, y, z, s, seed):
        random.seed(seed); g = grp((0, 0, random.uniform(-20, 20)), (x, y, z), s)
        cyl(1.5, .34, mat('#7ed957', .55, .15), (0, 0, 0), b=.15, parent=g); cyl(1.42, .3, mat('#f0c987', .6, .1), (0, 0, -.28), b=.08, parent=g)
        cyl(.35, 1.3, mat('#d9a566', .65, .1), (0, 0, -1.0), b=.2, r2=1.36, v=11, parent=g)
        return g

    def tree(g, x, y, s, c='#4fc36a'):
        cyl(.09 * s, .5 * s, mat('#a56a3c', .6, .1), (x, y, .35 * s), b=.02, parent=g)
        for i, (r, z) in enumerate(((.42, .75), (.32, 1.08))): ball(r * s, mat(c, .5, .2), (x, y, z * s + .1), parent=g)

    def block(g, x, y, z, w, c, rz=0, top=None):
        box((w, w, w), mat(c, .3, .5), (x, y, z), (0, 0, rz), .1 * w, g)

    # 遠方的雲層
    for i in range(7): cloud(random.uniform(-7, 7), random.uniform(16, 24), random.uniform(-4.5, 8.5), random.uniform(.8, 1.7))
    cloud(-3.6, 7, 6.6, 1.1); cloud(3.9, 8, 4.3, 1.2); cloud(-4.3, 6, 1.9, 1.0); cloud(4.6, 7, -1.3, 1.2)
    a = island(-2.75, 5.5, 4.1, .62, 1); tree(a, -.5, .1, 1); tree(a, .5, .3, .75, '#ff9fc4')
    cyl(.05, 1.3, WHITE(), (.35, -.6, .75), b=.01, parent=a); poly([(0, 0), (.7, -.2), (0, -.42)], .06, mat('#ff5468'), (.38, -.6, 1.38), r=.02, parent=a)
    b = island(2.7, 4.6, .55, .72, 5); tree(b, .55, .2, 1.1); block(b, -.45, -.3, .5, .7, '#ff8fb6', 20); block(b, -.3, -.2, 1.12, .52, '#ffd23f', -12)
    c = island(-3.05, 4, -2.2, .7, 7); block(c, .35, -.2, .48, .66, '#4fb0ff', 14); tree(c, -.5, .2, 1.05, '#59c98a'); star(.4, .2, GOLD(), (.35, -.25, 1.25), r=.07, parent=c)
    for x, y, z, col, s in ((3.0, 3.6, 6.4, '#ff6f8f', .42), (-3.2, 3.2, 1.2, '#ffd23f', .34), (3.3, 3.0, -2.6, '#a884ff', .36), (2.35, 4.2, 5.5, '#5fc8ff', .3)):
        ball(s, mat(col, .15, .9), (x, y, z), (1, 1, 1.14)); cyl(s * .16, s * .2, mat(col, .2, .6), (x, y, z - s * 1.2), b=0, r2=.02)
        tube([(x, y, z - s * 1.25), (x + .05, y, z - s * 1.9), (x - .05, y, z - s * 2.4), (x + .03, y, z - s * 3.1)], .012, WHITE())
    # 前景:草地丘陵 + 積木 + 雲海
    for x, y, r, z, col in ((-3.2, 3.2, 3.4, -9.0, '#7ed957'), (3.0, 4.2, 3.8, -9.5, '#6bcf63'), (0, 5.5, 4.4, -10.2, '#97e06d')): ball(r, mat(col, .6, .1), (x, y, z))
    gg = grp()
    for x, y, z, k, col in ((-1.9, 2.2, -5.95, 1.5, '#4fc36a'), (-1.25, 3.2, -5.95, 1.1, '#ff9fc4'), (1.55, 2.6, -6.15, 1.35, '#59c98a'), (2.2, 3.4, -5.75, 1.8, '#4fc36a'), (.35, 4.6, -6.0, 1.0, '#ffd166')):
        t = grp(loc=(x, y, z), s=k); tree(t, 0, 0, 1, col)
    for x, y, z, w, col, rz in ((-3.0, .6, -6.1, .95, '#ff8fb6', 18), (-2.3, .2, -6.75, .75, '#4fb0ff', -14), (3.1, .8, -6.2, 1.0, '#ffd23f', 24), (2.35, .1, -6.85, .7, '#a884ff', -10)): block(gg, x, y, z, w, col, rz)
    for x, y, z, s in ((-3.2, -.8, -7.35, .95), (-1.2, -.6, -7.75, .8), (1.0, -.7, -7.75, .85), (3.2, -.8, -7.4, 1.0)): cloud(x, y, z, s)
    t = math.radians(0)
    bpy.ops.object.camera_add(location=(0, -26, 0), rotation=(math.pi / 2, 0, 0)); cam = bpy.context.object; cam.data.lens = 60; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = int(780 * SCALE), int(1560 * SCALE); sc.render.image_settings.file_format = 'PNG'
    sc.cycles.samples = SAMPLES
    # 天空漸層不直接看世界光,另外放一片發光的漸層板,顏色才好控制
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 30, 0), rotation=(math.pi / 2, 0, 0)); p = bpy.context.object; p.scale = (40, 50, 1)
    m = bpy.data.materials.new('sky'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Y'], r.inputs[0]); nt.links.new(r.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    r.color_ramp.elements[0].position = .18; r.color_ramp.elements[0].color = (*rgb('#fff3cf'), 1); r.color_ramp.elements[1].position = .85; r.color_ramp.elements[1].color = (*rgb('#2f8df5'), 1)
    for pos, col in ((.34, '#c4ecff'), (.58, '#6cc3ff')): el = r.color_ramp.elements.new(pos); el.color = (*rgb(col), 1)
    p.data.materials.append(m); p.visible_shadow = False
    render('bg.png')

# ---------------------------------------------------------------- 會飄動的雲(透明背景)
if 'cloud' in PARTS:
    random.seed(3); reset(1.0, '#ffffff', '#cfe4ff')
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(42), math.radians(-28), 0)); l = bpy.context.object.data; l.energy = 2.2; l.angle = .25; l.color = rgb('#fff0d2')
    m = mat('#ffffff', .9, 0, sss=.35)
    for i in range(9):
        t = i / 8 * 2 - 1; r = (1 - abs(t) ** 1.6 * .62) * random.uniform(.8, 1.1)
        ball(r * .62, m, (t * 1.6, random.uniform(-.35, .35), r * .32 * random.uniform(.6, 1.3) - .15), (1.1, 1, .92))
    cam_front(4.4, 480, 240, 6); render('cloud.png')
