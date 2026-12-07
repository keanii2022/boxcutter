"""Build the double-sided 3D logo from shapes.json, save logo.blend, export logo.glb, render stills.

blender -b -P build.py            (run trace.py first)
"""
import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
# LOGO=sf builds the San Francisco skyline version into logo-sf.* and leaves the original files alone.
VARIANT = os.environ.get('LOGO', '')
NAME = f'logo-{VARIANT}' if VARIANT else 'logo'
shapes = json.load(open(os.path.join(HERE, f'shapes-{VARIANT}.json' if VARIANT else 'shapes.json')))

# Depths in scene units (logo is 2 units wide, 1 px of the source ~ 0.00167).
RING_HALF = 0.035
PLATE_TOP, PLATE_BEVEL = 0.06, 0.003
NAVY_BOTTOM, NAVY_TOP, NAVY_BEVEL = 0.045, 0.074, 0.0012
RING_BEVEL = 0.006


def srgb(hexstr):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(hexstr[i:i + 2], 16)) for i in (0, 2, 4)) + (1.0,)


def material(name, color, metallic, roughness, coat, coat_roughness=0.05):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = coat_roughness
    # single-sided on purpose: the open inner side of each relief must vanish when seen through
    mat.use_backface_culling = True
    return mat


def slab(name, loops, z_bottom, z_top, bevel, mat, open_bottom=False):
    """Filled 2D curve (holes by nesting) extruded between z_bottom and z_top with a round bevel.

    open_bottom drops the bottom cap and bevel. The back relief is a mirrored copy, so its outline
    sticks out past the front one; with no cap facing the front and backface culling on, those
    overhangs are invisible from the front (and vice versa).
    """
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.bevel_mode = 'ROUND'
    cu.bevel_depth = bevel
    cu.bevel_resolution = 2
    cu.offset = -bevel  # keep the outline on the traced edge; the bevel grows it back out
    cu.extrude = (z_top - z_bottom) / 2 - bevel
    for loop in loops:
        sp = cu.splines.new('POLY')
        sp.points.add(len(loop) - 1)
        for p, (x, y) in zip(sp.points, loop):
            p.co = (x, y, 0.0, 1.0)
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cu)
    ob.location.z = (z_top + z_bottom) / 2
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    ob = to_mesh(ob)
    if open_bottom:
        cut = -(z_top - z_bottom) / 2 + bevel + 1e-6
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < cut for v in f.verts)], context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
    return ob


def to_mesh(ob):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.active_object
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(60))
    # area-weighted normals keep the big flat caps flat while the small bevels stay smooth
    mod = ob.modifiers.new('WeightedNormal', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob


def circle(cx, cy, r, n=256):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = ob.data.name = name
    return ob


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    red = material('Red Enamel', srgb('D9291C'), 0.0, 0.16, 1.0)
    # navy lifted a touch off #000044 and given metal + coat so its edges catch light on black
    navy = material('Navy Lacquer', srgb('06084C'), 0.35, 0.3, 1.0, 0.06)
    white = material('White Satin', srgb('F2F2F0'), 0.0, 0.42, 0.25, 0.2)

    cx, cy = shapes['ring']['center']
    ring = slab('Ring', [circle(cx, cy, shapes['ring']['outer']), circle(cx, cy, shapes['ring']['inner'])],
                -RING_HALF, RING_HALF, RING_BEVEL, red)

    # starts one bevel below 0 so the opened walls of front and back plates meet exactly at z=0
    plate_f = slab('PlateFront', shapes['plate'], -PLATE_BEVEL, PLATE_TOP, PLATE_BEVEL, white, open_bottom=True)
    navy_f = slab('NavyFront', shapes['navy'], NAVY_BOTTOM, NAVY_TOP, NAVY_BEVEL, navy, open_bottom=True)

    # back face: same relief turned 180 deg about the vertical axis so it reads correctly from behind
    flip = Matrix.Rotation(math.pi, 4, 'Y')
    backs = []
    for src in (plate_f, navy_f):
        dup = src.copy()
        dup.data = src.data.copy()
        bpy.context.collection.objects.link(dup)
        dup.data.transform(flip @ Matrix.Translation(src.location))
        dup.location = (0, 0, 0)
        backs.append(dup)
    for src in (plate_f, navy_f):
        src.data.transform(Matrix.Translation(src.location))
        src.location = (0, 0, 0)
    ring.data.transform(Matrix.Translation(ring.location))
    ring.location = (0, 0, 0)

    plate = join('Plate', [plate_f, backs[0]])
    navy_ob = join('Navy', [navy_f, backs[1]])

    # stand it up: logo plane XY -> XZ, front relief facing -Y (glTF exporter then makes it Y-up, facing +Z)
    stand = Matrix.Rotation(math.pi / 2, 4, 'X')
    root = bpy.data.objects.new('MetropolitanLogo', None)
    bpy.context.collection.objects.link(root)
    for ob in (ring, plate, navy_ob):
        ob.data.transform(stand)
        ob.parent = root
    return root, (ring, plate, navy_ob)


def studio():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 64
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1200
    scene.view_settings.view_transform = 'Standard'  # keeps the brand red from drifting orange

    world = bpy.data.worlds.new('Studio')
    scene.world = world
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.02, 0.02, 0.025, 1)
    bg.inputs['Strength'].default_value = 1.0

    def area(name, loc, power, size, color=(1, 1, 1)):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.size, light.color = power, size, color
        ob = bpy.data.objects.new(name, light)
        ob.location = loc
        scene.collection.objects.link(ob)
        direction = -ob.location.normalized()
        ob.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return ob

    area('Key', (-3.0, -4.0, 3.0), 600, 4.0)
    area('Fill', (4.0, -3.5, 0.5), 220, 5.0, (0.92, 0.95, 1.0))
    area('Rim', (1.0, 4.0, 3.5), 600, 3.0)
    area('Top', (0.0, -1.0, 5.0), 160, 6.0)


def camera(name, loc, ortho_scale=None, lens=85):
    cam = bpy.data.cameras.new(name)
    if ortho_scale:
        cam.type = 'ORTHO'
        cam.ortho_scale = ortho_scale
    else:
        cam.lens = lens
    ob = bpy.data.objects.new(name, cam)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = (-ob.location.normalized()).to_track_quat('-Z', 'Y').to_euler()
    return ob


def main():
    root, meshes = build()
    for ob in meshes:
        print(f'{ob.name}: {len(ob.data.polygons)} faces')

    out_glb = os.path.join(HERE, f'{NAME}.glb')
    bpy.ops.export_scene.gltf(
        filepath=out_glb, export_format='GLB', export_yup=True, export_apply=True,
        export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14, export_draco_normal_quantization=10)
    print(f'glb {os.path.getsize(out_glb) / 1024:.0f} KB')

    studio()
    scene = bpy.context.scene
    front = camera('CamFront', (0, -8, 0), ortho_scale=2.6)
    angle = math.radians(35)
    three_q = camera('Cam34', (7.5 * math.sin(angle), -7.5 * math.cos(angle), 1.2), lens=85)
    for cam, fname in ((three_q, f'{NAME}-still.png'), (front, f'{NAME}-front.png')):
        scene.camera = cam
        scene.render.filepath = os.path.join(HERE, fname)
        bpy.ops.render.render(write_still=True)
    scene.camera = three_q
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'{NAME}.blend'))


main()
