extends SceneTree

# Run through the projected tablet by clicking screen coordinates on the main viewport.
var game
var deck
var failed := false
var output_dir := OS.get_environment("REGZ_HANGAR_CAPTURE")
var log_rows: Array = []
var records: Array[String] = []
var test_started:=Time.get_ticks_msec()

func _initialize()->void:
	call_deferred("run")

func seconds(n:float)->void:
	await create_timer(n).timeout

func verify(ok:bool,note:String)->void:
	print("DECK ",str(ok), " ",note)
	log_rows.append({"ok":ok,"check":note,"test_elapsed_msec":Time.get_ticks_msec()-test_started})
	if not ok:failed=true

func shot(tag:String)->void:
	if output_dir.is_empty() or DisplayServer.get_name()=="headless":return
	await RenderingServer.frame_post_draw
	var frame:=root.get_texture().get_image()
	frame.save_png(output_dir.path_join(tag+".png"))

func mouse_press(where:Vector2)->void:
	var motion:=InputEventMouseMotion.new()
	motion.position=where
	motion.global_position=where
	root.push_input(motion,true)
	for down in [true,false]:
		var event:=InputEventMouseButton.new()
		event.button_index=MOUSE_BUTTON_LEFT
		event.position=where
		event.global_position=where
		event.pressed=down
		root.push_input(event,true)

func button(caption:String,owner:Node=null)->Control:
	if owner==null:owner=game.hangar_panel
	for child in owner.find_children("*","BaseButton",true,false):
		if child is BaseButton and child.text==caption and child.is_visible_in_tree():return child
	return null

func click_control(target:Control)->void:
	if target==null:
		verify(false,"visible control")
		return
	var center:=target.get_global_rect().get_center()
	if game.hangar_panel.get_parent()==deck.panel_view:
		center=deck.screen_point(center)
	mouse_press(center)
	await process_frame

func inspect_orbit()->void:
	var point:=root.get_visible_rect().size*Vector2(.62,.42)
	var initial:float=deck.orbit_angle
	var press:=InputEventMouseButton.new()
	press.button_index=MOUSE_BUTTON_LEFT
	press.pressed=true
	press.position=point
	root.push_input(press,true)
	for i in 14:
		point+=Vector2(-6.0,.6)
		var drag:=InputEventMouseMotion.new()
		drag.position=point
		drag.relative=Vector2(-6.0,.6)
		drag.button_mask=MOUSE_BUTTON_MASK_LEFT
		root.push_input(drag,true)
		await seconds(.065)
	press.position=point
	press.pressed=false
	root.push_input(press,true)
	verify(absf(deck.orbit_angle-initial)>.55 and absf(deck.turntable.rotation.y)>.42,"drag rotated the actual equipped cradle")
	var distance:float=deck.orbit_radius
	press.button_index=MOUSE_BUTTON_WHEEL_DOWN
	press.pressed=true
	root.push_input(press,true)
	verify(deck.orbit_radius>distance,"inspection wheel changes viewing distance")

func key(code:Key)->void:
	for down in [true,false]:
		var ev:=InputEventKey.new()
		ev.keycode=code
		ev.physical_keycode=code
		ev.pressed=down
		root.push_input(ev,true)
	await process_frame

func wait_state()->void:
	for i in 3600:
		if not game.state.is_empty() and not game.configuring:return
		await process_frame
	verify(false,"worker returned selected frame")

func berth_layout()->void:
	var screen_area:=0.0
	var points:=PackedVector2Array()
	var panel:Vector2=deck.panel_view.get_visible_rect().size
	for fraction in [Vector2.ZERO,Vector2.RIGHT,Vector2.ONE,Vector2.DOWN]:
		points.append(deck.screen_point(panel*fraction))
	for i in points.size():screen_area+=points[i].cross(points[(i+1)%points.size()])
	screen_area=absf(screen_area)*.5/root.get_visible_rect().get_area()
	verify(screen_area<.26,"at rest the physical screen occupies %.1f%% of the frame"%[screen_area*100])
	if not is_instance_valid(deck.craft):
		verify(false,"the worker provided an inspectable airframe")
		return
	var lowest:=INF
	for piece in deck.craft.find_children("*","MeshInstance3D",true,false):
		if not piece.mesh or not piece.is_visible_in_tree():continue
		var bounds:AABB=piece.global_transform*piece.get_aabb()
		if bounds.position.y>1.3:continue
		for i in piece.mesh.get_surface_count():
			for vertex in piece.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]:
				lowest=minf(lowest,piece.to_global(vertex).y)
	verify(absf(lowest-.465)<.015,"lowest visible vertex rests on the 0.465 m cradle at %.3f m"%lowest)
	verify(deck.world.has_node("DeckTechnician") and game.start_button.get_parent()==game.home_action_slot,"technician present and the primary action belongs to the selected mission")
	if DisplayServer.get_name()!="headless":
		verify(deck.ventilation!=null and deck.ventilation.playing,"the service fans run in the bay")

