shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform vec4 coating: source_color;
uniform float metallic_base=.36;
uniform float rough_base=.54;
uniform bool plate=false;
uniform bool brushed=false;
varying vec3 point;
varying vec3 face_normal;
void vertex(){point=VERTEX;face_normal=NORMAL;}
void fragment(){
    vec3 n=abs(normalize(face_normal));
    vec2 m=n.z>max(n.x,n.y)?point.xy:(n.y>n.x?point.xz:point.zy);
    vec2 spacing=vec2(2.4,1.2);
    vec2 cell=fract(m/spacing+.5);
    vec2 dist=(.5-abs(cell-.5))*spacing;
    vec2 aa=max(fwidth(m)*.85,vec2(.003));
    vec2 recess=1.-smoothstep(vec2(.004),vec2(.016)+aa,dist);
    float mask=1.-smoothstep(.025,.16,max(aa.x,aa.y));
    float joint=plate?max(recess.x,recess.y)*mask:0.;
    vec2 screw_pos=abs((cell-.5)*spacing)-(.5*spacing-vec2(.067));
    float hole=(1.-smoothstep(.011,.020+max(aa.x,aa.y),length(screw_pos)))*mask*float(plate);
    float stroke=sin(m.y*172.)*(1.-smoothstep(.003,.02,aa.y))*.08;
    ALBEDO=coating.rgb*COLOR.rgb*(1.-.32*joint-.46*hole);
    ROUGHNESS=clamp(rough_base+(brushed?stroke:0.)-.11*joint+.08*hole,.18,.95);
    METALLIC=metallic_base+.10*joint;
    NORMAL=normalize(NORMAL+TANGENT*(hole*.04)+BINORMAL*((recess.y-recess.x)*mask*.055*float(plate)));
}
