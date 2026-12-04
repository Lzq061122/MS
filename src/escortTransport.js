import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Short-haul cargo tug. A spine carries the bridge, six detachable pods and twin drives.
export function createEscortTransport() {
  const root = new THREE.Group();
  const batches = new Map();
  const colors = {frame:0x4a565f, armour:0x92a8ad, pod:0xb88c59, brace:0x586971,
    inset:0x283c43, glass:0x369caa, engine:0x82d5df, marker:0xffca75};
  function plate(geometry, finish, x, y, z) {
    const batch = batches.get(finish) ?? [];
    batch.push(geometry.translate(x,y,z).toNonIndexed());
    batches.set(finish,batch);
    geometry.dispose();
  }
  function box(finish,x,y,z,w,h,l) {
    plate(new THREE.BoxGeometry(w,h,l),finish,x,y,z);
  }
  function pod(finish,x,y,z,w,h,l,bevel) {
    const outline = new THREE.Shape();
    const a = w/2, b = h/2, c = bevel;
    outline.moveTo(-a+c,-b);
    for (const [px,py] of [[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]) outline.lineTo(px,py);
    outline.closePath();
    const geo = new THREE.ExtrudeGeometry(outline,{depth:l,bevelEnabled:false}).translate(0,0,-l/2);
    // Extrusion already has separate faces.
    const batch = batches.get(finish) ?? [];
    batch.push(geo.translate(x,y,z));
    batches.set(finish,batch);
  }
  function bell(finish,x,z,back,front,length) {
    plate(new THREE.CylinderGeometry(back,front,length,12).rotateX(Math.PI/2),finish,x,-.12,z);
  }
  box('frame',0,0,.1,2.15,1.9,14.3);
  pod('armour',0,.24,-5.88,4.7,2.85,3.55,.56);
  pod('frame',0,1.45,-5.72,3.47,1.31,2.65,.36);
  for (const side of [-1,1]) {
    box('glass',side*.81,1.65,-7.055,1.39,.43,.08);
    box('glass',side*1.74,1.62,-5.98,.06,.38,1.12);
    for (const z of [-2.6,.7,4]) {
      const x=side*2.08;
      pod('pod',x,0,z,2.72,2.4,3.02,.34);
      for (const dz of [-1.18,1.18]) pod('brace',x,0,z+dz,2.80,2.48,.17,.36);
      box('inset',x+side*1.37,.27,z,.04,.49,1.28);
      box('marker',x+side*1.40,.29,z-.43,.045,.09,.25);
      box('armour',x,1.22,z,1.35,.10,.87);
    }
    pod('armour',side*1.82,-.05,6.1,2.22,2.21,2.92,.34);
    bell('frame',side*1.82,7.58,.87,.61,1.13);
    bell('inset',side*1.82,8.12,.77,.72,.12);
    bell('engine',side*1.82,8.19,.46,.46,.04);
    box('marker',side*1.92,.63,-7.67,.24,.23,.08);
  }
  box('frame',0,1.1,1.6,.35,.51,8.2);
  for (const [finish,geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    const luminous = ['glass','engine','marker'].includes(finish);
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:colors[finish],
      metalness:luminous ? .22 : .36,roughness:luminous ? .35 : .69,
      emissive:luminous ? colors[finish] : 0,emissiveIntensity:luminous ? .6 : 0}));
    mesh.name = 'transport-'+finish;
    root.add(mesh);
    for (const part of geometries) part.dispose();
  }
  return root;
}
