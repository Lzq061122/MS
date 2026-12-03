import {readFileSync,writeFileSync} from 'node:fs';
import {Vector3,Quaternion} from 'three';
import {Flight} from '../../../src/flight.js';
import {SortieSystems} from '../../../src/sortieSystems.js';
const get=name=>new URL(name,import.meta.url);
const frames=JSON.parse(readFileSync(get('frames.json')));
const v=a=>new Vector3(...a);
const results={};
for(const [name,offset,drive,fuel,boost] of [['combat',null,100,97,false],['escort',null,100,98,false],['ship-relative','ship',100,98,false],['combat-relative','contact',100,97,false],['drive-damaged',null,65,97,false],['boost',null,100,97,true],['dry',null,100,.1,false],['mixed-reverse','reverse',100,97,false]]){
  const s=frames[name==='escort'||offset==='ship'?'escort':'combat'];
  const f=new Flight();f.sortie=new SortieSystems('close');f.mountEquipment('close','rifle',[]);
  f.orientation.copy(new Quaternion(...s.body[1]).normalize());
  f.velocity.copy(v(s.velocity));if(offset==='ship')f.velocity.sub(v(s.mission.transport.velocity));
  if(offset==='contact'){
    const old=frames.prior;
    const sampleDt=(s.time-s.track.age)-(old.time-old.track.age);
    f.velocity.sub(v(s.track.position).sub(v(old.track.position)).divideScalar(sampleDt));
  }
  if(offset==='reverse')f.velocity.set(-9,6,12);
  f.sortie.drive=drive;f.sortie.fuel=fuel;
  const initial=f.velocity.clone(),speed=initial.length(),unit=initial.clone().normalize().applyQuaternion(f.orientation.clone().invert());
  const k=34050/f.body.mass*(boost?1.9:1)*f.sortie.driveFactor;
  const maxAlong=Math.min(...[3.3,3,unit.z>0?8:2.7].map((acc,i)=>Math.abs(unit.getComponent(i))<1e-8?Infinity:acc*k/Math.abs(unit.getComponent(i))));
  const row={speed,axisDecel:maxAlong,predicted_s:speed/maxAlong,predicted_m:speed*speed/(2*maxAlong),initial:f.velocity.toArray()};
  f.aimDirection.set(0,0,-1).applyQuaternion(f.orientation);
  const start=f.position.clone();let i=0;
  for(;i<60*120&&f.velocity.length()>.05;i++) f.update(1/120,{brake:true,hold:true,boost});
  Object.assign(row,{stopped:f.velocity.length()<=.05,measured_s:i/120,measured_m:f.position.distanceTo(start),residual:f.velocity.length(),fuelUsed:fuel-f.sortie.fuel});
  results[name]=row;
}
function pass(rel,ownMinusOther){
 const speed=ownMinusOther.length(),closing=ownMinusOther.dot(rel.clone().normalize());
 const t=speed<1e-5?null:Math.max(0,ownMinusOther.dot(rel)/speed**2);
 return {range:rel.length(),relativeVelocity:ownMinusOther.toArray(),relativeSpeed:speed,closing,t,d:t===null?null:rel.clone().addScaledVector(ownMinusOther,-t).length()};
}
const a=frames.prior,b=frames.combat;
const interval=(b.time-b.track.age)-(a.time-a.track.age);
const estimate=v(b.track.position).sub(v(a.track.position)).divideScalar(interval);
const station=b.track.age;
results.contact={delta_t:interval,targetEstimatedVelocity:estimate.toArray(),...pass(v(b.track.position).addScaledVector(estimate,station).sub(v(b.sensor)),v(b.velocity).sub(estimate))};
const s=frames.escort,ship=s.mission.transport;
results.ship=pass(v(ship.position).sub(v(s.sensor)),v(s.velocity).sub(v(ship.velocity)));
writeFileSync(get('prediction.json'),JSON.stringify(results,null,2)+'\n');
