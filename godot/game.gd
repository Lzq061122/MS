extends Node3D

const Bridge = preload("res://flight_bridge.gd")
const RenderRig = preload("res://render_rig.gd")
const FlightHud = preload("res://flight_hud.gd")
const PRESETS := ["analog","linear","panorama"]
const CABIN_NAMES := ["三面监视舱","环轨悬座舱","全景诊断舱"]
const LOADOUTS := ["close","remote"]
const MODES := ["free","training","custom","escort"]
const MODE_NAMES := ["自由驾驶","驾驶训练","自定义战斗","护航任务"]
const ROUTES := ["short","patrol"]
const ROUTE_NAMES := ["短程演练","标准航程"]
const HISTORY_DIR := "user://sorties"
const FLIGHT_HELP := "W/S 前后推进　A/D 侧推　空格/Ctrl 升降\nShift 高推　X 反推　Q/E 横滚\n鼠标瞄准　右键转胸　C / 中键保持胸向\nAlt / F 环顾　1–3 换舱　4–6 / 滚轮换装\n左键使用武器　G 双持　J 放出或召回浮游炮\n按住 I 从头部看手和武器　T 下个信标　Y 测距\nL 锁定或解锁　按住 Z 举盾\nF1 僚机跟随　F2 搜索　F3 掩护　F4 紧急返航\nTab 战斗视角（设置可改）　F8 近肩 / 远战术　V / B 查看姿态　R 保持仪表　Esc / P 暂停　F11 全屏"

var bridge: Node
var rig: Node3D
var hud: Control
var face: SystemFont
var menu: Control
var status: Label
var briefing: Label
var guide: Label
var start_button: Button
var reset_button: Button
var wall_button: Button
var mode_choice: TabBar
var map_choice: OptionButton
var cabin_choice: OptionButton
var arm_choice: OptionButton
var assist_choice: OptionButton
var opponent_choice: OptionButton
var wing_choice: CheckButton
var route_choice: OptionButton
var enemy_field: VBoxContainer
var wing_field: VBoxContainer
var launch_fields: VBoxContainer
var report_page: VBoxContainer
var history_page: VBoxContainer
var history_items: VBoxContainer
var hangar_panel: PanelContainer
var deck: Control
var home_page: VBoxContainer
var settings_page: VBoxContainer
var fitting_page: VBoxContainer
var terminal_title: Label
var home_status: Label
var home_mission: Label
var home_action_slot: VBoxContainer
var quitting := false
var mission_field: OptionButton
var exit_confirm: ConfirmationDialog
var terminal_page := "home"
var standard_menu := false
var cockpit_preview := false
var start_actions: VBoxContainer
var history_button: Button
var report_title: Label
var report_body: Label
var report_service: Label
var service_button: Button
var retry_button: Button
var sortie_id := ""
var sortie_report: Dictionary = {}
var sortie_map := ""
var sortie_name := ""
var last_foe := 0
var history_open := false
var ready_to_launch := false
var diagnostic_rect: TextureRect
var state: Dictionary = {}
var maps: Array = []
var foes: Array = []
var encounter_map := ""
var commands: Array = []
var local_move := Vector2.ZERO
var elapsed := 0.0
var selection := 0
var tick_pending := false
var configuring := false
var restarting := false
@onready var desktop_mouse: bool = get_tree().get_script() == null and DisplayServer.get_name() != "headless" and OS.get_environment("REGZ_ISOLATED_TEST") != "1"
var running := false
var started := false
var damage_display_until := 0
var combat_camera_key := int(KEY_TAB)
var look_toggle := false
var shot := false
var viewing_craft := false
var diagnostic := false
var rear := false
var sound := true
var audio_mix := preload("res://flight_audio.gd").new()
var clips: Dictionary = {}
var spatial_sounds:Array[AudioStreamPlayer3D]=[]
var ambience: Dictionary = {}


func set_combat_camera_key(code: int) -> bool:
	if code<=0 or code in [KEY_ESCAPE,KEY_ENTER,KEY_P,KEY_J,KEY_L,KEY_W,KEY_A,KEY_S,KEY_D,KEY_Q,KEY_E,KEY_C,KEY_X,KEY_Z,KEY_F,KEY_G,KEY_T,KEY_Y,KEY_R,KEY_V,KEY_B,KEY_I,KEY_H,KEY_M,KEY_1,KEY_2,KEY_3,KEY_4,KEY_5,KEY_6,KEY_SPACE,KEY_CTRL,KEY_SHIFT,KEY_ALT,KEY_F1,KEY_F2,KEY_F3,KEY_F4,KEY_F8,KEY_F10,KEY_F11]:
		return false
	combat_camera_key = code
	_save_camera_controls()
	return true


func set_chase_composition(tactical:bool)->void:
	rig.chase_tactical=tactical
	_save_camera_controls()

func set_chase_distance(metres: float) -> void:
	rig.chase_distance = clampf(metres,13.0,42.0)
	_save_camera_controls()


func _save_camera_controls() -> void:
	var controls := ConfigFile.new()
	controls.set_value("flight","key",combat_camera_key)
	controls.set_value("flight","arm",rig.chase_distance)
	controls.set_value("flight","tactical",rig.chase_tactical)
	controls.save("user://chase_controls.cfg")


