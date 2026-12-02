import * as THREE from 'three';
import { part } from './enemyArtKit.js';

const axisZ=new THREE.Vector3(0,0,1);
const rootPoints={leftArm:[-2.70,2.25,-.45],rightArm:[2.70,2.25,-.45],leftLeg:[-1.03,-2.72,0],rightLeg:[1.03,-2.72,0]};
function beam(k,p,a,b,width,depth,paint,trim='darkRed'){
  const start=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(start),len=delta.length();
  const n=part(p,'Link casing',...a);n.quaternion.setFromUnitVectors(axisZ,delta.normalize());
  k.hull(n,[[len*.10,width*.51,depth*.53],[len*.24,width*.82,depth*.77],[len*.70,width,depth],[len*.88,width*.64,depth*.76]],paint);
  k.hull(n,[[len*.76,width*.96,depth*.99],[len*.82,width*.84,depth*.90]],trim);
  k.tube(n,[0,0,0],[0,0,len],width*.44,'frame');
  return n;
}

function chest(k,body,heavy){
  k.hull(body,[[-1.68,1.18,1.12,0,.54],[-1.12,2.08,1.81,0,.65],[.56,2.15,1.82,0,.65],[1.62,1.59,1.36,0,.6]],'frame');
  for(const s of [-1,1]){
    const breast=part(body,'Split yoke',s*.13,.48,-1.79);
    k.facet(breast,[[s*.18,-.18],[s*.56,-.73],[s*1.66,-.27],[s*2.27,1.05],[s*1.90,1.47],[s*.36,.96]],.85,.096,'oxide');
    k.facet(breast,[[s*.43,.55],[s*.52,.84],[s*1.86,1.31],[s*1.91,1.15]],.06,.018,'ivory',0,0,-.11);
    k.vents(body,s*1.30,-.20,-1.83,.48,.34,3);
    k.bevel(body,s*1.14,-2.12,-.57,1.03,1.68,1.48,'darkRed').rotation.z=s*.20;
    k.bevel(body,s*1.04,-1.94,-1.18,.70,1.05,.51,'oxide').rotation.z=s*.18;
    k.tube(body,[s*1.02,1.15,1.47],[s*1.43,2.27,2.23],.22,'grey');
    const pack=part(body,'Drive casing',s*1.52,.45,1.92);
    k.hull(pack,[[-.50,.70,.83],[-.14,.84,1.57],[.74,.75,1.47],[1.03,.57,1.05]],'darkRed');
    k.engine(pack,0,.06,1.21,.57,[0,0,1],'front',s<0?'main-L':'main-R');
    k.engine(body,s*2.12,-.58,1.29,.295,[s,0,0],s<0?'left':'right',s<0?'lat-AL':'lat-AR');
    k.engine(body,s*1.53,2.13,-1.66,.25,[0,0,-1],'reverse',s<0?'ax-ULF':'ax-URF');
    const side=s<0?'L':'R';
    const jetpod=part(body,'Waist manoeuvring block',s*2.02,-1.15,-.78);
    k.bevel(jetpod,0,0,0,.78,1.1,1.23,'frame');
    k.engine(jetpod,s*.40,.04,-.15,.22,[s,0,0],s<0?'left':'right','lat-F'+side);
    k.engine(jetpod,s*.12,.57,.19,.215,[0,1,0],'up','vert-'+side+'U');
    k.engine(jetpod,s*.12,-.57,.19,.215,[0,-1,0],'down','vert-'+side+'D');
    const heel=part(body,'Lower backpack thruster',s*1.46,-1.53,1.48);
    k.bevel(heel,0,0,0,.68,.71,1.78,'darkRed');
    k.engine(heel,0,0,-.92,.196,[0,0,-1],'reverse','ax-D'+side+'F');
    k.engine(heel,0,0,.92,.196,[0,0,1],'front','ax-D'+side+'A');
    k.engine(pack,s*.22,.94,.99,.20,[0,0,1],'front','ax-U'+side+'A');
    if(heavy){
      k.tube(body,[s*1.22,2.01,2.04],[s*4.34,2.62,2.04],.38,'frame');
      const crate=part(body,'Armoured dorsal pannier',s*3.77,2.59,1.97);
      k.hull(crate,[[-1.0,.56,.82],[-.60,.91,1.15],[1.19,.94,1.25],[1.6,.70,.88]],'darkRed');
      k.bevel(crate,0,.72,.20,1.78,1.10,2.59,'oxide');
      k.bevel(crate,0,1.21,.11,.72,.25,2.41,'bone');
      k.vents(crate,0,0,-1.02,1.02,.70,5);
      const boss=part(crate,'Pannier crown',s*.19,1.38,.27);
      k.facet(boss,[[s*-.72,-.51],[s*1.12,-.31],[s*1.38,.30],[s*.98,.91],[s*-.62,1.16]],1.82,.105,'darkRed',0,0,-.83);
      k.facet(boss,[[s*-.58,.89],[s*.89,.66],[s*.99,.89],[s*-.56,1.08]],1.65,.028,'bone',0,0,-.96);
      k.box(crate,s*.88,0,.15,.38,.47,1.46,'grey');
    }
  }
  k.bevel(body,0,-.70,-.35,2.47,1.04,2.23,'grey');
  k.bevel(body,0,-1.24,-.35,1.91,.47,1.98,'rubber');
  k.bevel(body,0,-1.94,-.06,2.94,1.05,2.37,'frame');
  k.bevel(body,0,-1.97,-1.20,1.07,1.13,.65,'bone');
  k.hull(body,[[-1.86,.26,.12,0,.73],[-1.45,.42,.92,0,.59],[-.52,.47,1.03,0,.63]],'bone');
  k.tube(body,[0,2.08,0],[0,3.62,0],.57,'rubber');
  const head=part(body,'Bifocal head',0,3.72,-.34);
  k.hull(head,[[-1.05,.64,.30,0,-.02],[-.62,.93,.64],[.37,.90,.78],[.82,.59,.52]],'darkRed');
  k.hull(head,[[-1.10,.56,.13,0,.34],[-.74,.95,.33,0,.46],[.31,.98,.52,0,.49],[.81,.57,.25,0,.45]],'oxide');
  k.bevel(head,0,-.37,-.8,.49,.61,.67,'bone');
  for(const s of [-1,1]){
    k.lens(head,s*.40,0,-1.03,.47,.22);
    k.tube(head,[s*.77,-.06,.05],[s*1.00,-.06,.05],.34,'grey');
    k.bevel(head,s*.85,-.24,-.34,.33,.77,.58,'oxide');
  }
  k.tube(head,[-.78,.36,.36],[-1.04,1.52,.76],.081,'grey',.051);
  k.box(head,-.98,1.29,.65,.19,.45,.18,'bone').rotation.z=.16;
  k.mark(body,-.87,.59,-1.92,.31);
  return head;
}

