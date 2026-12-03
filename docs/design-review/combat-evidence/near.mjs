import {NativeFlight,vec,config,place,move,write,delta,rad} from './runtime.mjs';
const g=new NativeFlight(),results=[];
for(const speed of [0,8])for(const wrist of [false,true])for(const support of [false,true]){
 let s=g.reset(config);const f=g.flight,pt=g.range.drill.target.position.clone();
 place(f,pt.clone().add(vec(0,-2,24)),vec(speed,0,0));
 if(wrist)f.sortie.receive('wrist');const pre=f.sortie.hull,start=f.position.clone(),last=start.clone(),intent=f.aimDirection.clone();
 let path=0,readyS=0,firstGrip=null,fireWindow=0,peakError=0,commands=[],frames=[];
 for(let i=0;i<200&&!s.battleResult;i++){
  if(i===0&&support)commands=[['grip',null]];else commands=[];
  if(i===50)f.trainingImpulse(g.hull.muzzle(f,vec()),vec(1,0,0),4700);

  // The first snapshot must also take account of the isolated initial placement.
  if(i===0)s=g.snapshot(.05);
  const seen=s.track?.source==='optical'&&s.track.age<=.16;
  if(i%5===0&&i>0&&seen)intent.copy(vec(...s.track.position).sub(g.hull.muzzle(f,vec())).normalize());
  const mouse=delta(f.aimDirection,intent,f.orientation),trigger=i>=45&&i%8===0;
  s=move(g,{hold:true,trigger},mouse,commands);
  path+=f.position.distanceTo(last);last.copy(f.position);
  if(f.gripEngaged&&firstGrip===null)firstGrip=s.time;
  if(g.arms.state.phase==='ready')readyS+=.05;
  if(seen)fireWindow+=.05;
  const err=f.weaponDirection.angleTo(intent)/rad;
  if(trigger){peakError=Math.max(peakError,err);frames.push([s.time,err,s.shots,s.hits,f.gripEngaged]);}
 }
 results.push({speed,wrist,support,firstGrip,shots:s.shots,hits:s.hits,result:s.battleResult||'10 s horizon',incomingLoss:pre-f.sortie.hull,startingHull:pre,outgoingPoints:s.drill.playerPoints,readyS,opticalS:fireWindow,path,fuel:100-s.sortie.fuel,peakRequestError:peakError,t:s.time,frames});
}
write('near.json',results);