import {NativeFlight,vec,rad,config,write,delta} from './runtime.mjs';
import {aid} from './assist.mjs';
import {interceptTime} from '../../../src/opticalLock.js';
import {createEnemyMotion} from '../../../src/enemyMotion.js';
const data={information:[],course:[],ownership:[],damage:[]},g=new NativeFlight(),h=.05;
// B uses two identified optical samples and the game's existing launcher preview.
// One sample provides a bearing for the rifle. No fabricated velocity for a newly seen tube target.
function info(first,last,now,carrier,muzzle,device){
 if(!last||last.source!=='optical'||now-last.time>.16)return null;
 const point=vec(...last.position),offset=point.clone().sub(muzzle);
 if(device==='rifle')return {point:point.toArray(),travel:0};
 if(!first||first.source!=='optical'||first.id!==last.id||last.time<=first.time||last.time-first.time>.25)return null;
 const change=point.clone().sub(vec(...first.position)).divideScalar(last.time-first.time);
 const motion=change.sub(carrier),t=interceptTime(offset,motion);
 if(t>7||!Number.isFinite(t))return null;
 return {point:point.addScaledVector(motion,t).toArray(),travel:t};
}
for(const ownSpeed of [0,8])for(const source of ['optical','wing','memory'])for(const id of ['rifle','bazooka']){
 const track=(time,x)=>({time,position:[x,0,-60],source,id:'fixture'});
 data.information.push({ownSpeed,source,id,marker:info(track(0,0),track(.125,1),.15,vec(ownSpeed,0,0),vec(1,0,-1),id)});
}
for(const id of ['ms','ma']){
 const a=createEnemyMotion(id),b=createEnemyMotion(id);let max=0,angle=0;const samples=[];
 for(let i=0;i<2400;i++){
  a.update(1/120,vec(0,0,0));b.update(1/120,vec(100,0,30));
  max=Math.max(max,a.position.distanceTo(b.position));angle=Math.max(angle,a.orientation.angleTo(b.orientation)/rad);
  if(i%120===0)samples.push([i/120,a.position.toArray(),b.position.toArray()]);
 }
 data.course.push({id,maxCourseDifference:max,maxFacingDifferenceDeg:angle,samples});
}
for(const kind of ['near','pass','cover','return','limit','wrist','switch','wing','memory','no-hand']){
 g.reset(config);const f=g.flight,mem={},intent=vec(0,0,-1),startQ=f.orientation.clone(),rows=[];
 for(let i=0;i<30;i++){
  const t=i*h,after=i>=10,muzzle=g.hull.muzzle(f,vec());
  if(kind==='wrist'&&i===10){f.sortie.receive('wrist');}
  const z=kind==='near'?8:60;
  const visible=!(kind==='cover'&&after||kind==='return'&&i>=10&&i<17);
  const source=after&&['wing','memory'].includes(kind)?kind:'optical';
  let angle=kind==='pass'&&after?4+(i-9)*2:kind==='limit'&&after?22:kind==='switch'&&after?-3:3;
  const point=muzzle.clone().add(vec(Math.sin(angle*rad)*z,0,-Math.cos(angle*rad)*z));
  const previousGun=f.weaponDirection.clone();
  const obs={source,age:.06,position:point.toArray(),id:kind==='switch'&&after?'next':'first'};
  const assist=aid({mode:'C',contact:obs,selected:true,now:t,muzzle,intent,forward:vec(0,0,-1).applyQuaternion(f.orientation),
   limited:f._armWorkspace.rightLimited,wrist:f.sortie.wristFactor,clear:visible,clutch:false,manual:kind!=='no-hand'&&i%3===0,dt:h,previous:mem});
  const mouse=delta(f.aimDirection,assist.direction,f.orientation);f.aim(mouse[0]*.0024,-mouse[1]*.0024);
  for(let j=0;j<6;j++)g.advance({hold:true});
  rows.push({t,source,visible,active:assist.engaged,bias:assist.gain,gunStep:previousGun.angleTo(f.weaponDirection)/rad,
   chestAngle:startQ.angleTo(f.orientation)/rad,chestMode:f.mode,shots:g.arms.state.shots,gunError:f.weaponDirection.angleTo(intent)/rad,
   eyeVsGun:point.clone().sub(g.sensorOffset.clone().applyQuaternion(f.orientation).add(f.bodyOrigin)).angleTo(point.clone().sub(muzzle))/rad});
 }
 data.ownership.push({kind,rows});
}
for(const part of ['shell','wrist','drive','chest']){
 g.reset(config);const s=g.flight.sortie;
 for(let i=0;i<3;i++){s.receive(part);data.damage.push({part,hits:i+1,hull:s.hull,wristFactor:s.wristFactor,driveFactor:s.driveFactor,reactor:s.reactor});}
}
write('boundaries.json',data);
