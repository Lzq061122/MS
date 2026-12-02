import * as THREE from 'three';

// The open side of the dry dock faces the work aisle. Z is its longitudinal axis.
export function createYard() {
  const root = new THREE.Group();
  root.name = '潮汐拆船坞';
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 10);
  const shape = new THREE.Shape();
  [[-1,-.56],[-.65,-1],[.62,-1],[1,-.48],[1,.58],[.58,1],[-.7,1],[-1,.64]]
    .forEach(([x,y],i)=>i ? shape.lineTo(x,y) : shape.moveTo(x,y));
  shape.closePath();
  const hull = new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});
  hull.translate(0,0,-.5);
  const material = (color,emissive=0) => new THREE.MeshStandardMaterial({color,emissive,roughness:.76,metalness:.19});
  const ochre=material(0xe69236), steel=material(0x658691), frame=material(0x293d4a),
    paint=material(0xcee0df), coral=material(0xb94836), green=material(0x387a77),
    lamp=new THREE.MeshBasicMaterial({color:0x94ffeb}), worklamp=new THREE.MeshBasicMaterial({color:0xffdf99});
  const batches=new Map(), pos=new THREE.Vector3(), scale=new THREE.Vector3(), rot=new THREE.Quaternion();
  const up=new THREE.Vector3(0,1,0), dir=new THREE.Vector3();
  function add(geo,mat,x,y,z,sx,sy,sz,q) {
    const key=geo.uuid+mat.uuid;
    if(!batches.has(key))batches.set(key,{geo,mat,poses:[]});
    batches.get(key).poses.push(new THREE.Matrix4().compose(pos.set(x,y,z),q||rot.identity(),scale.set(sx,sy,sz)));
  }
  const panel=(m,x,y,z,w,h,d)=>add(box,m,x,y,z,w,h,d);
  function beam(m,a,b,r) {
    dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=dir.length();
    rot.setFromUnitVectors(up,dir.normalize());
    add(tube,m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,length,r,rot);
  }
  // Longitudinal girders, intermittent ties and work platforms leave the pilot a view underneath.
  for(const side of [-1,1]){
    const x=side*41;
    for(const y of [-24,-31])panel(steel,x,y,-107,2.2,2.3,300);
    for(let i=0;i<20;i++){
      const z=31-i*14;
      beam(frame,[x,-24,z],[x,-31,z-7],.7);beam(frame,[x,-31,z-7],[x,-24,z-14],.7);
      panel(paint,x-side*3.6,-23,z,7.5,.8,8);
      panel(lamp,x-side*6.6,-22.45,z,1.25,.32,2.9);
    }
  }
  const craneStations=[[-57,29],[-146,35],[-236,29]];
  for(const [i,[z,h]] of craneStations.entries()){
    for(const side of [-1,1]){
      const x=side*42;
      for(const dz of [-2.8,2.8])beam(ochre,[x,-24,z+dz],[x,h,z+dz],1.25);
      for(let y=-21;y<h-5;y+=8)beam(steel,[x,y,z-2.8],[x,y+7,z+2.8],.47);
      panel(frame,x,-17.5,z,7,4.6,11);
      panel(ochre,x,h,z,8,4.3,11);
    }
    for(const dz of [-3,3]){
      panel(ochre,0,h+3,z+dz,90,1.5,1.45);
      panel(ochre,0,h-2,z+dz,90,1.28,1.45);
      for(let x=-40;x<40;x+=8)beam(ochre,[x,h-2,z+dz],[x+4,h+3,z+dz],.5);
    }
    const trolley=z===-146?-26:24;
    panel(steel,trolley,h+1,z,11,5.5,10);
    panel(paint,trolley,h-3,z,4.9,3,5);
    panel(green,trolley,h-2.8,z+2.56,3.9,1.6,.16);
    for(const d of [-1,1])beam(frame,[trolley+d*1.7,h-4,z],[trolley+d*1.7,h-14,z],.14);
    panel(ochre,trolley,h-14.6,z,5.8,1.4,2.5);
    panel(frame,-12,h-1,z+3.95,14.7,8.2,.65);
    const strokes=[[0,2.4,2.5,.45],[1.26,1.22,.45,2.1],[1.26,-1.22,.45,2.1],[0,-2.4,2.5,.45],[-1.26,-1.22,.45,2.1],[-1.26,1.22,.45,2.1],[0,0,2.5,.45]];
    function stencil(x,segments){
      for(const j of segments){
        const [dx,dy,w,t]=strokes[j];
        panel(paint,x+dx,h-1+dy,z+4.31,w,t,.08);
      }
    }
    stencil(-15,[0,1,2,3,4,5]);
    stencil(-10,[ [1,2],[0,1,6,4,3],[0,1,6,2,3] ][i]);
    for(let n=0;n<6;n++)beam(frame,[-33+n*2,h-1.4,z+3.78],[-31+n*2,h+2.7,z+3.78],.32);
  }
  // Right berth. Repeated open octagonal frames expose the keel and cable conduits of a split ship.
  const cross=[[-.95,.48],[-.62,.91],[.56,.91],[.98,.45],[.98,-.40],[.56,-.89],[-.63,-.89],[-.95,-.42]];
  for(let i=0;i<9;i++){
    const z=-58-i*8.2,s=1-.018*i;
    const rim=cross.map(([x,y])=>[37+x*12*s,-2+y*10*s,z]);
    for(let j=0;j<8;j++)beam(j===4||j===5?coral:paint,rim[j],rim[(j+1)%8],.66);
    panel(frame,37,-10,z,5.4,2.2,8.4);
    if(i<7)panel(steel,47,-2,z-3.4,1.4,7,6.5);
    for(const x of [35,39])beam(ochre,[x,-7,z+4],[x,-7,z-5],.43);
  }
  for(const [z,w,h,d,mat] of [[-148,12.6,10.4,37,paint],[-171,10.7,8.7,11,steel],[-179,8,6,7,paint],[-185,5.3,3.3,6,coral]]){
    add(hull,mat,37,-2,z,w,h,d);
  }
  for(let i=0;i<8;i++)panel(green,25.1,1.9,-132-i*3.5,1,1.45,2.4);
  for(const z of [-72,-105,-145]){
    panel(steel,31,-17,z,22,1.6,9);
    beam(ochre,[23,-16,z],[26,-6,z],.7);beam(frame,[40,-16,z],[43,-7,z],.65);
  }
  // Stacked freight and a multi-level transfer shed on the other side of the aisle.
  for(let i=0;i<10;i++){
    const z=-20-i*19, x=-39-(i%3)*3;
    panel(frame,x,-14,z,17,1.4,18);
    for(let j=0;j<1+(i%3);j++){
      const y=-10+j*5.8;
      add(hull,[green,ochre,steel][(i+j)%3],x,y,z,7,2.65,15.6);
      for(let k=0;k<5;k++)panel(frame,x+7.05,y,z-5.8+k*2.8,.22,3.8,.32);
      panel(paint,x+6.9,y+.3,z+4.6,.45,1.35,1.9);
    }
  }
  panel(steel,0,-17.5,-214,88,5.6,26);
  add(hull,paint,-24,7,-234,16,23,26);
  for(let i=0;i<6;i++){
    panel(frame,-24,-7+i*5.3,-220.8,28,2.8,.5);
    for(let j=0;j<7;j++)panel(i===4?worklamp:green,-36+j*4,-7+i*5.3,-220.48,2.7,1.15,.26);
  }
  for(const [x,z] of [[-65,-27],[65,-202]]){
    add(hull,steel,x,-13,z,8,10,26);
    beam(paint,[x,-4,z],[x,29,z],.66);
    panel(worklamp,x,29,z,1.5,1.3,1.5);
  }
  for(const {geo,mat,poses} of batches.values()){
    const mesh=new THREE.InstancedMesh(geo,mat,poses.length);
    poses.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  return root;
}
