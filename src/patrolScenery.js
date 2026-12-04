import * as THREE from 'three';
import { createReef } from './mapReef.js';

// Reuse broken ring hardware at the outer stations. Their bearings and visual
// silhouettes remain recognizable before the small service lights resolve.
export function createPatrolScenery(landmarks) {
  const root = new THREE.Group();
  const wrecks = createReef();
  const cache = new Map();
  const paint = new THREE.MeshStandardMaterial({color:0x526c70,roughness:.76,metalness:.38});
  const lamp = new THREE.MeshBasicMaterial({color:0x85e4cf});
  const amber = new THREE.MeshBasicMaterial({color:0xffbb65});
  const stem = new THREE.CylinderGeometry(.26,.37,5,8);
  const band = new THREE.TorusGeometry(1.04,.16,6,16);
  function add(geometry,material,position,name) {
    const part = new THREE.Mesh(geometry,material);
    part.name = name;
    part.position.copy(position);
    root.add(part);
    return part;
  }
  function debris(name,position,scale,turn) {
    const source = wrecks.getObjectByName(name);
    if (!cache.has(name)) {
      const geometry = source.geometry.clone();
      geometry.computeBoundingBox();
      const center = geometry.boundingBox.getCenter(new THREE.Vector3());
      geometry.translate(-center.x,-center.y,-center.z);
      cache.set(name,geometry);
    }
    const part = add(cache.get(name),source.material,position,name);
    part.rotation.y = turn;
    part.scale.setScalar(scale);
  }
  const kits = {
    distress:['倾覆渡船 · 舷窗和双机尾',.52], relay:['背后高架桁梁',1.2],
    buoy:['背向定位的日翼',.74], junction:['翻转的远岸管廊',1.2],
    shelter:['脱落的气密壁层',1.1], port:['左舷未对接的断桥',1.1],
  };
  let previous = new THREE.Vector3();
  for (const [i,site] of landmarks.entries()) {
    const point = new THREE.Vector3(...site.position);
    const travel = point.clone().sub(previous);
    const side = new THREE.Vector3(-travel.z,0,travel.x).normalize();
    const turn = i*1.31;
    if (kits[site.kind]) {
      const [name,scale]=kits[site.kind];
      const base=point.clone().addScaledVector(side,36);
      debris(name,base,scale,turn);
      const post=site.optical ? new THREE.Vector3(...site.optical).add(new THREE.Vector3(0,-2.6,0)) : point.clone().addScaledVector(side,18);
      add(stem,paint,post,site.name+' · 桅');
      post.y+=2.6;
      add(band,site.kind==='distress'?amber:lamp,post,site.name+' · 定位灯').rotation.y=turn;
    }
    if (travel.length()>450) {
      for (const [fraction,lateral,name,scale] of [
        [.26,-110,'殖民环段 3',.72], [.52,140,'背向定位的日翼',1.52], [.78,-85,'脱落散热板',1.6],
      ]) {
        const position=previous.clone().lerp(point,fraction).addScaledVector(side,lateral);
        position.y+=lateral*.18;
        debris(name,position,scale,turn+fraction*2);
      }
    }
    previous=point;
  }
  // Port-side of the shelter leg, leaving the centerline free for the tug.
  debris('倾覆渡船 · 舷窗和双机尾',new THREE.Vector3(1494,83,-390),.81,-.64);
  const originals = new Set(wrecks.children.map(part=>part.geometry));
  for (const geo of originals) geo.dispose();
  return root;
}
