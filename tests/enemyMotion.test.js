import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { ENEMIES, createEnemyMotion } from '../src/enemyMotion.js';
import { Flight } from '../src/flight.js';

test('switching off translation leaves drift intact while the hull continues to turn', () => {
  for (const id of ['pod','skate']) {
    const m = createEnemyMotion(id);
    m.update(2.8);
    const start = m.position.clone(), drift = m.velocity.clone(), attitude = m.orientation.clone();
    assert.ok(drift.length() > .5);
    m.update(.45);
    assert.equal(m.thrust, 0);
    assert.ok(m.rotationalThrust.length() > .001);
    assert.ok(drift.distanceTo(m.velocity) < 1e-9);
    assert.ok(start.addScaledVector(drift,.45).distanceTo(m.position) < 1e-8);
    assert.ok(attitude.angleTo(m.orientation) > .005);
  }
});

test('standard and heavy variants share the articulated flight model and unchanged nozzle limits', () => {
  const normal = createEnemyMotion('ms'), heavy = createEnemyMotion('heavy');
  for (const m of [normal,heavy]) {
    assert.ok(m.flight instanceof Flight);
    m.flight.update(.05,{z:1});
  }
  assert.equal(heavy.mass - normal.mass,11600);
  assert.deepEqual(heavy.flight.nozzles.map(p=>p.capacity),normal.flight.nozzles.map(p=>p.capacity));
  const ratio = normal.acceleration.length() / heavy.acceleration.length();
  assert.ok(Math.abs(ratio - heavy.mass/normal.mass) < 1e-6);
  assert.ok(heavy.flight.body.inertia.elements[4] > normal.flight.body.inertia.elements[4]);
  for (const m of [normal,heavy]) {
    let armTravel = 0, internalTurn = 0;
    for (let i=0; i<480; i++) {
      m.update(1/60);
      armTravel = Math.max(armTravel,m.flight.joints.rightArm.length());
      internalTurn = Math.max(internalTurn,m.flight.ambacLevel);
    }
    assert.ok(armTravel > .2 && internalTurn > .03);
  }
});

test('each rigid hull obeys its total force budget and finite rotational acceleration', () => {
  const lastOrientation = new Quaternion(), lastVelocity = new Vector3(), lastSpin = new Vector3();
  for (const [id,spec] of Object.entries(ENEMIES)) {
    const m = createEnemyMotion(id);
    if (m.flight) continue;
    for (let i=0; i<850; i++) {
      lastVelocity.copy(m.velocity); lastSpin.copy(m.angularVelocity); lastOrientation.copy(m.orientation);
      m.update(1/60);
      assert.ok(lastOrientation.angleTo(m.orientation) <= spec.rate/60+1e-6);
      assert.ok(lastSpin.distanceTo(m.angularVelocity) <= spec.torque/spec.inertia/60+1e-8);
      assert.ok(lastVelocity.distanceTo(m.velocity) <= Math.max(...spec.force)/m.mass/60+1e-8);
      assert.ok(m.thrust <= 1+1e-8);
    }
  }
});

test('a participant moving after the camera framing freezes leaves the recorded frame', () => {
  const pod = createEnemyMotion('pod');
  const player = new Vector3();
  while (!pod.frameLocked) pod.update(1/60, player);
  const frame = pod.framedPoint.clone(), serial = pod.tagSerial;
  player.x += 14;
  while (pod.tagSerial === serial) {
    pod.update(1/60,player);
    assert.ok(pod.framedPoint.equals(frame));
  }
  const actual = player.clone().sub(pod.position), framed = frame.sub(pod.position);
  assert.ok(framed.angleTo(pod.sensorDirection) < .10);
  assert.ok(actual.angleTo(pod.sensorDirection) > .16);
});
