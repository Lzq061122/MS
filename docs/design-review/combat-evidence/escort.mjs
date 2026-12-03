import {NativeFlight,vec,config,move,delta,write} from './runtime.mjs';
const g=new NativeFlight(),rows=[],traces=[];
for(const tactic of ['chase','guard','guard-wing'])for(const defer of [0,8]){
 let s=g.reset({...config,mode:'escort',route:'short',map:'reef',wingman:true});
 let last=g.flight.position.clone(),path=0,entry=null,stop=null,far=0,history=[],order='',assists=0,windows=0;
 let lastSeen=null,fireTime=0,engageTick=0,enemyHit=0,points=0,maxSeparation=0;
 for(let i=0;i<1600;i++){
  const m=s.mission,f=g.flight,ship=vec(...m.transport.position),near=ship.distanceTo(f.position);
  let goal=vec(...m.navigation.position),cmd=[],mouse=[0,0],trigger=false,desiredOrder=m.phase==='search'?'search':'follow';
  if(m.phase==='engage'){
   entry??={t:s.time,path,fuel:s.sortie.fuel,hull:s.sortie.hull,hp:m.transport.hp,shot:s.shots,hits:s.hits};
   if(s.track?.source==='optical'&&s.track.age<=.16)lastSeen=vec(...s.track.position);
   desiredOrder=tactic==='guard-wing'?'cover':'follow';
   goal=tactic==='chase'&&lastSeen?lastSeen.clone().add(vec(0,3,12)):ship.clone().add(vec(-10,7,4));
   if(s.fireControl.status==='off')cmd.push(['lock',null]);
   if(lastSeen&&s.fireControl.status!=='locked')mouse=delta(f.aimDirection,lastSeen.clone().sub(f.position).normalize(),f.orientation).map(x=>Math.max(-40,Math.min(40,x)));
   trigger=s.time-entry.t>=defer&&s.fireControl.status==='locked';
   if(s.fireControl.status==='locked')windows+=.1;
   if(trigger)fireTime+=.1;
   if(near>38)far+=.1;
   maxSeparation=Math.max(maxSeparation,near);enemyHit=Math.max(enemyHit,m.threat.enemyHits);
   points=Math.max(points,m.threat.playerHits);
   if(engageTick++%5===0)history.push([s.time,near,m.transport.hp,m.wing.hp,m.wing.assists,s.sortie.hull,s.shots,s.hits,s.fireControl.status]);
  }else if(entry){stop=m.phase;break;}
  if(order!==desiredOrder){cmd.push(['wing',desiredOrder]);order=desiredOrder;}
  const displacement=goal.clone().sub(f.position);
  const desire=displacement.multiplyScalar(.65).clampLength(0,m.phase==='engage'?12:14);
  const change=desire.sub(f.velocity).applyQuaternion(f.orientation.clone().invert());
  const axis=x=>Math.abs(x)>.45?Math.sign(x):0;
  s=move(g,{x:axis(change.x),y:axis(change.y),z:-axis(change.z),trigger},mouse,cmd,.1);
  path+=f.position.distanceTo(last);last.copy(f.position);assists=Math.max(assists,s.mission.wing.assists);
  if(s.mission.outcome){stop=s.mission.outcome;break;}
  if(entry && s.time-entry.t>45){stop='45s horizon';break;}
 }
 const m=s.mission;
 rows.push({tactic,defer,entry,stop:stop??m.phase,engageDuration:entry?s.time-entry.t:null,path:entry?path-entry.path:null,
   fuelUsed:entry?entry.fuel-s.sortie.fuel:null,hullLost:entry?entry.hull-s.sortie.hull:null,shipHP:m.transport.hp,
   shipDamage:entry?entry.hp-m.transport.hp:null,wingHP:m.wing.hp,assists,enemyHit,pointsBeforeExit:points,
   shots:entry?s.shots-entry.shot:null,hits:entry?s.hits-entry.hits:null,fireTime,lockedS:windows,outside38S:far,maxSeparation,blocks:s.sortie.blocks,switches:0});
 traces.push({tactic,defer,history});console.log(JSON.stringify(rows.at(-1)));
}
write('escort.json',rows);write('escort-trace.json',traces);
