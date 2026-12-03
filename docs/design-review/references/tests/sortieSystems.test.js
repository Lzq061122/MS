import assert from 'node:assert/strict';
import test from 'node:test';
import {Group,Scene,Vector3} from 'three';
import {Flight} from '../src/flight.js';
import {Armament} from '../src/armament.js';
import {createAirframe} from '../src/airframe.js';
import {createEnemyDrill} from '../src/enemyDrill.js';
import {createRange} from '../src/range.js';
import {SortieSystems} from '../src/sortieSystems.js';

function rig(loadout='close') {
  const flight=new Flight(),carrier=new Group(),scene=new Scene();
  const hull=createAirframe(carrier,flight),range=createRange(scene);
  const arms=new Armament(flight,range,hull);
  arms.reset(loadout);
  const drill=createEnemyDrill(scene,[],2);
  drill.bindPlayer(hull.root,()=>{
    carrier.position.copy(flight.bodyOrigin);
    carrier.quaternion.copy(flight.orientation);
    hull.update(flight);
    carrier.updateMatrixWorld(true);
  });
  flight.sortie=new SortieSystems(loadout);
  function ray(x,from,reach=50) {
    return drill.fireAtPlayer(new Vector3(x,0,from).applyQuaternion(flight.orientation).add(flight.bodyOrigin),
      new Vector3(0,0,-Math.sign(from)).applyQuaternion(flight.orientation),flight,()=>{},reach);
  }
  return {flight,arms,drill,ray};
}

test('only raised shield geometry catches front shots and clear sightlines still damage the chassis',()=>{
  const {flight,ray}=rig();
  const systems=flight.sortie;
  assert.ok(ray(0,-20).hit);
  const initialHull=systems.hull;
  flight.update(2,{shield:true,hold:true});
  assert.equal(systems.shieldActive,true);
  assert.equal(ray(0,-20,3).hit,false);
  assert.ok(ray(0,-20).blocked);
  assert.equal(systems.hull,initialHull);
  assert.ok(ray(1,-20).hit);
  assert.ok(ray(0,20).hit);
  assert.equal(systems.blocks,1);
  flight.update(.5,{hold:true});
  assert.ok(ray(0,-20).hit);
  const remote=rig('remote');
  remote.flight.update(2,{shield:true});
  assert.equal(remote.flight.sortie.shieldActive,false);
  assert.ok(remote.ray(0,-20).hit);
});

test('spent propellant preserves drift, empty energy and empty magazines block real shots',()=>{
  const {flight,arms}=rig(), s=flight.sortie;
  flight.update(.7,{z:1,boost:true});
  assert.ok(s.fuel<100 && flight.velocity.length()>1);
  const speed=flight.velocity.clone();
  s.fuel=0;
  flight.update(.5,{brake:true,boost:true});
  assert.ok(flight.velocity.distanceTo(speed)<1e-7);
  assert.ok(flight.nozzles.every(port=>port.force===0));
  s.energy=0;
  const count=arms.state.shots,charge=arms.state.rifleCharge;
  assert.equal(arms.trigger(),false);
  assert.equal(arms.state.shots,count);
  assert.equal(arms.state.rifleCharge,charge);
  s.energy=100;
  for(let i=0;i<6;i++) {assert.ok(arms.trigger());arms.update(.33);}
  const remaining=s.energy;
  assert.equal(arms.trigger(),false);
  assert.equal(s.energy,remaining);
  arms.update(2.6);
  assert.ok(arms.trigger());
  s.receive('wrist');s.receive('drive');
  assert.ok(s.wristFactor<1 && s.driveFactor<1);
  while(!s.defeated)s.receive('chest');
  arms.update(2.6);
  assert.equal(arms.trigger(),false);
  flight.reset();
  assert.equal(flight.sortie,null);
  flight.update(1,{z:1});
  assert.ok(flight.velocity.length()>1);
});

