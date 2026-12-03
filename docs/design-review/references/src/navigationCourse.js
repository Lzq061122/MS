import * as THREE from 'three';

const GATE_RADIUS = 10;
const BERTH_RADIUS = 8;
export function createNavigationCourse(spec) {
  const positions = spec.route.map(([,x,y,z]) => new THREE.Vector3(x,y,z));
  const marks = positions.map((point,i) => {
    const root = new THREE.Group();
    root.position.copy(point);
    const berth = i === positions.length-1, radius = berth ? BERTH_RADIUS : GATE_RADIUS;
    const tint = berth ? 0xffc774 : 0x8fe7d7;
    const lit = new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide});
    const housing = new THREE.MeshStandardMaterial({color:0x586c71,roughness:.73,metalness:.25});
    const tab = new THREE.BoxGeometry(.52,1.45,.64);
    const arc = new THREE.TorusGeometry(radius+.18,.17,6,10,.38);
    const target = {name:spec.route[i][0],position:root.position,velocity:new THREE.Vector3(),radius};
    for(let k=0;k<4;k++){
      const angle = Math.PI*(.25+k*.5);
      const light = new THREE.Mesh(arc,lit);
      light.rotation.z = angle-.19;
      const post = new THREE.Mesh(tab,housing);
      post.position.set(Math.cos(angle)*(radius+.76),Math.sin(angle)*(radius+.76),0);
      post.rotation.z=angle-Math.PI/2;
      for(const part of [post,light])part.userData.target=target;
      root.add(post,light);
    }
    return {root,target,lit,tint};
  });
  const state = {stage:0,finished:false,holding:0,goal:marks[0].target.name};
  function update(dt,previous,position,speed) {
    if(state.finished)return false;
    const i=state.stage,goal=positions[i];
    if(i===positions.length-1){
      state.holding = position.distanceToSquared(goal)<=BERTH_RADIUS**2 && speed<=2
        ? Math.min(1,state.holding+dt) : 0;
      if(state.holding<1)return false;
      state.finished=true;
      return true;
    }
    const dz=position.z-previous.z;
    if(!dz)return false;
    const t=(goal.z-previous.z)/dz;
    if(t<0 || t>1)return false;
    const x=previous.x+(position.x-previous.x)*t-goal.x;
    const y=previous.y+(position.y-previous.y)*t-goal.y;
    if(x*x+y*y>GATE_RADIUS**2)return false;
    state.stage++;
    state.goal=marks[state.stage].target.name;
    return true;
  }
  function reset(){
    Object.assign(state,{stage:0,finished:false,holding:0,goal:marks[0].target.name});
  }
  return {marks,state,update,reset};
}
