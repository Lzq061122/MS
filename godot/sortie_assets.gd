extends RefCounted

# A selection names only the models it will use. Disk reads overlap worker configuration.
var requests:Dictionary={}
var staged:Dictionary={}
var timings:Array=[]

func request(ids:Array,loaded:Dictionary)->void:
	# The dummy renderer cannot initialize threaded mesh RIDs.
	if DisplayServer.get_name()=="headless":return
	for id in ids:
		if loaded.has(id) or requests.has(id):continue
		var path:String="res://generated/"+id+".glb"
		if not ResourceLoader.exists(path,"PackedScene"):continue
		var imported:=path+".import"
		if FileAccess.file_exists(imported) and FileAccess.get_file_as_string(imported).contains("valid=false"):continue
		if ResourceLoader.load_threaded_request(path,"PackedScene")==OK:requests[id]=path

func collect(id:String,loaded:Dictionary)->bool:
	if not requests.has(id):return true
	var path:String=requests[id]
	var status:=ResourceLoader.load_threaded_get_status(path)
	if status==ResourceLoader.THREAD_LOAD_IN_PROGRESS:return false
	if status==ResourceLoader.THREAD_LOAD_LOADED:
		var scene:=ResourceLoader.load_threaded_get(path) as PackedScene
		if scene:loaded[id]=scene
	requests.erase(id)
	return true

func keep(ids:Array)->void:
	for id in staged.keys():
		if id not in ids:
			staged[id].free()
			staged.erase(id)
