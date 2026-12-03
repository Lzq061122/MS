import { readFile } from 'node:fs/promises';
import { Group } from 'three';
import { worstContact } from './contactGeometry.mjs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';

function meshes(root) {
  const result=[];
  root.traverseVisible(obj=>{if(obj.isMesh) result.push(obj)});
  return result;
}

function result(label,worst,limit) {
  console.log(label+'  '+(worst.depth*1000).toFixed(2)+' mm'+
    (worst.source?'  '+worst.source+' → '+worst.target:''));
  if(worst.depth>limit) process.exitCode=1;
}

// These are head-to-head control transitions. Holding the second grip at rest
// would miss fingers that cross a solid while entering or leaving the handle.
const motion=[
  [1.5,0,0,{twoHand:true}], [1.4,-.85,.71,{twoHand:true,hold:true}],
  [1.5,0,0,{hold:true}], [1.4,1.85,-1.46,{hold:true}],
  [1.5,0,0,{twoHand:true,hold:true}], [1.4,-2.2,-.4,{twoHand:true,hold:true}],
  [1.5,0,0,{hold:true}], [1.6,0,0,{align:true}],
];
const body=new Group(), flight=new Flight(), airframe=createAirframe(body,flight,{editable:true});
const loadoutArg=process.argv.find(a=>a.startsWith('--armament='))?.slice(11);
if(loadoutArg) {
  const [loadout,held]=loadoutArg.split('/');
  flight.mountEquipment(loadout,held,[true,true,true]);
  airframe.setArmament({loadout,held});
}
const parts=name=>meshes(body.getObjectByName(name));
const hardware=parts('trainingDevice');
const hands=['left','right'].map(s=>parts(s+'ArmWrist'));
const checkBody=process.argv.includes('--body');
const chassis=parts('torsoStructure');
for(const port of flight.nozzles) {
  const holder=body.getObjectByName('nozzle:'+port.id);
  for(const sub of holder.children) if(!sub.name.startsWith('plume:')) chassis.push(...meshes(sub));
}
if(loadoutArg) {
  const rack=body.getObjectByName('missionEquipmentRack');
  if(checkBody) {
    airframe.update(flight);body.updateMatrixWorld(true);
    const stowed=rack.children.filter(n=>n.visible && /^(relayFin-|module-)/.test(n.name));
    const rest=[...chassis];
    let overlap={depth:1e-7};
    for(const unit of stowed) {
      const mounted=meshes(unit);
      overlap=worstContact(mounted,rest,overlap);
      rest.push(...mounted);
    }
    result('收纳武装与躯干、背包、喷口及相邻收纳件',overlap,.001);
  }
  chassis.push(...meshes(rack));
}
const bilateral=(...segments)=>['left','right'].flatMap(side=>segments.flatMap(segment=>parts(side+segment)));
const shoulderArmor=bilateral('ArmShoulderGuard','ArmUpperGuard');
const shield=body.getObjectByName('missionShield');
const thighArmor=bilateral('LegThighPlate');
// The shoulder bearings and collars are intentional chassis connections.
const shoulderObstacles=chassis.filter(mesh=>mesh.userData.serviceRole!=='frame' &&
  !mesh.userData.serviceModule?.endsWith('CollarPlate'));
const skirts=parts('pelvisAndSkirts').filter(mesh=>mesh.userData.serviceRole==='armor');
const bodyPairs=[
  ['肩甲及上臂护甲 / 躯干、背包和喷口',shoulderArmor,shoulderObstacles],
  ['双前臂 / 躯干、背包和喷口', [...parts('leftArmElbow'),...parts('rightArmElbow')],chassis],
  ['器材 / 躯干、背包和喷口',hardware,chassis],
  ['大腿护甲 / 裙甲',thighArmor,skirts],
  ['双小腿 / 裙甲',[...parts('leftLegKnee'),...parts('rightLegKnee')],parts('pelvisAndSkirts')],
];
if(shield?.visible)bodyPairs.push(['盾牌 / 左手、肩甲和持械',meshes(shield),
  [...hands[0],...shoulderArmor,...hardware]]);
const bodyMax=bodyPairs.map(()=>({depth:1e-7}));
function sampleBody() {
  for(const [i,[,moving,fixed]] of bodyPairs.entries()) bodyMax[i]=worstContact(moving,fixed,bodyMax[i]);
}
let exterior={depth:1e-7}, count=0;
for(const [seconds,yaw,pitch,intent] of motion) {
  flight.aim(yaw,pitch);
  for(let i=0;i<Math.round(seconds*90);i++) {
    flight.update(1/90,intent);
    if(i%6) continue;
    airframe.update(flight);
    body.updateMatrixWorld(true);
    for(const hand of hands) exterior=worstContact(hand,hardware,exterior);
    if(checkBody) sampleBody();
    count++;
  }
}
result('机械手与设备（'+count+' 个姿势）',exterior,.001);

if(checkBody) {
  // Start from rest for pure left/right and up/down commands as well. A
  // chained transition can miss the resting pitch limit and its fasteners.
  const poses=[
    [0,0,{}],[0,0,{twoHand:true}],[-1.15,.08,{hold:true}],[1.15,.08,{hold:true}],
    [.05,.98,{hold:true}],[.05,-1.05,{hold:true}],[0,0,{roll:1}],[0,0,{roll:-1}],
  ];
  for(const [yaw,pitch,intent] of poses) {
    flight.reset();
    if(loadoutArg) {
      const [loadout,held]=loadoutArg.split('/');
      flight.mountEquipment(loadout,held,[true,true,true]);
    }
    flight.aim(yaw,pitch);
    for(let i=0;i<120;i++) flight.update(1/90,intent);
    airframe.update(flight);
    body.updateMatrixWorld(true);
    sampleBody();
  }
  for(const [i,[label]] of bodyPairs.entries()) result(label+'（'+(count+poses.length)+' 个姿势）',bodyMax[i],.001);
}

// The published cockpit GLBs contain embedded instrument images. Contacts use
// only their geometry; skipping materials also permits decoding under Node.
const loader=new GLTFLoader().register(parser=>({
  name:'auditGeometryOnly',
  beforeRoot(){
    for(const mesh of parser.json.meshes) for(const part of mesh.primitives) delete part.material;
  },
}));
for(const variant of ['analog','linear','panorama']) {
  const data=await readFile(new URL('../assets/cockpits/'+variant+'.glb',import.meta.url));
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  scene.updateMatrixWorld(true);
  for(const side of ['left','right']) {
    const glove=meshes(scene.getObjectByName(side+'Hand'));
    const grip=meshes(scene.getObjectByName(side+'Grip')).filter(m=>!glove.includes(m));
    result(variant+' / '+side+' 静态手套',worstContact(glove,grip,{depth:1e-7}),.002);
  }
}
