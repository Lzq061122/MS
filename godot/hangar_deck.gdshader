shader_type spatial;
render_mode cull_back;
uniform bool lift_surface=false;
varying vec3 metre;
varying vec3 local_metre;
void vertex(){
	metre=(MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
	local_metre=VERTEX;
}
void fragment(){
	vec2 p=lift_surface?local_metre.xz:metre.xz;
	vec2 span=lift_surface?vec2(1.32,2.32):vec2(2.8,4.0);
	vec2 uv=p/span;
	vec2 cell=fract(uv);
	vec2 edge=min(cell,1.0-cell)*span;
	float clearance=min(edge.x,edge.y);
	float filter_width=max(.011,fwidth(clearance));
	float joint=smoothstep(.005,.020+filter_width,clearance);
	float stud=1.0-smoothstep(.017,.026+filter_width,length(edge-vec2(.10,.16)));
	float tone=.95+.05*cos(dot(floor(uv),vec2(1.75,.81)));
	vec3 paint=(lift_surface?vec3(.25,.305,.34):vec3(.225,.266,.284))*tone;
	vec3 color=mix(vec3(.059,.073,.081),paint,joint)+stud*vec3(.075);
	float rough=.65-.18*stud;
	if(lift_surface){
		float ray=length(p);
		float track=1.0-smoothstep(.029,.046+filter_width,abs(ray-5.98));
		color=mix(color,vec3(.14,.17,.18),track*.70);
		float coupling=1.0-smoothstep(.15,.22+filter_width,length(vec2(abs(p.x)-4.9,abs(p.y)-2.07)));
		color=mix(color,vec3(.095,.11,.115),coupling);
	}else{
		float approach=step(1.4,p.x)*step(p.x,11.1)*step(abs(p.y-8.1),.17);
		float diagonal=smoothstep(.40,.47,fract((p.x+.76*p.y)*1.8));
		color=mix(color,vec3(.46,.35,.15),approach*diagonal*.88);
		float contact=smoothstep(6.7,9.0,distance(p,vec2(6.6,-2.6)));
		color*=mix(.68,1.,contact);
	}
	ALBEDO=OUTPUT_IS_SRGB?color:mix(color/12.92,pow((color+.055)/1.055,vec3(2.4)),step(vec3(.04045),color));
	METALLIC=.36+.14*stud;
	ROUGHNESS=rough;
}
