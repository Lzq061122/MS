// A shadow adjudication runs on the actual custom-match hit mesh. Use a fixed 18 s horizon.
// Original drill.hit is deliberately suppressed in this sandbox, removing tag immunity,
// score victory and tag interruption together. Enemy steering, emitters and player physics stay live.
import {NativeFlight,vec,config,move,write} from './runtime.mjs';
const g=new NativeFlight(),results=[];
for(const enemy of ['ms','ma'])for(const drift of [false,true])for(const startFire of [0,.4])for(const rule of ['original','parts']){
 g.reset({...config,opponent:enemy});const drill=g.range.drill,old=drill.hit;
 const events=[],state={chest:0,wrist:0,drive:0};
 drill.hit=function(mesh,device){
  let part='shell';
  if(mesh.parent?.name==='rightArm wrist'||mesh.parent?.name==='tagLens')part='wrist';
  else if(/^(背主喷口|背包|主推)/.test(mesh.name))part='drive';
  else if(/^(斜肩胸甲|胸口导热百叶|驾驶胸舱中央检修舌|胸部承力芯)/.test(mesh.name))part='chest';
  if(part!=='shell')state[part]++;
  events.push({t:g.clock,part,mesh:mesh.name,device});
  if(rule==='original')old(mesh,device);
 };
 let s,start=g.flight.position.clone(),last=start.clone(),path=0;
 try{
  for(let i=0;i<360;i++){
   s=move(g,{x:Number(drift&&i<36),trigger:i*.05>=startFire},[0,0],i?[]:[['lock',null]]);
   path+=g.flight.position.distanceTo(last);last.copy(g.flight.position);
   if(s.battleResult||rule==='parts'&&(state.chest>=2 || state.wrist>=2 && state.drive>=2))break;
  }
 }finally{drill.hit=old;}
 results.push({enemy,drift,startFire,rule,result:s.battleResult||(state.chest>=2||state.wrist>=2&&state.drive>=2?'fixture-disable':'18s horizon'),t:s.time,state,shots:s.shots,hits:s.hits,hullLost:100-s.sortie.hull,exposures:s.drill.exposures,fuelUsed:100-s.sortie.fuel,path,events});
}
write('contact-replay.json',results);