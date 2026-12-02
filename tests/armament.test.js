import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Line3, Quaternion, Scene, Vector3 } from 'three';
import { Armament } from '../src/armament.js';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EMITTER, FUNNEL_EXIT_HEIGHT, SABER_LENGTH } from '../src/armamentLayout.js';
import { createAirframe } from '../src/airframe.js';
import { Flight } from '../src/flight.js';
import { createRange } from '../src/range.js';

function rig(loadout='close'){
  const f=new Flight({attitudeJets:false,ambacAssist:false});
  const hull=createAirframe(new Group(),f);
  const range=createRange(new Scene());
  const arms=new Armament(f,range,hull);
  arms.reset(loadout);
  const tick=(seconds,input={hold:true})=>{
    for(let i=0;i<Math.ceil(seconds*90);i++){
      f.update(1/90,input);
      range.update(1/90,f);
      arms.update(1/90);
      hull.update(f);
    }
  };
  const aimAtMarker=()=>{
    const origin=new Vector3();
    for(let i=0;i<3;i++){
      f.aimDirection.copy(range.target.position).sub(hull.muzzle(f,origin)).normalize();
      tick(.78);
    }
  };
  return { f,hull,range,arms,tick,aimAtMarker };
}

test('rifle uses its real outlet, has six pulses per E-pack, and refills away from its page',()=>{
  const { arms,range,tick,aimAtMarker }=rig();
  aimAtMarker();
  for(let i=0;i<6;i++){
    assert.equal(arms.trigger(),true);
    assert.equal(arms.trigger(),false);
    tick(.33);
  }
  assert.equal(range.hits,6);
  assert.equal(arms.state.rifleCharge,0);
  assert.equal(arms.state.phase,'reloading');
  arms.select('saber');
  tick(2.7);
  arms.select('rifle');
  tick(.5);
  assert.equal(arms.state.rifleCharge,1);
  assert.equal(arms.state.held,'rifle');
});

test('blade sweeps with the shoulder; only the tether head scores and it returns',()=>{
  for(const id of ['saber','hammer']){
    const {f,hull,arms,range,tick}=rig();
    // Keep the original request through the release and the next item's grip.
    tick(2,{hold:true,twoHand:true});
    assert.equal(f.gripEngaged,true);
    arms.select(id);
    tick(3.5,{hold:true,twoHand:true});
    assert.equal(f.gripEngaged,false);
    assert.equal(arms.state.held,id);
    for(let i=0;i<3;i++)range.selectNext();
    tick(2);
    if(id==='hammer')range.target.position.copy(hull.meleeTip(f,false,5.8,new Vector3()));
    const start=f.orientation.clone(),mass=f.body.mass;
    assert.equal(arms.trigger(),true);
    let turn=0,reach=0,bladeLength=0;
    for(let j=0;j<160;j++){
      tick(1/90);
      turn=Math.max(turn,f.orientation.angleTo(start));
      reach=Math.max(reach,arms.state.hammerLength);
      bladeLength=Math.max(bladeLength,arms.state.saberLength);
    }
    assert.ok(turn>.001);
    assert.equal(f.velocity.length(),0);
    assert.equal(f.worldMomentum.length(),0);
    assert.equal(f.body.mass,mass);
    assert.equal(range.hits,1);
    if(id==='hammer')assert.ok(reach>1 && reach<10);
    else assert.equal(bladeLength,SABER_LENGTH);
    assert.equal(arms.state.hammerLength,0);
    assert.equal(arms.state.phase,'ready');
  }
});

test('during a sideways drift the first hammer sweep hits the path of its head and leaves the cord clear',()=>{
  function release(target) {
    const {f,hull,arms,range,tick}=rig();
    arms.select('hammer');
    tick(2.6);
    f.velocity.set(15,0,0);
    let contacts=0;
    range.sweep=(from,to)=>{
      if(!target)return null;
      const nearest=new Line3(from,to).closestPointToPoint(target,true,new Vector3());
      if(nearest.distanceTo(target)>.10)return null;
      contacts++;
      return true;
    };
    const initial=hull.meleeTip(f,false,0,new Vector3());
    assert.equal(arms.trigger(),true);
    const dt=1/30;
    f.update(dt,{hold:true});
    range.update(dt,f);
    arms.update(dt);
    const base=hull.muzzle(f,new Vector3());
    const tip=hull.meleeTip(f,false,f.body.hammerLength,new Vector3());
    return {initial,base,tip,contacts};
  }
  const {initial,base,tip}=release();
  const headPath=initial.clone().lerp(tip,.5);
  const cordOnly=base.clone().lerp(tip,.1);
  assert.equal(release(headPath).contacts,1);
  assert.equal(release(cordOnly).contacts,0);
});

