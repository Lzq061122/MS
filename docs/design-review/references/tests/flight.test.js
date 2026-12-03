import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Quaternion, Vector3 } from 'three';
import { Flight } from '../src/flight.js';
import {GULL_SCALE} from '../src/gullFrame.js';
import { AXES, isArm, JOINT_RANGE, LIMBS } from '../src/ambac.js';
import { createAirframe } from '../src/airframe.js';

const front = new Vector3(0, 0, -1);
const currentForward = (flight) => front.clone().applyQuaternion(flight.orientation);
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} expected ${expected} ± ${tolerance}`);

test('an unchanged linear velocity carries through free rotation; braking takes distance', () => {
  const f = new Flight();
  f.update(2, { x: 1 });
  near(f.velocity.x, 6.6, 1e-7);
  near(f.position.x, 6.6, 1e-7);
  const previous = f.position.clone();
  f.aim(0.8, 0.1);
  f.update(1, { align: true });
  near(f.position.x - previous.x, 6.6, 1e-7);
  near(f.velocity.x, 6.6, 1e-7);
  assert.ok(currentForward(f).angleTo(front) > 0.3);
  f.update(0.15, { brake: true });
  assert.ok(f.velocity.length() > 4 && f.velocity.length() < 6.6);
  f.update(9, { brake: true });
  near(f.velocity.length(), 0, 1e-7);
  assert.ok(f.position.x > previous.x + 6.6);
});

test('without jets an articulated sweep recoils and retracing the movement restores heading', () => {
  // This isolates the task arm by disabling complementary movements. An aim
  // request first swings its wrist and then its shoulder through actual joints.
  const f = new Flight({ attitudeJets: false, ambacAssist: false });
  f.aim(0.24, 0);
  f.update(1.4, { hold: true });
  assert.ok(currentForward(f).x < -0.01, 'rightward device motion must recoil the torso left');
  assert.ok(f.body.wrist.y < -0.2);
  assert.equal(f.jetLevel, 0);
  assert.equal(f.worldMomentum.lengthSq(), 0);
  f.aimDirection.copy(front);
  f.update(3, { hold: true });
  near(currentForward(f).angleTo(front), 0, 0.001);
  near(f.position.length(), 0, 1e-10);
});

test('joint travel limits constrain rotation until external jets supply the residual', () => {
  const off = new Flight({ attitudeJets: false });
  const on = new Flight();
  for (const f of [off, on]) {
    f.aim(0.95, 0);
    f.update(4, { align: true });
    for (const name of LIMBS) {
      AXES.forEach((axis, i) =>
        assert.ok(Math.abs(f.joints[name][axis]) <= JOINT_RANGE[isArm(name) ? 'arm' : 'leg'][i] + 1e-10),
      );
    }
  }
  assert.equal(off.worldMomentum.lengthSq(), 0);
  assert.ok(
    currentForward(off).angleTo(front) > 0.035,
    'internal motion alone must change the torso heading',
  );
  assert.ok(currentForward(off).angleTo(off.aimDirection) > 0.5, 'limb travel may not be spent twice');
  assert.ok(currentForward(on).angleTo(on.aimDirection) < 0.012);
});

test('the second grip must physically arrive; occupied arm and gripping limits change maneuver', () => {
  const free = new Flight({ attitudeJets: false }),
    held = new Flight({ attitudeJets: false });
  assert.ok(held.body.gripDistance > 0.4);
  held.update(1 / 120, { twoHand: true });
  assert.equal(held.gripEngaged, false);
  held.update(1.5, { twoHand: true });
  free.update(1.5);
  assert.ok(held.gripEngaged && held.body.gripDistance < 0.13);
  assert.equal(free.body.mass, held.body.mass);
  for (const f of [free, held]) {
    f.aim(0.9, 0);
    f.update(0.75, { align: true, twoHand: f === held });
  }
  assert.ok(held.gripEngaged && held.body.gripDistance < 0.3);
  assert.ok(
    held.weaponDirection.angleTo(held.aimDirection) >
      free.weaponDirection.angleTo(free.aimDirection) + 0.1,
  );
  held.update(1 / 120, {});
  assert.equal(held.gripEngaged, false);
});

test('hold overrides align, roll remains manual, and the requested sightline stays inertial', () => {
  const f = new Flight();
  f.aim(1.45, 0);
  const aim = f.aimDirection.clone();
  f.update(1.5, { align: true, hold: true });
  assert.equal(f.mode, 'HOLD');
  assert.ok(currentForward(f).angleTo(front) < 0.045);
  assert.ok(f.weaponDirection.angleTo(aim) > 0.25);
  f.update(0.7, { hold: true, roll: 1 });
  assert.ok(f.angularVelocity.z < -0.35);
  assert.ok(f.orientation.angleTo(new Quaternion()) > 0.28);
  assert.ok(f.aimDirection.angleTo(aim) < 1e-7);
  f.update(4, { align: true });
  assert.equal(f.mode, 'ALIGN');
  assert.ok(currentForward(f).angleTo(aim) < 0.02);
});

test('straight thrust follows the current chest direction; trim and boost do not reset velocity', () => {
  const f = new Flight();
  f.aim(1.2, 0);
  f.update(4, { align: true });
  const direction = currentForward(f);
  f.update(1 / 120, { z: 1, align: true });
  assert.ok(f.acceleration.clone().normalize().angleTo(direction) < 1e-6);
  const cruise = f.acceleration.length();
  f.update(1 / 120, { z: 1, align: true, boost: true });
  assert.ok(f.acceleration.length() > cruise * 1.6);
  f.update(1 / 120, { boost: true });
  assert.equal(f.thrustLevel, 0);
  assert.ok(f.velocity.length() > 0);
});

test('a mouse pitch command still changes elevation when pointing out of the side of the torso', () => {
  const f = new Flight();
  f.aim(Math.PI / 2, 0);
  f.aim(0, 0.25);
  near(f.aimDirection.y, Math.sin(0.25), 1e-10);
});

test('actual mesh hands, support handle and device stay on their physics poses through a grasp', () => {
  const f = new Flight(),
    body = new Group(),
    hull = createAirframe(body, f);
  f.update(1.5, { twoHand: true });
  f.aim(0.3, 0.16);
  f.update(0.6, { twoHand: true, align: true, z: 1 });
  body.position.copy(f.bodyOrigin);
  body.quaternion.copy(f.orientation);
  hull.update(f);
  body.updateMatrixWorld(true);
  for (const name of LIMBS) {
    const point = body.getObjectByName(name + 'End').getWorldPosition(new Vector3());
    const expected = body.localToWorld(f.body.limbs[name].endpoint.clone());
    near(point.distanceTo(expected), 0, 1e-8);
  }
  const grip = body.getObjectByName('supportHandle').getWorldPosition(new Vector3());
  near(grip.distanceTo(body.localToWorld(f.body.supportPoint.clone())), 0, 1e-8);
  const muzzle = hull.muzzle(f, new Vector3());
  const device = body.getObjectByName('trainingDevice');
  near(muzzle.distanceTo(device.localToWorld(new Vector3(0, 0, -1.38*GULL_SCALE))), 0, 1e-8);
  body.traverse((node) => {
    if (node.isMesh) assert.ok(!node.layers.isEnabled(0));
  });
});
