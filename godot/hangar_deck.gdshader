shader_type spatial;
render_mode cull_back;

// Each plate is 2.4 x 3.2 metres. Recessed seams, tread interruptions and edge bolts
// share that grid so that the service deck reads as manufactured hardware.
varying vec3 metre;
void vertex() {
	metre=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
}
void fragment(){
	vec2 uv=metre.xz/vec2(2.4,3.2);
	vec2 cell=fract(uv);
	vec2 edge=min(cell,1.0-cell)*vec2(2.4,3.2);
	float line=min(edge.x,edge.y);
	float seam=smoothstep(.009,.031,line);
	vec2 bolt=edge-vec2(.100,.12);
	float stud=1.0-smoothstep(.010,.021,length(bolt));
	float flank=step(.13,line)*step(abs(metre.x-12.25),.44);
	float tread=flank*(1.0-smoothstep(.09,.14,abs(fract((metre.z+metre.x*.62)*4.0)-.5)));
	float shade=.96+.04*sin(floor(uv.x)*1.3+floor(uv.y)*.75);
	vec3 field=vec3(.19,.245,.26)*shade;
	ALBEDO=mix(vec3(.05,.066,.073),field,seam)+stud*vec3(.09)+tread*vec3(.018,.020,.018);
	METALLIC=.38+stud*.18;
	ROUGHNESS=.70-.21*stud+.12*tread;
}