import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { Flight } from '../src/flight.js';
import { FlightLesson } from '../src/flightLesson.js';
import { createRange } from '../src/range.js';

test('first flight requires controlled acceleration, unpowered travel, braking, a fresh lock and the selected beacon', () => {
  const flight = new Flight(), lesson = new FlightLesson(), range = createRange(new Scene());
  const optics = {status:'off'};
  function fly(ticks, keys = {}) {
    for (let i = 0; i < ticks; i++) {
      flight.update(1/120, keys);
      lesson.update(1/120, flight, keys, optics, range, null);
    }
  }
  fly(240);
  assert.equal(lesson.snapshot().stage, 1);
  fly(90, {x:1});
  fly(90, {brake:true});
  assert.equal(lesson.snapshot().stage, 1);
  fly(120, {z:1});
  assert.equal(lesson.snapshot().stage, 2);
  fly(50);
  fly(1, {z:1});
  fly(60);
  assert.equal(lesson.snapshot().stage, 2);
  fly(70);
  assert.equal(lesson.snapshot().stage, 3);
  fly(120);
  assert.equal(lesson.snapshot().stage, 3);
  optics.status = 'locked';
  fly(400, {brake:true});
  assert.equal(lesson.snapshot().stage, 4, 'a lock acquired before the lock exercise is not a new acquisition');
  optics.status = 'off';
  fly(1);
  optics.status = 'locked';
  fly(1);
  assert.equal(lesson.snapshot().stage, 5);

  const selected = range.target, other = range.selectNext();
  fly(1);
  assert.equal(lesson.snapshot().stage, 4, 'changing the selected beacon requires a new lock');
  optics.status = 'off';
  fly(1);
  optics.status = 'locked';
  fly(1);
  function shoot(from, direction) {
    const scored = range.shoot(from, direction);
    lesson.update(1/120, flight, {}, optics, range, scored ? range.lastHitBeacon : null);
    return scored;
  }
  const ahead = new Vector3(0,0,-1), offset = new Vector3(0,0,5);
  assert.equal(shoot(selected.position.clone().add(offset), ahead), true);
  assert.equal(range.lastHitBeacon, selected);
  assert.equal(lesson.snapshot().finished, false, 'hitting a different beacon must not finish the course');
  assert.equal(shoot(new Vector3(0,500,0), ahead), false);
  assert.equal(lesson.snapshot().finished, false, 'a missed bolt must not replay the previous hit');
  assert.equal(shoot(other.position.clone().add(offset), ahead), true);
  assert.equal(range.lastHitBeacon, other);
  assert.equal(lesson.snapshot().completed, 5);
  assert.equal(lesson.snapshot().finished, true);
});
