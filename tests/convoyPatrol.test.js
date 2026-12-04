import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3,Quaternion,Scene,Triangle,Vector3 } from 'three';
import { createConvoyPatrol,PATROL_LANDMARKS } from '../src/convoyPatrol.js';
import { createRange } from '../src/range.js';
import { createPatrolScenery } from '../src/patrolScenery.js';
import { Flight } from '../src/flight.js';
import { SortieSystems } from '../src/sortieSystems.js';

const v=(...xyz)=>new Vector3(...xyz);
const mark=id=>v(...PATROL_LANDMARKS.find(site=>site.id===id).position);
function createPatrol(){
  const range=createRange(new Scene());
  range.setNavigationTraining(false);
  const scenery=createPatrolScenery(PATROL_LANDMARKS);
  range.setPatrolScenery(scenery);
  const mission=createConvoyPatrol(range);
  return {range,mission,scenery};
}

// Minimum world-space distance to a solid triangle. Broad-phase boxes only
// discard triangles that cannot reduce the current best distance.
function makeClearanceMeasure(roots){
  const meshes=[],nearest=v();
  for(const root of roots){
    root.updateMatrixWorld(true);
    root.traverse(mesh=>{
      if(!mesh.isMesh||mesh.userData.visualOnly)return;
      const g=mesh.geometry,xyz=g.attributes.position,ix=g.index,points=[];
      for(let i=0;i<xyz.count;i++)points.push(v().fromBufferAttribute(xyz,i).applyMatrix4(mesh.matrixWorld));
      const triangles=[];
      for(let i=0;i<(ix?.count??points.length);i+=3){
        const corners=[i,i+1,i+2].map(j=>points[ix?ix.getX(j):j]);
        triangles.push({face:new Triangle(...corners),box:new Box3().setFromPoints(corners)});
      }
      meshes.push({box:new Box3().setFromPoints(points),triangles});
    });
  }
  return (point,limit)=>{
    for(const mesh of meshes){
      if(mesh.box.distanceToPoint(point)>limit)continue;
      for(const {face,box} of mesh.triangles){
        if(box.distanceToPoint(point)>limit)continue;
        limit=Math.min(limit,face.closestPointToPoint(point,nearest).distanceTo(point));
      }
    }
    return limit;
  };
}

test('the convoy needs a moving escort, a visible signal and a steady return to berth',()=>{
  const {mission,range}=createPatrol();
  const flight={position:v(),velocity:v(),orientation:new Quaternion()};
  const dt=.2,sensor={origin:v(),direction:v()};
  const tick=()=>mission.update(dt,flight,sensor);
  for(let i=0;i<150;i++)tick();
  assert.equal(mission.snapshot().phase,'depart');
  flight.position.copy(mark('gate'));tick();
  for(let i=0;i<1500;i++)tick();
  assert.equal(mission.snapshot().phase,'escort');
  assert.ok(mission.snapshot().escorted<100);
  for(let i=0;i<700&&mission.snapshot().phase==='escort';i++){
    flight.position.fromArray(mission.snapshot().transport.position).add(v(0,20,0));tick();
  }
  const signal=v(...PATROL_LANDMARKS.find(site=>site.id==='distress').optical);
  sensor.origin.copy(signal).add(v(0,4,22));flight.position.copy(sensor.origin);
  sensor.direction.set(0,0,1);
  tick();assert.equal(mission.snapshot().phase,'search');
  sensor.direction.subVectors(signal,sensor.origin).normalize();
  const clear=range.coverBetween;range.coverBetween=()=>true;
  tick();assert.equal(mission.snapshot().phase,'search');
  range.coverBetween=clear;tick();
  assert.equal(mission.snapshot().scannedBy,'pilot');assert.equal(mission.snapshot().leg,2);
  mission.command('retreat');tick();
  assert.equal(mission.snapshot().outcome,'');
  flight.position.y+=80;tick();
  flight.position.set(0,80,0);tick();
  flight.position.set(0,0,0);flight.velocity.set(5,0,0);
  for(let i=0;i<5;i++)tick();
  assert.equal(mission.snapshot().outcome,'');
  flight.velocity.set(0,0,1.5);for(let i=0;i<5;i++)tick();
  assert.equal(mission.snapshot().outcome,'retreated');
});

