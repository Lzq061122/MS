import {NativeFlight,vec,config,rad,delta,write} from './runtime.mjs';
import {aid} from './assist.mjs';
const g=new NativeFlight(),results=[];
for(const yaw of [7.5,8.5,9.5,11])for(const hold of [false,true])for(const mode of ['B','C']){
 g.reset(config);const f=g.flight,mem={},q=f.orientation.clone(),rows=[];
 const intent=vec(Math.sin(yaw*rad),0,-Math.cos(yaw*rad)),look=yaw+2;
 for(let i=0;i<50;i++){
  const muzzle=g.hull.muzzle(f,vec()),point=muzzle.clone().add(vec(60*Math.sin(look*rad),0,-60*Math.cos(look*rad)));
  const a=aid({mode,contact:{source:'optical',age:0,id:'fixture',position:point.toArray()},selected:true,now:i*.05,muzzle,intent,
   forward:vec(0,0,-1).applyQuaternion(f.orientation),limited:f._armWorkspace.rightLimited,wrist:1,clear:true,clutch:false,manual:i%4===0,dt:.05,previous:mem});
  const d=delta(f.aimDirection,a.direction,f.orientation);f.aim(d[0]*.0024,-d[1]*.0024);
  for(let j=0;j<6;j++)g.advance({hold});
  rows.push({t:(i+1)*.05,mode:f.mode,bias:a.gain,chestDeg:q.angleTo(f.orientation)/rad});
 }
 results.push({yaw,hold,mode,firstFollow:rows.find(x=>x.mode==='FOLLOW')?.t??null,maxAngle:Math.max(...rows.map(x=>x.chestDeg)),rows});
}
write('chest.json',results);