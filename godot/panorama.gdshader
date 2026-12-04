shader_type spatial;
render_mode unshaded, cull_front, fog_disabled;

uniform bool display_on = true;
uniform bool show_seams = true;
uniform sampler2D feed : source_color, filter_linear, repeat_disable;

void fragment() {
	vec2 tile = UV * vec2(12.0, 6.0);
	vec2 seam = abs(fract(tile + 0.5) - 0.5);
	float joint = 1.0 - min(smoothstep(0.001, 0.007, seam.x), smoothstep(0.001, 0.007, seam.y));
	vec3 picture = texture(feed, SCREEN_UV).rgb;
	ALBEDO = display_on ? picture * (1.0 - (show_seams ? 0.17 * joint : 0.0)) :
		mix(vec3(0.023,0.031,0.049),vec3(0.012,0.017,0.027),joint);
}
