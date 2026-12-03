import fs from 'node:fs';
import {NativeFlight,vec,rad,config,place,move,delta,write,at} from './runtime.mjs';
import {aid} from './assist.mjs';
const game=new NativeFlight(),results=[],tracks=[],replays={};
const fixtures=[
  ['S1-stock','ms',null,0,0],['S1-close','ms',24,0,0],['S1-pass','ms',76,9,15],
  ['S1-safe','ms',235,0,0],['S3-front','ma',85,0,0],['S3-flank','ma',85,0,75],
  ['S3-drift','ma',145,-6,25],['S3-safe','ma',235,0,0]];
for(const [id,enemy,distance,drift,aspect] of fixtures){
 for(const pilot of ['still','coarse']){
  for(const mode of ['A','B','C','D']){
   let s=game.reset({...config,opponent:enemy}), f=game.flight;
   const target=game.range.drill.target.position.clone();
   if(distance!==null){
    const point=target.clone().add(vec(Math.sin(aspect*rad)*distance,-2,Math.cos(aspect*rad)*distance));
    f.orientation.setFromAxisAngle(vec(0,1,0),aspect*rad);
    const front=vec(0,0,-1).applyQuaternion(f.orientation);
    f.aimDirection.copy(front);f.weaponDirection.copy(front);f.bodyTarget.copy(front);
    place(f,point,vec(drift,0,0));s=game.snapshot(.05);
   }
   const start=f.position.clone(),last=start.clone(),intent=f.aimDirection.clone(),memory={};
   const history=[],enemyPath=[],frames=[];
   let len=0,visible=0,assisted=0,ready=0,within=0,hadOpportunity=0,oldHit=0,oldShot=0,slip=0;
   const initialDistance=s.distance,initialAngle=f.aimDirection.angleTo(target.clone().sub(start))*180/Math.PI;
   let initialAspect=null;
   for(let i=0;i<360&&!s.battleResult;i++){
    const time=i*.05, obs=s.track;
    if(i===0)initialAspect=vec(0,0,-1).applyQuaternion(game.range.drill.model.quaternion).angleTo(start.clone().sub(target))/rad;
    const fresh=obs?.source==='optical' && obs.age<=.16;
    const optical=fresh?vec(...obs.position):null;
    const muzzle=game.hull.muzzle(f,vec());
    const front=vec(0,0,-1).applyQuaternion(f.orientation);
    if(pilot==='coarse'&&fresh&&i%5===0){
     const bearing=optical.clone().sub(muzzle).normalize();
     // Same intermittent hand input model for each variant. It has measurable bias.
     bearing.applyAxisAngle(vec(0,1,0),(1.4+.6*Math.sin(time*2))*rad);
     intent.lerp(bearing,.60).normalize();
    }
    const clear=fresh && !game.range.coverBetween(muzzle,optical);
    const a=aid({mode,contact:{...obs,id:enemy},selected:true,now:s.time,muzzle,intent,forward:front,limited:f._armWorkspace.rightLimited,wrist:f.sortie.wristFactor,clear,manual:pilot==='coarse'&&fresh&&i%5===0,clutch:time%2.0<1.2,dt:.05,previous:memory});
    // For A preserve native continuous aim between manual corrections, including zero-input trials.
    const mouse=mode==='A'?(pilot==='coarse'&&fresh&&i%5===0?delta(f.aimDirection,intent,f.orientation):[0,0]):delta(f.aimDirection,a.direction,f.orientation);
    const commands=i===0&&mode==='A'?[['lock',null]]:[];
    const input={hold:id==='S1-stock'?false:true,trigger:true};
    if(id==='S1-stock'&&pilot==='still'&&i<90)frames.push({mouse,commands,control:input});
    const prevTime=s.time,sight=f.weaponDirection.clone();
    s=move(game,input,mouse,commands);
    const dt=s.time-prevTime;len+=f.position.distanceTo(last);last.copy(f.position);
    if(clear)visible+=dt;
    if(a.engaged)assisted+=dt;
    if(game.arms.state.phase==='ready' || s.shots>oldShot)ready+=dt;
    if(s.distance<=200)within+=dt;
    if(s.drill.warning>.18)hadOpportunity+=dt;
    const jump=sight.angleTo(f.weaponDirection)/rad;slip=Math.max(slip,jump);
    if(i%10===0)enemyPath.push(game.range.drill.target.position.toArray());
    if(s.shots!==oldShot||s.hits!==oldHit||i%10===0)history.push([s.time,s.shots,s.hits,s.drill.playerPoints,s.sortie.hull,obs?.source,a.engaged,+a.gain.toFixed(3),f.mode,s.distance]);
    oldHit=s.hits;oldShot=s.shots;
   }
   if(frames.length)replays[mode]=frames;
   const row={id,enemy,pilot,mode,initialDistance,initialAngle,initialEnemyAspect:initialAspect,initialSideSpeed:drift,
     t:s.time,result:s.battleResult||'horizon',score:s.drill.playerPoints,shots:s.shots,hits:s.hits,hitRate:s.shots?s.hits/s.shots:0,
     exposures:s.drill.exposures,incomingPoints:s.drill.enemyPoints,hullLost:100-s.sortie.hull,
     fuelUsed:100-s.sortie.fuel,energyLeft:s.sortie.energy,path:len,net:f.position.distanceTo(start),freshMuzzleClearS:visible,
     readyOrFiredS:ready,assistedS:assisted,within200S:within,warningS:hadOpportunity,maxGunStepDeg:slip,blocks:s.sortie.blocks,switches:0,
     reason:s.battleResult==='success'?'three tag points':s.battleResult||'18 s observation limit'};
   results.push(row);tracks.push({id,mode,pilot,history,enemyPath});
   console.log(id,pilot,mode,s.time,row.result,s.shots,s.hits);
  }
 }
}
write('bouts.json',results);write('replay-input.json',replays);
fs.writeFileSync(at('bout-events.jsonl'),tracks.map(x=>JSON.stringify(x)).join('\n')+'\n');