func run()->void:
	root.unfocusable=true
	change_scene_to_file("res://game.tscn")
	await scene_changed
	game=current_scene
	deck=game.deck
	await seconds(.23)
	await shot("01-suspended")
	await wait_state()
	await seconds(.95)
	verify(deck.powered and game.home_page.visible,"tablet lowered, hinged and powered")
	berth_layout()
	await shot("02-ready")
	await seconds(1.05)
	await click_control(button("退出游戏"))
	verify(game.exit_confirm.visible,"exit requests confirmation")
	game.exit_confirm.hide()
	await click_control(button("驾驶与显示设置"))
	verify(game.settings_page.visible,"physical tablet click opened settings")
	var old_sound:bool=game.sound
	await click_control(button("游戏声音"))
	verify(game.sound!=old_sound,"physical toggle changed actual audio control")
	await click_control(button("游戏声音"))
	await seconds(.45)
	await shot("03-settings")
	await seconds(1.0)
	await key(KEY_ESCAPE)
	await click_control(button("机体与装备"))
	verify(game.fitting_page.visible,"fitting page")
	await seconds(.65)
	await click_control(game.mission_field)
	var popup:PopupMenu=game.mission_field.get_popup()
	verify(popup.visible,"loadout popup opened in tablet")
	if popup.visible:
		await seconds(.85)
		# Embedded windows have their own rectangle within the tablet viewport.
		var base:=Vector2(popup.position)
		var item_y:=float(popup.get_item_index(1))*popup.size.y/2.0+popup.size.y*.25
		mouse_press(deck.screen_point(base+Vector2(popup.size.x*.50,item_y)))
		await seconds(.45)
	verify(game.mission_field.selected==1 and game.state.loadout=="remote","actual loadout changed through projected popup")
	await seconds(.65)
	await click_control(button("绕行检查停泊机体"))
	await seconds(.92)
	verify(deck.inspection,"airframe inspection")
	await inspect_orbit()
	await seconds(.55)
	await shot("04-inspection")
	await seconds(.7)
	await key(KEY_ESCAPE)
	await key(KEY_F10)
	verify(game.standard_menu and game.hangar_panel.get_parent()==game.menu,"traditional fallback")
	await key(KEY_F10)
	await key(KEY_ESCAPE)
	await click_control(button("任务调度"))
	verify(game.launch_fields.visible,"mission form")
	var tabrect:Rect2=game.mode_choice.get_tab_rect(2)
	var point:Vector2=game.mode_choice.get_global_rect().position+tabrect.get_center()
	mouse_press(deck.screen_point(point))
	await wait_state()
	verify(game.state.sortieMode=="custom","selected custom sortie")
	await shot("05-mission")
	await seconds(1.2)
	await click_control(game.start_button)
	await seconds(.25)
	verify(game.running and deck.boarding,"launch retracts terminal")
	await shot("06-boarding")
	await seconds(1.17)
	await shot("06b-hatch")
	await seconds(.39)
	verify(game.running and not deck.enabled,"full boarding passage opens live piloting")
	if deck.ventilation:verify(not deck.ventilation.playing,"hangar ventilation stops in space")
	await seconds(.65)
	await shot("07-sortie")
	await seconds(.7)
	await key(KEY_ESCAPE)
	verify(not game.running and game.started,"Escape pauses live sortie")
	await key(KEY_ESCAPE)
	verify(game.running,"Escape resumes live sortie")
	await key(KEY_F4)
	for i in 360:
		if not game.sortie_report.is_empty():break
		await process_frame
	await seconds(.86)
	verify(not game.sortie_report.is_empty() and game.report_page.visible and deck.powered and deck.returned,"real withdrawal result displayed on returned tablet")
	records.append(game.HISTORY_DIR+"/"+game.sortie_id+".json")
	await shot("08-return")
	await seconds(1.0)
	await click_control(game.service_button)
	await wait_state()
	verify(game.home_page.visible and not game.started and deck.powered and not deck.returned,"refit returned to hangar")
	await click_control(button("飞行履历"))
	verify(game.history_open and game.history_items.get_child_count()>1,"saved sortie reachable through tablet")
	await shot("09-history")
	await seconds(1.0)
	await key(KEY_ESCAPE)
	await click_control(game.start_button)
	await key(KEY_SPACE)
	verify(game.running and not deck.enabled,"skip retract/boarding during second departure")
	await key(KEY_F4)
	for i in 360:
		if not game.sortie_report.is_empty():break
		await process_frame
	records.append(game.HISTORY_DIR+"/"+game.sortie_id+".json")
	for record_path in records:
		if FileAccess.file_exists(record_path):
			var row=JSON.parse_string(FileAccess.get_file_as_string(record_path))
			if row is Dictionary and row.id==record_path.get_file().get_basename():
				DirAccess.remove_absolute(record_path)
	if not output_dir.is_empty():
		var logbook:=FileAccess.open(output_dir.path_join("flow.json"),FileAccess.WRITE)
		logbook.store_string(JSON.stringify(log_rows,"  "))
	if failed:
		quit(1)
		return
	game._confirm_exit()
	var dialog:ConfirmationDialog=game.exit_confirm
	await process_frame
	dialog.get_ok_button().pressed.emit()
	await process_frame
	if not game.quitting:
		push_error("Confirm did not enter the normal shutdown path")
		quit(1)
