import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, Matrix4, Scene, Vector3 } from 'three';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';
import { GRIP_WIDTH, GRIP_DEPTH } from '../src/mechanicalHand.js';
import { Armament } from '../src/armament.js';
import { createRange } from '../src/range.js';

function handSamples(wrist) {
  const parts = [];
  wrist.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    const attr = mesh.geometry.attributes.position,
      indices = mesh.geometry.index;
    const unique = new Map();
    const add = (pt) =>
      unique.set(
        pt
          .toArray()
          .map((x) => Math.round(x * 1e6))
          .join(','),
        pt,
      );
    for (let i = 0; i < attr.count; i++) add(new Vector3().fromBufferAttribute(attr, i));
    for (let i = 0; i < (indices?.count ?? attr.count); i += 3) {
      const middle = new Vector3();
      for (let j = 0; j < 3; j++)
        middle.add(new Vector3().fromBufferAttribute(attr, indices ? indices.getX(i + j) : i + j));
      add(middle.multiplyScalar(1 / 3));
    }
    parts.push({ mesh, samples: [...unique.values()] });
  });
  return parts;
}

// Depth inside any of the eight side planes and both end faces of the real
// extruded handle. A zero value means contact, a positive value penetration.
function inwardDepth(p) {
  const x = Math.abs(p.x),
    z = Math.abs(p.z),
    wx = GRIP_WIDTH / 2,
    wz = GRIP_DEPTH / 2;
  return Math.min(wx - x, wz - z, (wx + wz - 0.041 - x - z) / Math.SQRT2, 0.46 - Math.abs(p.y));
}

test('the free hand clears the hip jets during a one-handed hammer cast under thrust', () => {
  const body = new Group(), flight = new Flight();
  const hull = createAirframe(body, flight, { editable: true });
  const range = createRange(new Scene()), arms = new Armament(flight, range, hull);
  arms.select('hammer');
  hull.update(flight);
  body.updateMatrixWorld(true);
  const hand = handSamples(body.getObjectByName('leftArmWrist'));
  const housings = ['vert-LU', 'vert-LD'].map(id => {
    const bounds = new Box3();
    for (const child of hull.nozzles.get(id).holder.children) {
      if (!child.name.startsWith('plume:')) bounds.expandByObject(child, true);
    }
    assert.ok(!bounds.isEmpty());
    return bounds;
  });
  const point = new Vector3();
  let longestCast = 0;
  for (const [yaw, pitch, input] of [
    [0, 0, { z: 1, boost: true }],
    [0, .9, { z: 1, boost: true, hold: true }],
    [1.7, -1.8, { z: 1, hold: true, twoHand: true }],
    [0, 0, { brake: true }],
  ]) {
    flight.aim(yaw, pitch);
    for (let frame = 0; frame < 120; frame++) {
      if (frame === 20 || frame === 65) arms.trigger();
      const dt = 1 / 90;
      flight.update(dt, input);
      range.update(dt, flight);
      arms.update(dt);
      hull.update(flight);
      longestCast = Math.max(longestCast, arms.state.hammerLength);
      if (frame % 6) continue;
      body.updateMatrixWorld(true);
      for (const { mesh, samples } of hand) {
        for (const sample of samples) {
          point.copy(sample).applyMatrix4(mesh.matrixWorld);
          assert.ok(!housings.some(bounds => bounds.containsPoint(point)),
            mesh.name + ' enters a vertical jet housing during the cast');
        }
      }
    }
  }
  assert.ok(longestCast > 9);
});

test('the opposing pads sit on the outside of both grips; moving fingers clear the supporting handle during acquisition, release and a diagonal reversal', () => {
  const flight = new Flight(),
    body = new Group(),
    model = createAirframe(body, flight, { editable: true });
  const get = (n) => body.getObjectByName(n),
    left = handSamples(get('leftArmWrist')),
    right = handSamples(get('rightArmWrist'));
  const transform = new Matrix4(),
    inverse = new Matrix4(),
    point = new Vector3();
  const tolerance = 0.00005;
  function probe(parts, handle, expectContact) {
    inverse.copy(handle.matrixWorld).invert();
    for (const { mesh, samples } of parts) {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      let peak = -Infinity;
      for (const sample of samples)
        peak = Math.max(peak, inwardDepth(point.copy(sample).applyMatrix4(transform)));
      assert.ok(peak <= tolerance, `${mesh.name} penetrates ${handle.name} by ${peak} m`);
      if (expectContact && /palm pad|(index|middle|ring|pinky) segment 3/.test(mesh.name))
        assert.ok(peak >= -tolerance, `${mesh.name} misses ${handle.name} by ${-peak} m`);
    }
  }
  let sawClosure = false,
    sawPartial = false;
  for (const [yaw, pitch, command, seconds] of [
    [0, 0, { twoHand: true }, 1.5],
    [-0.85, 0.71, { twoHand: true, hold: true }, 1.4],
    [0, 0, { hold: true }, 1.5],
    [1.85, -1.46, { hold: true }, 1.4],
    [0, 0, { twoHand: true, hold: true }, 1.5],
  ]) {
    flight.aim(yaw, pitch);
    for (let frame = 0; frame < Math.round(seconds * 90); frame++) {
      flight.update(1 / 90, command);
      if (frame % 6) continue;
      model.update(flight);
      body.updateMatrixWorld(true);
      probe(right, get('primaryHandle'), true);
      probe(left, get('supportHandle'), flight.gripEngaged);
      sawClosure ||= flight.gripEngaged;
      sawPartial ||= flight.supportClosure > 0 && flight.supportClosure < 1;
    }
  }
  assert.ok(sawClosure && sawPartial);
});

test('the supporting wrist leaves its grip when the carrying arm is at a stop', () => {
  for (const [yaw, pitch] of [[0, -0.7], [-1, -1.4], [-0.85, 0.71], [1.85, -1.46]]) {
    const flight = new Flight();
    const step = (controls) => {
      for (let i = 0; i < 150; i++) flight.update(1 / 90, controls);
    };
    step({ twoHand: true });
    assert.equal(flight.gripEngaged, true);
    flight.aim(yaw, pitch);
    step({ hold: true, twoHand: true });
    assert.equal(flight.gripEngaged, true);
    let exitedAlongHandle = false;
    for (let i = 0; i < 150; i++) {
      flight.update(1 / 90, { hold: true });
      const body = flight.body;
      if (flight.supportClosure !== 0 || body.wristFollow !== 1) continue;
      const offset = new Vector3().subVectors(body.limbs.leftArm.endpoint, body.supportWrist)
        .applyQuaternion(body.device.rot.clone().invert());
      exitedAlongHandle ||= offset.x < -0.5 && Math.hypot(offset.y, offset.z) < 1e-5;
    }
    assert.ok(exitedAlongHandle, `wrist skipped its exit corridor at ${yaw}, ${pitch}`);
    assert.equal(flight.body.wristFollow, 0, `support hand remained attached at ${yaw}, ${pitch}`);
  }
});
