import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Quaternion, Vector3 } from 'three';
import { createAirframe } from '../src/airframe.js';
import { Flight } from '../src/flight.js';
import { JET_BANKS } from '../src/nozzles.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const near = (a, b, epsilon = 1e-7) => assert.ok(Math.abs(a - b) < epsilon, `${a} vs ${b}`);
const closeVector = (a, b, epsilon = 1e-7) => near(a.distanceTo(b), 0, epsilon);

test('all six translations produce straight thrust about the authored hull, with compensating jets', () => {
  for (const [input, key, sign, expected] of [
    [{ z: 1 }, 'z', -1, 8.0],
    [{ z: -1 }, 'z', 1, 2.7],
    [{ x: 1 }, 'x', 1, 3.3],
    [{ x: -1 }, 'x', -1, 3.3],
    [{ y: 1 }, 'y', 1, 3.0],
    [{ y: -1 }, 'y', -1, 3.0],
  ]) {
    const flight = new Flight();
    flight.update(1 / 120, input);
    const firing = flight.nozzles.filter((port) => port.force > 0.001);
    assert.equal(flight.nozzles.length, 18);
    assert.equal(new Set(flight.nozzles.map((port) => port.id)).size, 18);
    const desired=v();
    desired[key]=sign*expected;
    closeVector(flight.acceleration,desired);
    assert.ok(firing.some(port=>!port.direction[key]),'offset mounts must fire additional trim outlets');
    for (const port of firing) {
      closeVector(port.exhaust,port.direction.clone().negate());
      near(port.force / port.capacity, port.level);
    }
    assert.equal(firing.filter((port) => port.kind === 'main').length, input.z === 1 ? 2 : 0);
    near(flight.worldMomentum.length(), 0);
  }
});

test('each pure turning command uses opposite thrusts with zero net translation', () => {
  const f = new Flight(),
    mass = f.body.mass,
    center = f.body.center;
  for (const bank of JET_BANKS)
    for (const sign of [-1, 1]) {
      const force = v(),
        torque = v(),
        desired = v();
      desired[bank.turn] = sign * mass;
      f.propulsion.allocate(mass, center, false, v(), desired, true, false, force, torque);
      closeVector(force, v());
      closeVector(torque, desired);
      const on = f.nozzles.filter((port) => port.force > 0);
      assert.ok(on.every((port) => port.bank === bank.name));
      assert.ok(on.some((port) => port.direction[bank.axis] === 1));
      assert.ok(on.some((port) => port.direction[bank.axis] === -1));
    }
});

test('shared translation/turn capacity grants the requested priority and honors each physical limit', () => {
  const f = new Flight(),
    mass = f.body.mass,
    bank = JET_BANKS[0];
  const desired = v();
  desired.y = mass * bank.capacityPerKg * bank.arm;
  const acceleration = v(bank.capacityPerKg, 0, 0),
    force = v(),
    torque = v();
  // Put the test mass on the lateral thrust line to isolate competition
  // between translation and rotation at full physical capacity.
  const center=f.propulsion.lines[0];
  f.propulsion.allocate(mass, center, false, acceleration, desired, false, false, force, torque);
  near(force.x, mass * bank.capacityPerKg);
  near(torque.y, 0, 1e-5);
  f.propulsion.allocate(mass, center, false, acceleration, desired, true, false, force, torque);
  near(force.x, 0);
  near(torque.y, desired.y, 1e-5);
  assert.ok(f.nozzles.every((port) => port.level >= 0 && port.level <= 1 && port.force <= port.capacity));
});

test('off-center simultaneous force and torque match the momentum actually integrated into the body', () => {
  const f = new Flight();
  f.aim(0.67, 0.31);
  let displacement = 0;
  for (let step = 0; step < 110; step++) {
    const dt = 1 / 120,
      previous = f.worldMomentum.clone(),
      orientation = f.orientation.clone();
    f.update(dt, { x: 0.44, z: 0.57, align: true, roll: 0.27 });
    const force = v(),
      torque = v();
    for (const port of f.nozzles) {
      const load = port.direction.clone().multiplyScalar(port.force);
      force.add(load);
      torque.add(port.position.clone().sub(f.body.center).cross(load));
    }
    closeVector(f.acceleration, force.multiplyScalar(1 / f.body.mass).applyQuaternion(orientation));
    closeVector(
      f.worldMomentum.clone().sub(previous),
      torque.applyQuaternion(orientation).multiplyScalar(dt),
    );
    displacement = Math.max(displacement, f.body.center.distanceTo(f.propulsion.center));
  }
  assert.ok(displacement > 0.025, 'test must exercise a real shift in the center of mass');
});

test('actual model outlets, orientations and plume visibility agree with telemetry in three maneuvers', () => {
  const f = new Flight(),
    body = new Group(),
    hull = createAirframe(body, f);
  const state = () => {
    hull.update(f);
    body.updateMatrixWorld(true);
    for (const port of f.nozzles) {
      const holder = body.getObjectByName('nozzle:' + port.id),
        plume = body.getObjectByName('plume:' + port.id);
      assert.ok(holder && plume);
      closeVector(holder.getWorldPosition(v()), port.position);
      closeVector(v(0, 1, 0).applyQuaternion(holder.getWorldQuaternion(new Quaternion())), port.exhaust);
      assert.equal(plume.visible, port.force > 0.001);
      if (plume.visible) assert.ok(plume.scale.y > 0);
      else near(plume.scale.lengthSq(), 0);
      assert.ok(
        holder.children.some((child) => child.isMesh),
        'each reusable outlet owns its nozzle hardware',
      );
    }
  };
  f.update(0.4, { z: 1, boost: true });
  state();
  assert.ok(f.nozzles[0].level > 0.99);
  f.update(0.4, {});
  state();
  assert.ok(f.velocity.length() > 0);
  assert.ok(f.nozzles.every((port) => port.force < 0.001));
  f.update(0.5, { roll: 1 });
  state();
  assert.ok(f.jetLevel > 0);
  assert.ok(f.nozzles.filter((port) => port.kind === 'main').every((port) => port.force === 0));
});

test('editable geometry preserves visible triangles, dimensions and animated grips of the drawn model', () => {
  const flight = new Flight();
  flight.update(0.45, { twoHand: true });
  flight.aim(0.29, 0.12);
  flight.update(0.27, { twoHand: true, hold: true });
  function inspect(editable) {
    const body = new Group(),
      hull = createAirframe(body, flight, { editable });
    hull.update(flight);
    body.updateMatrixWorld(true);
    const low = v(Infinity, Infinity, Infinity),
      high = v(-Infinity, -Infinity, -Infinity),
      point = v();
    let triangles = 0,
      parts = 0;
    hull.root.traverseVisible((node) => {
      if (!node.isMesh) return;
      if (editable) assert.ok(node.name);
      parts++;
      const positions = node.geometry.attributes.position;
      triangles += (node.geometry.index?.count ?? positions.count) / 3;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld);
        low.min(point);
        high.max(point);
      }
    });
    const grip = hull.root.getObjectByName('supportHandle').getWorldPosition(v());
    return { low, high, triangles, parts, grip };
  }
  const runtime = inspect(false),
    editable = inspect(true);
  assert.equal(editable.triangles, runtime.triangles);
  assert.ok(editable.parts > runtime.parts * 2);
  closeVector(runtime.low, editable.low, 1e-5);
  closeVector(runtime.high, editable.high, 1e-5);
  closeVector(runtime.grip, editable.grip, 1e-8);
});