function buildArm(k,body,s,heavy){
  const key=s<0?'leftArm':'rightArm', hinge=part(body,key,...rootPoints[key]);
  const elbowPos=[0,-2.02,-.82], end=[-s*1.38,-.78,-1.84];
  k.tube(hinge,[-.72,0,0],[.72,0,0],.67,'frame');
  k.tube(hinge,[s*.48,0,0],[s*.76,0,0],.57,'grey');
  const cap=part(hinge,'Angular pauldron',s*.10,.17,0);
  const outer=heavy?1.56:1.22;
  k.facet(cap,[[s*-.68,-.48],[s*.16,-.70],[s*outer,-.19],[s*(outer+.18),.54],[s*.47,1.16],[s*-.42,1.04]],1.63,.115,heavy?'darkRed':'oxide',0,0,-.76);
  k.facet(cap,[[s*-.35,.68],[s*.43,.84],[s*(outer+.04),.32],[s*outer,.57],[s*.44,1.03],[s*-.35,.93]],1.37,.035,heavy?'oxide':'bone',0,0,-.79);
  if(heavy){
    k.facet(cap,[[s*.30,-.42],[s*1.59,-.64],[s*2.16,.04],[s*2.05,.51],[s*.47,.80]],1.66,.08,'oxide',0,0,-.85);
    k.box(cap,s*1.23,.38,-.95,.36,.18,.055,'ivory');
  }
  beam(k,hinge,[0,-.17,.02],elbowPos,.48,.48,'grey');
  const elbow=part(hinge,key+' elbow',...elbowPos);
  k.tube(elbow,[-.52,0,0],[.52,0,0],.46,'rubber');
  k.tube(elbow,[s*.41,0,0],[s*.53,0,0],.35,'rim');
  beam(k,elbow,[0,0,0],end,.55,.53,'oxide','bone');
  const wrist=part(elbow,key+' wrist',...end);
  k.bevel(wrist,s*.10,-.02,0,.74,.62,.68,'frame');
  for(let i=0;i<3;i++){
    const x=-.21+i*.22;
    k.bevel(wrist,x,-.34,-.17,.18,.43,.38,'grey');
    k.bevel(wrist,x,-.49,-.39,.17,.18,.26,'frame');
  }
  if(s>0){
    const scope=part(wrist,'Wrist marking telescope',0,.39,-.60);
    k.hull(scope,[[-1.79,.27,.32],[-1.56,.43,.43],[.50,.45,.42],[.81,.25,.31]],'darkRed');
    k.bevel(scope,0,.32,-.38,.74,.32,1.45,'ivory');
    k.socket(scope,0,-.02,-1.87,.26,[0,0,-1],true);
    part(scope,'tagLens',0,-.02,-1.88);
  } else{
    k.bevel(wrist,s*.36,-.11,-.21,.20,.29,.40,'bone').rotation.y=s*.30;
  }
  return {hinge,elbow,wrist};
}
function buildLeg(k,body,s,heavy){
  const key=s<0?'leftLeg':'rightLeg', hinge=part(body,key,...rootPoints[key]);
  const kneePoint=[0,-3.08,-.40],end=[0,-2.65,.24];
  k.tube(hinge,[-.62,0,0],[.62,0,0],.49,'grey');
  beam(k,hinge,[0,-.12,0],kneePoint,.68,.79,heavy?'oxide':'bone');
  if(heavy){
    const apron=part(hinge,'Hinged thigh apron',s*.16,-.82,-.72);
    k.facet(apron,[[s*-.49,.48],[s*.44,.55],[s*.82,.03],[s*.63,-1.19],[s*-.18,-1.63],[s*-.54,-1.21]],.34,.076,'darkRed',0,0,-.20);
    k.facet(apron,[[s*-.37,.32],[s*.38,.37],[s*.61,.04],[s*.47,-.49],[s*-.30,-.72]],.09,.031,'oxide',0,0,-.28);
    k.box(apron,s*.16,-.26,-.334,.32,.10,.045,'bone');
  }
  const elbow=part(hinge,key+' knee',...kneePoint);
  k.tube(elbow,[-.76,0,0],[.76,0,0],.57,'frame');
  k.tube(elbow,[s*.52,0,0],[s*.78,0,0],.41,'rim');
  k.bevel(elbow,0,-.09,-.52,1.06,1.16,.83,'darkRed');
  k.bevel(elbow,0,.06,-.91,.79,.54,.35,'oxide');
  beam(k,elbow,[0,-.06,.07],end,heavy?.89:.75,.81,'oxide');
  k.bevel(elbow,s*.48,-1.38,.27,.41,1.41,.88,'bone').rotation.z=-s*.13;
  const foot=part(elbow,'Docking shoe',...end);
  k.hull(foot,[[-1.42,.52,.16,0,-.39],[-.89,.66,.28,0,-.31],[.28,.66,.38,0,-.23],[.79,.49,.27,0,-.29]],'frame');
  k.hull(foot,[[-1.35,.46,.10,0,-.11],[-.90,.61,.16,0,-.04],[-.04,.55,.24,0,.06]],'oxide');
  return {hinge,elbow};
}
export function buildMS(k,body,heavy){
  const head=chest(k,body,heavy), joints={};
  for(const s of [-1,1]){
    joints[s<0?'leftArm':'rightArm']=buildArm(k,body,s,heavy);
    joints[s<0?'leftLeg':'rightLeg']=buildLeg(k,body,s,heavy);
  }
  return (m)=>{
    const f=m.flight;
    if(!f)return;
    for(const [name,n] of Object.entries(joints)){
      const limb=f.body.limbs[name];
      n.hinge.quaternion.copy(limb.parts[0].rot);
      n.elbow.rotation.x=limb.elbow;
      if(n.wrist){
        const axis=name==='rightArm'?f.body.device.rot:f.body.leftHandRotation;
        n.wrist.quaternion.copy(limb.parts[1].rot).invert().multiply(axis);
      }
    }
    head.rotation.y=Math.atan2(-f.body.weaponLocal.x,-f.body.weaponLocal.z)*.38;
    head.rotation.x=Math.asin(THREE.MathUtils.clamp(f.body.weaponLocal.y,-1,1))*.25;
  };
}
