import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RETRO_VIEWPORTS } from '../src/retroCabin.js';
import { makeOpticalCamera } from '../src/opticalMonitors.js';

test('rays through the corners of each mounted monitor land on the matching exterior image corners after a turn', () => {
  const torso = new THREE.Group();
  torso.position.set(12, -4, -38);
  torso.rotation.set(.34, -.55, .72);
  const up = new THREE.Vector3(0,1,0);
  for (const spec of RETRO_VIEWPORTS) {
    const camera = makeOpticalCamera(spec);
    torso.add(camera);
    camera.updateWorldMatrix(true,false);
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const ray = new THREE.Vector3(x*spec.w/2,y*spec.h/2,0).applyAxisAngle(up,spec.yaw)
        .add(new THREE.Vector3(spec.x,spec.y,spec.z)).multiplyScalar(68);
      const hit = torso.localToWorld(ray).project(camera);
      assert.ok(Math.abs(hit.x-x)<1e-9 && Math.abs(hit.y-y)<1e-9, spec.id);
    }
  }
});
