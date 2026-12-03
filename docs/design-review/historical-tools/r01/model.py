import bpy
print("BLENDER",bpy.app.version_string)
print("MASTER",len(bpy.data.scenes),len(bpy.data.objects),len(bpy.data.meshes),len(bpy.data.materials),len(bpy.data.armatures),len(bpy.data.actions))
m=bpy.data.meshes.new("ReviewSandbox")
m.from_pydata([(0,0,0),(1,0,0),(0,1,0)],[],[(0,1,2)])
o=bpy.data.objects.new("ReviewSandbox",m);bpy.context.collection.objects.link(o)
m.uv_layers.new(name="UV")
mat=bpy.data.materials.new("Preview");mat.use_nodes=True
tex=mat.node_tree.nodes.new("ShaderNodeTexImage");tex.image=bpy.data.images.new("Preview",16,16);m.materials.append(mat)
arm=bpy.data.armatures.new("TestArm");a=bpy.data.objects.new("ReviewArm",arm);bpy.context.collection.objects.link(a);bpy.context.view_layer.objects.active=a;a.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bone=arm.edit_bones.new('root');bone.tail=(0,0,1);bpy.ops.object.mode_set(mode='OBJECT')
a.pose.bones['root'].location=(0,0,0);a.pose.bones['root'].keyframe_insert(data_path="location",frame=1)
a.pose.bones['root'].location=(0,0,1);a.pose.bones['root'].keyframe_insert(data_path="location",frame=12)
print("SANDBOX",len(m.vertices),len(m.uv_layers),len(m.materials),list(tex.image.size),len(arm.bones),a.animation_data.action.name)
