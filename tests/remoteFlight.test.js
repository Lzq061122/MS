import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Group,Scene} from 'three';
import {Flight} from '../src/flight.js';
import {Armament} from '../src/armament.js';
import {SortieSystems} from '../src/sortieSystems.js';
import {createRange} from '../src/range.js';
import {createAirframe} from '../src/airframe.js';

function exercise(){
 const f=new Flight(),range=createRange(new Scene());
 const hull=createAirframe(new Group(),f),arms=new Armament(f,range,hull);
 arms.reset('remote');f.sortie=new SortieSystems('remote');arms.knownAimDepth=65;
 const mark=[0,3,-55],fired=[];
 let closed=false;
 const real=range.travelClear;
 range.travelClear=(a,b,p)=>!(closed&&b.z < -45)&&real(a,b,p);
 range.shoot=(p,dir)=>{fired.push({p:p.clone(),dir:dir.clone()});return true;};
 Object.defineProperty(range,'target',{get(){throw new Error('Controller queried a hidden target');}});
 arms.commandRemote(19);
 function step(seconds,{id=19,source='optical',position=mark,locked=true,done=false}={}){
  for(let i=0;i<Math.ceil(seconds*120);i++){
   arms.remote.observe(id,{source,position,age:.04},locked,done);
   f.update(1/120,{hold:true});arms.update(1/120);
  }
 }
 return {arms,f,fired,step,close:()=>{closed=true;}};
}

test('a locked release fires from detached emitters without a trigger and pays each cost',()=>{
 const {arms,f,fired,step}=exercise();step(3);
 assert.ok(fired.length>=3);
 assert.ok(arms.state.units.every(u=>u.fireCount>=1));
 assert.ok(fired.every(s=>s.p.length()>8&&Math.abs(s.dir.length()-1)<1e-8));
 assert.equal(arms.state.shots,fired.length);
 assert.ok(f.sortie.energy<100);
 assert.ok(arms.state.units.every(u=>u.energy<.8));
});
test('cover, stale reports and target changes cannot grant a free shot',()=>{
 for(const reason of ['cover','memory','wing','change','done','unlock']){
  const {arms,fired,step,close}=exercise();
  step(.8);
  if(reason==='cover')close();
  const opt={source:['wing','memory'].includes(reason)?reason:'optical',position:[0,3,-55],
   id:reason==='change'?20:19,done:reason==='done',locked:reason!=='unlock'};
  step(4,opt);
  assert.equal(fired.length,0,reason);
  if(reason!=='cover')assert.ok(arms.state.units.every(u=>['charging','docked'].includes(u.phase)),reason);
 }
});
test('loss of link, low unit power and manual recall recover each attachment',()=>{
 for(const reason of ['link','energy','manual']){
  const {arms,fired,step}=exercise();step(2.5);
  if(reason==='link')arms.state.units.forEach(u=>u.position.x+=60);
  if(reason==='energy')arms.state.units.forEach(u=>u.energy=.1);
  if(reason==='manual')arms.commandRemote();
  const count=fired.length;
  step(12);
  assert.equal(count,fired.length,reason);
  assert.ok(arms.state.units.every(u=>u.phase==='docked'),reason);
 }
});