test('ignoring the first ambush costs the actual freighter and closes its sortie',()=>{
  const {range,mission}=createPatrol();
  const flight={position:mark('gate'),velocity:v(),orientation:new Quaternion()};
  const dt=.2;
  let state=mission.snapshot();
  for(let time=0;time<500&&!state.outcome;time+=dt){
    if(state.phase==='escort')flight.position.fromArray(state.transport.position).add(v(0,18,0));
    if(state.phase==='search'&&state.order!=='search')mission.command('search');
    range.update(dt,flight);mission.update(dt,flight);state=mission.snapshot();
  }
  assert.equal(state.threat.id,'pod');assert.equal(state.threat.playerHits,0);
  assert.equal(state.transport.hp,0);assert.equal(state.outcome,'failure');
  assert.equal(mission.command('retreat'),false);assert.equal(range.drill.state,null);
});

for(const bypass of [true,false])test('a fueled, hull-clear sortie can finish by '+(bypass?'bypassing':'repelling')+' the patrol boat',(t)=>{
  const {range,mission,scenery}=createPatrol();
  const measure=makeClearanceMeasure([range.visualModels.site,scenery]);
  const flight=new Flight();
  flight.mountEquipment('close','rifle',[]);
  flight.sortie=new SortieSystems('close');
  const dt=.2,goal=v(),ship=v(),wanted=v(),world=v(),inverse=new Quaternion(),target=v(),aim=v();
  const raids=new Set(),scans=new Set();
  const input={hold:true};
  let time=0,lastShot=-10,minFuel=100,minCenter=35,largestStep=0,boatHit=false;
  let state=mission.snapshot();
  const lastShip=v(...state.transport.position);
  for(;time<900&&!state.outcome;time+=dt){
    const {phase,threat}=state;
    ship.fromArray(state.transport.position);
    goal.fromArray(state.navigation.position);
    wanted.set(0,0,0);
    if(phase==='escort')wanted.fromArray(state.transport.velocity);
    if(phase==='search'){
      scans.add(state.leg);
      if(state.order!=='search')mission.command('search');
      goal.copy(ship).add(v(-20,14,0));
    }else if(phase==='engage'){
      raids.add(threat.id);
      if(threat.id==='pod'||!bypass){
        goal.copy(ship).add(v(-20,14,0));
        if(threat.id==='boat'&&threat.enemyHits>0)boatHit=true;
        if(time-lastShot>2&&(threat.id==='pod'||boatHit)){
          range.drill.syncContact();
          range.drill.model.getObjectByName(threat.id==='pod'?'短圆压力舱':'长脊承载体').getWorldPosition(target);
          if(range.shoot(flight.position,aim.subVectors(target,flight.position))){
            flight.sortie.spendShot('rifle');lastShot=time;
          }
        }
      }else{
        if(state.order!=='cover')mission.command('cover');
        goal.sub(ship).clampLength(0,30).add(ship);goal.y+=7;
        wanted.fromArray(state.transport.velocity);
      }
    }
    world.subVectors(goal,flight.position).multiplyScalar(.45);
    wanted.add(world).clampLength(0,18).sub(flight.velocity);
    wanted.applyQuaternion(inverse.copy(flight.orientation).invert());
    input.x=wanted.x/3.3;input.y=wanted.y/3;input.z=-wanted.z/(wanted.z<0?8:2.7);
    flight.update(dt,input);range.update(dt,flight);mission.update(dt,flight);
    state=mission.snapshot();minFuel=Math.min(minFuel,flight.sortie.fuel);
    ship.fromArray(state.transport.position);
    largestStep=Math.max(largestStep,ship.distanceTo(lastShip));lastShip.copy(ship);
    minCenter=measure(ship,minCenter);
  }
  // The sphere encloses a 17 x 7.4 x 4.6 m hull at every angle. Half a
  // sampling interval covers all positions between the two sample centers.
  const clearance=minCenter-largestStep/2-Math.hypot(8.5,3.7,2.3);
  t.diagnostic(JSON.stringify({seconds:Math.round(time),meters:Math.round(state.escorted),fuelPercent:Math.round(minFuel),shipHp:state.transport.hp,hullClearance:clearance.toFixed(2)}));
  assert.equal(state.outcome,'success',JSON.stringify({phase:state.phase,leg:state.leg,fuel:minFuel,ship:state.transport.position,pilot:flight.position.toArray()}));
  assert.ok(time>=600&&time<=900);assert.ok(minFuel>10);assert.ok(state.escorted>5800);
  assert.deepEqual([...raids],['pod','boat']);assert.deepEqual([...scans],[1,2,5]);
  assert.ok(clearance>=17);assert.equal(state.scannedBy,'wing');assert.equal(state.bypassed,bypass);
  if(!bypass)assert.equal(boatHit,true);
  assert.equal(state.progress,1);assert.equal(state.delivered,true);
});
