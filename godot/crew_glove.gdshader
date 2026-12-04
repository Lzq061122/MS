shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
varying vec3 hand_point;
varying vec3 textile;
void vertex(){ hand_point=VERTEX; textile=COLOR.rgb; }
void fragment(){
    // The tip and cuff carry matte rubber. The hand-back retains a bias-cut woven shell.
    vec2 yarn=vec2(hand_point.y*0.83+hand_point.z*0.56,hand_point.y*-0.56+hand_point.z*0.83)*1080.;
    vec2 keep=clamp(1.-fwidth(yarn)*1.35,vec2(0.),vec2(1.));
    float weave=dot(sin(yarn*6.283),keep)*.032;
    vec3 cloth=vec3(.39,.455,.46)*(1.+weave);
    vec3 rubber=vec3(.15,.17,.165);
    vec3 skin=mix(cloth,rubber,textile.x*.82);
    skin=mix(skin,vec3(.185,.207,.188),textile.y*.84);
    skin=mix(skin,vec3(.72,.72,.585),textile.z*.92);
    ALBEDO=OUTPUT_IS_SRGB?skin:pow(skin,vec3(2.2));
    METALLIC=.0;
    ROUGHNESS=mix(.91,.72,textile.x);
}
