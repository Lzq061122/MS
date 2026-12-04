extends SceneTree
# Drive the real skip input under the dummy renderer, including a partially painted sensor.
func _initialize():
	if DisplayServer.get_name()!="headless":
		push_error("Run this check with --headless")
		quit(2)
		return
	call_deferred("run")

func run():
	change_scene_to_file("res://game.tscn")
	await scene_changed
	var game=current_scene
	var limit:=Time.get_ticks_msec()+12000
	while game.state.is_empty() or not game.deck.powered:
		await process_frame
		if Time.get_ticks_msec()>limit:push_error("terminal did not become ready");quit(2);return
	var before:=Input.mouse_mode
	game._start()
	if not game.running or not game.deck.boarding:push_error("regular board command failed");quit(1);return
	var primer=game.rig.first_draw
	primer.active=true
	primer.pane_mask=game.rig.INTERIOR
	primer.optical_mask=game.rig.EXTERIOR|game.rig.AIRFRAME
	game.rig.camera.cull_mask=primer.PREVIEW_LAYER
	game.rig.surround_eye.cull_mask=0
	var key:=InputEventKey.new()
	key.keycode=KEY_SPACE;key.physical_keycode=KEY_SPACE;key.pressed=true
	game._input(key)
	var restored:bool=not game.deck.enabled and game.rig.camera.cull_mask==primer.pane_mask and game.rig.surround_eye.cull_mask==primer.optical_mask
	primer.active=false
	var motion:=InputEventMouseButton.new()
	motion.button_index=MOUSE_BUTTON_LEFT;motion.pressed=true
	game._input(motion)
	var end:=Time.get_ticks_msec()+1500
	while game.state.shots<1 and Time.get_ticks_msec()<end:await process_frame
	var mouse_unchanged:=before==Input.mouse_mode
	var ok:bool=restored and game.state.shots>0 and mouse_unchanged
	print("Headless projection restored on Space: ",restored,"; actual shots: ",game.state.shots,"; native mouse mode unchanged: ",mouse_unchanged)
	game._stop_audio()
	quit(0 if ok else 1)
