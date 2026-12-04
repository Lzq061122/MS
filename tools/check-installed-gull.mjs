// Exercise the imported Blender replacement triangles on the physical shoulders, hips and pack.
import {readFile} from 'node:fs/promises';
import {Group,Vector3,Matrix4,Raycaster,Triangle,DoubleSide,MeshBasicMaterial} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Flight} from '../src/flight.js';
import {createAirframe} from '../src/airframe.js';
const flight=new Flight(),rig=createAirframe(new Group(),flight);
rig.update(flight);rig.root.updateMatrixWorld(true);
const bytes=await readFile(process.argv[2]);
const loader=new GLTFLoader().register(parser=>({name:'geometryOnly',beforeRoot(){
  for(const mesh of parser.json.meshes)for(const prim of mesh.primitives)delete prim.material;
}}));
const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
const parts=[];
const material=new MeshBasicMaterial({side:DoubleSide});
for(const node of [...gltf.scene.children]){
  const name=gltf.parser.json.nodes[gltf.parser.associations.get(node).nodes].name;
  const mount=rig.root.getObjectByName(name);
  if(!mount)throw Error('Unmapped '+name);
  mount.add(node);
  node.traverse(m=>{if(m.isMesh){m.material=material;m.userData.driver=name;parts.push(m);}});
}
const hull=rig.root.getObjectByName('crewCell');
const planes=new Map();const tri=new Triangle(),a=new Vector3(),b=new Vector3(),c=new Vector3();
function triangles(m,visit){
  const geom=m.geometry,ix=geom.index,xyz=geom.attributes.position;
  for(let i=0;i<(ix?.count??xyz.count);i+=3){
    for(const [j,p] of [a,b,c].entries())p.fromBufferAttribute(xyz,ix?ix.getX(i+j):i+j).applyMatrix4(m.matrixWorld);
    visit();
  }
}
hull.traverse(m=>{if(m.isMesh)triangles(m,()=>{const n=tri.set(a,b,c).getNormal(new Vector3()),dist=n.dot(a);
  if(Math.abs(dist)>1e-8){n.divideScalar(dist);planes.set(n.toArray().map(v=>v.toFixed(6)).join(','),n);}
});});
const planeList=[...planes.values()];
function clips(){
  if(planeList.some(n=>Math.min(n.dot(a),n.dot(b),n.dot(c))>=.973))return false;
  let poly=[a,b,c];
  for(const n of planeList){
    const next=[];
    for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],dp=n.dot(p)-.973,dq=n.dot(q)-.973;
      if(dp<0)next.push(p);
      if((dp<0)!==(dq<0))next.push(p.clone().lerp(q,dp/(dp-dq)));}
    poly=next;if(!poly.length)return false;
  }
  return true;
}
const overlap={},blocked={},lanes=[],ray=new Raycaster();
const jets=flight.nozzles.map(port=>{
  const holder=rig.nozzles.get(port.id).holder;
  const length=holder.userData.visiblePlumeMetres,r=holder.userData.exitRadiusMetres;
  const u=new Vector3(port.exhaust.y?1:0,port.exhaust.y?0:1,0),v=new Vector3().crossVectors(port.exhaust,u);
  for(const [uu,vv] of [[0,0],[.64,0],[-.64,0],[0,.64],[0,-.64]])lanes.push({port,length,p:port.position.clone().addScaledVector(port.exhaust,.02).addScaledVector(u,uu*r).addScaledVector(v,vv*r)});
  return {id:port.id,position:port.position.toArray(),exhaust:port.exhaust.toArray(),radius:r,length};
});
rig.root.updateMatrixWorld(true);
for(const m of parts)triangles(m,()=>{if(clips())overlap[m.userData.driver]=(overlap[m.userData.driver]??0)+1;});
let samples=0;
function test(){
  rig.update(flight);rig.root.updateMatrixWorld(true);
  for(const {port,p,length} of lanes){
    ray.set(p,port.exhaust);ray.far=length;const hits=ray.intersectObjects(parts,false);
    if(hits.length){const key=port.id+' / '+hits[0].object.userData.driver;blocked[key]=(blocked[key]??0)+1;}
  }samples++;
}
test();
for(const [yaw,pitch,control] of [[0,0,{twoHand:true}],[1,-.8,{hold:true}],[-1.45,.85,{twoHand:true}],[0,0,{brake:true}],[0,0,{roll:1,z:1}]]){
  flight.aim(yaw,pitch);
  for(let i=0;i<90;i++){flight.update(1/90,control);if(i%12===0)test();}
}
console.log(JSON.stringify({skin:process.argv[2].split(/[\\/]/).pop(),port_count:jets.length,samples,rays_per_outlet:5,checked_surfaces:parts.length,occupied_cabin:overlap,intersected_exits:blocked,planes:planeList.map(n=>n.toArray()),jets},null,2));
if(Object.keys(overlap).length||Object.keys(blocked).length)process.exitCode=1;
