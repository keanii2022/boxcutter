"""Product renders for the three service cards: one object, shared camera and light rig.

blender -b -P products.py -- post|commercial|pressure [light] [float] [dirty|clean] [preview]
Dark theme: object on pure black -> ../../../site/public/art/<name>.webp
Light theme (`light`): bright studio, transparent background with a soft ground shadow -> <name>-light.webp
Float (`float`): no ground and no shadow, clear background in both themes -> <name>-float[-light].webp (the shelf objects hover).
Wash (`pressure dirty` / `pressure clean`): the slab all grime or all washed, floating -> wash-dirty[-light].webp, wash-clean[-light].webp.
  The two line up pixel for pixel, so the page can wipe one into the other.
Preview: <name>-preview.webp next to this script.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'site', 'public', 'art'))

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SUBJECT = args[0] if args else 'post'
PREVIEW = 'preview' in args
LIGHT = 'light' in args
WASH = 'dirty' if 'dirty' in args else 'clean' if 'clean' in args else None
FLOAT = 'float' in args or WASH is not None

NAVY_RIM = (0.08, 0.12, 1.0)


# ---------- node helpers ----------

def sock(sockets, key):
    if isinstance(key, int):
        return sockets[key]
    # Mix/Math nodes keep hidden sockets of other data types under the same name, so pick the enabled one.
    return next(s for s in sockets if s.name == key and s.enabled)


def N(nt, kind, inputs=None, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    for k, v in (inputs or {}).items():
        target = sock(n.inputs, k)
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, target)
        else:
            target.default_value = v
    return n


def out(n, key=0):
    return sock(n.outputs, key)


def math_op(nt, op, a, b=0.0, clamp=False):
    return out(N(nt, 'ShaderNodeMath', {0: a, 1: b}, operation=op, use_clamp=clamp))


def ramp(nt, value, lo, hi, to_lo=0.0, to_hi=1.0):
    """Smoothstep remap of value from [lo, hi] to [to_lo, to_hi]."""
    return out(N(nt, 'ShaderNodeMapRange',
                 {'Value': value, 'From Min': lo, 'From Max': hi, 'To Min': to_lo, 'To Max': to_hi},
                 interpolation_type='SMOOTHSTEP'))


def mix_color(nt, fac, a, b):
    return out(N(nt, 'ShaderNodeMix', {'Factor': fac, 'A': a, 'B': b}, data_type='RGBA'), 'Result')


def noise(nt, vec, scale, detail=4.0, rough=0.55, key=0):
    return out(N(nt, 'ShaderNodeTexNoise', {'Vector': vec, 'Scale': scale, 'Detail': detail, 'Roughness': rough}), key)


def voronoi(nt, vec, scale, key='Distance', rand=1.0):
    return out(N(nt, 'ShaderNodeTexVoronoi', {'Vector': vec, 'Scale': scale, 'Randomness': rand}), key)


def new_material(name):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    return mat, nt, bsdf


def coords(nt):
    tc = N(nt, 'ShaderNodeTexCoord')
    obj = out(tc, 'Object')
    sep = N(nt, 'ShaderNodeSeparateXYZ', {0: obj})
    return obj, out(sep, 'X'), out(sep, 'Y'), out(sep, 'Z')


# ---------- geometry ----------

def rounded_slab(name, w, d, h, r, edge_bevel, mat, seg=14):
    """Rounded-rectangle plan extruded to height h (base at z=0), top/bottom rims softened by a bevel modifier."""
    bm = bmesh.new()
    verts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90),
                       (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            verts.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), 0)))
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bev = ob.modifiers.new('Rims', 'BEVEL')
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(50)
    bev.width = edge_bevel
    bev.segments = 6
    bev.harden_normals = True
    me.materials.append(mat)
    return ob


# ---------- rig ----------

def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = True
    scene.cycles.samples = 24 if PREVIEW else 320
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 16
    scene.cycles.transmission_bounces = 16
    scene.cycles.glossy_bounces = 8
    scene.render.resolution_x, scene.render.resolution_y = (640, 400) if PREVIEW else (1280, 800)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    world = bpy.data.worlds.new('Black')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Strength'].default_value = 0.0
    if LIGHT:
        # daylight-white room: the object sits on the page's own background, so the film is transparent
        bg.inputs['Color'].default_value = (0.86, 0.92, 1.0, 1)
        bg.inputs['Strength'].default_value = 0.9
        scene.render.film_transparent = True
        scene.cycles.film_transparent_glass = True
        scene.view_settings.look = 'AgX - Base Contrast'
    if FLOAT:
        scene.render.film_transparent = True
        scene.cycles.film_transparent_glass = True
    scene.world = world
    return scene


def ground(z):
    """Light theme only: an invisible floor that keeps just the object's soft shadow."""
    if not LIGHT or FLOAT:
        return
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, z))
    bpy.context.active_object.is_shadow_catcher = True


