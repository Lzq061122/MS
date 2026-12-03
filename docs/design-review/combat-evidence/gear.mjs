import fs from 'node:fs';
import {NativeFlight,vec,rad,config,place,write,root} from './runtime.mjs';
const g=new NativeFlight(),h=1/120,data={melee:[],funnel:[],leftHand:[]};
for(const side of [-4,.3,1]){
 g.reset({...config,mode:'training',opponent:'encounter',map:'reef'});
 // Same local-origin fixture as tests/encounter.test.js. Not the native broken bridge spawn.
 const f=g.flight;f.reset();g.arms.reset('close');g.range.reset('encounter');
 const advance=(n,input)=>{for(let i=0;i<n;i++){g.range.drill.beginStep(h,f);f.update(h,input);g.range.update(h,f);g.arms.update(h);g.range.encounter.settle();}};
 g.arms.select('saber');advance(217,{});advance(249,{z:1,x:side*.21,hold:true});
 const start=f.position.clone(),v=f.velocity.clone();g.arms.trigger();advance(140,{hold:true});
 data.melee.push({side,v:v.toArray(),travelDuringSwing:f.position.distanceTo(start),message:g.range.encounter.state.last,enemy:g.range.encounter.state.enemy});
}
g.reset(config);const f=g.flight;
for(let i=0;i<480;i++){
 const shield=i>=200&&i<320;
 g.advance({hold:true,twoHand:true,shield});
 if(i%12===0)data.leftHand.push({t:i*h,shield,request:f.sortie.shieldRequested,active:f.sortie.shieldActive,support:f.gripEngaged,closure:f.supportClosure,energy:f.sortie.energy});
}
// Only the three local station offsets vary between scenarios. Real unit travel, pointing, energy,
// link, beam origins and mesh intersection are evaluated. Frozen geometry isolates the obstruction.
// A last optical mark is supplied explicitly as a fixed map coordinate, with no live target lookup.
const armFile=new URL('src/armament.js',root),base=fs.readFileSync(armFile,'utf8');
for(const [name,slots] of [['original',[[-8,3,-13],[0,7,-17],[8,3,-13]]],['left',[[-4,2,-3],[-8,3,-3],[-12,4,-3]]],['right',[[4,2,-3],[8,3,-3],[12,4,-3]]]]){
 const match='const formation=[[-8,3,-13],[0,7,-17],[8,3,-13]];';
 if(!base.includes(match))throw Error('Formation changed');
 const code=base.replace(match,'const formation='+JSON.stringify(slots)+';').replace(/from '([^']+)'/g,(_,x)=>"from '"+(x.startsWith('.')?new URL(x,armFile).href:import.meta.resolve(x))+"'");
 const {Armament}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 for(const origin of [[-26,3,-22],[-42,3,-34],[-26,0,-22],[-42,0,-34],[-26,-2,-22],[-42,-2,-34]]){
  g.reset({...config,map:'reef',loadout:'remote'});const f=g.flight,arm=new Armament(f,g.range,g.hull);
  arm.reset('remote');arm.select('funnels');g.range.reset('encounter');
  const mark=g.range.target.chest.clone();
  place(f,vec(...origin).add(f.body.center.clone().applyQuaternion(f.orientation)));g.hull.muzzle(f,arm.origin);
  arm.sightPoint=function(){this.tip.copy(mark);};
  arm.commandRemote();let deployed=null,recall=null;
  for(let i=0;i<600;i++){
   arm.update(h);if(arm.state.units.every(u=>u.phase==='deployed')&&deployed===null)deployed=i*h;
  }
  const before=g.range.hits;
  const unit=arm.state.units.map(u=>({id:u.id,position:u.emitterPosition.toArray(),linked:u.link,ready:u.readyToFire,
   ownClear:!g.range.coverBetween(u.emitterPosition,mark),energy:u.energy,error:u.aimError/rad}));
  const fired=arm.trigger(),hits=g.range.hits-before,e=f.sortie.energy,unitEnergy=arm.state.units.map(u=>u.energy);
  arm.commandRemote();
  for(let i=0;i<1000;i++){arm.update(h);if(arm.state.units.every(u=>['charging','docked'].includes(u.phase))){recall=i*h;break;}}
  data.funnel.push({name,origin,mark:mark.toArray(),unit,fired,hits,postVolleyEnergy:e,unitEnergy,deployed,recall});
 }
}
write('gear.json',data);