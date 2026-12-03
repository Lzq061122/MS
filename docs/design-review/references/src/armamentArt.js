import * as THREE from 'three';
import { FUNNEL_DOCK_ROTATION, FUNNEL_DOCKS, FUNNEL_EXIT_HEIGHT, HAMMER_SOCKET, LAUNCHER_LIFT, RIFLE_GRIP_ROLL, SABER_ANGLE, SABER_HILT, SABER_MODEL_GRIP, SHIELD_POSITION, SHIELD_ROTATION, SHOULDER_POSE, WEAPON_MOUNTS, hammerHeadOffset } from './armamentLayout.js';
import { GULL_SCALE, toGullFlight } from './gullFrame.js';

import { mountWeapon, mountRelay, mountRack, muzzlePoints } from './weaponModels.js';
import { mountRifleCharger } from './rifleCharger.js';
import { modulePose } from './equipmentExchange.js';
import { makeExchangeCarrier } from './exchangeCarrier.js';
const physicalOutlets=Object.fromEntries(Object.entries(muzzlePoints).map(([id,pos])=>
  [id,pos.map(length=>length*GULL_SCALE)]));
const saberGrip=new THREE.Vector3(...SABER_MODEL_GRIP).applyAxisAngle(new THREE.Vector3(1,0,0),SABER_ANGLE);
const saberMount=new THREE.Vector3(...SABER_HILT).sub(saberGrip);
const saberOutlet=new THREE.Vector3(...muzzlePoints.saber).applyAxisAngle(new THREE.Vector3(1,0,0),SABER_ANGLE).add(saberMount);