func _ready() -> void:
	audio_mix.prepare()
	sound=audio_mix.enabled
	face = SystemFont.new()
	face.font_names = PackedStringArray(["Microsoft YaHei UI","Microsoft YaHei","Segoe UI"])
	var theme_ui := Theme.new()
	theme_ui.default_font = face
	theme_ui.default_font_size = 17
	rig = RenderRig.new()
	var chase_config := ConfigFile.new()
	if chase_config.load("user://chase_controls.cfg")==OK:
		combat_camera_key=int(chase_config.get_value("flight","key",KEY_TAB))
		rig.chase_distance=clampf(chase_config.get_value("flight","arm",26.0),13.0,42.0)
		rig.chase_tactical=bool(chase_config.get_value("flight","tactical",true))
	rig.face = face
	add_child(rig)
	var layers := CanvasLayer.new()
	add_child(layers)
	hud = FlightHud.new()
	hud.face = face
	hud.rig = rig
	hud.hide()
	layers.add_child(hud)
	diagnostic_rect = TextureRect.new()
	diagnostic_rect.texture = rig.diagnostic.get_texture()
	diagnostic_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	diagnostic_rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	diagnostic_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	diagnostic_rect.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	diagnostic_rect.hide()
	layers.add_child(diagnostic_rect)
	deck = preload("res://carrier_hangar.gd").new()
	deck.face = face
	deck.mechanism_cue.connect(func(cue:String):_play(cue,true))
	layers.add_child(deck)
	menu = Control.new()
	menu.mouse_filter = Control.MOUSE_FILTER_IGNORE
	menu.theme = theme_ui
	layers.add_child(menu)
	menu.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_menu()
	_terminal_mount()
	if ResourceLoader.exists("res://flight_settings.gd"):
		var options = load("res://flight_settings.gd")
		if options != null:
			options.apply_saved(self)
			options.build(settings_page,self)
	_load_audio()
	deck.install_ventilation()
	get_tree().auto_accept_quit=false
	bridge = Bridge.new()
	bridge.received.connect(_received)
	bridge.failed.connect(_bridge_failed)
	add_child(bridge)


func _label(line: String, size: int, tint: Color) -> Label:
	var result := Label.new()
	result.text = line
	result.add_theme_font_size_override("font_size",size)
	result.add_theme_color_override("font_color",tint)
	return result


func _button(line: String, handler: Callable) -> Button:
	var b := Button.new()
	b.text = line
	b.custom_minimum_size.y = 39
	var panel:=StyleBoxFlat.new()
	panel.bg_color=Color("#1e3038")
	panel.border_color=Color("#40555d")
	panel.set_border_width_all(1)
	panel.border_width_left=1
	panel.content_margin_left=14
	panel.content_margin_right=12
	b.add_theme_stylebox_override("normal",panel)
	var lit:=panel.duplicate() as StyleBoxFlat
	lit.bg_color=Color("#344b53")
	lit.border_color=Color("#c3d9bb")
	b.add_theme_stylebox_override("hover",lit)
	var down:=lit.duplicate() as StyleBoxFlat
	down.bg_color=Color("#50615e")
	b.add_theme_stylebox_override("pressed",down)
	b.pressed.connect(handler)
	return b


func _deck_link(caption:String,action:Callable)->Button:
	var link:=_button(caption,action)
	var line:=StyleBoxFlat.new()
	line.bg_color=Color.TRANSPARENT
	line.border_color=Color("#41545a")
	line.border_width_bottom=1
	line.content_margin_left=0
	line.content_margin_right=4
	link.add_theme_stylebox_override("normal",line)
	link.add_theme_font_size_override("font_size",16)
	link.add_theme_color_override("font_color",Color("#cbd8d9"))
	link.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	link.custom_minimum_size.y=32
	link.alignment=HORIZONTAL_ALIGNMENT_LEFT
	return link


func _choice(holder: Container, label: String, handler: Callable) -> OptionButton:
	var field := VBoxContainer.new()
	field.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	field.add_theme_constant_override("separation",2)
	holder.add_child(field)
	field.add_child(_label(label,13,Color("#9ebbbd")))
	var choice := OptionButton.new()
	choice.custom_minimum_size.y = 32
	choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	choice.fit_to_longest_item = false
	choice.clip_text = true
	choice.item_selected.connect(handler)
	field.add_child(choice)
	return choice


func _wrapped(line: String, size_px: int, tint: Color) -> Label:
	var label := _label(line,size_px,tint)
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return label


func _row(holder: Container) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation",10)
	holder.add_child(row)
	return row


func _page(scroll_content: VBoxContainer) -> VBoxContainer:
	var page := VBoxContainer.new()
	page.add_theme_constant_override("separation",10)
	scroll_content.add_child(page)
	return page


