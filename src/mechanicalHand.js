import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GULL_SCALE} from './gullFrame.js';
import { GRIP_REACH, GRIP_INBOARD, SUPPORT_OFFSET } from './ambac.js';

// Metres. The datum is the wrist bearing. Both hands wrap a vertical grip
// in front of that bearing, leaving the forearm completely behind the grip.
export const GRIP_WIDTH = 0.226;
export const GRIP_DEPTH = 0.21;
const box = new THREE.BoxGeometry(1, 1, 1);
const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.115);
const pin = new THREE.CylinderGeometry(1, 1, 1, 12);
const plates = (parent, name, x, y, z, w, h, d, mat, geometry = rounded) => {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
};
// The stock and hangers connect above the sweep of the articulated thumbs.
// A lateral strut across the grip at palm height would cut through both hands.
export function mountHandles(carrier, mat) {
  const device=new THREE.Group();
  device.name='Grip bridge'; device.scale.setScalar(GULL_SCALE); carrier.add(device);
  const offset=SUPPORT_OFFSET.clone().divideScalar(GULL_SCALE);
  const reach=GRIP_REACH/GULL_SCALE, inboard=GRIP_INBOARD/GULL_SCALE;
  const bevel = 0.041,
    hw = GRIP_WIDTH / 2,
    hd = GRIP_DEPTH / 2;
  const section = [
    [-hw + bevel, -hd],
    [hw - bevel, -hd],
    [hw, -hd + bevel],
    [hw, hd - bevel],
    [hw - bevel, hd],
    [-hw + bevel, hd],
    [-hw, hd - bevel],
    [-hw, -hd + bevel],
  ];
  const shape = new THREE.Shape(section.map(([x, z]) => new THREE.Vector2(x, -z)));
  const sleeve = new THREE.ExtrudeGeometry(shape, { depth: 0.92, bevelEnabled: false });
  sleeve.rotateX(-Math.PI / 2);
  sleeve.translate(0, -0.46, 0);
  const gripPaint=mat.rubber.clone();
  gripPaint.name='gull-weapon-rubber';
  const uv=sleeve.attributes.uv, xyz=sleeve.attributes.position;
  for(let i=0;i<uv.count;i++){
    const u=Math.atan2(xyz.getX(i),xyz.getZ(i))/(2*Math.PI)+.5;
    uv.setXY(i,(1.045+.91*u)/4,(.045+.91*(xyz.getY(i)/.92+.5))/2);
  }
  for (const [side, x, y, z] of [
    ['right', -inboard, 0, 0.96 - reach],
    ['left', offset.x+inboard, offset.y, 0.96 + offset.z - reach],
  ]) {
    const grip = new THREE.Mesh(sleeve, gripPaint);
    grip.name = side === 'right' ? 'primaryHandle' : 'supportHandle';
    grip.position.set(x, y, z);
    device.add(grip);
    for (const [level, finish] of [
      [-0.493, mat.mid],
      [0.49, mat.accent],
    ]) {
      plates(
        device,
        side + ' grip ferrule ' + level,
        x,
        y + level,
        z,
        GRIP_WIDTH + 0.022,
        0.043,
        GRIP_DEPTH + 0.018,
        finish,
      );
    }
    plates(
      device,
      side + ' grip attachment',
      x,
      (y + 0.49 + 0.704) / 2,
      z,
      0.186,
      0.704 - (y + 0.49),
      0.18,
      mat.mid,
    );
  }
  const span = -offset.x-2*inboard;
  for (const z of [0.50, 0.633])
    plates(
      device,
      'Split carry bridge',
      offset.x / 2,
      0.71,
      z,
      span + 0.208,
      0.123,
      0.061,
      mat.mid,
    );
  for (const x of [offset.x+inboard, -.96, -.53,-inboard])
    plates(device, 'Carry bridge web', x, 0.711, 0.566, 0.112, 0.11, 0.184, mat.dark);
  plates(device, 'Service face', -0.75, 0.777, 0.566, 0.63, 0.036, 0.157, mat.armor);
  for (const x of [offset.x+inboard, -inboard]) {
    plates(device, 'Saddle cap', x, 0.738, 0.566, 0.237, 0.109, 0.213, mat.armor);
    plates(device, 'Saddle keeper', x, 0.798, 0.566, 0.055, 0.015, 0.055, mat.titanium, pin);
  }
  const spine = plates(device, 'Carrier neck', -.12, 0.62, 0.21, 0.19, 0.14, 0.78, mat.mid);
  spine.rotation.x = -0.6;
}