test('a tube round travels from the real barrel, and its kick enters vehicle momentum',()=>{
  const { f,arms,range,tick,aimAtMarker }=rig('remote');
  arms.select('bazooka');tick(.6);
  aimAtMarker();
  const p=f.position.clone();
  assert.equal(arms.trigger(),true);
  assert.equal(arms.state.rounds,3);
  assert.equal(range.projectileCount,1);
  assert.equal(range.hits,0);
  assert.ok(f.velocity.dot(f.weaponDirection)<0);
  assert.ok(f.worldMomentum.length()>0);
  tick(.35);
  assert.equal(range.hits,0);
  tick(1.2);
  assert.equal(range.hits,1);
  assert.equal(range.projectileCount,0);
  assert.ok(f.position.distanceTo(p)>.1);
});

test('detachable units leave mass and rack, retain world poses across weapon switching, score and recharge',()=>{
  const {f,arms,range,hull,tick,aimAtMarker}=rig('remote');
  const total=f.body.mass;
  const back=new Vector3();
  arms.select('funnels');
  assert.equal(arms.trigger(),false);
  assert.equal(arms.commandRemote(),true);
  assert.equal(f.body.mass,total-660);
  tick(3);
  assert.ok(arms.state.units.every(u=>u.phase==='deployed'&&u.link));
  assert.ok(arms.state.units.every(u=>u.position.distanceTo(hull.funnelDock(u.id-1,f,back))>10));
  aimAtMarker();
  const actualStarts=[];
  const shoot=range.shoot;
  range.shoot=(p,d,color)=>{actualStarts.push(p.clone());return shoot(p,d,color);};
  assert.equal(arms.trigger(),true);
  assert.equal(range.hits,3);
  assert.equal(arms.state.shots,1);
  for(const unit of arms.state.units) {
    const fin=hull.root.getObjectByName('relayFin-'+unit.id);
    const slot=fin.localToWorld(new Vector3().fromArray(FUNNEL_EMITTER)).applyQuaternion(f.orientation).add(f.bodyOrigin);
    assert.ok(slot.distanceTo(actualStarts[unit.id-1])<1e-6);
  }
  arms.select('bazooka');tick(.7);
  assert.ok(arms.state.units.every(u=>u.phase==='deployed'&&u.energy<.8));
  assert.equal(arms.commandRemote(),true);
  tick(4);
  assert.equal(f.body.mass,total);
  assert.ok(arms.state.units.every(u=>u.phase==='docked'&&u.energy===1));
  assert.ok(arms.state.units.every(u=>u.position.distanceTo(hull.funnelDock(u.id-1,f,back))<1e-5));
});

test('carried mass changes acceleration without changing installed nozzle limits',()=>{
  const clean=new Flight();
  const f=new Flight();
  f.mountEquipment('remote','rifle',[true,true,true]);
  clean.update(.05,{z:1,boost:true});
  f.update(.05,{z:1,boost:true});
  assert.deepEqual(clean.nozzles.map(p=>[p.id,p.capacity]),f.nozzles.map(p=>[p.id,p.capacity]));
  const netForce=flight=>flight.nozzles.reduce((v,p)=>v.addScaledVector(p.direction,p.force),new Vector3());
  assert.ok(netForce(clean).distanceTo(netForce(f))<1e-6);
  assert.ok(netForce(f).divideScalar(f.body.mass).distanceTo(f.acceleration)<1e-8);
  assert.ok(f.acceleration.length()<clean.acceleration.length());
  assert.ok(f.nozzles.every(p=>p.force<=p.capacity+1e-7));
});

