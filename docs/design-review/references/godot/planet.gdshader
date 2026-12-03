shader_type spatial;
render_mode unshaded;

varying vec3 surface;

void vertex() { surface = NORMAL; }

void fragment() {
	vec3 p = normalize(surface);
	vec3 axis = normalize(vec3(0.28,0.96,0.0));
	float longitude = atan(p.x,p.z);
	float latitude = asin(clamp(dot(p,axis),-1.0,1.0));
	float belt = latitude + 0.034*sin(10.0*longitude+6.0*latitude) + 0.023*sin(23.0*longitude-7.0*latitude);
	float layer = 0.5+0.5*sin(18.0*belt+1.4*sin(3.6*belt+longitude));
	vec3 clouds = mix(vec3(0.090,0.175,0.229),vec3(0.30,0.39,0.41),layer);
	clouds += vec3(0.057,0.051,0.039)*(0.5+0.5*sin(46.0*belt));
	float day = smoothstep(-0.23,0.88,dot(p,normalize(vec3(-0.86,0.4,0.22))));
	float rim = pow(1.0-max(0.0,dot(normalize(NORMAL),VIEW)),3.1);
	ALBEDO = clouds * (0.018+0.94*day) + vec3(0.14,0.28,0.41)*rim*(0.14+0.63*day);
}
