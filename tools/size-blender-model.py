"""Create the editable full-size art master from the original Blender drawing."""
from pathlib import Path

import bpy
from mathutils import Matrix

root = Path(__file__).resolve().parents[1]
source = root / 'assets/砾鸥-Blender/砾鸥.blend'
target = source.with_name('砾鸥-18米.blend')
bpy.ops.wm.open_mainfile(filepath=str(source))
model = bpy.data.collections['砾鸥 · 装配']


def z_values(objects):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    meshes = (obj.evaluated_get(depsgraph) for obj in objects)
    return [(mesh.matrix_world @ vertex.co).z for mesh in meshes for vertex in mesh.data.vertices]


crown = model.all_objects['额顶导向滑盖']
soles = [obj for obj in model.all_objects if '足底防滑块' in obj.name]
floor = min(z_values(soles))
factor = 18.0 / (max(z_values([crown])) - floor)
# All three scenes share the same metre and keep their original camera framing.
transform = Matrix.Scale(factor, 4)
for obj in bpy.data.objects:
    if obj.parent is None:
        obj.matrix_world = transform @ obj.matrix_world
for camera in bpy.data.cameras:
    camera.ortho_scale *= factor
for light in bpy.data.lights:
    light.energy *= factor * factor
for scene in bpy.data.scenes:
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
bpy.context.view_layer.update()
height = max(z_values([crown])) - min(z_values(soles))
assert abs(height - 18) < .00001, height
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
print(f'{target}  crown height {height:.6f} m')