func _build_menu() -> void:
	var tint := ColorRect.new()
	tint.color = Color(0.012,0.027,0.043,.22)
	tint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	menu.add_child(tint)
	tint.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hangar_panel = PanelContainer.new()
	var style := StyleBoxFlat.new()
	style.bg_color = Color("#17252d")
	style.border_color = Color("#40525a")
	style.set_border_width_all(1)
	style.border_width_top = 1
	style.content_margin_left = 16
	style.content_margin_right = 16
	style.content_margin_top = 10
	style.content_margin_bottom = 10
	hangar_panel.add_theme_stylebox_override("panel",style)
	menu.add_child(hangar_panel)
	hangar_panel.anchor_bottom = 1
	menu.resized.connect(_layout_hangar)
	var shell := VBoxContainer.new()
	shell.add_theme_constant_override("separation",8)
	hangar_panel.add_child(shell)
	var heading := _row(shell)
	var title := _label("砾港    /    整备台 04",17,Color("#e7e4d8"))
	terminal_title=title
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading.add_child(title)
	history_button = _button("返回平板",_terminal_back)
	heading.add_child(history_button)
	status = _label("启动飞控中",13,Color("#a9c7bc"))
	heading.add_child(status)
	shell.add_child(HSeparator.new())
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	shell.add_child(scroll)
	var pages := VBoxContainer.new()
	pages.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(pages)
	home_page = _page(pages)
	home_page.add_theme_constant_override("separation",5)
	home_mission=_label("自由驾驶",32,Color("#f4efdf"))
	home_page.add_child(home_mission)
	home_status=_wrapped("砾鸥　/　近接配装",16,Color("#a9bfc3"))
	home_page.add_child(home_status)
	home_action_slot=VBoxContainer.new()
	home_page.add_child(home_action_slot)
	var mission_links:=_row(home_page)
	mission_links.add_child(_deck_link("任务调度",_terminal_select.bind("sortie")))
	mission_links.add_child(_deck_link("机体与装备",_terminal_select.bind("fitting")))
	var service_links:=_row(home_page)
	service_links.add_child(_deck_link("驾驶与显示设置",_terminal_select.bind("settings")))
	service_links.add_child(_deck_link("飞行履历",_terminal_select.bind("history")))
	settings_page=_page(pages)
	settings_page.add_child(_label("驾驶与显示设置",22,Color("#dfede1")))
	var audio_toggle:=CheckButton.new()
	audio_toggle.text="游戏声音"
	audio_toggle.button_pressed=sound
	audio_toggle.toggled.connect(func(value:bool):
		sound=value
		audio_mix.set_enabled(value))
	settings_page.add_child(audio_toggle)
	audio_mix.add_controls(settings_page)
	var screen_toggle:=_button("传统菜单 / 实体平板 · F10",_toggle_standard)
	settings_page.add_child(screen_toggle)
	settings_page.add_child(_button("退出游戏",_confirm_exit))
	fitting_page=_page(pages)
	fitting_page.add_child(_label("砾鸥   /   挂载整备",23,Color("#dfede1")))
	mission_field=_choice(fitting_page,"武器架配置",_select_fitting)
	mission_field.add_item("近接  /  步枪、军刀、系索锤与左盾")
	mission_field.add_item("远端  /  步枪、肩筒及三台浮游单元")
	fitting_page.add_child(_button("绕行检查停泊机体",_inspect_airframe))
	launch_fields = _page(pages)
	mode_choice = TabBar.new()
	mode_choice.tab_alignment = TabBar.ALIGNMENT_CENTER
	mode_choice.add_theme_font_size_override("font_size",16)
	mode_choice.add_theme_color_override("font_selected_color",Color("#a4efd3"))
	launch_fields.add_child(mode_choice)
	for mode_name in MODE_NAMES:
		mode_choice.add_tab(mode_name)
	mode_choice.tab_changed.connect(_mode_changed)
	var top := _row(launch_fields)
	map_choice = _choice(top,"任务空域",_setup_changed)
	cabin_choice = _choice(top,"驾驶舱",_setup_changed)
	for cabin_name in CABIN_NAMES:
		cabin_choice.add_item(cabin_name)
	cabin_choice.select(2)
	arm_choice = _choice(launch_fields,"本机配装",_setup_changed)
	arm_choice.add_item("近接　步枪 / 光束军刀 / 流星锤")
	arm_choice.add_item("远端　步枪 / 火箭筒 / 浮游炮")
	var sides := _row(launch_fields)
	opponent_choice = _choice(sides,"对手机型",_setup_changed)
	enemy_field = opponent_choice.get_parent()
	wing_field = VBoxContainer.new()
	sides.add_child(wing_field)
	wing_field.add_child(_label("友军编队",13,Color("#9ebbbd")))
	wing_choice = CheckButton.new()
	wing_choice.text = "编入僚机"
	wing_choice.button_pressed = true
	wing_choice.toggled.connect(func(_pressed: bool): _setup_changed(0))
	wing_field.add_child(wing_choice)
	route_choice = _choice(sides,"护航航程",_setup_changed)
	route_choice.add_item(ROUTE_NAMES[0])
	route_choice.add_item(ROUTE_NAMES[1] + "　约 10–15 分钟")
	briefing = _wrapped("",15,Color("#c0d1d1"))
	launch_fields.add_child(briefing)
	var preview := _row(launch_fields)
	wall_button = _button("查看熄屏舱体",_toggle_wall)
	wall_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	preview.add_child(wall_button)
	var model_button := _button("机体环视",_inspect_airframe)
	model_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	preview.add_child(model_button)
	assist_choice = _choice(launch_fields,"姿态辅助",_setup_changed)
	for aid in ["肢体与姿态喷口协同","仅肢体调姿","仅姿态喷口"]:
		assist_choice.add_item(aid)
	report_page = _page(pages)
	report_title = _wrapped("",23,Color("#e9f2e9"))
	report_body = _wrapped("",16,Color("#c8d8d8"))
	report_service = _wrapped("",15,Color("#a5d9c7"))
	for label in [report_title,report_body,report_service]:
		report_page.add_child(label)
	service_button = _button("维修补给并返回机库",_service_and_return)
	report_page.add_child(service_button)
	retry_button = _button("整备后再次出击 · 回车",_retry_sortie)
	report_page.add_child(retry_button)
	report_page.hide()
	history_page = _page(pages)
	history_items = _page(history_page)
	history_page.hide()
	guide = _wrapped(FLIGHT_HELP,15,Color("#d1e1e8"))
	pages.add_child(guide)
	guide.hide()
	start_actions = VBoxContainer.new()
	shell.add_child(start_actions)
	start_button = _button("登机出击",_start)
	start_button.custom_minimum_size.y = 45
	var dispatch:=StyleBoxFlat.new()
	dispatch.bg_color=Color("#ddc387")
	dispatch.content_margin_left=15
	dispatch.content_margin_right=15
	start_button.add_theme_stylebox_override("normal",dispatch)
	var dispatch_hover:=dispatch.duplicate() as StyleBoxFlat
	dispatch_hover.bg_color=Color("#f5dfaa")
	start_button.add_theme_stylebox_override("hover",dispatch_hover)
	start_button.add_theme_stylebox_override("pressed",dispatch_hover)
	for tone in ["font_color","font_hover_color","font_pressed_color"]:
		start_button.add_theme_color_override(tone,Color("#1d2b30"))
	start_button.add_theme_font_size_override("font_size",20)
	start_button.disabled = true
	start_actions.add_child(start_button)
	var nav := _row(start_actions)
	reset_button = _button("结束本次飞行",_end_sortie)
	reset_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	reset_button.hide()
	nav.add_child(reset_button)
	var help_button := _deck_link("驾驶手册 · H",_toggle_help)
	help_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	nav.add_child(help_button)
	var leave:=_deck_link("退出游戏",_confirm_exit)
	leave.alignment=HORIZONTAL_ALIGNMENT_RIGHT
	nav.add_child(leave)
	exit_confirm=ConfirmationDialog.new()
	exit_confirm.title="结束值勤"
	exit_confirm.dialog_text="退出砾鸥并关闭游戏？"
	exit_confirm.ok_button_text="退出"
	exit_confirm.cancel_button_text="继续整备"
	exit_confirm.confirmed.connect(_quit_game)
	menu.add_child(exit_confirm)
	_selection_locked()
	_show_pages()
	_layout_hangar()


