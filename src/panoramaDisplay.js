import * as THREE from 'three';
import { EXTERIOR_LAYER } from './range.js';

// UVs follow the spherical display tiles, so their seams stay in the cabin
// when the pilot turns their head. The exterior has its own eye-level view.
export function makePanoramaWall() {
  const geometry = new THREE.SphereGeometry(1.88, 84, 42);
  const material = new THREE.MeshStandardMaterial({color: 0x293346, roughness: .71, metalness: .19,
    side: THREE.BackSide});
  const wall = new THREE.Mesh(geometry, material);
  wall.name = 'panoramicDisplayWall';
  return wall;
}

export function createPanoramaDisplay(renderer, scene, body, eye) {
  let target, wall, active = false, powered = true;
  const size = new THREE.Vector2();
  const poweredUniform = { value: 1 };
  function connect() {
    wall = body.getObjectByName('panoramicDisplayWall');
    target = new THREE.WebGLRenderTarget(1, 1, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
    wall.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {feed: {value:target.texture}, resolution: {value:size}, powered: poweredUniform},
      vertexShader: `varying vec2 surface;
        void main(){ surface = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D feed; uniform vec2 resolution; uniform float powered;
        varying vec2 surface;
        void main(){
          vec2 tile = vec2(surface.x*12.+.5, surface.y*6.+.5);
          vec2 d = abs(fract(tile+.5)-.5);
          vec2 aa = max(fwidth(tile),vec2(.0001));
          vec2 cut = smoothstep(vec2(.001), vec2(.001)+aa, d);
          float joint = 1. - min(cut.x,cut.y);
          vec3 film = texture2D(feed, gl_FragCoord.xy/resolution).rgb;
          float rim = .4 + .6*sin(surface.y*3.14159);
          float variation = fract(sin(dot(floor(tile),vec2(12.98,78.23)))*992.3);
          vec3 inactive = vec3(.017,.022,.033)*(rim + .12*variation)*(1.0-joint*.82);
          gl_FragColor=vec4(mix(inactive, film*(1.0-joint*.16),powered),1.);
          vec3 lowLight = gl_FragColor.rgb;
          #include <tonemapping_fragment>
          gl_FragColor.rgb = mix(lowLight, gl_FragColor.rgb, smoothstep(.045,.60,max(max(lowLight.r,lowLight.g),lowLight.b)));
          #include <colorspace_fragment>
        }`,
    });
  }
  return {
    setPreset(id) {
      active = id === 'panorama';
      if (active && !wall) connect();
      if (active) eye.layers.disable(EXTERIOR_LAYER);
    },
    setPowered(value) {
      powered = value;
      poweredUniform.value = Number(value);
    },
    update() {
      if (!active || !powered) return false;
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x,size.y);
      const previous = renderer.getRenderTarget(), mask = eye.layers.mask;
      try {
        eye.layers.set(EXTERIOR_LAYER);
        renderer.setRenderTarget(target);
        renderer.render(scene, eye);
      } finally {
        eye.layers.mask = mask;
        renderer.setRenderTarget(previous);
      }
      return true;
    },
  };
}
