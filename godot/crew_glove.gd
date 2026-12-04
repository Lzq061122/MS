extends RefCounted

const SKINS=[preload("res://art/crew_glove_left.glb"),preload("res://art/crew_glove_right.glb")]
const CLOTH=preload("res://crew_glove.gdshader")

var skeleton:Skeleton3D
var bones:Array=[]
var skin:MeshInstance3D

func _init(station, side:int, stem:String):
	var hand:Node3D=station.get_part(stem+"Hand")
	var model:Node3D=SKINS[int(side>0)].instantiate()
	hand.add_child(model)
	skeleton=model.find_children("*","Skeleton3D",true,false)[0]
	skin=model.find_children("*","MeshInstance3D",true,false)[0]
	var mat:=ShaderMaterial.new()
	mat.shader=CLOTH
	skin.material_override=mat
	for i in 5:
		var name:String=["Index","Middle","Ring","Little","Thumb"][i]
		var digit:Node3D=station.get_part(stem+("Finger"+str(i) if i<4 else "Thumb"))
		for item in digit.find_children("*","MeshInstance3D",true,false):item.layers=0
		var id:=skeleton.find_bone(name)
		assert(id>=0)
		bones.append([id,digit,digit.transform])

func update_pose()->void:
	for pair in bones:
		var digit:Node3D=pair[1]
		var rest:Transform3D=pair[2]
		var id:int=pair[0]
		var bone_rest:=skeleton.get_bone_rest(id)
		skeleton.set_bone_pose_position(id,bone_rest.origin+digit.position-rest.origin)
		skeleton.set_bone_pose_rotation(id,digit.quaternion*rest.basis.get_rotation_quaternion().inverse()*bone_rest.basis.get_rotation_quaternion())