func _layout_hangar() -> void:
	if hangar_panel.get_parent()==deck.panel_view:
		hangar_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		return
	hangar_panel.anchor_left=0
	hangar_panel.anchor_top=0
	hangar_panel.anchor_right=0
	hangar_panel.anchor_bottom=1
	var margin := 12.0 if menu.size.y < 650 else 24.0
	hangar_panel.offset_left = margin
	hangar_panel.offset_right = minf(448,menu.size.x-margin)
	hangar_panel.offset_top = margin
	hangar_panel.offset_bottom = -margin


func _terminal_mount() -> void:
	var physical: bool=deck.enabled and not standard_menu
	deck.terminal_requested=physical
	var target: Node=deck.panel_view if physical else menu
	if hangar_panel.get_parent()!=target:
		hangar_panel.reparent(target,false)
	hangar_panel.show()
	_layout_hangar()
	menu.get_child(0).visible=not physical

func _toggle_standard()->void:
	standard_menu=not standard_menu
	if standard_menu and deck.inspection: deck.end_inspection()
	_terminal_mount()
	_show_pages()

func _quit_game()->void:
	if quitting:return
	quitting=true
	set_process(false)
	set_physics_process(false)
	deck.silence_ventilation()
	_stop_audio()
	# AudioServer releases a stopped playback on its next mix. Leave the tree
	# running through the output buffer before ending the native application.
	var drain:=clampf(AudioServer.get_output_latency()+.06,.08,.20)
	await get_tree().create_timer(drain,true,false,true).timeout
	get_tree().quit()

func _confirm_exit()->void:
	exit_confirm.popup_centered()

func _inspect_airframe()->void:
	if not started and deck.enabled:
		if standard_menu:_toggle_standard()
		deck.inspect()
	else:
		viewing_craft=not viewing_craft

func _terminal_back()->void:
	if started and sortie_report.is_empty():
		terminal_page="sortie"
	else:
		terminal_page="home"
	history_open=false
	guide.hide()
	_show_pages()

func _terminal_select(next:String)->void:
	terminal_page=next
	history_open=next=="history"
	if history_open:_load_history()
	guide.hide()
	_show_pages()

func _select_fitting(index:int)->void:
	if started or arm_choice.disabled:return
	arm_choice.select(index)
	_setup_changed(index)

func _bridge_failed(message: String) -> void:
	_pause()
	start_button.disabled = true
	status.text = message


func _received(packet: Dictionary) -> void:
	if quitting:return
	match packet.kind:
		"ready":
			maps = packet.maps
			encounter_map = packet.encounterMap
			foes = [["","航线 / 信标",""],["encounter","折肩交会 · 部件对抗",""]] + packet.enemies
			for entry in maps:
				map_choice.add_item(entry[1])
			for entry in foes:
				opponent_choice.add_item(entry[1] + (" · "+entry[2] if not entry[2].is_empty() else ""))
			map_choice.select(0)
			opponent_choice.select(0)
			rig.retro = packet.retro
			_select_session()
		"error":
			_bridge_failed("飞控错误 · " + packet.message)
		"frame":
			tick_pending = false
			if configuring and int(packet.get("selection",-1)) != selection:
				return
			if configuring:
				var request_id:=selection
				await rig.prepare_sortie(packet,func():return is_inside_tree() and selection==request_id)
				if selection!=request_id:return
			configuring = false
			var previous := state
			state = packet
			rig.apply_frame(packet)
			if not started or not sortie_report.is_empty():
				deck.set_craft(rig.hull_instance,packet.loadout)
				home_mission.text=MODE_NAMES[mode_choice.current_tab]
				home_status.text="%s　 /　 砾鸥 · %s" % [maps[map_choice.selected][1],"近接配装" if packet.loadout=="close" else "远端配装"]
				mission_field.select(arm_choice.selected)
				mission_field.disabled=arm_choice.disabled
			hud.state = packet
			start_button.disabled = not sortie_report.is_empty()
			if not started:
				status.text = "补给完成" if ready_to_launch else "●  待命"
			var message: String = packet.notice
			if running and packet.get("mission") is Dictionary and previous.get("mission") is Dictionary and previous.mission.notice != packet.mission.notice:
				message = packet.mission.notice
			if running and packet.get("sortie") is Dictionary and previous.get("sortie") is Dictionary and previous.sortie.hitSerial != packet.sortie.hitSerial:
				message = packet.sortie.lastHit
			if not message.is_empty():
				hud.toast = message
				hud.toast_time = 2.4
			var spatial_sent:Dictionary={}
			for fx in packet.get("fx",[]):
				var clip:=""
				if fx.kind=="muzzle":
					clip="funnels" if fx.get("device")=="浮游光束" else "bazooka" if fx.get("device")=="训练筒弹" else "rifle"
				elif fx.kind=="surface" and fx.get("device","")=="训练筒弹":
					if fx.get("owner")!="enemy" or packet.get("opticalVisible",false):clip="shell-contact"
				elif fx.kind=="shield":clip="strike"
				elif fx.kind=="shed":clip="hull-hit" if fx.disabled else "strike"
				if not clip.is_empty():
					_play_at(clip,Vector3(fx.position[0],fx.position[1],fx.position[2]))
					spatial_sent[clip]=true
			for event in packet.sounds:
				if not spatial_sent.has(event):_play(event)
			if started and sortie_report.is_empty():
				_check_completion()
			if restarting:
				restarting = false
				_start()


func _mode_changed(index: int) -> void:
	if started:
		return
	var preferred := 0
	if MODES[index] == "custom":
		preferred = maxi(2,opponent_choice.selected)
	opponent_choice.select(preferred)
	last_foe = preferred
	_select_session()


func _setup_changed(_index: int) -> void:
	if not started:
		_select_session()


