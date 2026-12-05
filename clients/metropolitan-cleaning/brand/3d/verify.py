"""Re-import logo.glb headless and print what came back.  blender -b -P verify.py"""
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(HERE, 'logo.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
xs = [(o.matrix_world @ v.co) for o in meshes for v in o.data.vertices]
size = [max(c[i] for c in xs) - min(c[i] for c in xs) for i in range(3)]
print(f'VERIFY size={os.path.getsize(path) / 1024:.0f}KB meshes={len(meshes)} materials={len(bpy.data.materials)} '
      f'tris={tris} dims=({size[0]:.3f}, {size[1]:.3f}, {size[2]:.3f}) '
      f'names={[o.name for o in bpy.data.objects]} mats={[m.name for m in bpy.data.materials]}')