function group(parent,name,position=[0,0,0]) {
  const g=new THREE.Group();
  g.name=name;
  g.position.fromArray(position);
  g.userData.serviceRole='equipment';
  parent.add(g);
  return g;
}
function band(k,g,x,y,z,width,height,depth,finish) {
  return k.shell(g,x,y,z,width,height,depth,finish);
}
function slit(k,g,x,y,z,w,h,d,finish) {
  return k.block(g,x,y,z,w,h,d,finish);
}
function funnel(k,parent,i) {
  const g=group(parent,'relayFin-'+(i+1));
  const wings=mountRelay(g,i);
  const charge=[];
  for(let n=0;n<3;n++) {
    const light=slit(k,g,.153,.16+n*.045,.16,.014,.021,.084,k.sensor);
    light.position.multiplyScalar(GULL_SCALE);
    light.scale.multiplyScalar(GULL_SCALE);
    light.name='relayCellBar'+(i+1)+'-'+(n+1);
    charge.push(light);
  }
  return {g,wings,charge};
}
function cassetteRail(k,g,x,y,z) {
  band(k,g,x,y,z,.37,.86,.21,k.dark);
  for(const s of [-1,1])band(k,g,x+s*.195,y+.10,z,.075,.65,.37,k.mid);
  slit(k,g,x,y+.28,z+.12,.29,.074,.04,k.ochre);
}
function forearmShield(k,elbow) {
  const shield=group(elbow,'missionShield',SHIELD_POSITION);
  shield.quaternion.copy(SHIELD_ROTATION);
  const outline=[[-.48,1.72],[.48,1.72],[.76,1.34],[.78,.55],[.68,-.68],
    [.48,-1.39],[.18,-1.78],[-.26,-1.69],[-.61,-1.24],[-.77,-.24],[-.77,1.26]];
  k.panel(shield,0,0,-.14,outline,.21,.047,k.dark);
  const edge=outline.map(([x,y])=>[x*.938,y*.964]);
  k.panel(shield,0,0,.055,edge,.118,.043,k.white);
  const strikeFace=[[-.34,1.47],[.35,1.47],[.58,1.17],[.57,.29],[.43,-.79],
    [.22,-1.43],[-.09,-1.5],[-.40,-1.02],[-.57,-.25],[-.56,1.13]];
  k.panel(shield,0,0,.169,strikeFace,.065,.029,k.blue);
  k.panel(shield,0,0,.223,[[-.287,.82],[.30,.82],[.37,.63],[.28,-.66],[.11,-1.16],
    [-.13,-1.18],[-.30,-.62],[-.37,.60]],.036,.018,k.blue);
  k.panel(shield,0,0,.260,[[-.54,1.11],[.56,1.11],[.56,.94],[-.55,.94]],.014,.008,k.ochre);
  k.panel(shield,0,0,.258,[[-.43,-1.00],[.43,-.79],[.34,-1.08],[.21,-1.43],
    [-.09,-1.5],[-.30,-1.27]],.035,.014,k.mid);
  for(const [x,y] of [[-.62,1.24],[.63,1.28],[-.65,.11],[.66,.27],[-.45,-1.28],[.38,-1.35]]){
    k.rod(shield,[x,y,.212],[x,y,.245],.035,k.mid);
  }
  k.panel(shield,0,0,-.196,[[-.41,1.37],[.41,1.37],[.57,.91],[.43,-.78],[.19,-1.35],
    [-.17,-1.34],[-.40,-.80],[-.56,.90]],.038,.027,k.blue);
  band(k,shield,.29,.04,-.223,.36,1.88,.13,k.mid);
  for(const [y,reach] of [[.61,.415],[-.58,.595]]){
    band(k,shield,.33,y,-(.23+reach)*.5,.23,.33,reach-.20,k.dark);
    band(k,shield,.33,y,-reach,.22,.24,.12,k.mid).name=y>0?'shieldElbowLock':'shieldWristLock';
    for(const dy of [-.18,.18]){
      k.rod(shield,[.22,y+dy,-.265],[.45,y+dy,-.265],.037,k.ochre);
    }
  }
  return shield;
}
export function makeArmament(k,device,root,legacy,leftElbow,prepare) {
  const shield=forearmShield(k,leftElbow);
  const guardLeaf=group(shield,'shieldGuardLeaf');
  const leafOutline=[[-.52,.84],[.57,.84],[.72,.51],[.64,-.71],[.40,-1.12],[-.18,-1.19],[-.52,-.88]];
  k.panel(guardLeaf,0,0,-.25,leafOutline,.12,.03,k.blue);
  k.panel(guardLeaf,0,0,-.174,[[-.43,.65],[.49,.65],[.59,.39],[.53,-.63],[.34,-.91],[-.12,-.99],[-.43,-.73]],.035,.015,k.white);
  band(k,guardLeaf,.10,-.64,-.145,.73,.10,.035,k.ochre);
  guardLeaf.visible=false;
  function setGuard(fraction) {
    guardLeaf.visible=fraction>.001;
    guardLeaf.position.y=-.29-1.36*THREE.MathUtils.smoothstep(fraction,0,1);
  }
  const bridge=[];
  const leftGrip=[];
  const rightGrip=[];
  device.traverse(n=>{
    if(n.name==='supportHandle'||n.name.startsWith('left grip ')) leftGrip.push(n);
    if(n.name==='primaryHandle'||n.name.startsWith('right grip ')) rightGrip.push(n);
    if(['Split carry bridge','Carry bridge web','Saddle cap','Saddle keeper','Service face','Carrier neck'].includes(n.name)) bridge.push(n);
  });
  const leftGripRest=leftGrip.map(part=>part.position.clone());
  const rightGripRest=rightGrip.map(part=>part.position.clone());
  const rightBearing=new THREE.Vector3(0,0,.96);
  const leftBearing=new THREE.Vector3();
  const rollAxis=new THREE.Vector3(0,0,1);
  const mounts={};
  function beam(parent,from,to,width,height,finish){
    const start=new THREE.Vector3(...from), span=new THREE.Vector3(...to).sub(start);
    const center=start.addScaledVector(span,.5);
    const arm=band(k,parent,...center,width,height,span.length()+.06,finish);
    arm.rotation.set(-Math.atan2(span.y,Math.hypot(span.x,span.z)),Math.atan2(span.x,span.z),0,'YXZ');
  }
  for (const id of ['rifle','bazooka','hammer']) {
    const mount=group(device,id+'CarryMount');
    mount.scale.setScalar(GULL_SCALE);
    const pose=SHOULDER_POSE[id]?.support;
    if(id==='rifle') {
      beam(mount,[pose[0]+.49,pose[1]-.333,pose[2]+.46],[-.25,.08,-1.48],.15,.13,k.blue);
      band(k,mount,-.20,.10,-1.44,.27,.22,.36,k.dark);
      beam(mount,[.49,-.333,.46],[.47,.04,.31],.18,.16,k.blue);
      beam(mount,[.47,.04,.31],[.24,.34,-.13],.18,.17,k.dark);
    } else if(id==='bazooka') {
      beam(mount,[pose[0]+.333,.71,pose[2]+.46],[.24,.91,-1.48],.15,.16,k.dark);
      beam(mount,[-.333,.68,.46],[.46,1.07,.34],.24,.19,k.blue);
      band(k,mount,.47,1.11,.28,.38,.30,.44,k.dark);
    } else {
      const [x,y,z]=HAMMER_SOCKET;
      band(k,mount,x,-.485,.46,.24,.12,.22,k.dark);
      beam(mount,[x,.567,.46],[x,y,.145],.157,.122,k.mid);
      const eye=k.solid(mount,new THREE.TorusGeometry(.077,.022,6,16),x,y,z,1,1,1,k.mid);
      eye.name='hammerChainEye';
      band(k,mount,x,.528,.46,.27,.16,.25,k.blue).name='hammerUpperGuard';
      for(const side of [-1,1]){
        const bend=[x+side*.177,.604,.44];
        beam(mount,[x,.55,.46],bend,.165,.120,k.dark);
        beam(mount,bend,[x+side*.255,.77,.39],.12,.102,k.mid);
      }
    }
    mounts[id]=mount;
  }
  const rack=group(root,'missionEquipmentRack');
  const poseCarrier=makeExchangeCarrier(k,rack);
  const nearRack=group(rack,'shortEquipmentLocks');
  const wingRack=group(rack,'relayChargingCradle');
  mountRack(nearRack,'closeRack');
  mountRack(wingRack,'remoteRack');
  const longRack=group(rack,'longEquipmentLock');
  for(const [id,deck] of [['rifle',[1.26,11.11,-.90]],['bazooka',[-1.26,11.11,-.90]]]) {
    const clamp=group(longRack,id+'CarrierClamp',WEAPON_MOUNTS[id]);
    clamp.scale.setScalar(GULL_SCALE);
    cassetteRail(k,clamp,0,.08,-.16);
    const end=clamp.position.clone().add(new THREE.Vector3(0,.26,-.23).multiplyScalar(GULL_SCALE));
    k.rod(longRack,toGullFlight(deck).toArray(),end.toArray(),.1*GULL_SCALE,k.mid);
  }
  const modules={};
  let head;
  for(const id of ['rifle','saber','hammer','bazooka']){
    const node=group(device,'module-'+id);
    node.scale.setScalar(GULL_SCALE);
    const movingHead=mountWeapon(node,id);
    if(id==='hammer') {
      head=movingHead;
      node.children[0].name='hammerStowedHandle';
    }
    modules[id]=node;
  }
  const updateRifleCharger=mountRifleCharger(modules.rifle,k);
  for(const [id,mount] of Object.entries(mounts)){
    modules[id].add(mount);
    mount.scale.setScalar(1);
    if(id==='bazooka')mount.position.fromArray(LAUNCHER_LIFT).negate();
  }
  beam(modules.rifle,[.15,.46,.14],[.37,.43,1.29],.24,.21,k.blue);
  beam(modules.rifle,[.37,.43,1.26],[.37,.40,2.25],.27,.26,k.blue);
  band(k,modules.rifle,.37,.40,2.28,.31,.32,.18,k.dark).name='rifleShoulderPad';
  k.rod(modules.bazooka,[0,.14,.27],[0,.14,2.94],.238,k.blue);
  k.rod(modules.bazooka,[0,.14,2.65],[0,.14,3.17],.265,k.dark);
  band(k,modules.bazooka,0,-.13,2.79,.45,.18,.64,k.blue);
  band(k,modules.bazooka,0,-.29,2.83,.49,.14,.64,k.dark).name='bazookaShoulderSaddle';
  const links=[];
  const chainLink=new THREE.TorusGeometry(1,.19,5,10);
  const chainMark=new THREE.MeshStandardMaterial({name:"Tether witness mark",color:0xe9b36a,
    emissive:0x69411b,emissiveIntensity:.36,roughness:.54,metalness:.28});
  for(let i=0;i<36;i++){
    const finish=i%5===0 ? chainMark : i%2 ? k.mid : k.dark;
    const link=k.solid(modules.hammer,chainLink,0,0,0,.065,.085,.065,finish);
    link.name='hammerChainLink-'+i;
    links.push(link);
  }
  const glow=new THREE.MeshBasicMaterial({color:0xffd5c5,toneMapped:false});
  const sheath=new THREE.MeshBasicMaterial({color:0xfc6d96,transparent:true,opacity:.46,depthWrite:false,toneMapped:false});
  const sword=group(modules.saber,'beamBlade');
  for(const [r,mat] of [[.092,glow],[.15,sheath]]) {
    const profile=[[0,0],[r,0],[r*.86,.77],[r*.67,.92],[r*.31,.985],[0,1]];
    const blade=k.solid(sword,new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),12),0,0,0,1,1,1,mat);
    blade.rotation.x=-Math.PI/2;
  }
  sword.position.fromArray(muzzlePoints.saber);
  const fins=FUNNEL_DOCKS.map((_,i)=>funnel(k,rack,i));
  const dockRotation=new THREE.Euler(Math.PI/2,0,0);
  const current={loadout:null,held:null,exchange:null};
  for(const group of [shield,rack,...Object.values(modules)])prepare(group);
  // Each attachment remembers its own local coordinates; matching the verified
  // common grip eliminates duplicated hands and phantom grip geometry.
  function exposed(node,yes) {
    if(node.userData.inExteriorFeed===yes)return;
    node.userData.inExteriorFeed=yes;
    node.traverse(obj=>{
      if(yes) obj.layers.enable(2);
      else obj.layers.disable(2);
    });
  }
  function mount(node,carry,id) {
    node.removeFromParent();(carry?device:rack).add(node);
    if(carry) {
      node.position.set(0,0,0);node.rotation.set(0,0,0);
      if(id==='saber') {
        node.position.copy(saberMount).multiplyScalar(GULL_SCALE);
        node.rotation.x=SABER_ANGLE;
      }
      if(id==='bazooka')node.position.fromArray(LAUNCHER_LIFT).multiplyScalar(GULL_SCALE);
    }
    else {node.position.fromArray(WEAPON_MOUNTS[id]);node.rotation.copy(dockRotation);}
  }
  const local=new THREE.Vector3();
  const chain=new THREE.Vector3(), tangent=new THREE.Vector3(), socket=new THREE.Vector3(...HAMMER_SOCKET), up=new THREE.Vector3(0,1,0);
  const chainCurve=Array.from({length:33},()=>new THREE.Vector3()), arcLength=new Float32Array(chainCurve.length);
  const chainAxis=new THREE.Vector3(), bend=new THREE.Vector3(), linkStart=new THREE.Vector3(), linkEnd=new THREE.Vector3();
  function pointOnChain(distance,out){
    let i=1;
    while(i<arcLength.length-1 && arcLength[i]<distance)i++;
    const t=(distance-arcLength[i-1])/(arcLength[i]-arcLength[i-1] || 1);
    return out.lerpVectors(chainCurve[i-1],chainCurve[i],t);
  }
  function poseHammerLinks(s,rack,travel) {
    if(rack>=.95){
      for(const link of links)link.visible=false;
      return;
    }
    chainAxis.copy(chain).normalize();
    const reel=s.hammerReel||0, droop=Math.abs(chain.z)*.13*Math.max(0,1-travel/10);
    const slack=Math.min(1,.22+travel/3.5);
    for(let i=0;i<chainCurve.length;i++){
      const t=i/(chainCurve.length-1);
      // The hand starts a bend that runs toward the head as the reel takes up.
      const pulse=slack*Math.sin(Math.PI*THREE.MathUtils.clamp((reel-.44*t)/.56,0,1))**2;
      bend.set((s.hammerBowX||0)+1.42*pulse,(s.hammerBowY||0)-droop-.70*pulse,0);
      bend.addScaledVector(chainAxis,-bend.dot(chainAxis)).multiplyScalar(Math.sin(Math.PI*t));
      chainCurve[i].copy(chain).multiplyScalar(t).add(bend);
      if(i)arcLength[i]=arcLength[i-1]+chainCurve[i].distanceTo(chainCurve[i-1]);
    }
    const length=arcLength.at(-1), pitch=.235, guide=.17;
    for(let i=0;i<links.length;i++){
      const link=links[i];
      // Ring zero is the captive outlet guide. The marked links are counted
      // from the head, so the visible links feed through the hand on payout.
      const end=i===0?guide:length-(i-1)*pitch;
      link.visible=i===0||end>guide+.004;
      if(!link.visible)continue;
      const start=i===0?0:Math.max(guide,end-pitch);
      pointOnChain(start,linkStart);
      pointOnChain(end,linkEnd);
      tangent.subVectors(linkEnd,linkStart);
      link.position.lerpVectors(linkStart,linkEnd,.5).add(socket);
      link.scale.y=Math.max(.004,(end-start)*.58);
      link.quaternion.setFromUnitVectors(up,tangent.normalize());
      if(i%2)link.rotateY(Math.PI/2);
      exposed(link,travel>.04);
    }
  }
  let exchange=null;
  function poseExchange(){
    if(exchange){
      for(const [id,atRack] of [[exchange.from,exchange.oldRack],[exchange.to,exchange.newRack]]){
        const node=modules[id];
        modulePose(id,atRack,device.position,device.quaternion,node.position,node.quaternion);
      }
    }
    poseCarrier(exchange,modules[exchange?.from],modules[exchange?.to]);
  }
  function set(s,gripRoll) {
    updateRifleCharger(s);
    const loadout=s?.loadout, active=loadout==='close'||loadout==='remote';
    const held=s?.held || (s?.selected==='funnels'?'rifle':s?.selected) || 'rifle';
    exchange=s?.exchange ?? null;
    const gripId=exchange && exchange.progress>.5 ? exchange.to : held;
    const seated=!exchange || exchange.oldRack<.003 || exchange.newRack<.003;
    const close=loadout==='close';
    shield.visible=close;
    legacy.visible=!active;
    for(const part of bridge)part.visible=!active;
    const roll=exchange?gripRoll:active&&held==='rifle'?RIFLE_GRIP_ROLL:0;
    rightGrip.forEach((part,i)=>{
      part.position.copy(rightGripRest[i]);
      part.rotation.z=roll;
      if(roll)part.position.sub(rightBearing).applyAxisAngle(rollAxis,roll).add(rightBearing);
      part.visible=!active||part.name==='primaryHandle'||seated&&(gripId==='bazooka'||
        gripId==='rifle'&&!part.name.endsWith('attachment'));
    });
    const support=active && SHOULDER_POSE[gripId]?.support;
    leftGrip.forEach((part,i)=>{
      part.visible=!active||seated && (gripId==='bazooka'||gripId==='rifle'&&
        (part.name==='supportHandle'||part.name==='left grip ferrule 0.49'));
      part.position.copy(leftGripRest[i]);
      part.rotation.z=-roll;
      if(support) {
        part.position.x+=support[0]+2.43;
        part.position.z+=support[2]-.18;
        if(!part.name.endsWith('attachment'))part.position.y+=support[1]-.18;
        if(roll) {
          leftBearing.set(support[0],support[1],support[2]+.96);
          part.position.sub(leftBearing).applyAxisAngle(rollAxis,-roll).add(leftBearing);
        }
      }
    });
    for(const [id,mount] of Object.entries(mounts))mount.visible=active&&(exchange?
      id===exchange.from && exchange.oldRack<1 || id===exchange.to && exchange.newRack<1 : held===id);
    rack.visible=active;
    nearRack.visible=active&&close;wingRack.visible=active&&!close;
    if(current.loadout!==loadout||current.held!==held||current.exchange!==exchange){
      for(const [id,node] of Object.entries(modules)){
        node.visible=active&&(id==='rifle'||(close?(id==='saber'||id==='hammer'):id==='bazooka'));
        if(active && node.visible)mount(node,id===held && !exchange,id);
      }
      current.loadout=loadout;current.held=held;current.exchange=exchange;
    }
    if(!active) return;
    for(const [id,node] of Object.entries(modules))
      node.userData.inHandView=exchange ? id===exchange.from || id===exchange.to : id===held;
    poseExchange();
    // A complete outer module can be on the wrist or on the carrier, but
    // the control yoke stays in the operator's hand across a module change.
    const bladeLength=held==='saber' ? Math.max(0,s.saberLength||0) : 0;
    sword.visible=bladeLength>.005;
    sword.scale.z=Math.max(.001,bladeLength/GULL_SCALE);
    exposed(sword,sword.visible);
    const travel=held==='hammer'?Math.max(0,s.hammerLength||0):0;
    const hammerRack=exchange?.from==='hammer'?exchange.oldRack:exchange?.to==='hammer'?exchange.newRack:held==='hammer'?0:1;
    modules.hammer.getObjectByName('hammerStowedHandle').visible=hammerRack>.95;
    hammerHeadOffset(chain,travel,s.hammerAzimuth,s.hammerLift).divideScalar(GULL_SCALE);
    head.position.copy(socket).add(chain).lerp(local.fromArray(muzzlePoints.hammer),hammerRack);
    if(hammerRack>0)chain.subVectors(head.position,socket);
    poseHammerLinks(s,hammerRack,travel);
    exposed(head,travel>.04);
    fins.forEach(({g,wings,charge},i)=>{
      const unit=s.units?.[i];
      const away=!!unit&&!['docked','charging'].includes(unit.phase);
      g.visible=!close;
      if(away&&unit.localPosition){
        if(unit.localPosition.isVector3)g.position.copy(unit.localPosition);
        else g.position.fromArray(unit.localPosition);
      } else g.position.fromArray(FUNNEL_DOCKS[i]);
      if(away&&unit.localRotation)g.quaternion.copy(unit.localRotation);
      else g.quaternion.copy(FUNNEL_DOCK_ROTATION);
      const gap=local.fromArray(FUNNEL_DOCKS[i]).distanceTo(g.position);
      const opening=THREE.MathUtils.clamp((gap-FUNNEL_EXIT_HEIGHT)/1.0,0,1);
      wings[0].rotation.z=-(1-opening)*1.56;
      wings[1].rotation.z=(1-opening)*1.56;
      charge.forEach((bar,n)=>{bar.visible=(unit?.energy??1)>n/3;});
      exposed(g,away);
    });
  }
  function muzzlePoint(out){
    if(!current.loadout)return out.set(0,0,-1.38*GULL_SCALE);
    if(current.held==='saber')return out.copy(saberOutlet).multiplyScalar(GULL_SCALE);
    if(current.held==='hammer')return out.copy(socket).multiplyScalar(GULL_SCALE);
    out.fromArray(physicalOutlets[current.held]);
    if(current.held==='bazooka')out.addScaledVector(local.fromArray(LAUNCHER_LIFT),GULL_SCALE);
    return out;
  }
  return {set,muzzlePoint,poseExchange,setGuard};
}