func _selection_locked() -> void:
	var mode: String = MODES[mode_choice.current_tab]
	var duel: bool = mode == "training" and not foes.is_empty() and foes[opponent_choice.selected][0] == "encounter"
	for i in mode_choice.tab_count:
		mode_choice.set_tab_disabled(i,started)
	map_choice.disabled = started or duel or mode == "escort"
	arm_choice.disabled = started or duel
	cabin_choice.disabled = started
	assist_choice.disabled = started
	opponent_choice.disabled = started
	wing_choice.disabled = started
	route_choice.disabled = started
	enemy_field.visible = mode in ["training","custom"]
	wing_field.visible = mode == "custom"
	route_choice.get_parent().visible = mode == "escort"
	for i in mini(2,opponent_choice.item_count):
		opponent_choice.set_item_disabled(i,mode == "custom")


func _select_session() -> void:
	if maps.is_empty() or foes.is_empty():
		return
	var mode: String = MODES[mode_choice.current_tab]
	# Direct selections from the original native verifier are optical drills.
	if mode == "free" and opponent_choice.selected != last_foe and opponent_choice.selected > 0:
		mode_choice.set_block_signals(true)
		mode_choice.current_tab = MODES.find("training")
		mode_choice.set_block_signals(false)
		mode = "training"
	last_foe = opponent_choice.selected
	var opponent: String = foes[last_foe][0] if mode in ["training","custom"] else ""
	var duel := mode == "training" and opponent == "encounter"
	if duel or mode == "escort":
		for i in maps.size():
			if maps[i][0] == (encounter_map if duel else "reef"):
				map_choice.select(i)
				break
	if duel:
		arm_choice.select(0)
	_selection_locked()
	var map_id: String = maps[map_choice.selected][0]
	opponent_choice.set_item_text(0,"首飞课 · 惯性与火控" if map_id == "station" else "航线 · 越门与停泊")
	match mode:
		"free": briefing.text = "自由探索空域，试飞两套武装。随时暂停并结束飞行。"
		"training":
			if duel:
				briefing.text = "横移绕开断桥桁架。击破折肩胸板，或同时压制持械腕与主推。限时 90 秒。"
			elif not opponent.is_empty():
				briefing.text = "跟住对手机动，在它瞄准时侧推避开。双方争先取得三次标记。"
			elif map_id == "station":
				briefing.text = "先推到巡航速度，松键观察漂移，再反推停稳。最后锁定一枚信标并用步枪命中。"
			else:
				briefing.text = maps[map_choice.selected][2]
		"custom": briefing.text = "选定空域、敌机和僚机。L 锁定目标。" + ("按住 Z 举左臂盾。" if arm_choice.selected == 0 else "远端配装携带浮游炮，无左臂盾。")
		"escort":
			if route_choice.selected == 0:
				briefing.text = "在断桥会合，搜索来袭机并掩护运输船进港。适合首次护航。"
			else:
				briefing.text = "识别残骸，沿断环外线护送运输船，应对多处接触后低速入泊。"
	status.text = "正在装载空域"
	configuring = true
	start_button.disabled = true
	selection += 1
	rig.prime_selection(map_id,PRESETS[cabin_choice.selected],LOADOUTS[arm_choice.selected],opponent,
		mode=="escort" or (mode=="custom" and wing_choice.button_pressed), mode=="escort", mode=="escort" and ROUTES[route_choice.selected]=="patrol")
	bridge.send({"kind":"select","mode":mode,"map":map_id,"preset":PRESETS[cabin_choice.selected],
		"loadout":LOADOUTS[arm_choice.selected],"opponent":opponent,"selection":selection,
		"route":ROUTES[route_choice.selected],
		"wingman":mode == "escort" or (mode == "custom" and wing_choice.button_pressed),
		"ambacAssist":assist_choice.selected != 2,"attitudeJets":assist_choice.selected != 1})


func _show_pages() -> void:
	var normal:bool=sortie_report.is_empty() and not guide.visible and not history_open
	var paused:bool=started and sortie_report.is_empty()
	home_page.visible=normal and terminal_page=="home" and not paused
	settings_page.visible=normal and terminal_page=="settings"
	fitting_page.visible=normal and terminal_page=="fitting" and not paused
	launch_fields.visible=normal and (terminal_page=="sortie" or paused and not settings_page.visible)
	report_page.visible=not history_open and not guide.visible and not sortie_report.is_empty()
	history_page.visible=history_open
	history_button.visible=history_open or guide.visible or terminal_page!="home" and not paused
	start_actions.visible=sortie_report.is_empty() and not history_open and not guide.visible and not settings_page.visible
	if is_instance_valid(start_button):
		var action_slot:Container=home_action_slot if home_page.visible else start_actions
		if start_button.get_parent()!=action_slot:
			start_button.reparent(action_slot,false)
			action_slot.move_child(start_button,0)
	deck.detail_view=not home_page.visible
	if home_page.visible:
		terminal_title.text="砾港    /    整备台 04"
	elif report_page.visible:
		terminal_title.text="砾港   /   返港记录"
	else:
		terminal_title.text="砾港   /   驾驶终端"


func _toggle_help() -> void:
	if running:
		_pause()
	if not sortie_report.is_empty():
		return
	history_open = false
	guide.visible = not guide.visible
	_show_pages()


func _toggle_history() -> void:
	history_open = not history_open
	guide.hide()
	if history_open:
		_load_history()
	_show_pages()


func _toggle_wall() -> void:
	if cockpit_preview:
		cockpit_preview=false
		rig.set_wall_dark(false)
		wall_button.text="查看熄屏舱体"
		deck.open_deck()
		_terminal_mount()
		return
	if rig.active_cabin != "panorama":
		return
	if deck.enabled and not started:
		cockpit_preview=true
		deck.stow()
		rig.show()
		_terminal_mount()
		rig.set_wall_dark(true)
		wall_button.text="返回整备平板"
	else:
		rig.set_wall_dark(not rig.wall_dark)
		wall_button.text="恢复环幕外景" if rig.wall_dark else "查看熄屏舱体"


