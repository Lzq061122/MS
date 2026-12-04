shader_type spatial;
render_mode cull_disabled;
varying vec3 local_point;
void vertex(){ local_point=VERTEX; }
void fragment(){
	vec2 uv=vec2(atan(local_point.z,local_point.x)*0.05,local_point.y*0.32)*640.0;
	vec2 attenuation=clamp(1.0-fwidth(uv),vec2(0.0),vec2(1.0));
	float rib=sin(uv.x*6.283)*attenuation.x+sin(uv.y*6.283)*attenuation.y;
	vec3 cloth=mix(vec3(0.043,0.058,0.065),vec3(0.076,0.095,0.102),0.5+rib*.17);
	ALBEDO=OUTPUT_IS_SRGB?cloth:mix(cloth/12.92,pow((cloth+.055)/1.055,vec3(2.4)),step(vec3(.04045),cloth));
	ROUGHNESS=.87;
}