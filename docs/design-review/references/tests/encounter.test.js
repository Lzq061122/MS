import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Scene, Vector3 } from 'three';
import { createAirframe } from '../src/airframe.js';
import { Armament } from '../src/armament.js';
import { createEncounter, createTorsoContact } from '../src/encounter.js';
import { Flight } from '../src/flight.js';
import { createInput } from '../src/input.js';
import { createRange } from '../src/range.js';

const hz = 120;

test('mouse travel survives a frame with a fast movement', () => {
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  function aim(parts) {
    const canvas = new EventTarget();
    globalThis.window = new EventTarget();
    globalThis.document = {pointerLockElement: canvas};
    const input = createInput(canvas, {active: () => true});
    const flight = new Flight();
    for (const pixels of parts) {
      const event = Object.assign(new Event('mousemove'), {movementX:pixels, movementY:0});
      window.dispatchEvent(event);
      input.sample(1 / 60, flight);
    }
    assert.ok(Math.abs(input.intent.stickX) <= 1);
    return flight.aimDirection;
  }
  try {
    const fast = aim([120]), slow = aim([20, 20, 20, 20, 20, 20]);
    assert.ok(fast.distanceTo(slow) < 1e-10);
    assert.ok(Math.abs(fast.angleTo(new Vector3(0, 0, -1)) - .288) < 1e-10);
  } finally {
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  }
});

test('each side can win using actual chest surfaces; opposite drifts change the same swing', () => {
  const flight = new Flight(), scene = new Scene(), group = new Group();
  scene.add(group);
  const range = createRange(scene), hull = createAirframe(group, flight);
  const arms = new Armament(flight, range, hull);
  range.drill.bindPlayer(hull.root, () => {
    group.position.copy(flight.bodyOrigin);
    group.quaternion.copy(flight.orientation);
    hull.update(flight);
    hull.root.updateWorldMatrix(true, true);
  });
  function reset() {
    flight.reset();
    arms.reset('close');
    range.reset('encounter');
  }
  function step(frames, intent = {}) {
    const dt = 1 / hz;
    for (let remaining = frames; remaining > 0; remaining--) {
      range.drill.beginStep(dt, flight);
      flight.update(dt, intent);
      range.update(dt, flight);
      arms.update(dt);
      range.encounter.settle();
    }
  }
  reset();
  assert.equal(range.mapId, 'reef');
  step(16 * hz);
  assert.equal(range.encounter.state.player.chest, 2);
  assert.equal(range.encounter.state.outcome, '折肩胜出');
  reset();
  const muzzle = hull.muzzle(flight, new Vector3());
  assert.equal(range.shoot(muzzle, new Vector3(0, 1, 0)), false);
  const behindBridge = new Vector3(-48, 1, -34);
  assert.equal(range.shoot(behindBridge, range.target.chest.clone().sub(behindBridge)), false);
  assert.match(range.encounter.state.last, /挡住/);
  assert.equal(range.encounter.state.enemy.chest, 0);
  for (let hit = 1; hit <= 2; hit++) {
    assert.equal(range.shoot(muzzle, range.target.chest.clone().sub(muzzle)), true);
    assert.equal(range.encounter.state.enemy.chest, hit);
    range.encounter.settle();
    step(40);
  }
  assert.equal(range.encounter.state.outcome, '砾鸥胜出');
  range.drill.snapshot().encounter.enemy.chest = 0;
  assert.equal(range.encounter.state.enemy.chest, 2);

  const swing = (side) => {
    reset();
    assert.ok(arms.select('saber'));
    step(217);
    assert.equal(arms.state.phase,'ready');
    step(249, {z:1, x:side * .21, hold:true});
    assert.ok(arms.trigger());
    step(140, {hold:true});
    return range.encounter.state;
  };
  // The overhead cut misses on a wide left drift, grazes the shell on the
  // near pass, and strikes the chest slightly farther to the right.
  assert.match(swing(-4).last, /军刀挥空.*刀身右边/);
  assert.match(swing(.3).last, /光束军刀触及折肩外壳/);
  const hit = swing(1);
  assert.match(hit.last, /光束军刀触及折肩胸板/);
  assert.equal(hit.enemy.chest, 1);
});

test('damage expires without refresh, simultaneous exits draw, and crossing stops only inward motion', () => {
  const encounter = createEncounter();
  const own = new Flight(), enemy = new Flight();
  encounter.hit(true, 'wrist', '步枪');
  encounter.beginStep(9, own, enemy);
  assert.equal(enemy.wristScale, .5);
  encounter.hit(true, 'wrist', '步枪');
  encounter.beginStep(1, own, enemy);
  assert.equal(enemy.wristScale, 1);
  encounter.hit(true, 'drive', '步枪');
  encounter.beginStep(1 / hz, own, enemy);
  own.update(1 / hz, {z:1});
  enemy.update(1 / hz, {z:1});
  assert.ok(enemy.acceleration.length() < own.acceleration.length());
  for (const side of [true, false]) {
    encounter.hit(side, 'wrist', '步枪');
    encounter.hit(side, 'drive', '步枪');
  }
  encounter.settle();
  assert.match(encounter.state.outcome, /平局/);

  const resolve = createTorsoContact();
  own.reset();
  enemy.reset();
  const origin = own.position.clone();
  const before = new Vector3(-8, 0, 0);
  enemy.position.set(8, 1, 0);
  enemy.velocity.set(16, 1, 0);
  assert.ok(resolve(own, enemy, origin, before));
  assert.ok(enemy.position.distanceTo(own.position) >= 5.2);
  assert.ok(enemy.position.x < own.position.x);
  assert.ok(enemy.velocity.y > 0);
});
