import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createRange } from '../src/range.js';
import { FLIGHT_MAPS } from '../src/flightMaps.js';
import { createEnemyMotion } from '../src/enemyMotion.js';

test('changing sites replaces exactly the hardware used by the rangefinder', () => {
  const range = createRange(new Scene());
  const origin = new Vector3(), up = new Vector3(0, 1, 0);
  const ferry = new Vector3(46, 0, -86).normalize();
  range.reset('', 'reef');
  assert.equal(range.measure(origin, up), null);
  const distance = range.measure(origin, ferry);
  assert.ok(distance > 85 && distance < 90, 'the ferry must be visible on its original bearing');
  range.reset('', 'cylinder');
  assert.ok(range.measure(origin, up) > 0, 'the ceiling should replace the open sky');
  assert.notEqual(range.measure(origin, ferry), distance);
  range.reset('', 'reef');
  assert.equal(range.measure(origin, up), null, 'removed cylinder geometry must not return echoes');
  assert.equal(range.measure(origin, ferry), distance);
});

test('each new route permits an unobstructed approach and requires a continuous, slow berth hold', () => {
  const range = createRange(new Scene());
  const pilot = { position:new Vector3(), velocity:new Vector3() };
  for (const [id, spec] of Object.entries(FLIGHT_MAPS)) {
    if (!spec.route) continue;
    range.reset('', id);
    pilot.position.set(0, 0, 0);
    pilot.velocity.set(0, 0, -18);
    for (const [index, [name, x, y, z]] of spec.route.entries()) {
      assert.equal(range.target.name, name);
      const start = pilot.position.clone(), goal = new Vector3(x, y, z);
      for (let step = 1; step <= 40; step++) {
        pilot.position.lerpVectors(start, goal, step / 40);
        range.update(.1, pilot);
        assert.equal(range.touching, false, 'obstruction on ' + id + '/' + name);
      }
      assert.equal(range.course.stage, Math.min(index + 1, spec.route.length - 1));
    }
    assert.equal(range.course.finished, false, 'passing the berth at speed must not count');
    const berth = pilot.position.clone();
    pilot.position.z -= 9;
    range.update(.5, pilot);
    pilot.velocity.set(0, 0, 0);
    range.update(1.1, pilot);
    assert.equal(range.course.finished, false, 'coming to rest beyond the berth must not count');
    pilot.position.copy(berth);
    range.update(.6, pilot);
    assert.equal(range.course.finished, false);
    pilot.velocity.x = 4;
    range.update(.1, pilot);
    assert.equal(range.course.holding, 0, 'accelerating cancels a partial hold');
    pilot.velocity.x = 0;
    range.update(.55, pilot);
    assert.equal(range.course.finished, false);
    range.update(.55, pilot);
    assert.equal(range.course.finished, true);
    range.reset('', id);
    assert.equal(range.course.stage, 0);
    assert.equal(range.course.finished, false);
  }
});

test('duels use the selected site’s flight envelope and omit navigation markers', () => {
  const scene = new Scene(), range = createRange(scene);
  const pilot = {position:new Vector3(), velocity:new Vector3()};
  const oldGateBearing = new Vector3(-7.6, -6.6, -46).normalize();
  range.reset('', 'reef');
  const oldGateDistance = range.measure(pilot.position, oldGateBearing);
  assert.ok(oldGateDistance > 46 && oldGateDistance < 48);
  for (const [site, scale] of [['station', 1], ['reef', .4]]) {
    range.reset('skate', site);
    assert.equal(range.course, null);
    assert.equal(range.selectNext().name, '双梭');
    if (site === 'reef') {
      assert.equal(range.measure(pilot.position, oldGateBearing), null);
      scene.traverseVisible(node => assert.notEqual(node.userData.target?.name, '断桥口'));
    }
    const expected = createEnemyMotion('skate', scale);
    for (let i = 0; i < 30; i++) {
      expected.update(.1, pilot.position);
      range.update(.1, pilot);
    }
    assert.ok(expected.position.distanceTo(range.target.position) < 1e-6);
  }
  range.reset('', 'reef');
  assert.equal(range.target.name, FLIGHT_MAPS.reef.route[0][0]);
  assert.equal(range.course.stage, 0);
  assert.equal(range.measure(pilot.position, oldGateBearing), oldGateDistance);
});
