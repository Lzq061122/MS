import * as THREE from 'three';
import { EXTERIOR_LAYER } from './range.js';
import { RETRO_VIEWPORTS } from './retroCabin.js';

export function createOpticalGlass(spec) {
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h),
    new THREE.MeshBasicMaterial({ color: 0x101920 }));
  glass.name = 'opticalGlass-' + spec.id;
  glass.position.set(spec.x, spec.y, spec.z);
  glass.rotation.y = spec.yaw;
  return glass;
}

// Project the angular sector actually subtended by the mounted screen.
// Looking sideways moves the eye across the monitor, never the exterior camera.
export function makeOpticalCamera(spec) {
  const near = 0.12, far = 5500;
  const camera = new THREE.PerspectiveCamera(60, 1, near, far);
  camera.rotation.y = spec.yaw;
  camera.layers.set(EXTERIOR_LAYER);
  const center = new THREE.Vector3(spec.x, spec.y, spec.z)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), -spec.yaw);
  const scale = near / -center.z;
  camera.projectionMatrix.makePerspective((center.x - spec.w / 2) * scale,
    (center.x + spec.w / 2) * scale, (center.y + spec.h / 2) * scale,
    (center.y - spec.h / 2) * scale, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return camera;
}

export function createOpticalMonitors(renderer, scene, body, eye) {
  const channels = [];
  const viewProjection = new THREE.Matrix4(), visibleScreens = new THREE.Frustum();
  let active = false, sideTime = 0;
  function connect(spec) {
    const front = spec.id === 'front';
    const target = new THREE.WebGLRenderTarget(front ? 1152 : 384, front ? 584 : 464, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    const glass = body.getObjectByName('opticalGlass-' + spec.id);
    glass.material.color.set(0xffffff);
    glass.material.map = target.texture;
    glass.material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>
         vec2 edge = abs(vMapUv * 2.0 - 1.0);
         float shade = 1.0 - 0.085 * pow(max(edge.x, edge.y), 4.0);
         diffuseColor.rgb = diffuseColor.rgb * vec3(0.95, 1.0, 0.98) * shade + vec3(.0014,.0022,.0026);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
        `vec3 lowLight = gl_FragColor.rgb;
         #include <tonemapping_fragment>
         gl_FragColor.rgb = mix(lowLight, gl_FragColor.rgb, smoothstep(.035,.58,max(max(lowLight.r,lowLight.g),lowLight.b)));`);
    };
    glass.material.needsUpdate = true;
    const camera = makeOpticalCamera(spec);
    body.add(camera);
    channels.push({id: spec.id, target, camera, glass, visible: false, frames: 0});
  }
  return {
    setPreset(id) {
      active = id === 'analog';
      if (active && !channels.length) RETRO_VIEWPORTS.forEach(connect);
      if (active) eye.layers.disable(EXTERIOR_LAYER);
      else eye.layers.enable(EXTERIOR_LAYER);
      sideTime = 1;
    },
    update(dt) {
      if (!active) return false;
      sideTime += dt;
      const refreshSides = sideTime >= 1 / 24;
      eye.updateWorldMatrix(true, false);
      visibleScreens.setFromProjectionMatrix(viewProjection.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
      const previous = renderer.getRenderTarget();
      const autoUpdate = scene.matrixWorldAutoUpdate;
      let rendered = false;
      try {
        for (const channel of channels) {
          channel.glass.updateWorldMatrix(true, false);
          const inView = visibleScreens.intersectsObject(channel.glass);
          const wasVisible = channel.visible;
          channel.visible = inView;
          if (!inView || (channel.id !== 'front' && wasVisible && !refreshSides)) continue;
          if (rendered) scene.matrixWorldAutoUpdate = false;
          renderer.setRenderTarget(channel.target);
          renderer.render(scene, channel.camera);
          rendered = true;
          channel.frames++;
        }
      } finally {
        scene.matrixWorldAutoUpdate = autoUpdate;
        renderer.setRenderTarget(previous);
      }
      if (refreshSides) sideTime = 0;
      return rendered && autoUpdate;
    },
    snapshot() {
      return {active, frames: Object.fromEntries(channels.map(c => [c.id, c.frames]))};
    },
  };
}
