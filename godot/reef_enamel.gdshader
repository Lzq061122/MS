shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

float panel_grid(vec2 pos,vec2 pitch){
    vec2 s=pos/pitch;
    vec2 dist=(0.5-abs(fract(s)-0.5))*pitch;
    vec2 aa=max(fwidth(pos)*0.75,vec2(0.014));
    vec2 line=1.0-smoothstep(vec2(0.010),vec2(0.019)+aa,dist);
    return max(line.x,line.y)*(1.0-smoothstep(.09,.6,max(aa.x,aa.y)));
}

void fragment(){
    vec2 uv=UV;
    float seam=panel_grid(uv,vec2(3.5,1.75));
    vec2 cell=floor(uv/vec2(3.5,1.75));
    float coat=fract(sin(dot(cell,vec2(12.62,46.37)))*3461.92);
    vec3 color=COLOR.rgb;
    float grey=dot(color,vec3(.28,.58,.14));
    float warm=smoothstep(.02,.24,color.r-color.b);
    vec3 enamel=mix(vec3(.18,.245,.28)*(.24+2.7*grey),color*.84,warm);
    ALBEDO=enamel*(.96+coat*.06)*(1.0-.23*seam);
    METALLIC=mix(.26,.53,seam);ROUGHNESS=.60+coat*.10-.16*seam;
}