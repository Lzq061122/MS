extends Node

signal received(packet: Dictionary)
signal failed(message: String)

var server := TCPServer.new()
var peer: StreamPeerTCP
var token := ""
var process_id := -1
var incoming := PackedByteArray()
var connected_flight := false
var elapsed := 0.0
var stopped := false


func _ready() -> void:
	if server.listen(0, "127.0.0.1") != OK:
		_fail("无法打开本机飞控连接")
		return
	token = Crypto.new().generate_random_bytes(16).hex_encode()
	var node_path := OS.get_environment("GULL_NODE")
	if node_path.is_empty():
		node_path = "node"
	var worker := ProjectSettings.globalize_path("res://../tools/godot-flight.mjs").simplify_path()
	process_id = OS.create_process(node_path, [worker, str(server.get_local_port()), token])
	if process_id <= 0:
		_fail("无法启动 Node.js 飞控进程。可用 GULL_NODE 指定 node.exe。")


func _process(delta: float) -> void:
	if stopped:
		return
	elapsed += delta
	if peer == null and server.is_connection_available():
		peer = server.take_connection()
		peer.set_no_delay(true)
	if peer == null:
		if elapsed > 5.0:
			_fail("飞控启动超时。请确认项目根目录已安装 npm 依赖。")
		return
	peer.poll()
	var count := peer.get_available_bytes()
	if count > 0:
		var chunk: Array = peer.get_data(count)
		if chunk[0] == OK:
			incoming.append_array(chunk[1])
		var end := incoming.find(10)
		while end >= 0:
			var value = JSON.parse_string(incoming.slice(0, end).get_string_from_utf8())
			incoming = incoming.slice(end + 1)
			if value is Dictionary:
				if not connected_flight:
					if value.get("kind") != "ready" or value.get("token") != token:
						peer.disconnect_from_host()
						peer = null
						incoming.clear()
						return
					connected_flight = true
					server.stop()
				received.emit(value)
			end = incoming.find(10)
	if peer.get_status() == StreamPeerTCP.STATUS_ERROR or peer.get_status() == StreamPeerTCP.STATUS_NONE:
		_fail("本机飞控连接已断开")


func send(packet: Dictionary) -> bool:
	if not connected_flight or stopped:
		return false
	return peer.put_data((JSON.stringify(packet) + "\n").to_utf8_buffer()) == OK


func _fail(message: String) -> void:
	stopped = true
	failed.emit(message)


func _exit_tree() -> void:
	if peer != null:
		peer.disconnect_from_host()
	server.stop()
	if process_id > 0 and OS.is_process_running(process_id):
		OS.kill(process_id)
