import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Flight } from '../src/flight.js';
import { createAirframe } from '../src/airframe.js';

const flight = new Flight();
const model = createAirframe(new Group(), flight, { editable: true });
const loadoutArg=process.argv.find(a=>a.startsWith('--armament='))?.slice(11);
if(loadoutArg) {
  const [loadout,held]=loadoutArg.split('/');
  flight.mountEquipment(loadout,held,[true,true,true]);
  model.setArmament({loadout,held});
}
model.update(flight);
model.root.updateMatrixWorld(true);
const hardware = [];
model.root.traverseVisible(part => { if (part.isMesh) hardware.push(part); });

const point=new Vector3(), cavityRatio=.973;
const housingFaces=new Map(), surface=new Triangle(), unit=new Vector3();
model.root.getObjectByName('crewCell').traverseVisible(mesh=>{
  if(!mesh.isMesh)return;
  const positions=mesh.geometry.attributes.position, index=mesh.geometry.index;
  for(let i=0;i<(index?.count??positions.count);i+=3){
    [surface.a,surface.b,surface.c].forEach((p,j)=>p.fromBufferAttribute(positions,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld));
    surface.getNormal(unit);
    const distance=unit.dot(surface.a);
    if(Math.abs(distance)<1e-8)continue;
    const normal=unit.clone().divideScalar(distance);
    housingFaces.set(normal.toArray().map(n=>n.toFixed(6)).join(','),{normal,length:normal.length()});
  }
});
const flatPlanes=[...housingFaces.values()];
assert.ok(flatPlanes.length>6,'expected the original faceted chest housing');

const loader = new GLTFLoader().register(parser => ({
  name: 'geometryOnly',
  beforeRoot() {
    for (const mesh of parser.json.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  },
}));
for (const variant of ['analog','linear','panorama']) {
  const file = await readFile(new URL('../assets/cockpits/' + variant + '.glb', import.meta.url));
  const glb = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  glb.scene.updateMatrixWorld(true);
  let minimum=Infinity, maxRatio=0, vertices=0;
  glb.scene.traverseVisible(mesh => {
    if(!mesh.isMesh)return;
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      for(const {normal,length} of flatPlanes) {
        const q=normal.dot(point);
        minimum=Math.min(minimum,(1-q)/length);maxRatio=Math.max(maxRatio,q);
      }
      vertices++;
    }
  });
  assert.ok(vertices>0 && minimum>=.030 && maxRatio<cavityRatio,
    variant+' installation misses housing fit: '+minimum+' m, ratio '+maxRatio);
  console.log(variant+': '+vertices+' vertices, housing clearance '+(1000*minimum).toFixed(2)+' mm');
}

// Clip full triangles to the installation volume. Testing their corners alone would miss
// an internal post whose edges cross the cockpit, or a plate that encloses a complete cabin.
function entersCabin(a,b,c) {
  for(const {normal:n} of flatPlanes) {
    if(Math.min(n.dot(a),n.dot(b),n.dot(c))>=cavityRatio)return false;
  }
  let polygon=[a,b,c];
  for(const {normal:n} of flatPlanes) {
    const next=[];
    for(let j=0;j<polygon.length;j++) {
      const p=polygon[j],q=polygon[(j+1)%polygon.length];
      const dp=n.dot(p)-cavityRatio,dq=n.dot(q)-cavityRatio;
      if(dp<0)next.push(p);
      if((dp<0)!==(dq<0))next.push(p.clone().lerp(q,dp/(dp-dq)));
    }
    polygon=next;
    if(!polygon.length)return false;
  }
  return true;
}
const tri=new Triangle();
for(const mesh of hardware) {
  const positions=mesh.geometry.attributes.position,index=mesh.geometry.index;
  for(let i=0;i<(index?.count??positions.count);i+=3) {
    [tri.a,tri.b,tri.c].forEach((v,j)=>v.fromBufferAttribute(positions,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld));
    assert.ok(!entersCabin(tri.a,tri.b,tri.c),mesh.name+' enters protected cabin space');
  }
}
console.log(hardware.length+' visible neutral hardware meshes clear all three cabin installations.');

const ray = new Raycaster(), origin = new Vector3();
ray.layers.enableAll();
const lanes = [];
for (const port of flight.nozzles) {
  const holder = model.nozzles.get(port.id).holder;
  const transverse = new Vector3(port.exhaust.y ? 1 : 0, port.exhaust.y ? 0 : 1, 0);
  const cross = new Vector3().crossVectors(port.exhaust, transverse);
  const inFront = hardware.filter(mesh => mesh.userData.serviceModule !== holder.name);
  const radius = holder.userData.exitRadiusMetres;
  for (const [u,v] of [[0,0],[.64,0],[-.64,0],[0,.64],[0,-.64]]) {
    const start = port.position.clone().addScaledVector(port.exhaust,.02)
      .addScaledVector(transverse,u*radius).addScaledVector(cross,v*radius);
    lanes.push({port, inFront, start, length:holder.userData.visiblePlumeMetres});
  }
}
let samples = 0;
function checkExits() {
  model.update(flight);
  model.root.updateMatrixWorld(true);
  for (const lane of lanes) {
    ray.set(origin.copy(lane.start),lane.port.exhaust);
    ray.far = lane.length;
    const first = ray.intersectObjects(lane.inFront, false)[0];
    assert.ok(!first, lane.port.id + ' intersects ' + first?.object.name + ' at pose ' + samples);
  }
  samples++;
}
checkExits();
const maneuvers = [
  [1.5,0,0,{twoHand:true}], [1.4,-.85,.71,{twoHand:true,hold:true}],
  [1.5,0,0,{hold:true}], [1.4,1.85,-1.46,{hold:true}],
  [1.5,0,0,{twoHand:true,hold:true}], [1.4,-2.2,-.4,{twoHand:true,hold:true}],
  [1.5,0,0,{hold:true}], [1.6,0,0,{align:true}],
];
for (const [seconds,yaw,pitch,control] of maneuvers) {
  flight.aim(yaw,pitch);
  for (let step=0; step<Math.round(seconds*90); step++) {
    flight.update(1/90,control);
    if (step%6 === 0) checkExits();
  }
}
console.log(flight.nozzles.length + ' nozzle exits × 5 rays × ' + samples + ' sampled poses are unobstructed.');
