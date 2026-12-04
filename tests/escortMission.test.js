import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion,Scene,Vector3 } from 'three';
import { createEscortMission } from '../src/escortMission.js';
import { createRange } from '../src/range.js';

const dt=1/20;
function sortie(){
  const range=createRange(new Scene()),mission=createEscortMission(range);
  const flight={position:new Vector3(),velocity:new Vector3(),orientation:new Quaternion()};
  function tick(seconds){
    for(let n=0;n<Math.ceil(seconds/dt);n++){
      range.update(dt,flight);
      mission.update(dt,flight);
    }
  }
  function reachSearch(){
    flight.position.set(0,1,-29);
    tick(3);
    assert.equal(mission.snapshot().phase,'search');
  }
  function scout(){
    reachSearch();
    mission.command('search');tick(5.5);
    assert.equal(mission.snapshot().phase,'engage');
  }
  return {range,mission,flight,tick,reachSearch,scout};
}

test('departure and search need actual contact by the pilot or the dispatched scout',()=>{
  const {mission,flight,tick,reachSearch}=sortie();
  tick(12);
  assert.equal(mission.snapshot().phase,'depart');
  reachSearch();tick(5);
  const following=mission.snapshot();
  assert.equal(following.phase,'search');
  assert.ok(Math.abs(following.wing.position[0]-flight.position.x)>7);
  assert.equal(mission.command('search'),true);
  tick(.15);
  assert.equal(mission.snapshot().phase,'search');
  tick(4);
  const found=mission.snapshot();
  assert.equal(found.phase,'engage');
  assert.ok(new Vector3(...found.wing.position).distanceTo(new Vector3(...following.wing.position))>10);
  assert.equal(found.threat.playerHits,0);
  assert.deepEqual(flight.position.toArray(),[0,1,-29]);

  const pilot=sortie();
  pilot.reachSearch();
  pilot.flight.position.set(0,4,-46);pilot.tick(.4);
  assert.equal(pilot.mission.snapshot().phase,'engage');
  assert.equal(pilot.mission.snapshot().order,'follow');
});

test('only clear combat hits open the route, then convoy proximity and low-speed docking finish it',()=>{
  const {range,mission,flight,tick,scout}=sortie();scout();
  const chest=range.drill.model.getObjectByName('驾驶胸舱中央检修舌');
  const aim=new Vector3(),muzzle=new Vector3(),dir=new Vector3();
  range.drill.syncContact();chest.getWorldPosition(aim);
  // Fire through the near remnant toward the *same* rendered chest.
  const behindBridge=muzzle.set(-48,-2,-17);
  assert.ok(range.coverBetween(behindBridge,aim));
  assert.equal(range.shoot(behindBridge,dir.subVectors(aim,behindBridge)),false);
  assert.equal(range.drill.state.playerPoints,0);
  mission.command('cover');tick(3);
  assert.equal(mission.snapshot().wing.assists,1);
  assert.equal(range.hits,0);
  for(let i=0;i<8&&mission.snapshot().phase==='engage';i++){
    range.drill.syncContact();chest.getWorldPosition(aim);
    range.shoot(flight.position,dir.subVectors(aim,flight.position));
    tick(1.75);
  }
  let state=mission.snapshot();
  assert.equal(state.phase,'escort');assert.equal(state.threat.playerHits,2);
  flight.position.set(45,10,-12);tick(9);
  const waiting=mission.snapshot();tick(2);
  assert.ok(new Vector3(...waiting.transport.position).distanceTo(new Vector3(...mission.snapshot().transport.position))<.1);
  assert.equal(mission.snapshot().phase,'escort');
  for(let j=0;j<160&&mission.snapshot().phase==='escort';j++){
    flight.position.fromArray(mission.snapshot().transport.position);flight.position.x-=12;
    tick(.2);
  }
  state=mission.snapshot();
  assert.equal(state.phase,'return');assert.equal(state.delivered,true);assert.ok(state.escorted>105);
  flight.position.set(0,0,0);flight.velocity.set(0,0,9);tick(1);
  assert.equal(mission.snapshot().outcome,'');
  flight.velocity.set(0,0,1.4);tick(.7);
  assert.equal(mission.snapshot().outcome,'success');
});

test('an unsuppressed attacker can defeat the convoy; a screening wing physically intercepts two hits',()=>{
  function abandon(guard){
    const {mission,range,tick,scout}=sortie();
    tick(11);scout();
    if(guard)mission.command('cover');
    for(let t=0;t<155&&!mission.snapshot().outcome;t++)tick(1);
    const state=mission.snapshot();
    assert.equal(state.outcome,'failure');
    assert.equal(state.transport.hp,0);
    assert.equal(state.threat.playerHits,0);
    assert.equal(range.drill.state,null);
    return state;
  }
  const unescorted=abandon(false),screened=abandon(true);
  assert.equal(unescorted.protectedHits,0);
  assert.equal(screened.protectedHits,2);
  assert.equal(screened.wing.active,false);
  assert.equal(screened.threat.enemyHits,unescorted.threat.enemyHits+2);
});

test('retreat needs a return to berth, while a disabled player ends the sortie in place',()=>{
  const {mission,flight,tick,scout}=sortie();scout();
  assert.ok(mission.command('retreat'));tick(2);
  assert.equal(mission.snapshot().phase,'return');
  assert.equal(mission.snapshot().threat.active,false);
  assert.equal(mission.snapshot().outcome,'');
  flight.position.set(0,0,0);tick(.7);
  assert.equal(mission.snapshot().outcome,'retreated');
  const lost=sortie();
  lost.flight.sortie={defeated:true};lost.tick(dt);
  assert.equal(lost.mission.snapshot().outcome,'failure');
  assert.equal(lost.mission.command('retreat'),false);
});

test('a fast sideways pass meets the moving hull and carries the head origin with the corrected torso',()=>{
  const {mission,flight,tick}=sortie();
  flight.position.set(-15,2,-25);
  flight.bodyOrigin=flight.position.clone().add(new Vector3(0,.4,0));
  tick(dt);
  const before=mission.snapshot().transport.position;
  flight.position.x=42;flight.bodyOrigin.x=42;
  flight.velocity.set(80,0,0);
  tick(dt);
  const ship=new Vector3(...mission.snapshot().transport.position);
  assert.ok(flight.position.x<before[0]-8,'The player crossed the entire cargo bay in one step');
  assert.ok(flight.position.distanceTo(ship)>9.4);
  assert.ok(flight.velocity.x<2,'A contact retained the closing speed');
  assert.ok(flight.bodyOrigin.clone().sub(flight.position).distanceTo(new Vector3(0,.4,0))<1e-6);
});