func _start() -> void:
	if desktop_mouse and not get_window().has_focus():
		return
	if state.is_empty() or configuring or running or not sortie_report.is_empty() or history_open:
		return
	if not started:
		sortie_id = ResourceUID.id_to_text(ResourceUID.create_id()).trim_prefix("uid://")
		sortie_name = MODE_NAMES[mode_choice.current_tab]
		if MODES[mode_choice.current_tab] == "escort":
			sortie_name += " · " + ROUTE_NAMES[route_choice.selected]
		elif state.get("lesson") is Dictionary:
			sortie_name += " · 首飞课"
		sortie_map = maps[map_choice.selected][1]
		ready_to_launch = false
	running = true
	started = true
	local_move = Vector2.ZERO
	elapsed = 0
	look_toggle = false
	shot = false
	guide.hide()
	_selection_locked()
	cockpit_preview=false
	wall_button.text="查看熄屏舱体"
	rig.set_wall_dark(false)
	menu.hide()
	hud.show()
	if deck.enabled:
		if standard_menu:
			deck.stow()
		else:
			deck.board()
		_terminal_mount()
	rig.show()
	if deck.boarding and not rig.first_draw.active:
		rig.first_draw.prepare(rig,deck,func():return running and deck.boarding and not quitting)
	if desktop_mouse:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	_play("button")
	for tone in ambience.values():
		tone.play()


func _pause() -> void:
	if not running:
		return
	running = false
	if desktop_mouse:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	commands.clear()
	shot = false
	deck.stow()
	terminal_page="sortie"
	_terminal_mount()
	menu.show()
	hud.hide()
	start_button.text = "继续驾驶"
	reset_button.text = "结束本次飞行"
	if state.get("mission") is Dictionary:
		reset_button.text = "放弃任务 · 记为中止" if state.mission.phase == "return" else "中止护航并返航"
	reset_button.show()
	status.text = sortie_name + " · 驾驶暂停"
	_show_pages()
	_stop_audio()


func _check_completion() -> void:
	for effect in state.get("fx",[]):
		if effect.kind=="shed" and effect.disabled:
			damage_display_until=Time.get_ticks_msec()+720
	if Time.get_ticks_msec()<damage_display_until:return
	var mission = state.get("mission")
	if mission is Dictionary:
		if not str(mission.outcome).is_empty():
			_finish_sortie(mission.outcome,mission.notice)
		return
	var mode: String = state.get("sortieMode",MODES[mode_choice.current_tab])
	if mode == "custom":
		var result: String = state.get("battleResult","")
		if not result.is_empty():
			_finish_sortie(result,"")
	elif mode == "training":
		if state.get("lesson") is Dictionary:
			if state.lesson.finished:
				_finish_sortie("首飞课完成",state.lesson.hint)
			return
		var drill = state.get("drill")
		if drill is Dictionary:
			var duel = drill.get("encounter")
			if duel is Dictionary and not str(duel.outcome).is_empty():
				_finish_sortie(duel.outcome,duel.reason)
			elif not str(drill.outcome).is_empty():
				_finish_sortie(drill.outcome,"我方 %d 次标记 / 对手 %d 次标记" % [int(drill.playerPoints),int(drill.enemyPoints)])
		elif state.get("course") is Dictionary and state.course.finished:
			_finish_sortie("停泊训练完成",state.course.goal)


func _end_sortie() -> void:
	if not started or not sortie_report.is_empty():
		return
	if state.get("mission") is Dictionary:
		if state.mission.phase == "return":
			_finish_sortie("任务中止","驾驶员在抵达泊位前放弃了任务。")
		else:
			commands.append(["withdraw"])
			_start()
		return
	_finish_sortie("retreated" if MODES[mode_choice.current_tab] == "custom" else "飞行结束","驾驶员结束了本次出击。")


func _finish_sortie(outcome: String, detail: String) -> void:
	if not sortie_report.is_empty() or sortie_id.is_empty():
		return
	_pause()
	var result: String = {"success":"作战成功","failure":"作战失败","draw":"作战平局","retreated":"撤离战区"}.get(outcome,outcome)
	var seconds := int(state.time)
	var stats := "飞行 %d 分 %02d 秒　武器使用 %d 次" % [floori(seconds / 60.0),seconds % 60,int(state.shots)]
	stats += "　命中 %d 次" % int(state.hits)
	if state.get("lesson") is Dictionary:
		stats += "\n首飞课完成 %d / %d 项" % [int(state.lesson.completed),int(state.lesson.total)]
	var economy = state.get("sortie")
	if economy is Dictionary:
		stats += "\n机体完好 %d%%　推进剂 %d%%　能量 %d%%" % [roundi(economy.hull),roundi(economy.fuel),roundi(economy.energy)]
		if int(economy.hitSerial) > 0:
			stats += "\n敌方命中 %d 次　盾牌拦截 %d 次" % [int(economy.hitSerial),int(economy.blocks)]
	var mission = state.get("mission")
	if mission is Dictionary:
		stats += "\n运输船船体 %d / %d" % [roundi(mission.transport.hp),roundi(mission.transport.maxHp)]
	var note := detail.strip_edges()
	if not note.is_empty():
		stats = note + "\n" + stats
	sortie_report = {"id":sortie_id,"time":Time.get_datetime_string_from_system(false,true),"mode":sortie_name,
		"map":sortie_map,"loadout":"近接配装" if state.loadout == "close" else "远端配装","result":result,"stats":stats}
	history_open = false
	guide.hide()
	report_title.text = result
	report_body.text = sortie_name + "　" + sortie_map + "\n" + stats
	var tactical := economy is Dictionary
	service_button.text = "维修补给并返回机库" if tactical else "返回机库"
	retry_button.text = "整备后再次出击 · 回车" if tactical else "再飞一次 · 回车"
	report_service.text = "返回机库后修复机体，并补充推进剂、能量和武装。" if tactical else "飞行记录已归入本机履历。"
	status.text = "出击结算"
	deck.mark_return(true)
	deck.open_deck()
	deck.set_craft(rig.hull_instance,state.loadout)
	_terminal_mount()
	if not _write_record():
		report_service.text = "履历写入失败，归库时将重试。"
	_show_pages()


func _write_record() -> bool:
	if DirAccess.make_dir_recursive_absolute(HISTORY_DIR) != OK:
		return false
	var target := HISTORY_DIR + "/" + sortie_id + ".json"
	if FileAccess.file_exists(target):
		return true
	var file := FileAccess.open(target + ".tmp",FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify(sortie_report))
	file.flush()
	var ok := file.get_error() == OK
	file.close()
	return ok and DirAccess.rename_absolute(target + ".tmp",target) == OK