test('remote slots slew during departure, inhibit a misaligned volley, and face the rack before seating',()=>{
  const {f,arms,range,tick,hull}=rig('remote');
  arms.select('funnels');
  f.aim(.82,.12);tick(.5);
  arms.commandRemote();
  const previous=arms.state.units.map(u=>u.localRotation.clone());
  const step=()=>{
    tick(1/90);
    for(const [i,u] of arms.state.units.entries()){
      assert.ok(u.localRotation.angleTo(previous[i])<=1.9/90+1e-6,'one-frame orientation jump');
      previous[i].copy(u.localRotation);
    }
  };
  for(let i=0;i<300;i++)step();
  assert.ok(arms.state.units.every(u=>u.readyToFire&&u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)>.2));
  // Changing convergence depth from the distant marker to the close marker
  // moves all three requested directions without moving a single emitter.
  for(let i=0;i<3;i++)range.selectNext();
  assert.equal(arms.trigger(),false);
  assert.equal(arms.state.shots,0);
  assert.equal(arms.state.status,'校准指向中');
  for(let i=0;i<220;i++)step();
  const sent=[];
  range.shoot=(_,dir)=>{sent.push(dir.clone());return false;};
  assert.equal(arms.trigger(),true);
  for(const u of arms.state.units) {
    const fin=hull.root.getObjectByName('relayFin-'+u.id);
    const drawn=new Vector3(0,0,-1).applyQuaternion(fin.quaternion).applyQuaternion(f.orientation);
    assert.ok(sent[u.id-1].angleTo(drawn)<1e-6);
    assert.equal(u.readyToFire,false,'cooldown must remove unit from fire-ready count');
  }
  assert.equal(arms.commandRemote(),true);
  for(let i=0;i<360;i++)step();
  assert.ok(arms.state.units.every(u=>u.phase==='docked'&&u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-6));
});

test('the three units rise and slide back along the three sockets without rotating inside the rack',()=>{
  const {arms,tick}=rig('remote');
  const units=arms.state.units;
  const check=u=>{
    const [x,y,z]=FUNNEL_DOCKS[u.id-1];
    assert.ok(Math.abs(u.localPosition.x-x)<1e-6);
    assert.ok(Math.abs(u.localPosition.z-z)<1e-6);
    assert.ok(u.localPosition.y>=y-1e-6&&u.localPosition.y<=y+FUNNEL_EXIT_HEIGHT+1e-6);
    assert.ok(u.localRotation.angleTo(FUNNEL_DOCK_ROTATION)<1e-6);
  };
  arms.commandRemote();
  let exitSamples=0,entrySamples=0;
  for(let i=0;i<220;i++){
    tick(1/90);
    for(const u of units)if(u.phase==='launching'&&!u.gate){check(u);exitSamples++;}
  }
  assert.ok(units.every(u=>u.phase==='deployed'));
  arms.commandRemote();
  for(let i=0;i<300;i++){
    tick(1/90);
    for(const u of units)if(u.phase==='returning'&&u.gate){check(u);entrySamples++;}
  }
  assert.ok(units.every(u=>u.phase==='docked'||u.phase==='charging'));
  assert.ok(exitSamples>12&&entrySamples>12);
});

test('mid-sweep release retains the moving limbs’ angular momentum and does not kick the torso',()=>{
  const detached=rig('remote'),attached=rig('remote');
  for(const sim of [detached,attached]){
    sim.f.aim(.82,.12);
    sim.tick(8/90);
  }
  const {f,arms}=detached,original=f.body.shapeMomentum.length();
  assert.ok(original>12000,'release must be tested during a high-momentum arm movement');
  arms.commandRemote();
  assert.ok(f.body.shapeMomentum.length()>original*.95);
  const currentMomentum=f.angularVelocity.clone().applyMatrix3(f.body.inertia)
    .add(f.body.shapeMomentum).applyQuaternion(f.orientation);
  assert.ok(currentMomentum.distanceTo(f.worldMomentum)<1e-5);
  detached.tick(1/90);
  attached.tick(1/90);
  assert.ok(f.angularVelocity.distanceTo(attached.f.angularVelocity)<.005,'detachment creates a spurious rate step');
});

