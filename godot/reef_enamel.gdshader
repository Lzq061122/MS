shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
void fragment(){
    // UV is authored in metres on the existing transfer-yard service cladding.
    vec2 pitch=vec2(3.5,1.75),cell=fract(UV/pitch),aa=max(fwidth(UV)*.8,vec2(.008));
    vec2 to_joint=(.5-abs(cell-.5))*pitch;
    vec2 valley=1.-smoothstep(vec2(.010),aa+vec2(.026),to_joint);
    float fade=1.-smoothstep(.035,.36,max(aa.x,aa.y));
    float seam=max(valley.x,valley.y)*fade;
    vec2 latch=abs((cell-.5)*pitch)-pitch*.5+vec2(.20,.16);
    float bolt=(1.-smoothstep(.030,.050+max(aa.x,aa.y),length(latch)))*fade;
    vec2 index=floor(UV/pitch);
    float variation=fract(sin(dot(index,vec2(12.62,46.37)))*3461.92);
    vec3 color=COLOR.rgb;
    float grey=dot(color,vec3(.28,.58,.14));
    float warm=smoothstep(.02,.24,color.r-color.b);
    vec3 enamel=mix(vec3(.18,.245,.28)*(.24+2.7*grey),color*.84,warm);
    vec3 paint=enamel*(.96+variation*.065)*(1.-.32*seam-.38*bolt);
    ALBEDO=OUTPUT_IS_SRGB?paint:mix(paint/12.92,pow((paint+.055)/1.055,vec3(2.4)),step(vec3(.04045),paint));
    METALLIC=mix(.23,.61,max(bolt,seam));
    ROUGHNESS=.61+variation*.09-.17*seam-.23*bolt;
    NORMAL=normalize(NORMAL+TANGENT*((valley.x-valley.y)*fade*.12));
}
