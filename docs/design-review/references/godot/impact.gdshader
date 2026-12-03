shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never;

uniform float age : hint_range(0.0, 1.0);

void vertex() {
	// Face the observing camera, including the three independent cockpit monitors.
	MODELVIEW_MATRIX = mat4(vec4(1.,0.,0.,0.),vec4(0.,1.,0.,0.),vec4(0.,0.,1.,0.),MODELVIEW_MATRIX[3]);
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float radius = length(p);
	float core = exp(-radius * (16.0 + 25.0 * age));
	float angle = atan(p.y, p.x + .00001);
	float rays = pow(max(0.0, cos(angle * 7.0 + 1.4 * sin(angle * 3.0))), 12.0);
	float streak = rays * (1.0 - smoothstep(.05, .45 + .5 * age, radius));
	float fade = 1.0 - age;
	ALBEDO = mix(vec3(1.0,.35,.09),vec3(1.0,.95,.72),core);
	ALPHA = clamp(core * 2.6 + streak * .84, 0.0, 1.0) * fade;
}