func _load_history() -> void:
	for child in history_items.get_children():
		history_items.remove_child(child)
		child.queue_free()
	var records: Array[Dictionary] = []
	if DirAccess.dir_exists_absolute(HISTORY_DIR):
		for name in DirAccess.get_files_at(HISTORY_DIR):
			if name.get_extension() != "json":
				continue
			var record = JSON.parse_string(FileAccess.get_file_as_string(HISTORY_DIR + "/" + name))
			if record is Dictionary and record.has_all(["id","time","mode","map","result","stats","loadout"]):
				records.append(record)
	records.sort_custom(func(a: Dictionary,b: Dictionary): return a.time > b.time)
	history_items.add_child(_label("飞行履历 · %d 次出击" % records.size(),21,Color("#e2ece4")))
	if records.is_empty():
		history_items.add_child(_wrapped("完成或结束一次飞行后，可在这里查看出击记录。",15,Color("#bed2d0")))
	for record in records:
		history_items.add_child(HSeparator.new())
		history_items.add_child(_wrapped(record.time + "　" + record.result,15,Color("#a4e0c9")))
		history_items.add_child(_wrapped(" · ".join([record.mode,record.map,record.loadout]) + "\n" + record.stats,14,Color("#cfdbd9")))


func _service_and_return() -> void:
	if not _write_record():
		push_warning("本次履历无法写入本机存储。")
	ready_to_launch = state.get("sortie") is Dictionary
	_reset()


func _retry_sortie() -> void:
	restarting = true
	_service_and_return()


func _reset() -> void:
	damage_display_until=0
	rig.set_chase(false)
	_pause()
	started = false
	sortie_id = ""
	sortie_report = {}
	history_open = false
	guide.hide()
	hud.toast_time = 0
	diagnostic = false
	rear = false
	viewing_craft = false
	reset_button.hide()
	start_button.text = "登机出击"
	deck.mark_return(false)
	terminal_page="home"
	deck.open_deck()
	_terminal_mount()
	_show_pages()
	_select_session()


func _notification(what: int) -> void:
	if what==NOTIFICATION_WM_CLOSE_REQUEST and is_inside_tree():
		_quit_game()
		return
	if desktop_mouse and what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		restarting = false
		if running:
			_pause()


func _process(delta: float) -> void:
	if deck.enabled and not running:
		diagnostic_rect.hide()
		rig.hide()
		rig.surround.render_target_update_mode=SubViewport.UPDATE_DISABLED
		return
	if rig.first_draw.active and not deck.boarding:rig.first_draw.reveal(rig)
	if not rig.visible:rig.show()
	if not state.is_empty():
		wall_button.disabled = rig.active_cabin != "panorama"
		var automatic: bool = running and rig.active_cabin=="panorama" and (state.focus=="limb" or state.pinned=="limb")
		var show_model: bool = diagnostic and running or automatic or not running and viewing_craft
		var inspect_hand: bool = running and Input.is_physical_key_pressed(KEY_I) and (rig.panels.has("limb") or rig.service_station != null)
		diagnostic_rect.visible = show_model and not inspect_hand
		if running:
			diagnostic_rect.offset_left = -182 if automatic else 95
			diagnostic_rect.offset_right = 182 if automatic else 378
			diagnostic_rect.offset_top = -110 if automatic else -187
			diagnostic_rect.offset_bottom = 95 if automatic else -26
		else:
			diagnostic_rect.offset_left = maxf(-120,hangar_panel.offset_right - menu.size.x * .5 + 10)
			diagnostic_rect.offset_right = minf(menu.size.x * .5 - 8,diagnostic_rect.offset_left + 475)
			diagnostic_rect.offset_top = -165
			diagnostic_rect.offset_bottom = 130
		if not rig.first_draw.active:rig.update_displays(delta,show_model and not inspect_hand,rear,inspect_hand)
		if running:
			_set_loop("cabin",.13)
			_set_loop("rocket",float(state.thrust)*.35)
			_set_loop("turbine",float(state.jet)*.20)
	if desktop_mouse and running and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		_pause()


func _control() -> Dictionary:
	var sight: Vector3 = -rig.surround_eye.global_basis.z.normalized()
	return {"x":int(Input.is_physical_key_pressed(KEY_D))-int(Input.is_physical_key_pressed(KEY_A)),
		"y":int(Input.is_physical_key_pressed(KEY_SPACE))-int(Input.is_physical_key_pressed(KEY_CTRL)),
		"z":int(Input.is_physical_key_pressed(KEY_W))-int(Input.is_physical_key_pressed(KEY_S)),
		"roll":int(Input.is_physical_key_pressed(KEY_E))-int(Input.is_physical_key_pressed(KEY_Q)),
		"boost":Input.is_physical_key_pressed(KEY_SHIFT),"brake":Input.is_physical_key_pressed(KEY_X),
		"hold":Input.is_physical_key_pressed(KEY_C) or Input.is_mouse_button_pressed(MOUSE_BUTTON_MIDDLE),
		"align":Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT),"trigger":Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT),
		"shield":Input.is_physical_key_pressed(KEY_Z),"chase":rig.chase_requested,"chaseTactical":rig.chase_tactical,"opticalDirection":[sight.x,sight.y,sight.z]}


func _physics_process(delta: float) -> void:
	if not running:
		return
	elapsed = minf(.16,elapsed+delta)
	if tick_pending:
		return
	if bridge.send({"kind":"tick","dt":elapsed,"control":_control(),"mouse":[local_move.x,local_move.y],
			"look":look_toggle or Input.is_physical_key_pressed(KEY_ALT),"commands":commands,"shot":shot}):
		tick_pending = true
		elapsed = 0
		local_move = Vector2.ZERO
		commands.clear()
		shot = false


