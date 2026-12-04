import {mountServiceArmor} from './gullServiceArmor.js';
import { BufferAttribute, Group, MathUtils, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import {GULL_SCALE} from './gullFrame.js';
import {authoredJoints} from './gullJointFit.js';
import { readBlenderMeshes } from './blenderMeshes.js';
import { mountGullTrunk } from './gullTorsoFit.js';
import models from './generated/gullBlender.js';
import cabinCuts from './generated/gullCabinCuts.js';

const v = (x=0,y=0,z=0) => new Vector3(x,y,z);
const mirrored = new Matrix4().makeScale(1,1,-1);
const down = v(0,-1,0);
const rotation = (angle) => new Matrix4().makeRotationFromQuaternion(angle);
// Reserve a little travel in the guiding fingers. The other two fingers and
// the palm remain on the calibrated sleeve throughout a one-handed stroke.
// Entries are spare curl, then the beginning and end of its take-up.
const gripTravel = {
  saber:  [[.19,.28,.93],[0,0,1],[0,0,1],[.25,0,.56],[.20,.12,.81]],
  hammer: [[.28,.32,.94],[.15,.10,.78],[0,0,1],[0,0,1],[.30,0,.62]],
};
// With the short upright handles, the thumb folds across the face opposite
// the palm. These stops seat its last pad against the bevelled sleeve.
const shortGripThumb = [1.17,-.90,-.76384];
let artwork;

function discardCollapsedFaces(geometry) {
  const vertices=geometry.attributes.position, indices=geometry.index.array;
  const a=v(),b=v(),c=v(),valid=[];
  for(let i=0;i<indices.length;i+=3) {
    a.fromBufferAttribute(vertices,indices[i]);
    b.fromBufferAttribute(vertices,indices[i+1]).sub(a);
    c.fromBufferAttribute(vertices,indices[i+2]).sub(a);
    if(b.cross(c).lengthSq()>1e-19)valid.push(indices[i],indices[i+1],indices[i+2]);
  }
  if(valid.length!==indices.length)
    geometry.setIndex(new BufferAttribute(new indices.constructor(valid),1));
}

// Keep the model's detail groups intact in model space, including the wear marks
// and locks parented to particular plates. Its GLB faces +Z, the simulator -Z.
function getArtwork() {
  if (artwork) return artwork;
  const scene = readBlenderMeshes(models.gull);
  scene.updateMatrixWorld(true);
  const machined=readBlenderMeshes(cabinCuts.geometry);
  const interiors=new Map(machined.children.map(obj=>[obj.name,obj]));
  const removed=new Set(cabinCuts.removed);
  const finishes=new Map();
  const palette={bone:[0xc8cec1,.24,.57],blue:[0x425965,.46,.50],blue_hi:[0x637f88,.41,.46],gray:[0x798582,.48,.54],orange:[0xd39543,.27,.50],iron:[0x485052,.69,.42]};
  artwork = [];
  for (const assembly of scene.children) {
    assembly.traverse(part => {
      if (!part.isMesh) return;
      const sourceName=part.name||part.parent.name;
      if(removed.has(sourceName))return;
      const cut=interiors.get(sourceName);
      const shape=cut ? (cut.isMesh?cut:cut.children.find(c=>c.material.name===part.material.name)) : part;
      if(!shape)return;
      const geometry = shape.geometry.clone();
      geometry.applyMatrix4(new Matrix4().multiplyMatrices(mirrored,shape.matrixWorld));
      const indices = geometry.index.array;
      for (let i=0;i<indices.length;i+=3) [indices[i],indices[i+1]]=[indices[i+1],indices[i]];
      geometry.computeBoundingBox();
      const name=part.name||(part===part.parent.children[0]?part.parent.name:part.parent.name+' / '+part.material.name);
      let paint=part.material;
      if (palette[paint.name]){
        if(!finishes.has(paint)){const [color,metal,rough]=palette[paint.name];const coated=paint.clone();coated.color.setHex(color);coated.metalness=metal;coated.roughness=rough;finishes.set(paint,coated);}
        paint=finishes.get(paint);
      }
      artwork.push({ assembly:assembly.name, name, geometry, material:paint });
    });
  }
  return artwork;
}

// The art maquette stands straight with its hands open. Each driven segment is
// fitted in its own joint coordinates, leaving the actual wrist and grip in place.
export function mountGullArtwork(root, flight, editable, joints) {
  const named = name => root.getObjectByName(name);
  const pieces = getArtwork(), remaining = new Set(pieces);
  const take = (pattern, list=pieces) => list.filter(p=>remaining.has(p)&&pattern.test(p.assembly));
  function place(parts, parent, matrix) {
    if(!parts.length)return;
    for(const part of parts) {
      remaining.delete(part);
      const geometry=part.geometry.clone().applyMatrix4(matrix);
      discardCollapsedFaces(geometry);
      const mesh=new Mesh(geometry,part.material);
      mesh.name=editable || part.material.transparent ? part.name : '';
      mesh.userData.blenderPart=part.name;
      parent.add(mesh);
    }
  }
  root.updateMatrixWorld(true);
  const rigAxis = vector => new Quaternion().setFromUnitVectors(down,vector.clone().normalize());

  for(const [label,code,side,s] of [['Left','L','left',-1],['Right','R','right',1]]) {
    const arm=side+'Arm',leg=side+'Leg';
    const armParts=take(new RegExp('^'+label+' '));
    const legParts=take(new RegExp('^'+code+' '));
    const a = expression => take(expression,armParts);
    const l = expression => take(expression,legParts);
    // A shared bind transform places both ends of each authored segment on the
    // simulation's pivots. Keep the taper, panel seams and struts together.
    const bone=(from,to,length)=>{
      const source=to.clone().sub(from);
      return rotation(rigAxis(length)).scale(v(GULL_SCALE,GULL_SCALE,GULL_SCALE))
        .multiply(rotation(rigAxis(source)).invert())
        .multiply(new Matrix4().makeTranslation(-from.x,-from.y,-from.z));
    };
    const dress=(parts,target,matrix)=>place(parts,named(target),matrix);
    const limb=flight.body.limbs[arm];
    const [shoulder,elbow,wristCenter]=authoredJoints(arm);
    const upper=bone(shoulder,elbow,limb.upper), fore=bone(elbow,wristCenter,limb.lower);
    dress(a(/shoulder bearing|upper arm tie rod/),arm+'LoadFrame',upper);
    dress(a(/shoulder/),arm+'ShoulderGuard',upper);
    dress(a(/upper arm/),arm+'UpperGuard',upper);
    const pinBind=new Matrix4().makeScale(GULL_SCALE,GULL_SCALE,GULL_SCALE).multiply(new Matrix4().makeTranslation(-elbow.x,-elbow.y,-elbow.z));
    dress(a(/elbow (through-pin|axle center|flywheel|hub face|hub inset|inner bearing)/),arm+'OutputFrame',pinBind);
    dress(a(/elbow|load link|wrist boot|wrist swivel/),arm+'OutputFrame',fore);
    dress(a(/forearm/),arm+'ForearmShield',fore);

    const wrist=named(arm+'Wrist');
    const center=new Group(); center.name=arm+'End'; wrist.add(center);
    const handRotation=new Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2);
    const handBind=rotation(handRotation).scale(v(GULL_SCALE,GULL_SCALE,GULL_SCALE))
      .multiply(new Matrix4().makeTranslation(-wristCenter.x,-wristCenter.y,-wristCenter.z));
    const palm=new Group(); palm.name=arm+'Palm'; palm.userData.serviceRole='armor'; wrist.add(palm);
    place(a(/back of hand|palm/),palm,handBind);
    const bends=[];
    function digit(name,points,pattern,angles,start,finish,digitIndex){
      let parent=wrist, previous=v();
      for(let j=0;j<3;j++){
        const point=points[j].clone().applyMatrix4(handBind);
        const hinge=new Group(); hinge.name=name+['Base','Middle','Tip'][j];
        hinge.userData.articulated=true; hinge.position.copy(point).sub(previous);
        parent.add(hinge);
        const local=new Matrix4().makeTranslation(-point.x,-point.y,-point.z).multiply(handBind);
        place(a(pattern(j+1)),hinge,local);
        const open = name.endsWith('Thumb') ? s*[1.54,.59,.45][j] : 0;
        bends.push({hinge,open,closed:s*angles[j],start:start+j*.025,finish:finish+j*.025,digitIndex,j});
        parent=hinge; previous=point;
      }
    }
    for(const [i,[label,bias]] of [['index',.064],['middle',0],['ring',.035],['pinky',.110]].entries()){
      const z=-.346+i*.157;
      // Different authored link lengths meet the same sleeve at different stop angles.
      const stop=[1.18518,1.40566,1.28359,1.04025][i];
      // The load-bearing middle and ring fingers catch first; the index,
      // little finger and opposing thumb settle after the palm is seated.
      const [start,finish]=[[.11,.83],[0,.68],[.05,.76],[.16,.90]][i];
      digit(arm+'Digit'+(i+1),[v(s*2.704,6.825+bias*.2,z),v(s*2.615,6.502+bias,z),
        v(s*2.432,6.305+bias,z+.023)],j=>new RegExp(label+' (segment|joint|shell) '+j+'$'),[.32*stop,.50*stop,.55*stop],start,finish,i);
    }
    digit(arm+'Thumb',[v(s*2.440,7.073,-.309),v(s*2.258,6.895,-.429),v(s*2.171,6.678,-.454)],
      j=>new RegExp('thumb (segment|swivel) '+j+'$'),[1.14,.52,.45],.24,.95,4);
    joints[arm].fingers=(closure,weapon,pressure=0,seated=1)=>{
      const travel=gripTravel[weapon];
      for(const {hinge,open,closed,start,finish,digitIndex,j} of bends) {
        const curl=MathUtils.smoothstep(closure,start,finish);
        let angle=open+(closed-open)*curl;
        if(travel) {
          const [spare,begin,end]=travel[digitIndex];
          const slack=spare*(1-MathUtils.smoothstep(pressure,begin,end));
          if(digitIndex===4)angle=MathUtils.lerp(angle,shortGripThumb[j],seated*(1-slack));
          else angle-=(closed-open)*curl*seated*slack;
        }
        hinge.rotation.y=angle;
      }
    };
    const upBind=rigAxis(limb.upper).multiply(rigAxis(elbow.clone().sub(shoulder)).invert());
    const foreBind=rigAxis(limb.lower).multiply(rigAxis(wristCenter.clone().sub(elbow)).invert());
    const shoulderGuard=named(arm+'ShoulderGuard');
    const shoulderRest=upBind.clone().invert();
    // The bearing turns inside a floating shoulder cassette attached to the clavicle.
    joints[arm].trimShoulder=rotation=>shoulderGuard.quaternion.copy(rotation).invert().multiply(shoulderRest);
    joints[arm].showBind=()=>{
      shoulderGuard.quaternion.identity();
      joints[arm].shoulder.quaternion.copy(upBind).invert();
      joints[arm].elbow.quaternion.copy(upBind).multiply(foreBind.clone().invert());
      wrist.quaternion.copy(foreBind).multiply(handRotation.clone().invert());
      for(const {hinge} of bends)hinge.quaternion.identity();
    };
    const [hip,knee,ankle]=authoredJoints(leg);
    const legBody=flight.body.limbs[leg];
    const thigh=bone(hip,knee,legBody.upper),shin=bone(knee,ankle,legBody.lower);
    dress(l(/大腿/),leg+'ThighPlate',thigh);
    dress(l(/髋轴|腿部主梁/),leg+'LoadFrame',thigh);
    dress(l(/白色膝盾|膝前承托|膝下衬板/),leg+'KneeAbutment',shin);
    dress(l(/膝减振/),leg+'KneeDampers',shin);
    dress(l(/膝轴|膝后护罩|小腿主梁/),leg+'OutputFrame',shin);
    dress(l(/后胫/),leg+'CalfExchanger',shin);
    dress(l(/外胫/),leg+'ShinSideGuard',shin);
    dress(l(/胫甲|小腿前导轨/),leg+'ShinPlate',shin);
    const foot=new Matrix4().makeScale(GULL_SCALE,GULL_SCALE,GULL_SCALE).multiply(new Matrix4().makeTranslation(-ankle.x,-ankle.y,-ankle.z));
    dress(l(/足底|跟底|粗底/),leg+'Sole',foot);
    dress(l(/踝/),leg+'End',foot);
    dress(l(/后跟/),leg+'HeelShell',foot);
    dress(l(/前掌|脚背/),leg+'InstepShell',foot);
  }

  mountServiceArmor(root);
  mountGullTrunk({root, flight, remaining, take, place, named});
  if(remaining.size) throw new Error('Unassigned Blender airframe part: '+[...remaining].map(p=>p.assembly).join(', '));
  root.userData.blenderSource='砾鸥-Blender/砾鸥.glb';
}