test('one enemy ray stops on the player shield, an intercepting ally, or the escort ship',()=>{
  for(const recipient of ['ship','shield','ally']){
    const {flight,drill}=rig();
    drill.select('pod');
    const guard=recipient==='shield';
    flight.update(2,{shield:guard,hold:true});
    const front=new Vector3(0,0,-1), target=new Vector3(),towardEnemy=new Vector3();
    let pulses=0,hits=0,intercepts=0,shortBeams=0;
    for(let i=0;i<950;i++) {
      drill.model.getObjectByName('tagLens').getWorldPosition(towardEnemy).sub(target).normalize();
      flight.orientation.setFromUnitVectors(front,towardEnemy);
      flight.bodyOrigin.copy(target).addScaledVector(towardEnemy,9);
      if(!guard)flight.bodyOrigin.x+=25;
      drill.update(1/60,flight.position,(_origin,_direction,distance)=>{
        pulses++;
        if (distance===7) shortBeams++;
      },flight,()=>{},target,(origin,direction,distance)=>{
        assert.ok(origin.isVector3 && Math.abs(direction.length()-1)<.0001 && distance>7);
        if (recipient==='ally') {intercepts++;return 7;}
        hits++;
      });
    }
    assert.ok(pulses>0);
    assert.equal(pulses,drill.state.exposures);
    assert.equal(drill.state.enemyPoints,0);
    if (guard) {assert.equal(hits,0);assert.ok(flight.sortie.blocks>0);assert.equal(flight.sortie.hull,100);}
    else if(recipient==='ally') {assert.equal(hits,0);assert.ok(intercepts>0);assert.equal(shortBeams,intercepts);}
    else assert.ok(hits>0);
  }
});

test('regular sortie attackers continue past three real hits until the player hull is disabled',()=>{
  const {flight,drill}=rig();
  drill.select('pod');
  let keptFighting=false;
  for(let i=0;i<4500 && !drill.state.outcome;i++){
    drill.update(1/60,flight.position,()=>{},flight,()=>{});
    if(drill.state.enemyPoints===3 && !drill.state.outcome)keptFighting=true;
  }
  assert.ok(keptFighting);
  assert.ok(flight.sortie.defeated);
});

test('sortie launcher carries four rounds plus one reload, retaining empty state until a new sortie',()=>{
  const {flight,arms}=rig('remote');
  function advance(seconds) {
    for(let i=0;i<Math.ceil(seconds*60);i++){flight.update(1/60,{hold:true});arms.update(1/60);}
  }
  function equip(id) {
    assert.ok(arms.select(id));
    advance(3);
    assert.equal(arms.state.held,id);
  }
  function fireFour(){
    for(let i=0;i<4;i++){
      if(i)advance(.91);
      assert.ok(arms.trigger());
    }
  }
  equip('bazooka');
  assert.equal(flight.sortie.snapshot().bazookaReserve,4);
  fireFour();
  assert.equal(arms.state.rounds,0);
  assert.match(arms.state.status,/备用弹补装/);
  equip('rifle');
  advance(1);
  assert.equal(arms.state.rounds,4);
  assert.equal(flight.sortie.snapshot().bazookaReserve,0);
  equip('bazooka');
  fireFour();
  advance(4);
  equip('rifle');
  equip('bazooka');
  const left=flight.sortie.energy;
  assert.equal(arms.trigger(),false);
  assert.equal(arms.state.shots,8);
  assert.equal(arms.state.phase,'empty');
  assert.match(arms.lastNotice,/回库补给/);
  assert.equal(flight.sortie.energy,left);
  flight.reset();
  flight.sortie=new SortieSystems('remote');
  arms.reset('remote');
  assert.deepEqual([arms.state.rounds,flight.sortie.snapshot().bazookaReserve],[4,4]);
  flight.reset();
  arms.reset('remote');
  equip('bazooka');
  for(let set=0;set<2;set++){
    fireFour();advance(3.5);
    assert.equal(arms.state.rounds,4);
  }
});