func _input(event: InputEvent) -> void:
	if is_instance_valid(deck) and deck.enabled and deck.powered and not standard_menu and not running and event is InputEventKey and not event.pressed:
		var released: int=event.physical_keycode if event.physical_keycode!=0 else event.keycode
		if released in [KEY_TAB,KEY_DOWN,KEY_UP,KEY_LEFT,KEY_RIGHT,KEY_SPACE,KEY_ENTER,KEY_KP_ENTER] and sortie_report.is_empty():
			deck.panel_view.push_input(event.duplicate(),true)
			get_viewport().set_input_as_handled()
			return
	if event is InputEventKey and event.pressed and not event.echo:
		var key: int = event.physical_keycode if event.physical_keycode != 0 else event.keycode
		if key==KEY_ESCAPE and cockpit_preview:
			_toggle_wall()
			get_viewport().set_input_as_handled()
			return
		if deck.powered and not standard_menu and not running:
			for choice in hangar_panel.find_children("*","OptionButton",true,false):
				if choice.get_popup().visible and key==KEY_ESCAPE:
					choice.get_popup().hide()
					get_viewport().set_input_as_handled()
					return
			if key in [KEY_TAB,KEY_DOWN,KEY_UP,KEY_LEFT,KEY_RIGHT,KEY_SPACE,KEY_ENTER,KEY_KP_ENTER] and sortie_report.is_empty():
				deck.panel_view.push_input(event.duplicate(),true)
				get_viewport().set_input_as_handled()
				return
		if deck.enabled and key in [KEY_ESCAPE,KEY_SPACE] and deck.skip():
			rig.first_draw.reveal(rig)
			get_viewport().set_input_as_handled()
			return
		if key==KEY_F10 and not running:
			_toggle_standard()
			get_viewport().set_input_as_handled()
			return
		if deck.enabled and not running and key==KEY_ESCAPE and (terminal_page!="home" or guide.visible):
			_terminal_back()
			get_viewport().set_input_as_handled()
			return
		match key:
			KEY_ENTER,KEY_KP_ENTER:
				if not history_open and not sortie_report.is_empty():
					_retry_sortie()
					get_viewport().set_input_as_handled()
			KEY_ESCAPE:
				if running:
					_pause()
				elif history_open:
					_toggle_history()
				elif guide.visible:
					guide.hide()
					_show_pages()
				elif started and sortie_report.is_empty():
					_start()
			KEY_P:
				if running:
					_pause()
				else:
					_start()
			KEY_H:
				_toggle_help()
			KEY_M:
				sound = not sound
			KEY_F11:
				var mode := DisplayServer.window_get_mode()
				DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if mode==DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
		if not running:
			return
		if key==combat_camera_key:
			rig.set_chase(not rig.chase_requested)
			get_viewport().set_input_as_handled()
			return
		match key:
			KEY_F8:
				if rig.chase_requested:set_chase_composition(not rig.chase_tactical)
			KEY_F: look_toggle = not look_toggle
			KEY_G: commands.append(["grip",null])
			KEY_J: commands.append(["remote",null])
			KEY_Y: commands.append(["measure",null])
			KEY_R: commands.append(["pin",null])
			KEY_T: commands.append(["target",null])
			KEY_L: commands.append(["lock"])
			KEY_F1: commands.append(["wing","follow"])
			KEY_F2: commands.append(["wing","search"])
			KEY_F3: commands.append(["wing","cover"])
			KEY_F4: commands.append(["withdraw"])
			KEY_V: diagnostic = not diagnostic
			KEY_B:
				rear = not rear
				diagnostic = true
			KEY_1,KEY_2,KEY_3: commands.append(["cabin",PRESETS[key-KEY_1]])
			KEY_4,KEY_5,KEY_6: commands.append(["slot",key-KEY_4])
	elif running and event is InputEventMouseMotion:
		local_move += event.screen_relative
	elif running and event is InputEventMouseButton and event.pressed:
		match event.button_index:
			MOUSE_BUTTON_LEFT: shot = true
			MOUSE_BUTTON_WHEEL_UP: commands.append(["cycle",-1])
			MOUSE_BUTTON_WHEEL_DOWN: commands.append(["cycle",1])


func _load_audio() -> void:
	var root := "res://generated/audio/"
	for file in DirAccess.get_files_at(root):
		if not file.ends_with(".ogg"):
			continue
		var path := root + file
		var stream: AudioStreamOggVorbis = load(path) if ResourceLoader.exists(path,"AudioStreamOggVorbis") else AudioStreamOggVorbis.load_from_file(path)
		if stream != null:
			clips[file.get_basename()] = stream
	for name in ["cabin","rocket","turbine"]:
		if not clips.has(name):
			continue
		var tone := AudioStreamPlayer.new()
		tone.bus=audio_mix.bus_for(name)
		tone.stream = clips[name].duplicate()
		tone.stream.loop = true
		tone.volume_db = -80
		add_child(tone)
		ambience[name] = tone


func _stop_audio() -> void:
	for source in spatial_sounds:source.stop()
	for child in get_children():
		if child is AudioStreamPlayer:
			child.stop()
			if not ambience.values().has(child):
				child.queue_free()


func _exit_tree() -> void:
	_stop_audio()


func _set_loop(name: String, gain: float) -> void:
	if ambience.has(name):
		ambience[name].volume_db = linear_to_db(maxf(.0001,gain)) if sound else -80


func _play_at(clip:String,where:Vector3) -> void:
	if not sound or not running or not clips.has(clip):return
	var voice:AudioStreamPlayer3D
	for candidate in spatial_sounds:
		if not candidate.playing:
			voice=candidate
			break
	if voice==null:
		if spatial_sounds.size()>=8:return
		voice=AudioStreamPlayer3D.new()
		voice.unit_size=14
		voice.max_distance=260
		add_child(voice)
		spatial_sounds.append(voice)
	voice.volume_db=-13 if rig.chase_active else -16
	voice.attenuation_filter_cutoff_hz=14000 if rig.chase_active else 5800
	voice.bus=audio_mix.bus_for(clip)
	voice.global_position=where
	voice.stream=clips[clip]
	voice.play()


func _play(name: String, on_deck:=false) -> void:
	if (not running and not on_deck) or not sound or not clips.has(name):
		return
	var voice := AudioStreamPlayer.new()
	voice.bus=audio_mix.bus_for(name)
	voice.stream = clips[name]
	voice.volume_db = -12
	add_child(voice)
	voice.finished.connect(voice.queue_free)
	voice.play()
