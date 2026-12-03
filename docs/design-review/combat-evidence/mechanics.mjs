import {NativeFlight,vec,rad,config,place,write} from './runtime.mjs';
import {aid} from './assist.mjs';
import {createEncounter} from '../../../src/encounter.js';
import {SortieSystems} from '../../../src/sortieSystems.js';
const g=new NativeFlight(),h=1/120, data={rifle:[],shield:[],flanks:[],contacts:[],exchange:[],edges:[],handoff:[]};
function tic(input={}){g.advance({x:0,y:0,z:0,hold:true,trigger:false,...input});}
function axes(){return g.flight.weaponDirection.angleTo(g.flight.aimDirection)/rad;}
for(const speed of [0,8])for(const injured of [false,true])for(const double of [false,true]){
 g.reset(config); const f=g.flight; f.velocity.set(speed,0,0);
 if(injured)f.sortie.receive('wrist');
 let seat=null,disturbed=[],switched=[],shotErrors=[],seatAtFire=[];
 for(let i=0;i<720;i++){
  const t=i*h;
  if(i===252)f.trainingImpulse(g.hull.muzzle(f,vec()),vec(1,0,0),4700);
  if(i===420)f.aim(9*rad,3*rad);
  const shoot=[240,260,426,475].includes(i);
  tic({twoHand:double,trigger:shoot});
  if(seat===null&&f.gripEngaged)seat=t;
  if(shoot){shotErrors.push(axes());seatAtFire.push(f.gripEngaged);}
  if(i>=252&&i<420)disturbed.push(axes());
  if(i>=420)switched.push(axes());
 }
 const recover=s=>{if(Math.max(...s)<=1)return 0;let peak=s.indexOf(Math.max(...s));for(let j=peak;j+12<=s.length;j++)if(Math.max(...s.slice(j,j+12))<=1)return j*h;return null;};
 data.rifle.push({speed,injured,double,seat,shotErrors,seatAtFire,peakDeg:Math.max(...disturbed),recovery:recover(disturbed),switchRecovery:recover(switched),switchPeak:Math.max(...switched),actualShots:g.arms.state.shots,fuel:100-f.sortie.fuel,energy:f.sortie.energy});
}
for(const x of [0,1])for(const variant of ['none','shield','turn','dodge']){
 g.reset(config);const f=g.flight,start=f.position.clone(),origin=f.bodyOrigin.clone().add(vec(x,0,-20));
 if(variant==='turn')f.aim(50*rad,0);
 for(let i=0;i<240;i++)tic({shield:variant==='shield',hold:variant!=='turn',align:variant==='turn',x:Number(variant==='dodge')});
 const result=g.range.drill.fireAtPlayer(origin,vec(0,0,1),f,()=>{},45);
 data.shield.push({x,variant,result,hullLost:100-f.sortie.hull,energy:f.sortie.energy,fuelUsed:100-f.sortie.fuel,displacement:f.position.distanceTo(start),yaw:vec(0,0,-1).angleTo(vec(0,0,-1).applyQuaternion(f.orientation))/rad});
}
for(const id of ['bazooka','saber','hammer']){
 g.reset({...config,loadout:id==='bazooka'?'remote':'close'});
 const f=g.flight;g.arms.select(id);let ready=null,actionEnd=null,returnAt=null,first=null,last=null,wrong=null,recoil=null,fireCount=0;
 const mag=[];
 for(let i=0;i<1800;i++){
  tic();const t=i*h,s=g.arms.state;
  if(s.held===id&&ready===null)ready=t;
  if(ready===null)continue;
  if(s.meleeDrive){if(first===null)first=t;last=t;}
  if(s.phase==='retracting'&&returnAt===null)returnAt=t;
  if(actionEnd===null&&fireCount>0&&s.phase==='ready')actionEnd=t;
  if(id!=='bazooka' && i===Math.round(ready/h)+12)wrong=g.arms.select('rifle');
  if((id==='bazooka'?fireCount<5:fireCount===0)&&s.phase==='ready'){
   const v=f.velocity.clone(),L=f.worldMomentum.clone();if(g.arms.trigger()){
    recoil??={deltaV:f.velocity.distanceTo(v),deltaL:f.worldMomentum.distanceTo(L)};fireCount++;mag.push([t,s.rounds,f.sortie.energy]);}
  }
 }
 data.exchange.push({id,ready,first,last,returnAt,actionEnd,changeDuringAction:wrong,recoil,mag,fireCount});
}
// Actual empty-space/reef rays, same target and map pose within each pair. Mirror a three-unit slot layout.
// This samples potential emission paths, not the flight path to the slot.
g.reset({...config,map:'reef',opponent:'encounter',mode:'training'});
const target=g.range.target.chest.clone();
for(const z of [-34,-28,-22,-16]){
 let best=null;
 for(let x=-62;x<=-20;x+=2){
  const base=vec(x,3,z);
  const sample=sign=>[4,8,12].map((offset,k)=>{
   const p=base.clone().add(vec(sign*offset,2+k,-3));const d=target.clone().sub(p).normalize();
   const hit=g.range.measure(p,d),blocked=g.range.coverBetween(p,target);
   return {from:p.toArray(),firstSurfaceM:hit,blocked,enemySurface:!blocked&&hit!==null&&hit<=p.distanceTo(target)+.05};});
  const left=sample(-1),right=sample(1),diff=Math.abs(left.filter(a=>a.enemySurface).length-right.filter(a=>a.enemySurface).length);
  data.grid??=[];data.grid.push({base:base.toArray(),left:left.filter(a=>a.enemySurface).length,right:right.filter(a=>a.enemySurface).length}); if(!best||diff>best.diff)best={map:'reef',base:base.toArray(),target:target.toArray(),left,right,diff};
 }
 data.flanks.push(best);
}
// Pass a real original mesh through the original contact handler in each mode.
// The identical annotated chest-surface fixture is used in all three; geometric reach is tested separately.
for(const mode of ['training-tag','custom','bridge']){
 g.reset({...config,mode:mode==='custom'?'custom':'training',opponent:mode==='bridge'?'encounter':'ms',map:'reef'});
 let mesh=g.range.drill.solids.find(m=>m.name.startsWith('驾驶胸舱中央检修舌'))??g.range.drill.solids.find(m=>m.name.startsWith('斜肩胸甲'));
 if(!mesh)throw Error('Missing chest patch');
 g.range.drill.hit(mesh,'步枪');g.range.encounter?.settle();
 data.contacts.push({mode,mesh:mesh.name,points:g.range.drill.state.playerPoints,chest:g.range.encounter?.state.enemy.chest??null,outcome:g.range.drill.state.outcome});
}
// Isolated unified event consumer. Objectives observe the same damage transition.
function consume(state,e){if(e.surface==='wall'||!e.hit)return 'blocked-or-miss';if(e.intercept)return 'shield';if(e.part==='shell')return 'graze';state[e.part]++;return state.chest>=2?'disabled':'degraded';}
data.proposedContacts=[];
for(const goal of ['training-tag','custom-objective','escort']){
 const state={chest:0,wrist:0,drive:0};
 const events=[{surface:'wall'},{hit:true,intercept:true},{hit:true,part:'shell'},{hit:true,part:'chest'},{hit:true,part:'chest'}];
 data.proposedContacts.push({goal,results:events.map(e=>consume(state,e)),state,missionComplete:goal==='escort'?false:null});
}
// Exercise source ownership and edge transitions without enemy truth; retain a separate driver intent.
for(const variant of ['near','fast','cover','reacquire','limit','damage','switch','wing','memory']){
 let prev={},seq=[];
 for(let i=0;i<20;i++){
  const t=i*.05,change=i>=8,close=variant==='near',point=vec(close?1.5:0,0,close?-8:-60);
  const muzzle=vec(1,0,-1),intent=vec(0,0,-1);
  if(variant==='fast'&&change)point.x+=(i-7)*2;
  const source=change&&['memory','wing'].includes(variant)?variant:'optical';
  const clear=!(variant==='cover'&&change || variant==='reacquire'&&i>=8&&i<12);
  const sample=aid({mode:'C',contact:{source,position:point.toArray(),id:variant==='switch'&&change?'next':'first',age:.05},selected:true,now:t,muzzle,intent,forward:vec(0,0,-1),limited:variant==='limit'&&change,wrist:variant==='damage'&&change?.4:1,clear,manual:true,clutch:true,dt:.05,previous:prev});
  seq.push([t,sample.engaged,sample.gain,sample.error,sample.direction.toArray()]);
 }
 data.edges.push({variant,seq});
}
write('mechanics.json',data);console.log('mechanics completed');