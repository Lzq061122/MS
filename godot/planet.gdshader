shader_type spatial;
render_mode unshaded;
varying vec3 surface;

void vertex(){surface=NORMAL;}

float hash31(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),
                   mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),
                   mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
void fragment(){
    vec3 p=normalize(surface);
    float latitude=dot(p,normalize(vec3(.28,.96,.08)));
    float eddies=noise3(p*7.0)*.52+noise3(p*19.0)*.31+noise3(p*43.0)*.17;
    float flow=latitude+.058*(eddies-.5)+.011*sin(7.0*p.z+9.0*p.x);
    float banks=.5+.5*sin(38.0*flow+1.65*sin(12.3*flow));
    float wisps=.5+.5*sin(113.0*flow+5.1*eddies);
    vec3 clouds=mix(vec3(.10,.17,.22),vec3(.29,.39,.41),smoothstep(.11,.94,banks));
    clouds+=vec3(.091,.083,.061)*smoothstep(.49,.94,wisps)*(.28+.72*banks);
    float day=smoothstep(-.22,.83,dot(p,normalize(vec3(-.86,.40,.22))));
    float rim=pow(1.0-max(0.0,dot(normalize(NORMAL),VIEW)),3.6);
    ALBEDO=clouds*(.026+.92*day)+vec3(.15,.29,.40)*rim*(.13+.65*day);
}
