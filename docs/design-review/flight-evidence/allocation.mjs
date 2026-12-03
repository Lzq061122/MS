import {writeFileSync} from 'node:fs';
import {Vector3} from 'three';
import {Flight} from '../../../src/flight.js';
import {SortieSystems} from '../../../src/sortieSystems.js';
const dt=1/120,rad=180/Math.PI;
function machine(o={}){const f=new Flight(o);f.sortie=new SortieSystems('close');f.mountEquipment('close','rifle',[]);return f;}
const results={capacity:[],transients:[],steady:[]};
for(const ax of ['z','x','y'])for(const sign of [-1,1])for(const boost of [false,true]){
 const f=machine();f.update(dt,{[ax]:sign,boost});results.capacity.push({axis:ax,sign,boost,accel:f.acceleration.toArray(),main:f.propulsion.main.reduce((sum,p)=>sum+p.force,0),fuelFirstStep:100-f.sortie.fuel});
}
for(const assist of [true,false])for(const axis of ['yaw','pitch','roll']){
 const f=machine({ambacAssist:assist});if(axis!=='roll')f.aim(axis==='yaw'?-1.57:0,axis==='pitch'?-1.57:0);
 let peak=0,previous=0,record;
 const j={pitch:0,yaw:1,roll:2}[axis];
 for(let i=0;i<960;i++){
  const internal=f.body.shapeMomentum.clone(),oldH=f.worldMomentum.clone();
  f.update(dt,{align:axis!=='roll',roll:axis==='roll'?-1:0});const rate=f.angularVelocity.getComponent(j)*rad,change=rate-previous;
  if(Math.abs(change)>peak){
   peak=Math.abs(change);record={assist,axis,t:(i+1)*dt,oldRate:previous,newRate:rate,stepDeg:rate*dt,deltaInternal:f.body.shapeMomentum.clone().sub(internal).length(),deltaExternal:f.worldMomentum.clone().sub(oldH).length()};
  }previous=rate;
 }results.transients.push(record);
}
for(const assist of [true,false])for(const ctrl of ['back','X']){
 const f=machine({attitudeJets:assist});f.velocity.z=-20;f.update(dt,ctrl==='X'?{brake:true}:{z:-1,hold:true});results.steady.push({attitudeJets:assist,ctrl,firstAccel:f.acceleration.toArray(),ports:f.nozzles.filter(n=>n.force>1).map(n=>[n.id,n.force])});
}
writeFileSync(new URL('allocation.json',import.meta.url),JSON.stringify(results,null,2));
