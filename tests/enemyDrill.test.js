import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { createRange } from '../src/range.js';

function exercise() {
  const range = createRange(new Scene()), pilot = {position:new Vector3()};
  range.reset('pod');
  function tick(seconds) {
    for (let i = 0; i < Math.ceil(seconds * 60); i++) range.update(1 / 60, pilot);
  }
  function tag() {
    const direction = range.target.position.clone().sub(pilot.position).normalize();
    return range.shoot(pilot.position, direction);
  }
  return {range, pilot, tick, tag};
}

test('salvo contacts give one match point; finishing a match freezes both scores', () => {
  const {range, tick, tag} = exercise();
  for (let point = 1; point <= 3; point++) {
    for (let beam = 0; beam < 3; beam++) assert.ok(tag());
    assert.equal(range.drill.state.playerPoints, point);
    tick(1.7);
  }
  assert.equal(range.hits, 9);
  assert.equal(range.drill.state.outcome, '对练胜出');
  tick(8);
  assert.equal(range.drill.state.enemyPoints, 0);
  range.reset('');
  assert.equal(range.drill.state, null);
  assert.equal(range.target.name, '黄色信标');
  assert.equal(range.hits, 0);
});

test('an opponent can score and win; an on-time paint mark interrupts a pending exposure', () => {
  const {range, tick, tag} = exercise();
  tick(6.5);
  assert.ok(range.drill.state.warning > .5);
  assert.ok(tag());
  tick(.5);
  assert.equal(range.drill.state.enemyPoints, 0);
  assert.equal(range.drill.state.notice, '对手读标已打断');
  tick(21);
  assert.equal(range.drill.state.outcome, '对手胜出');
  assert.equal(range.drill.state.enemyPoints, 3);
});
