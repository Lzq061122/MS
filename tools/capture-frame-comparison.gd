extends SceneTree

# Render the runtime GLBs in a fixed inspection cell with the same camera and lights across builds.
var room := Node3D.new()
var models := Node3D.new()
var cam := Camera3D.new()
var dest := OS.get_environment("REGZ_FRAMES")
var prefix := OS.get_environment("REGZ_VARIANT")
var library := {}


func _initialize():
	call_deferred("run")

func light_at(position: Vector3, color: Color, power: float, shadow: bool):
	var sun := DirectionalLight3D.new()
	room.add_child(sun)
	sun.position=position
	sun.look_at(Vector3.ZERO)
	sun.light_color=color
	sun.light_energy=power
	sun.shadow_enabled=shadow

func add_model(asset: String, x: float, y: float):
	if not library.has(asset):
		library[asset]=load("res://generated/"+asset+".glb")
	var n: Node3D=library[asset].instantiate()
	models.add_child(n)
	n.position=Vector3(x,y,0)
	return n

func clear_models():
	for n in models.get_children():
		models.remove_child(n); n.free()

func sight(center:Vector3,angle:float,distance:float):
	cam.global_position=center+Vector3(sin(angle)*distance,.16*distance,-cos(angle)*distance)
	cam.look_at(center)

func frame(title:String):
	for i in 3: await RenderingServer.frame_post_draw
	var error=root.get_texture().get_image().save_png(dest.path_join(prefix+"-"+title+".png"))
	if error!=OK: push_error("Frame save failed "+str(error))

# Two direction studies using the exported models in one measured inspection bay.
func style_sample(survey: bool):
	clear_models()
	var assets = [["hull-close",-8.0,16.2],["enemy-ms",8.0,8.88]]
	var swatches := [Color("#667981"),Color("#353f48"),Color("#d4a34e")]
	if survey:
		swatches = [Color("#cbd8ce"),Color("#455e62"),Color("#c3663e")]
	for spec in assets:
		var actor:Node3D=add_model(spec[0],spec[1],spec[2])
		for child in actor.find_children("*","MeshInstance3D",true,false):
			if not child.mesh: continue
			for i in child.mesh.get_surface_count():
				var orig=child.get_active_material(i)
				if not orig is StandardMaterial3D: continue
				var title:String=orig.resource_name.to_lower()
				var idx:int=0 if ("slate" in title or "armor" in title or "forge-atlas-0" in title or "ceramic" in title) else (2 if ("yellow" in title or "ochre" in title) else -1)
				if idx<0: continue
				var finish:StandardMaterial3D=orig.duplicate()
				finish.albedo_color=swatches[idx]
				child.set_surface_override_material(i,finish)
	var caption=Label.new()
	caption.text="FIELD SERVICE   /   HULL + INTERCEPTOR" if not survey else "Orbital Survey   ·   Hull + interceptor"
	caption.position=Vector2(55,48);caption.add_theme_font_size_override("font_size",28)
	var font=SystemFont.new();font.font_names=PackedStringArray(["Consolas" if not survey else "Segoe UI"]);font.font_weight=700 if not survey else 500
	caption.add_theme_font_override("font",font);caption.modulate=swatches[2];root.add_child(caption)
	var key=Label.new();key.text="01   |   05 m" if not survey else "Scale     5 metres"
	key.position=Vector2(55,810);key.add_theme_font_override("font",font);key.add_theme_font_size_override("font_size",21);root.add_child(key)
	var rail=MeshInstance3D.new();rail.mesh=BoxMesh.new();rail.mesh.size=Vector3(5,.10,.16);rail.position=Vector3(0,.14,-4);models.add_child(rail)
	var finish=StandardMaterial3D.new();finish.albedo_color=swatches[2];rail.material_override=finish
	sight(Vector3(0,9.0,0),-.2,42)
	await frame("style-survey" if survey else "style-service")
	root.remove_child(caption);caption.free();root.remove_child(key);key.free()

func run():
	root.unfocusable=true
	root.size=Vector2i(1440,900)
	root.add_child(room)
	room.add_child(models);room.add_child(cam);cam.current=true
	var env=Environment.new();env.background_mode=Environment.BG_COLOR;env.background_color=Color("#242f38")
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR;env.ambient_light_color=Color("#c5d7e3");env.ambient_light_energy=.61
	var world=WorldEnvironment.new();world.environment=env;room.add_child(world)
	light_at(Vector3(-15,22,-13),Color("#fff2d8"),1.2,true)
	light_at(Vector3(12,10,9),Color("#afe2f8"),.85,false)
	var pad=MeshInstance3D.new();var plane=PlaneMesh.new();plane.size=Vector2(300,300);pad.mesh=plane
	var mat=StandardMaterial3D.new();mat.albedo_color=Color("#28313b");mat.roughness=.80;pad.material_override=mat;room.add_child(pad)
	cam.fov=41
	for asset in ["enemy-ms","wing-skate","hull-close","enemy-ma"]:
		clear_models()
		var base={"enemy-ms":8.88,"hull-close":16.2,"wing-skate":5.1,"enemy-ma":2.8}[asset]
		add_model(asset,0,base)
		var center=Vector3(0,7.0,0) if asset!="hull-close" else Vector3(0,11.8,0)
		if asset=="enemy-ma":center.y=3.6
		for pair in [["close",25.],["approach",52.],["distant",120.]]:
			sight(center,-.58,30.0 if asset=="hull-close" and pair[0]=="close" else pair[1])
			await frame(asset+"-"+pair[0])
	clear_models()
	add_model("escort-transport",-34,3.2);add_model("wing-skate",-16,5.1);add_model("hull-close",-1,16.2)
	add_model("enemy-ms",13,8.88);add_model("enemy-ma",35,2.8)
	cam.projection=Camera3D.PROJECTION_ORTHOGONAL;cam.size=65
	sight(Vector3(1,7,0),-.13,91)
	await frame("fleet")
	cam.projection=Camera3D.PROJECTION_PERSPECTIVE
	if prefix=="develop":
		await style_sample(false)
		await style_sample(true)
	clear_models();add_model("enemy-ms",0,8.88)
	var temp=OS.get_environment("REGZ_ORBIT")
	if not temp.is_empty():
		for i in 72:
			sight(Vector3(0,7,0),-.9+float(i)/71.*1.8,25.)
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png(temp.path_join(prefix+"-%03d.png"%i))
	print("FRAME COMPARISON ",prefix," complete")
	quit()
