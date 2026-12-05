"""Render the logo fallback still, top-bar mark and favicon from ../logo.blend (opened read-only, never saved).

blender -b ../logo.blend -P logo_stills.py
"""
import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'site', 'public'))

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'

root = bpy.data.objects['MetropolitanLogo']
meshes = [o for o in root.children if o.type == 'MESH']


def world_bounds():
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def look_at(ob, target=Vector((0, 0, 0))):
    ob.rotation_euler = (target - ob.location).to_track_quat('-Z', 'Y').to_euler()


def new_camera(name):
    cam = bpy.data.cameras.new(name)
    ob = bpy.data.objects.new(name, cam)
    scene.collection.objects.link(ob)
    return ob


def save(path, w, h, fmt):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.resolution_percentage = 100
    s = scene.render.image_settings
    s.file_format = fmt
    s.color_mode = 'RGBA'
    if fmt == 'WEBP':
        s.quality = 82
    else:
        s.compression = 90
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# Fallback still: same view as LogoCanvas (three.js camera [0, 0.1, 5.4], fov 30, group rotation.y -0.35).
# glTF Y-up maps to Blender Z-up, so three (x, y, z) is Blender (x, -z, y) and rotation.y is rotation about Z.
root.rotation_euler = (0, 0, -0.35)
cam34 = new_camera('CamWeb')
cam34.location = (0, -5.4, 0.1)
look_at(cam34)
cam34.data.sensor_fit = 'VERTICAL'
cam34.data.angle_y = math.radians(30)
scene.camera = cam34
save(os.path.join(PUBLIC, 'logo-still.webp'), 840, 840, 'WEBP')

# Flat front views for the mark and favicon.
root.rotation_euler = (0, 0, 0)
lo, hi = world_bounds()
front = new_camera('CamFlat')
front.data.type = 'ORTHO'
front.data.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 1.02
front.location = ((lo.x + hi.x) / 2, -8, (lo.z + hi.z) / 2)
front.rotation_euler = (math.pi / 2, 0, 0)
scene.camera = front
save(os.path.join(PUBLIC, 'logo-mark.webp'), 256, 256, 'WEBP')
save(os.path.join(PUBLIC, 'favicon.png'), 128, 128, 'PNG')
