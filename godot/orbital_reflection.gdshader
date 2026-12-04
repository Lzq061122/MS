shader_type sky;

// Low-frequency light for rough and polished panels. The starfield itself is
// separate scene geometry so the camera and the instruments share one exterior.
void sky(){
    vec3 dir=normalize(EYEDIR);
    vec3 sun=normalize(vec3(-.64,.63,-.44));
    float disc=max(dot(dir,sun),0.0);
    float reflected=clamp(dot(dir,normalize(vec3(.67,-.68,.30))),0.0,1.0);
    float bounced=pow(reflected,2.8);
    COLOR=vec3(.022,.033,.049)+vec3(.095,.155,.19)*bounced
        +vec3(.93,.84,.66)*pow(disc,19.0)+vec3(.86,.79,.64)*pow(disc,100.0);
}