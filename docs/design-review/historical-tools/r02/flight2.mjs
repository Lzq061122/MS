import {Flight} from '../../../../src/flight.js';
import {SortieSystems} from '../../../../src/sortieSystems.js';
const h=1/120,rad=180/Math.PI,rd=x=>Math.round(x*1000)/1000;
function machine(assist={},equip='close'){let f=new Flight(assist);f.sortie=new SortieSystems(equip);f.mountEquipment(equip,'rifle',equip==='remote'?[true,true,true]:[]);return f}
for(const equip of ['close','remote'])for(const axis of ['z','x'])for(const boost of [false,true]){
 let f=machine({},equip),v={ [axis]:1,boost },t=0;while(f.velocity.length()<20&&t<30){f.update(h,v);t+=h}
 const coast=f.position.clone(),v0=f.velocity.clone();for(let i=0;i<120;i++)f.update(h);
 let p=f.position.clone(),bt=0;while(f.velocity.length()>.05&&bt<30){f.update(h,{brake:true,boost});bt+=h}
 console.log('LINEAR',JSON.stringify({equip,axis,boost,mass:f.body.mass,accelTime:rd(t),reached:rd(v0.length()),coast1s:rd(coast.distanceTo(p)),stopTime:rd(bt),stopDistance:rd(f.position.distanceTo(p)),fuel:rd(f.sortie.fuel)}))
}
for(const [mode,params] of Object.entries({both:{},jets:{ambacAssist:false},limbs:{attitudeJets:false}})){
 for(const deg of [15,180]){
 const f=machine(params);f.aim(deg/rad,0);let pass=null,settle=null,peak=0,sec1,spent5;for(let i=1;i<=3600;i++){f.update(h,{align:true});let err=f.aimDirection.clone().set(0,0,-1).applyQuaternion(f.orientation).angleTo(f.aimDirection)*rad;
 peak=Math.max(peak,deg-err);if(i===120)sec1=deg-err;if(i===600)spent5=100-f.sortie.fuel;if(pass===null&&err<=5)pass=i*h;if(settle===null&&err<=1&&f.angularVelocity.length()<.02)settle=i*h}
 console.log('TURN',JSON.stringify({mode,deg,angle1:rd(sec1),maxProgress:rd(peak),first5:pass===null?null:rd(pass),firstSettled:settle===null?null:rd(settle),fuel5:rd(spent5),H:rd(f.worldMomentum.length())}))
 }
 const f=machine(params);let previous=0,sum=0,times={};for(let i=1;i<=3600;i++){
 f.update(h,{roll:1});let up=f.position.clone().set(0,1,0).applyQuaternion(f.orientation),a=Math.atan2(up.x,up.y),d=a-previous; if(d>Math.PI)d-=Math.PI*2;if(d< -Math.PI)d+=Math.PI*2;sum+=d;previous=a;
 for(const n of [90,180,360])if(times[n]===undefined&&Math.abs(sum)*rad>=n)times[n]=rd(i*h)
 }console.log('ROLL',JSON.stringify({mode,times,total30:rd(sum*rad)}))
}
for(const mode of ['both','jets','limbs']){
 const f=machine(mode==='jets'?{ambacAssist:false}:mode==='limbs'?{attitudeJets:false}:{});
 f.aim(Math.PI,0);let first=null,stable=null,run=0;for(let i=1;i<=3600;i++){
 f.update(h,{align:true});let err=f.position.clone().set(0,0,-1).applyQuaternion(f.orientation).angleTo(f.aimDirection)*rad;
 if(err<=1&&f.angularVelocity.length()<.02){if(!run)first=i*h;run++;if(run>=60&&stable===null)stable=first;}else run=0;
 } console.log('SUSTAINED',mode,stable===null?'not in 30 seconds':rd(stable));
}
{let f=machine();f.sortie=null;for(let i=0;i<7200;i++)f.update(h,{z:1});console.log('FREE W 60 seconds',rd(f.velocity.length()));}