def aim(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()


def area(name, loc, power, size, color=(1, 1, 1), size_y=None, target=(0, 0, 0)):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy, light.color = power, color
    if size_y:
        light.shape, light.size, light.size_y = 'RECTANGLE', size, size_y
    else:
        light.size = size
    ob = bpy.data.objects.new(name, light)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    aim(ob, target)
    return ob


def camera(elev_deg, dist, target=(0, 0, 0), lens=60):
    cam = bpy.data.cameras.new('Cam')
    cam.lens = lens
    ob = bpy.data.objects.new('Cam', cam)
    e = math.radians(elev_deg)
    t = Vector(target)
    ob.location = t + Vector((0, -dist * math.cos(e), dist * math.sin(e)))
    bpy.context.scene.collection.objects.link(ob)
    aim(ob, t)
    bpy.context.scene.camera = ob
    return ob


def studio(elev_deg, strip_target=(0, 0, 0)):
    """Shared rig: big soft key, long strip mirrored behind the subject (so flat gloss shows a light bar), navy rim."""
    area('Key', (-3.2, -2.6, 4.2), 140, 3.2)
    area('Fill', (3.8, -3.0, 1.6), 25 if LIGHT else 55, 4.0, (0.92, 0.95, 1.0))
    area('Front', (0.0, -6.0, 0.5), 0 if LIGHT else 40, 5.0, (0.9, 0.94, 1.0))
    e = math.radians(elev_deg)
    area('Strip', (0.4, 6.0 * math.cos(e), 6.0 * math.sin(e)), 260, 7.0, size_y=0.45, target=strip_target)
    rim = (0.75, 0.86, 1.0) if LIGHT else NAVY_RIM
    k = 0.35 if LIGHT else 1.0
    area('RimNavy', (3.4, 3.2, 0.9), 160 * k, 2.5, rim)
    area('RimNavyL', (-3.6, 2.8, 0.6), 80 * k, 2.5, rim)


# ---------- subjects ----------

def post_construction():
    mat, nt, bsdf = new_material('PolishedFloorDust')
    obj, x, y, z = coords(nt)

    # polished dark concrete
    mottling = noise(nt, obj, 3.0, 6, 0.6)
    floor_col = mix_color(nt, mottling, (0.022, 0.022, 0.024, 1), (0.04, 0.04, 0.043, 1))
    flecks = ramp(nt, voronoi(nt, obj, 90.0), 0.0, 0.07, 1.0, 0.0)
    floor_col = mix_color(nt, math_op(nt, 'MULTIPLY', flecks, 0.55), floor_col, (0.16, 0.155, 0.15, 1))
    floor = N(nt, 'ShaderNodeBsdfPrincipled', {
        'Base Color': floor_col, 'Roughness': 0.05,
        'Coat Weight': 0.6, 'Coat Roughness': 0.03})

    # dust: pale, matte, uneven, with specks
    dust_noise = noise(nt, obj, 14.0, 8, 0.7)
    dust_col = mix_color(nt, dust_noise, (0.47, 0.45, 0.415, 1), (0.56, 0.54, 0.5, 1))
    specks = ramp(nt, voronoi(nt, obj, 260.0), 0.0, 0.05, 1.0, 0.0)
    dust_col = mix_color(nt, math_op(nt, 'MULTIPLY', specks, 0.18), dust_col, (0.3, 0.29, 0.27, 1))
    dust_bump = N(nt, 'ShaderNodeBump', {'Strength': 0.05, 'Distance': 0.004,
                                        'Height': noise(nt, obj, 120.0, 6, 0.65)})
    dust = N(nt, 'ShaderNodeBsdfPrincipled', {'Base Color': dust_col, 'Roughness': 0.95,
                                             'Specular IOR Level': 0.2, 'Normal': out(dust_bump)})

    # clean diagonal split with a slightly irregular wiped edge
    diag = math_op(nt, 'ADD', math_op(nt, 'MULTIPLY', x, 0.62), math_op(nt, 'MULTIPLY', y, -0.78))
    wobble = math_op(nt, 'MULTIPLY', math_op(nt, 'SUBTRACT', noise(nt, obj, 9.0, 3), 0.5), 0.012)
    side = ramp(nt, math_op(nt, 'ADD', diag, wobble), -0.004, 0.004)
    thickness = ramp(nt, dust_noise, 0.25, 0.6, 0.97, 1.0)
    geo_n = N(nt, 'ShaderNodeSeparateXYZ', {0: out(N(nt, 'ShaderNodeNewGeometry'), 'Normal')})
    on_top = ramp(nt, out(geo_n, 'Z'), 0.3, 0.9, 0.25, 1.0)
    cover = math_op(nt, 'MULTIPLY', math_op(nt, 'MULTIPLY', side, thickness), on_top)

    final = N(nt, 'ShaderNodeMixShader', {0: cover, 1: out(floor), 2: out(dust)})
    nt.links.new(out(final), nt.nodes['Material Output'].inputs['Surface'])
    nt.nodes.remove(bsdf)

    slab = rounded_slab('Floor', 2.6, 1.7, 0.28, 0.22, 0.03, mat)
    slab.location.z = -0.14
    slab.rotation_euler.z = math.radians(-18)

    # loose chips sitting on the dusty half
    chip_mat, cnt, cb = new_material('Chip')
    cb.inputs['Base Color'].default_value = (0.55, 0.53, 0.49, 1)
    cb.inputs['Roughness'].default_value = 0.9
    rng = random.Random(7)
    rot = Matrix.Rotation(slab.rotation_euler.z, 4, 'Z')
    placed = 0
    while placed < 9:
        px, py = rng.uniform(-1.15, 1.15), rng.uniform(-0.72, 0.72)
        if 0.62 * px - 0.78 * py < 0.08:
            continue
        s = rng.uniform(0.014, 0.026)
        me = bpy.data.meshes.new('chip')
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in bm.verts:
            v.co *= rng.uniform(0.7, 1.2)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(chip_mat)
        chip = bpy.data.objects.new('chip', me)
        bpy.context.scene.collection.objects.link(chip)
        chip.location = rot @ Vector((px, py, 0.14 + s * 0.3))
        chip.scale = (s, s * rng.uniform(0.6, 1.0), s * 0.5)
        chip.rotation_euler = (0, 0, rng.uniform(0, math.pi))
        placed += 1

    ground(-0.28)
    camera(32, 6.2)
    studio(32)


def commercial():
    glass, nt, bsdf = new_material('ClearGlass')
    bsdf.inputs['Base Color'].default_value = (0.86, 1.0, 0.95, 1)
    bsdf.inputs['Transmission Weight'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 0.0
    bsdf.inputs['IOR'].default_value = 1.52
    # the green-blue edge of real float glass comes from absorption along the long path through the edge
    vol = N(nt, 'ShaderNodeVolumeAbsorption', {'Color': (0.42, 0.82, 0.74, 1), 'Density': 3.2})
    nt.links.new(out(vol), nt.nodes['Material Output'].inputs['Volume'])

    pane = rounded_slab('Pane', 1.5, 1.9, 0.1, 0.14, 0.014, glass)
    pane.data.transform(Matrix.Translation((0, 0, -0.05)))
    pane.rotation_euler = (math.radians(90), 0, math.radians(-36))
    pane.location = (0, 0, 0.95 + 0.06)

    base_mat, bnt, bb = new_material('GlossBlack')
    bb.inputs['Base Color'].default_value = (0.004, 0.006, 0.09, 1) if LIGHT else (0.006, 0.006, 0.008, 1)
    bb.inputs['Roughness'].default_value = 0.12
    bb.inputs['Coat Weight'].default_value = 1.0
    bb.inputs['Coat Roughness'].default_value = 0.02
    base = rounded_slab('Base', 2.3, 1.1, 0.16, 0.2, 0.025, base_mat)
    base.location.z = -0.06
    base.rotation_euler.z = math.radians(-36)

    # Specular sweep: an emitter hidden from the camera, placed along the camera ray reflected off the pane,
    # carrying one soft diagonal band.
    cam = camera(16, 7.3, target=(0, 0, 0.82))
    bpy.context.view_layer.update()
    n = (pane.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized()
    p = pane.matrix_world.translation
    v = (p - cam.location).normalized()
    if v.dot(n) > 0:
        n = -n
    r = v - 2 * v.dot(n) * n
    em_mat, ent, eb = new_material('SweepEmitter')
    uv = out(N(ent, 'ShaderNodeTexCoord'), 'Generated')
    sep = N(ent, 'ShaderNodeSeparateXYZ', {0: uv})
    band = math_op(ent, 'ADD', math_op(ent, 'MULTIPLY', out(sep, 'X'), 0.8), math_op(ent, 'MULTIPLY', out(sep, 'Y'), 0.6))
    band = ramp(ent, math_op(ent, 'ABSOLUTE', math_op(ent, 'SUBTRACT', band, 0.72)), 0.0, 0.05, 1.0, 0.0)
    emit = N(ent, 'ShaderNodeEmission', {'Strength': math_op(ent, 'MULTIPLY', band, 9.0)})
    ent.links.new(out(emit), ent.nodes['Material Output'].inputs['Surface'])
    ent.nodes.remove(eb)
    bpy.ops.mesh.primitive_plane_add(size=9.0, location=p + r * 5.0)
    em = bpy.context.active_object
    em.data.materials.append(em_mat)
    aim(em, p)
    em.visible_camera = False
    em.visible_diffuse = False

    ground(-0.14)
    studio(16, strip_target=(0, 0, 0.9))
    area('EdgeTop', (0.0, -0.4, 4.2), 260, 1.4, target=(0, 0, 1.0))


def pressure():
    mat, nt, bsdf = new_material('SidewalkConcrete')
    obj, x, y, z = coords(nt)

    # fresh concrete: sand-grey with mixed aggregate and pores
    tone = noise(nt, obj, 3.0, 8, 0.68)
    clean_col = mix_color(nt, tone, (0.24, 0.225, 0.2, 1), (0.33, 0.31, 0.28, 1))
    jitter = out(N(nt, 'ShaderNodeVectorMath', {0: noise(nt, obj, 9.0, 3, key=1), 'Scale': 0.035}, operation='SCALE'))
    warped = out(N(nt, 'ShaderNodeVectorMath', {0: obj, 1: jitter}, operation='ADD'))
    agg_cell = voronoi(nt, warped, 24.0, 'Color')
    agg_dist = voronoi(nt, warped, 24.0)
    cell_rand = out(N(nt, 'ShaderNodeSeparateColor', {0: agg_cell}), 0)
    # only some cells hold a visible stone, so the aggregate reads random instead of a dot grid
    stones = math_op(nt, 'MULTIPLY', ramp(nt, agg_dist, 0.15, 0.42, 1.0, 0.0), ramp(nt, cell_rand, 0.3, 0.4))
    agg_tint = mix_color(nt, out(N(nt, 'ShaderNodeSeparateColor', {0: agg_cell}), 1),
                         (0.08, 0.076, 0.07, 1), (0.34, 0.33, 0.3, 1))
    clean_col = mix_color(nt, stones, clean_col, agg_tint)
    pores = ramp(nt, voronoi(nt, obj, 140.0), 0.0, 0.1, 1.0, 0.0)
    pore_mask = math_op(nt, 'MULTIPLY', pores, ramp(nt, noise(nt, obj, 22.0), 0.55, 0.68))
    clean_col = mix_color(nt, math_op(nt, 'MULTIPLY', pore_mask, 0.4), clean_col, (0.1, 0.1, 0.1, 1))

    # grime: near-black, mottled, a hint of brown
    # in the bright studio near-black grime reads as a hole in the page, so it sits a few stops up
    # on black, an all-grime slab with no washed lane beside it disappears, so the wash pair gets the lifted grime too
    if WASH and not LIGHT:
        grime_lo, grime_hi = (0.12, 0.104, 0.084, 1), (0.21, 0.18, 0.14, 1)
    elif LIGHT:
        grime_lo, grime_hi = (0.06, 0.052, 0.042, 1), (0.105, 0.09, 0.07, 1)
    else:
        grime_lo, grime_hi = (0.02, 0.018, 0.015, 1), (0.045, 0.039, 0.03, 1)
    grime_col = mix_color(nt, ramp(nt, noise(nt, obj, 2.2, 8, 0.72), 0.3, 0.7), grime_lo, grime_hi)
    grime_col = mix_color(nt, math_op(nt, 'MULTIPLY', stones, 0.25), grime_col, (0.1, 0.095, 0.085, 1))

    # one straight washed lane along X, edges streaked like a surface cleaner pass
    streak = noise(nt, out(N(nt, 'ShaderNodeMapping', {'Vector': obj, 'Scale': (2.0, 40.0, 1.0)})), 1.0, 3)
    edge = math_op(nt, 'ADD', math_op(nt, 'ABSOLUTE', math_op(nt, 'SUBTRACT', y, 0.02)),
                   math_op(nt, 'MULTIPLY', math_op(nt, 'SUBTRACT', streak, 0.5), 0.02))
    lane = ramp(nt, edge, 0.288, 0.296, 1.0, 0.0)
    if WASH:
        # the wipe-it-yourself hero: one render all grime, one all washed
        lane = 0.0 if WASH == 'dirty' else 1.0
    grime_amt = math_op(nt, 'MULTIPLY', math_op(nt, 'SUBTRACT', 1.0, lane), ramp(nt, tone, 0.2, 0.7, 0.88, 1.0))
    color = mix_color(nt, grime_amt, clean_col, grime_col)

    height = math_op(nt, 'ADD', math_op(nt, 'MULTIPLY', stones, 0.15),
                     math_op(nt, 'ADD', math_op(nt, 'MULTIPLY', pore_mask, -0.35),
                             math_op(nt, 'MULTIPLY', noise(nt, obj, 60.0, 6, 0.7), 0.5)))
    bump = N(nt, 'ShaderNodeBump', {'Strength': 0.3, 'Distance': 0.005, 'Height': height})
    for k, v in (('Base Color', color), ('Normal', out(bump)), ('Coat Normal', out(bump)),
                 ('Roughness', ramp(nt, lane, 0.0, 1.0, 0.9, 0.5)),
                 ('Coat Weight', math_op(nt, 'MULTIPLY', lane, 0.3))):
        nt.links.new(v, bsdf.inputs[k])
    bsdf.inputs['Coat Roughness'].default_value = 0.35
    # rough concrete reads blown-out under the shared rig, so this one sits a stop lower
    bpy.context.scene.view_settings.exposure = -0.1 if LIGHT else -0.4

    slab = rounded_slab('Sidewalk', 2.6, 1.7, 0.24, 0.07, 0.018, mat)
    slab.location.z = -0.12
    # saw-cut control joint across the slab, crossing the clean lane
    cutter_me = bpy.data.meshes.new('Joint')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bm.to_mesh(cutter_me)
    bm.free()
    cutter = bpy.data.objects.new('Joint', cutter_me)
    bpy.context.scene.collection.objects.link(cutter)
    cutter.location = (0.55, 0, 0.24)
    cutter.scale = (0.022, 2.2, 0.09)
    cutter.hide_render = True
    cutter.parent = slab
    boolean = slab.modifiers.new('Joint', 'BOOLEAN')
    boolean.operation = 'DIFFERENCE'
    boolean.object = cutter
    slab.rotation_euler.z = math.radians(-18)

    ground(-0.24)
    camera(32, 6.2)
    studio(32)


def main():
    scene = setup_scene()
    {'post': post_construction, 'commercial': commercial, 'pressure': pressure}[SUBJECT]()
    s = scene.render.image_settings
    s.file_format = 'WEBP'
    s.color_mode = 'RGBA' if LIGHT or FLOAT else 'RGB'
    s.quality = 82 if PREVIEW else 93
    base = f'wash-{WASH}' if WASH else f'{SUBJECT}-float' if FLOAT else SUBJECT
    name = f'{base}-light' if LIGHT else base
    path = os.path.join(HERE, f'{name}-preview.webp') if PREVIEW else os.path.join(OUT_DIR, f'{name}.webp')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f'WROTE {path}')


main()
