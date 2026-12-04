extends Node3D

# The light attached to each energized service bay reveals the hatch recess at close range.
func _ready()->void:
	for mount in [[Vector3(36.5,4.3,-77.4),Color("#f4d7a0"),19.0,2.7],[Vector3(-24.6,5,-39.8),Color("#bacdd2"),13.0,1.3]]:
		var work:=OmniLight3D.new()
		work.position=mount[0];work.light_color=mount[1]
		work.omni_range=mount[2];work.light_energy=mount[3]
		work.light_cull_mask=2|4|8
		add_child(work)
