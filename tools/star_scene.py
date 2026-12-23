# 星軌郵差的星球:用 Blender Cycles 算 8 顆星球(各 256 x 256,透明背景)
# 用法:blender -b -P tools/star_scene.py -- <暫存資料夾>   →   star_00.png … star_07.png,再用 tools/star_stitch.py 拼起來
#   每張圖星球半徑 84 像素(四周留給星環);順序:0 海洋 1 熔岩 2 糖果條紋 3 紫色星環 4 森林 5 粉紅隕坑 6 冰晶(會碎) 7 黃金
import bpy, math, sys, os, random
OUT = sys.argv[sys.argv.index('--') + 1]


def rgb(h):
    h = h.lstrip('#')
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = rgb('#5a6cc8')
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35
    return sc


def mat(stops, scale=2.0, kind='noise', bump=0.3, rough=0.5, coat=0.0, metal=0.0, glow=None, detail=6):
    """stops = [(位置, 顏色)…];kind: noise 斑塊 / band 橫條紋 / voro 晶格;glow = (起點, 顏色, 強度) 讓亮的部分發光"""
    m = bpy.data.materials.new('m'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links; p = N['Principled BSDF']
    p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = coat; p.inputs['Metallic'].default_value = metal
    tc = N.new('ShaderNodeTexCoord')
    if kind == 'voro':
        t = N.new('ShaderNodeTexVoronoi'); t.feature = 'DISTANCE_TO_EDGE'; fac = t.outputs['Distance']
    elif kind == 'band':
        t = N.new('ShaderNodeTexWave'); t.bands_direction = 'Z'; t.inputs['Distortion'].default_value = 3.0; t.inputs['Detail Scale'].default_value = 1.2; fac = t.outputs['Fac']
    else:
        t = N.new('ShaderNodeTexNoise'); t.inputs['Detail'].default_value = detail; fac = t.outputs['Fac']
    t.inputs['Scale'].default_value = scale
    L.new(tc.outputs['Object'], t.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(0.5)
    for el, (pos, c) in zip(e, stops): el.position = pos; el.color = rgb(c)
    L.new(fac, r.inputs['Fac']); L.new(r.outputs['Color'], p.inputs['Base Color'])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = 0.08
    L.new(fac, b.inputs['Height']); L.new(b.outputs['Normal'], p.inputs['Normal'])
    if glow:
        g = N.new('ShaderNodeMapRange'); g.inputs['From Min'].default_value = glow[0]; g.inputs['From Max'].default_value = glow[0] + 0.06
        g.inputs['To Max'].default_value = glow[2]
        L.new(fac, g.inputs['Value']); L.new(g.outputs['Result'], p.inputs['Emission Strength']); p.inputs['Emission Color'].default_value = rgb(glow[1])
    return m


def ball(r, m, loc=(0, 0, 0), rot=(0.35, 0.25, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=96, ring_count=48, location=loc, rotation=rot)
    o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o


def on_sphere(rnd, n, gap):  # 正面半球上不要擠在一起的點(鏡頭在 -y)
    pts = []
    for _ in range(4000):
        v = [rnd.gauss(0, 1) for _ in range(3)]; l = math.sqrt(sum(a * a for a in v)); v = [a / l for a in v]
        if v[1] < 0.15 and all(sum((a - b) ** 2 for a, b in zip(v, q)) > gap * gap for q in pts): pts.append(v)
        if len(pts) >= n: break
    return pts


def aim(o, v):
    from mathutils import Vector
    o.rotation_euler = Vector(v).to_track_quat('Z', 'Y').to_euler()


def ring(r0, r1, col):
    bpy.ops.mesh.primitive_torus_add(major_radius=(r0 + r1) / 2, minor_radius=(r1 - r0) / 2, major_segments=128, minor_segments=16, rotation=(math.radians(20), math.radians(-16), 0))
    o = bpy.context.object; o.scale.z = 0.12; o.data.materials.append(mat([(0, col), (1, col)], rough=0.4, bump=0)); bpy.ops.object.shade_smooth()


def p_ocean():
    ball(1, mat([(0.0, '#0f5fc4'), (0.47, '#2aa6ee'), (0.51, '#f3dc9a'), (0.54, '#58c45e'), (0.7, '#2f8f48')], 1.7, bump=0.35, rough=0.3, coat=0.5))
    rnd = random.Random(3); white = mat([(0, '#ffffff'), (1, '#eaf6ff')], rough=0.9, bump=0)
    for v in on_sphere(rnd, 7, 0.62):
        for k in range(4):
            q = [a + rnd.uniform(-.13, .13) for a in v]; l = math.sqrt(sum(a * a for a in q))
            ball(rnd.uniform(.07, .12), white, [a / l * 1.05 for a in q])


def p_lava(): ball(1, mat([(0, '#2b1420'), (0.5, '#5a2230'), (0.56, '#ff5a1f'), (0.68, '#ffd45a')], 2.2, bump=0.7, rough=0.7, glow=(0.53, '#ff7a2a', 2.2)))


def p_candy(): ball(1, mat([(0, '#ff8fb8'), (0.3, '#ffd9e6'), (0.55, '#ffb27a'), (0.8, '#fff2d0'), (1, '#ff7aa8')], 1.1, 'band', 0.1, 0.35, 0.5))


def p_ring():
    ball(1, mat([(0, '#5b35c9'), (0.5, '#8f66f2'), (1, '#c7a8ff')], 1.0, 'band', 0.12, 0.4, 0.4)); ring(1.17, 1.28, '#ffe0a3'); ring(1.31, 1.42, '#f0a5d8')


def p_forest():
    ball(1, mat([(0.3, '#7ed957'), (0.55, '#4fb84a'), (0.75, '#c8e86a')], 2.4, bump=0.3, rough=0.8))
    rnd = random.Random(8); trunk = mat([(0, '#7a4a2a'), (1, '#7a4a2a')], bump=0); leaf = [mat([(0, c), (1, c)], rough=0.8, bump=0) for c in ('#2f9e58', '#1f8a6a', '#ff9d5c')]
    for v in on_sphere(rnd, 22, 0.34):
        s = rnd.uniform(.8, 1.2)
        bpy.ops.mesh.primitive_cylinder_add(radius=.022 * s, depth=.12, location=[a * 1.03 for a in v]); o = bpy.context.object; aim(o, v); o.data.materials.append(trunk)
        m = rnd.choice(leaf)
        for k, rr in enumerate((.105, .075)):
            bpy.ops.mesh.primitive_cone_add(radius1=rr * s, depth=.14 * s, vertices=20, location=[a * (1.13 + k * .08 * s) for a in v]); o = bpy.context.object; aim(o, v); o.data.materials.append(m); bpy.ops.object.shade_smooth()


def p_crater():
    base = ball(1, mat([(0.3, '#ff9fb2'), (0.7, '#ffc9cf')], 3, bump=0.25, rough=0.8))
    rnd = random.Random(5); rim = mat([(0, '#ffd6d8'), (1, '#ffb7c2')], bump=0.1, rough=0.8); pit = mat([(0, '#d8688a'), (1, '#c4567c')], bump=0.1, rough=0.9)
    for v in on_sphere(rnd, 13, 0.46):
        s = rnd.uniform(.08, .19)
        bpy.ops.mesh.primitive_torus_add(major_radius=s, minor_radius=s * .24, major_segments=40, location=[a * math.sqrt(1 - s * s) for a in v]); o = bpy.context.object; aim(o, v); o.data.materials.append(rim); bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_uv_sphere_add(radius=s, location=[a * math.sqrt(1 - s * s) for a in v]); o = bpy.context.object; o.scale.z = .16; aim(o, v); o.data.materials.append(pit); bpy.ops.object.shade_smooth()


def p_ice():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0); o = bpy.context.object
    o.data.materials.append(mat([(0, '#e8fdff'), (0.03, '#bff4ff'), (0.12, '#6fd6f5'), (0.5, '#3aa6e8')], 2.6, 'voro', 0.5, 0.12, 1.0, glow=None))
    rnd = random.Random(2); cr = mat([(0, '#d8fbff'), (1, '#8fe6ff')], rough=0.1, coat=1, bump=0)
    for v in on_sphere(rnd, 9, 0.55):
        bpy.ops.mesh.primitive_cone_add(radius1=.08, depth=.34, vertices=6, location=[a * 1.06 for a in v]); c = bpy.context.object; aim(c, v); c.data.materials.append(cr)


def p_gold():
    ball(1, mat([(0.3, '#ffb300'), (0.6, '#ffd84a'), (0.8, '#fff3a8')], 1.6, bump=0.25, rough=0.22, coat=0.6, metal=0.75, glow=(0.1, '#ffae1a', 0.28)))
    rnd = random.Random(4); w = mat([(0, '#fffbe0'), (1, '#fffbe0')], bump=0, rough=0.3, glow=(-1, '#fff3b0', 0.8))
    for v in on_sphere(rnd, 9, 0.6):  # 表面貼著小星星
        bm = bpy.data.meshes.new('s'); n = 5; vs = [((.12 if i % 2 == 0 else .052) * math.sin(i * math.pi / n), (.12 if i % 2 == 0 else .052) * math.cos(i * math.pi / n), 0) for i in range(2 * n)]
        bm.from_pydata(vs, [], [list(range(2 * n))]); o = bpy.data.objects.new('s', bm); bpy.context.collection.objects.link(o)
        so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = .06; so.offset = 0; o.location = [a * 1.0 for a in v]; aim(o, v); o.data.materials.append(w)


for i, fn in enumerate([p_ocean, p_lava, p_candy, p_ring, p_forest, p_crater, p_ice, p_gold]):
    sc = reset(); fn()
    def light(loc, size, e, c):
        from mathutils import Vector
        bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object; l.data.size = size; l.data.energy = e; l.data.color = rgb(c)[:3]
        l.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    light((-4, -5, 5), 3, 620, '#fff3dd'); light((5, 2.5, -2.5), 3, 700, '#7f8cff'); light((0, -7, -2), 6, 90, '#cfe0ff')
    bpy.ops.object.camera_add(location=(0, -10, 0), rotation=(math.radians(90), 0, 0)); cam = bpy.context.object
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 256 / 84; sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = os.path.join(OUT, 'star_%02d.png' % i); bpy.ops.render.render(write_still=True)
print('ALLDONE')
