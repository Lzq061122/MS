import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { OpticalLock, interceptTime } from '../src/opticalLock.js';
import { SHELL_SPEED } from '../src/range.js';

test('optical tracking needs a clear view from the sensor and takes time to reacquire', () => {
  const lock = new OpticalLock();
  const sensor = new Vector3(0,2.8,0), muzzle = new Vector3(2,-1,-2);
  const flight = {orientation:new Quaternion(),aimDirection:new Vector3(0,0,-1),velocity:new Vector3()};
  const target = {position:new Vector3(4,2,-64),velocity:new Vector3(8,0,0)};
  let cover = false;
  const update = (ticks,weapon) => {
    for (let i=0;i<ticks;i++) lock.update(1/60,flight,sensor,muzzle,target,weapon,(origin) => {
      assert.equal(origin,sensor);
      return cover;
    });
  };
  lock.toggle();
  update(12,'rifle');
  assert.equal(lock.status,'acquiring');
  update(24,'rifle');
  assert.deepEqual(lock.snapshot().lead,target.position.toArray());
  update(3,'bazooka');
  assert.ok(lock.snapshot().lead[0] > target.position.x);
  cover=true;
  update(6,'rifle');
  assert.equal(lock.status,'lost');
  assert.equal(lock.snapshot().lead,null);
  cover=false;
  update(10,'rifle');
  assert.equal(lock.status,'acquiring');
  update(30,'rifle');
  assert.equal(lock.status,'locked');
  lock.toggle();
  assert.equal(lock.snapshot().status,'off');
});

test('ballistic aim uses relative drift, and impossible or expired intercepts provide no firing solution', () => {
  const offset=new Vector3(0,0,-144);
  assert.equal(interceptTime(offset,new Vector3()),2);
  const drift=new Vector3(13,0,4);
  const time=interceptTime(offset,drift);
  assert.ok(Math.abs(offset.clone().addScaledVector(drift,time).length()-SHELL_SPEED*time)<1e-8);
  assert.equal(interceptTime(offset,new Vector3(0,0,-SHELL_SPEED)),Infinity);
  const lock=new OpticalLock(), origin=new Vector3();
  const pilot={orientation:new Quaternion(),aimDirection:new Vector3(0,0,-1),velocity:new Vector3()};
  const target={position:offset,velocity:new Vector3(0,0,-66)};
  lock.toggle();
  for(let i=0;i<40;i++)lock.update(1/60,pilot,origin,origin,target,'bazooka',()=>false);
  assert.equal(lock.status,'locked');
  assert.equal(lock.snapshot().lead,null);
});
