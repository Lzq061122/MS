// Run in this Godot source workspace after capture.gd. Distances are in metres.
import {readFileSync,writeFileSync} from 'node:fs';
import {Box3,Group,Scene,Vector3} from 'three';
import {Flight} from '../../../src/flight.js';
import {Armament} from '../../../src/armament.js';
import {createAirframe} from '../../../src/airframe.js';
import {createRange} from '../../../src/range.js';
import {WEAPON_MOUNTS,FUNNEL_DOCKS} from '../../../src/armamentLayout.js';
const file=name=>new URL(name,import.meta.url);
const native=JSON.parse(readFileSync(file('native-geometry.json')));
const flight=new Flight(), hull=createAirframe(new Group(),flight);
const range=createRange(new Scene()),arms=new Armament(flight,range,hull);
const report={ports:[],links:[],masses:[],sockets:{...WEAPON_MOUNTS,relays:FUNNEL_DOCKS},exchange:[],release:[],maxTravel:{}};
const v=a=>new Vector3(...a);
report.center=flight.body.center.toArray();
for (const port of flight.nozzles){
  const art=native.ports[port.id], p=v(art.p),axis=v(art.exhaust);
  report.ports.push({id:port.id,art:art.p,physics:port.position.toArray(),distance_m:p.distanceTo(port.position),exhaust:art.exhaust,angle_deg:axis.angleTo(port.direction.clone().negate())*180/Math.PI});
}
for(const [key,limb] of Object.entries(flight.body.limbs)){
  const arm=key.endsWith('Arm');
  const tipNames=[key,key+(arm?'Elbow':'Knee'),key+(arm?'Wrist':'Ankle')];
  const p0=limb.pivot.clone(),p1=limb.upper.clone().applyQuaternion(limb.parts[0].rot).add(p0),p2=limb.endpoint;
  const points=[p0,p1,p2];
  report.links.push({limb:key,length_m:[limb.upper.length(),limb.lower.length()],centers:points.map(p=>p.toArray()),nodeError_m:points.map((p,i)=>p.distanceTo(v(native.pivots[tipNames[i]].p)))});
}
for(const p of flight.body.parts){
  const tag=Object.entries(flight.body.limbs).find(([,l])=>l.parts.includes(p));
  const name=p===flight.body.core?'core':p===flight.body.device?'held rifle':p===flight.body.shield?'shield':tag?tag[0]+':'+tag[1].parts.indexOf(p):'rack';
  report.masses.push({name,kg:p.mass,p:p.pos.toArray(),localInertia:p.localInertia.toArray()});
}
arms.reset('remote');
const dt=1/120;
function step(input={}){
  flight.update(dt,input);range.update(dt,flight);arms.update(dt);hull.update(flight);hull.root.updateMatrixWorld(true);
}
function exchangeSample(t){
  const e=arms.state.exchange,b=flight.body;
  const module=id=>hull.root.getObjectByName('module-'+id).getWorldPosition(new Vector3());
  return {t,progress:e?.progress??null,kg:b.mass,center:b.center.toArray(),held:arms.state.held,
    rifleMeshOrigin:module('rifle').toArray(),tubeMeshOrigin:module('bazooka').toArray(),
    movingMassPositions:e?[b.outgoing.pos.toArray(),b.incoming.pos.toArray()]:null};
}
arms.select('bazooka');
for(let i=0;i<=240;i++){step();if(i%9===0 || i===216)report.exchange.push(exchangeSample((i+1)*dt));}
function launchSample(t){
  const u=arms.state.units[0],p=hull.root.getObjectByName('relayFin-1').getWorldPosition(new Vector3());
  return {t,kg:flight.body.mass,phase:u.phase,gap_from_dock_m:u.localPosition.distanceTo(v(FUNNEL_DOCKS[0])),mesh_world_error_m:p.distanceTo(u.localPosition),position:u.localPosition.toArray()};
}
step();report.release.push(launchSample(0));
arms.commandRemote();hull.update(flight);report.release.push(launchSample(0));
for(let i=0;i<720;i++){
  if(i===300)arms.commandRemote();
  step();
  const t=(i+1)*dt,row=launchSample(t);
  if(i%12===0||row.kg!==report.release.at(-1).kg)report.release.push(row);
}
for(const tag of ['yaw','pitch','roll']){
  const f=new Flight({attitudeJets:false,ambacAssist:true});
  f.mountEquipment('close','rifle',[]);
  f.aim(tag==='yaw'?Math.PI:0,tag==='pitch'?Math.PI*.48:0);
  const peak={},ranges={};
  for(let i=0;i<1440;i++){
    f.update(dt,{align:true,roll:tag==='roll'?1:0});
    for(const [name,l] of Object.entries(f.body.limbs)){
      peak[name]??=[0,0,0];l.angle.toArray().forEach((a,j)=>peak[name][j]=Math.max(peak[name][j],Math.abs(a)*180/Math.PI));
    }
  }
  report.maxTravel[tag]=peak;
}
const editable=createAirframe(new Group(),flight,{editable:true});
editable.root.updateMatrixWorld(true);
for(const port of flight.nozzles){
  const holder=editable.nozzles.get(port.id).holder;
  const main=port.kind==='main';
  const rim=holder.children.find(n=>main?n.name.includes('主推钟口收边'):n.name.endsWith('Copper ceramic 01'));
  const throat=holder.children.find(n=>main?n.name.includes('主推深色喉底'):n.name.endsWith('Graphite joint 02'));
  const center=n=>new Box3().setFromObject(n,true).getCenter(new Vector3());
  const target=center(rim),axis=target.clone().sub(center(throat)).normalize();
  const edge=new Vector3();let reach=0;
  const attr=rim.geometry.attributes.position;
  for(let i=0;i<attr.count;i++)reach=Math.max(reach,rim.localToWorld(edge.fromBufferAttribute(attr,i)).sub(target).dot(axis));
  const record=report.ports.find(p=>p.id===port.id);
  record.artRim=rim.name;record.artThroat=throat.name;
  record.rim_center_error_m=target.distanceTo(port.position);
  record.outer_lip_error_m=target.clone().addScaledVector(axis,reach).distanceTo(port.position);
  record.geometric_direction_error_deg=axis.angleTo(port.exhaust)*180/Math.PI;
}
writeFileSync(file('mapping.json'),JSON.stringify(report,null,2)+'\n');
