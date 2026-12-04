import {fitGullRunningGear} from './serviceFairings.js';
import {ExtrudeGeometry, Mesh, MeshStandardMaterial, Shape} from 'three';

const finish=new MeshStandardMaterial({name:'Naval slate ceramic',color:0x465961,metalness:.36,roughness:.53});
const lip=new MeshStandardMaterial({name:'Chamfered alloy lip',color:0x829394,metalness:.71,roughness:.41});
const marker=new MeshStandardMaterial({name:'Rescue ochre enamel',color:0xe1a647,metalness:.16,roughness:.48});
function panel(parent,points,depth,z,material,name){
  const profile=new Shape();
  for(const [i,[x,y]] of points.entries())if(i===0)profile.moveTo(x,y);else profile.lineTo(x,y);
  profile.closePath();
  const mesh=new Mesh(new ExtrudeGeometry(profile,{depth,bevelEnabled:true,bevelSize:.028,bevelThickness:.024,bevelSegments:2}),material);
  mesh.name=name;mesh.userData.breakaway_panel=name.endsWith('cassette');mesh.position.z=z;parent.add(mesh);
}
// A shoulder service cover can lift clear of the upper arm; the inboard edge
// stays inside the existing guard envelope. Segmented marks identify the rescue side.
export function mountServiceArmor(root){
  fitGullRunningGear(root);
  for(const [side,s] of [['right',1],['left',-1]]){
    const shoulder=root.getObjectByName(side+'ArmShoulderGuard');
    const face=(points,depth,z,mat,name)=>panel(shoulder,points.map(([x,y])=>[s*x,y]),depth,z,mat,name);
    face([[-.36,.32],[-.19,.86],[.65,1.21],[1.49,.74],[1.59,.31],[1.26,.13],[.64,.40]],.96,-.66,finish,side+' dorsal cassette');
    face([[.70,.42],[1.50,.27],[1.57,.32],[1.48,.41],[.74,.55]],.15,-.75,lip,side+' inspection rail');
    for(let k=0;k<(s>0?2:1);k++){
      const x=.10+.23*k;
      face([[x,.65],[x+.10,.70],[x+.24,.92],[x+.12,.96]],.023,-.70,marker,side+' service band '+k);
    }
  }
}
