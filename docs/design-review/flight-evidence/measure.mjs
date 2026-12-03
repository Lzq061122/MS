// Run with node from any directory. Modules are those imported by the Godot worker.
import {writeFileSync} from 'node:fs';
import {Vector3, Group, Scene} from 'three';
import {Flight} from '../../../src/flight.js';
import {SortieSystems} from '../../../src/sortieSystems.js';
import {Armament} from '../../../src/armament.js';
import {createAirframe} from '../../../src/airframe.js';
import {createRange} from '../../../src/range.js';
const dt=1/120, deg=180/Math.PI, front=new Vector3(0,0,-1);
const round=x=>Number(x.toFixed(5)), vec=v=>v.toArray().map(round);
const data={configurations:{}, ports:[], runs:{}, angularPeaks:{}, conservation:[], wrist:[]};
const samples=['run,t,x,y,z,vx,vy,vz,speed,yaw,pitch,omega_x,omega_y,omega_z,aim_error_deg,fuel,energy,shape_H,external_H'];
const save=(name,text)=>writeFileSync(new URL(name,import.meta.url),text);
function machine(options={},loadout='close',held='rifle',docked=true){
 const f=new Flight(options);f.sortie=new SortieSystems(loadout);
 f.mountEquipment(loadout,held,loadout==='remote'?[docked,docked,docked]:[]);return f;
}
function props(f){return {mass:f.body.mass,center:vec(f.body.center),inertiaColumnMajor:f.body.inertia.elements.map(round)};}
const bodyConfigs={'bare':new Flight(),'close/rifle':machine(),'close/saber':machine({},'close','saber'),'close/hammer':machine({},'close','hammer'),'remote/rifle':machine({},'remote'),'remote/bazooka':machine({},'remote','bazooka'),'remote/off-rack':machine({},'remote','rifle',false)};
for(const [k,f] of Object.entries(bodyConfigs)) data.configurations[k]=props(f);
const depleted=machine({},'remote');depleted.sortie.fuel=0;depleted.sortie.energy=0;depleted.sortie.bazookaReserve=0;
data.configurations['remote/empty-ledgers']=props(depleted);
data.ports=machine().nozzles.map(p=>({id:p.id,label:p.label,position:vec(p.position),forceAxis:vec(p.direction),exhaust:vec(p.exhaust),normal_N:round(p.capacity/1.9),boost_N:round(p.capacity)}));
function forward(f){return front.clone().applyQuaternion(f.orientation);}
function error(f){return forward(f).angleTo(f.aimDirection)*deg;}
function record(name,i,f){
 const nose=forward(f);
 samples.push([name,round(i*dt),...vec(f.position),...vec(f.velocity),round(f.velocity.length()),round(Math.atan2(nose.x,-nose.z)*deg),round(Math.asin(nose.y)*deg),...vec(f.angularVelocity),round(error(f)),round(f.sortie.fuel),round(f.sortie.energy),round(f.body.shapeMomentum.length()),round(f.worldMomentum.length())].join(','));
}
function run(name,f,control,finish,limit=35,after=()=>{}){
 const start=f.position.clone(),fuel=f.sortie.fuel,energy=f.sortie.energy;let i=0,minSpeed=Infinity,maxSpeed=0,maxAccel=0,omega=0;
 record(name,0,f);
 while(i<Math.round(limit/dt)){
  f.update(dt,control(i*dt,f));i++;after(f,i);
  minSpeed=Math.min(minSpeed,f.velocity.length());maxSpeed=Math.max(maxSpeed,f.velocity.length());maxAccel=Math.max(maxAccel,f.acceleration.length());omega=Math.max(omega,f.angularVelocity.length());
  if(i%12===0)record(name,i,f);
  if(finish(f,i*dt))break;
 }
 if(i%12)record(name,i,f);
 const r={t:round(i*dt),delta:vec(f.position.clone().sub(start)),speed:round(f.velocity.length()),minSpeed:round(minSpeed),maxSpeed:round(maxSpeed),peakAccel:round(maxAccel),peakOmega:round(omega*deg),err:round(error(f)),fuel:round(fuel-f.sortie.fuel),energyNet:round(energy-f.sortie.energy)};
 data.runs[name]=r;return r;
}
for(const [key,sign] of [['z',1],['z',-1],['x',1],['x',-1],['y',1],['y',-1]]){
 for(const speed of [10,20,40]){
  run('acc-'+key+'-'+sign+'-'+speed,machine(),()=>({[key]:sign}),f=>f.velocity.length()>=speed);
 }
}
for(const speed of [10,20,40]){
 for(const kind of ['back','X','jets-X','flip','flip-X','reverse']){
  const f=machine(kind==='jets-X'?{ambacAssist:false}:{}); f.velocity.set(0,0,-speed);
  const flip=kind.startsWith('flip');if(flip)f.aim(Math.PI,0);
  let phase=0,turnTime=0,matchSpeed=0;
  const start=f.position.clone();
  const r=run(kind+'-'+speed,f,(t,f)=>{
   if(flip){
    if(phase===0&&error(f)<=5){phase=1;turnTime=t;}
    if(phase===1&&f.velocity.z>=-.02){phase=2;matchSpeed=f.velocity.length();}
    return phase===0?{align:true}:phase===1?{align:true,z:1}:{align:true,brake:true};
   }
   return kind==='X'||kind==='jets-X'?{brake:true}:{z:-1,hold:true};
  },(f)=>kind==='reverse'?f.velocity.z>=speed:flip?(kind==='flip'?phase===2:phase===2&&f.velocity.length()<.05):f.velocity.length()<.05,60);
  if(flip){r.turnTime=round(turnTime);r.residualAtLongitudinalZero=round(matchSpeed);}
 }
}
for(const mode of ['limbs','jets','both','wrist-hit','shield','remote-rifle','bazooka','exchange']){
 for(const a of [15,90,180]){
  const remote=['remote-rifle','bazooka','exchange'].includes(mode);
  const f=machine({ambacAssist:mode!=='jets',attitudeJets:mode!=='limbs'},remote?'remote':'close',mode==='bazooka'?'bazooka':'rifle');
  if(mode==='wrist-hit')f.sortie.receive('wrist');
  let arms=null;
  if(mode==='exchange'){const hull=createAirframe(new Group(),f);arms=new Armament(f,createRange(new Scene()),hull);arms.reset('remote');arms.select('bazooka');}
  f.aim(a/deg,0);let first5=null,stable=null,consecutive=0,err1=null,fuel5=null,maxH=0;
  const r=run('yaw-'+mode+'-'+a,f,()=>({align:true,shield:mode==='shield'}),()=>false,12,(f,i)=>{
   arms?.update(dt);
   const e=error(f);if(e<=5&&first5===null)first5=round(i*dt);
   consecutive=e<=1&&f.angularVelocity.length()<.02?consecutive+1:0;if(consecutive===60&&stable===null)stable=round((i-59)*dt);
   if(i===120)err1=round(e);if(i===600)fuel5=round(100-f.sortie.fuel);maxH=Math.max(maxH,f.worldMomentum.length());
  });Object.assign(r,{first5,stable,err1,fuel5,maxWorldH:round(maxH)});
 }
}
for(const boost of [false,true])for(const axis of ['yaw','pitch','roll'])for(const sign of [-1,1]){
 const f=machine();if(axis!=='roll')f.aim(axis==='yaw'?sign*1.57:0,axis==='pitch'?sign*1.57:0);
 const j={pitch:0,yaw:1,roll:2}[axis];let last=0,alpha=0,rate=0,integral=0,t90=null,t180=null;
 const r=run('axis-'+axis+'-'+sign+'-'+boost,f,()=>({align:axis!=='roll',roll:axis==='roll'?sign:0,boost}),()=>false,8,(f,i)=>{
  const v=f.angularVelocity.getComponent(j);alpha=Math.max(alpha,Math.abs(v-last)/dt);last=v;rate=Math.max(rate,Math.abs(v));integral+=v*dt;
  if(axis==='roll'&&Math.abs(integral)*deg>=90&&t90===null)t90=round(i*dt);
  if(axis==='roll'&&Math.abs(integral)*deg>=180&&t180===null)t180=round(i*dt);
 });data.angularPeaks[axis+' '+sign+' boost='+boost]={deg_s2:round(alpha*deg),deg_s:round(rate*deg),t90,t180};
}
for(const hits of [0,1,2]){
 const f=machine();for(let i=0;i<hits;i++)f.sortie.receive('wrist');f.aim(12/deg,0);
 let first=null;const r=run('wrist-step-'+hits,f,()=>({hold:true}),()=>false,1,(f,i)=>{
  const e=f.weaponDirection.angleTo(f.aimDirection)*deg;if(e<1&&first===null)first=round(i*dt);
  if([1,6,12,24,60,120].includes(i))data.wrist.push({hits,t:round(i*dt),error:round(e),wrist:vec(f.body.wrist),chest:round(forward(f).angleTo(front)*deg)});
 });r.firstGunWithin1=first;r.wristFactor=f.sortie.wristFactor;
}
for(const speed of [0,5,12,20]){
 const f=machine(),hull=createAirframe(new Group(),f),range=createRange(new Scene()),arms=new Armament(f,range,hull);
 range.reset('pod','station');arms.reset('close');f.velocity.x=speed;
 // Track the visible practice target with manual desired bearing; no OpticalLock.
 let shots=0,squared=0;const r=run('track-'+speed,f,(t,f)=>{
  const muzzle=hull.muzzle(f,new Vector3());f.aimDirection.copy(range.target.position).sub(muzzle).normalize();return {};
 },()=>false,6,(f,i)=>{range.update(dt,f);arms.update(dt);hull.update(f);if(i%60===0&&arms.trigger())shots++;
 squared+=(f.weaponDirection.angleTo(f.aimDirection)*deg)**2;});Object.assign(r,{shots,hits:range.hits,rmsGunError:round(Math.sqrt(squared/720))});
}
{const f=machine();f.aim(90/deg,0);run('compound',f,()=>({x:1,z:1,align:true,roll:1}),()=>false,4);}
for(const n of [1,10,40]){
 const f=machine({attitudeJets:false,ambacAssist:false});let peakH=0,peakInternal=0,peakTurn=0;
 for(let k=0;k<n;k++)for(const angle of [12,0]){f.aimDirection.copy(front).applyAxisAngle(new Vector3(0,1,0),angle/deg);
 for(let i=0;i<240;i++){f.update(dt,{hold:true});peakH=Math.max(peakH,f.worldMomentum.length());peakInternal=Math.max(peakInternal,f.body.shapeMomentum.length());peakTurn=Math.max(peakTurn,forward(f).angleTo(front)*deg);}}
 data.conservation.push({cycles:n,peakWorld:round(peakH),peakInternal:round(peakInternal),peakTurn:round(peakTurn),finalHeadingError:round(forward(f).angleTo(front)*deg),finalOmega:round(f.angularVelocity.length()),fuel:round(100-f.sortie.fuel)});
}
save('measurements.json',JSON.stringify(data,null,2)+'\n');save('curves.csv',samples.join('\n')+'\n');
