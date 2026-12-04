extends SceneTree

# Run against the real scene and flight worker. Keep the scene paused so desktop
# keyboard/mouse events cannot contaminate the input comparisons.
const STEP := .05
var game
var failures := 0

func _initialize() -> void:
	call_deferred("_run")

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)

func select_sortie(opponent: String, cabin: int, loadout: int) -> void:
	for i in game.foes.size():
		if game.foes[i][0] == opponent:
			game.opponent_choice.select(i)
			break
	game.cabin_choice.select(cabin)
	game.arm_choice.select(loadout)
	game._select_session()
	while game.configuring:
		await process_frame

func step(controls := {}, commands := [], mouse := Vector2.ZERO, dt := STEP) -> void:
	var input := {"x":0,"y":0,"z":0,"roll":0,"hold":false,"align":false,"brake":false,"boost":false,"trigger":false}
	input.merge(controls,true)
	game.bridge.send({"kind":"tick","dt":dt,"control":input,"commands":commands,
		"mouse":[mouse.x,mouse.y],"look":false,"shot":false})
	await game.bridge.received

func aim_at_chest() -> Vector2:
	var s: Dictionary = game.state
	var inv: Basis = game.rig.pilot.global_basis.inverse()
	var eye: Vector3 = game.rig.head_sensor.global_position
	var sight: Vector3 = inv * (game.rig._vector(s.aimPoint)-eye).normalized()
	var goal: Vector3 = inv * (game.rig._vector(s.target[1])-eye).normalized()
	var yaw := wrapf(atan2(goal.x,-goal.z)-atan2(sight.x,-sight.z),-PI,PI)
	return Vector2(yaw,asin(sight.y)-asin(goal.y)).limit_length(.2)*70


func run_pass(flank:bool,track:bool)->void:
	await select_sortie("encounter",2,0)
	var last:=0
	for i in 640:
		var t:=i*STEP
		var control:={"x":int(flank and t<1.8),"brake":flank and t>=2.8 and t<4.1,"trigger":t>=(4.1 if track else .4)}
		await step(control,[],aim_at_chest() if track and t>=4.1 else Vector2.ZERO)
		var s:Dictionary=game.state
		if s.drill.exposures>last:
			last=int(s.drill.exposures)
			var lens:Node3D=game.rig.enemy_lens
			var chest:Vector3=game.rig.pilot.to_global(Vector3(0,.45,-1.4))
			var axis:Vector3=-lens.global_basis.z.normalized()
			var towards:Vector3=chest-lens.global_position
			print("pulse ",JSON.stringify({"t":s.time,"flank":flank,"track":track,"lens":str(lens.global_position),"axis":str(axis),"range":towards.length(),"error_deg":rad_to_deg(axis.angle_to(towards)),"perpendicular_m":axis.cross(towards).length(),"resolution":s.drill.encounter.last,"player":s.drill.encounter.player,"beams":s.beams}))
		if not s.drill.encounter.outcome.is_empty():
			break
	print("result ",flank," ",track," ",game.state.time," ",game.state.drill.encounter.outcome)
func _run()->void:
	create_timer(140).timeout.connect(func():quit(2))
	if current_scene==null:
		change_scene_to_file("res://game.tscn")
		await scene_changed
	game=current_scene
	while game.state.is_empty():
		await process_frame
	await run_pass(false,false)
	await run_pass(false,true)
	await run_pass(true,true)
	quit(0)
