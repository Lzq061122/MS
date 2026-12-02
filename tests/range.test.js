import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createRange } from '../src/range.js';

test('the rangefinder and pulse use the same surface and only the pulse scores', () => {
  const range = createRange(new Scene()),
    origin = new Vector3();
  const target = range.target,
    ray = target.position.clone().normalize();
  const d = range.measure(origin, ray);
  assert.ok(d > 95 && d < origin.distanceTo(target.position));
  assert.equal(range.hits, 0);
  assert.equal(range.shoot(origin, ray), true);
  assert.equal(range.hits, 1);
  assert.equal(range.measure(origin, new Vector3(0, 1, 0)), null);
  assert.equal(range.shoot(origin, new Vector3(0, 1, 0)), false);
  assert.equal(range.hits, 1);
  range.selectNext();
  const mobile = range.selectNext(),
    p = mobile.position.clone();
  range.update(0.01, { position: origin });
  assert.ok(mobile.position.distanceTo(p) > 0.01 && mobile.velocity.length() > 0);
  range.reset();
  assert.equal(range.hits, 0);
  assert.equal(range.target, target);
});
