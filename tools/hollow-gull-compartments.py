"""Run with Blender in background. Creates the internal cut-outs for the flight asset only."""
import base64
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
source = root / "assets" / "砾鸥-Blender" / "砾鸥.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
core = bpy.data.objects["胸部承力壳"]
cut = core.copy()
cut.data = core.data.copy()
bpy.context.collection.objects.link(cut)
eye = Vector((0, -.37845599, 10.47075479))
# Leave a small continuous structural skin and machine the unseen solid mounting plugs.
cut.matrix_world = Matrix.Translation(eye) @ Matrix.Scale(.997, 4) @ Matrix.Translation(-eye) @ core.matrix_world
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()

def shape(obj):
    vertices = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return BVHTree.FromPolygons(vertices, [p.vertices[:] for p in obj.data.polygons]), vertices

shell, _ = shape(cut)
original = list(bpy.context.scene.objects)
changed = []
empty = []
for obj in original:
    if obj.type != 'MESH' or obj == core or obj == cut:
        continue
    mesh, vertices = shape(obj)
    lo = min(v.z for v in vertices)
    hi = max(v.z for v in vertices)
    if hi < 9.25 or lo > 11.73:
        continue
    nearest, normal, _, _ = shell.find_nearest(vertices[0])
    if (vertices[0]-nearest).dot(normal) > 0 and not shell.overlap(mesh):
        continue
    # Apply in common world coordinates to retain original bevels and shading.
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.collection.objects.link(copy)
    world = obj.matrix_world.copy()
    copy.parent = None
    copy.matrix_world = world
    mod = copy.modifiers.new('Machined crew clearance', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = cut
    bpy.context.view_layer.objects.active = copy
    bpy.ops.object.modifier_apply(modifier=mod.name)
    original_name = obj.name
    obj.name = 'original_' + original_name
    copy.name = original_name
    if not copy.data.polygons:
        empty.append(original_name)
        continue
    changed.append(copy)
bpy.ops.object.select_all(action='DESELECT')
for obj in changed:
    obj.select_set(True)
with TemporaryDirectory() as staging:
    output = Path(staging) / 'cuts.glb'
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', use_selection=True,
                              export_materials='EXPORT', export_normals=True, export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False)
    data = base64.b64encode(gzip.compress(output.read_bytes(), compresslevel=6, mtime=0)).decode()
    (root/'src/generated/gullCabinCuts.js').write_text(
        '// Generated from the artist GLB by tools/hollow-gull-compartments.py.\nexport default ' +
        json.dumps({'geometry':data,'removed':empty},ensure_ascii=False) + ';\n', encoding='utf-8')
print('Machined interior meshes:', [o.name for o in changed], 'internal plugs removed:', empty)
