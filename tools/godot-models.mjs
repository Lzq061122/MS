import {dressReefForExport} from '../src/reefDockDress.js';
import {createForgeFrame} from '../src/forgeFrames.js';
import {embedForgeMaterials} from './forge-textures.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { deflateSync, crc32 } from 'node:zlib';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Armament } from '../src/armament.js';
import { createAirframe } from '../src/airframe.js';
import { createCockpit } from '../src/cockpit.js';
import { createEnemyArt } from '../src/enemyArt.js';
import { createEnemyMotion, ENEMIES } from '../src/enemyMotion.js';
import { Flight } from '../src/flight.js';
import { createEscortTransport } from '../src/escortTransport.js';
import { createPatrolScenery } from '../src/patrolScenery.js';
import { PATROL_LANDMARKS } from '../src/convoyPatrol.js';
import { FLIGHT_MAPS } from '../src/flightMaps.js';
import { createPanelAttention } from '../src/panelAttention.js';
import { createRange } from '../src/range.js';

const noop = () => {};

function png(width, height, pixels) {
  const chunk = (type, data) => {
    const bytes = Buffer.concat([Buffer.from(type), data]);
    const result = Buffer.alloc(bytes.length + 8);
    result.writeUInt32BE(data.length);
    bytes.copy(result, 4);
    result.writeUInt32BE(crc32(bytes), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4;
  const raster = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) raster.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(raster)),chunk('IEND',Buffer.alloc(0))]);
}

// The native port draws its instrument faces in Godot. This adapter lets the
// shared pose builder create those surfaces and the exporter retain data textures.
class NativeCanvas {
  constructor() {
    this.width = this.height = 1;
    this.data = null;
    let flipY = false;
    this.context = new Proxy({
      createImageData:(w,h) => new ImageData(new Uint8ClampedArray(w*h*4),w,h),
      createLinearGradient:() => ({addColorStop:noop}),
      putImageData:image => { this.data = image.data; },
      scale:(_,y) => { if (y<0) flipY = !flipY; },
      drawImage:image => {
        const stride = image.width*4;
        this.data = new Uint8ClampedArray(image.data.length);
        for (let y=0; y<image.height; y++) this.data.set(image.data.subarray(y*stride,(y+1)*stride),
          (flipY ? image.height-1-y : y)*stride);
      },
    }, {get(target,key) { return target[key] ?? noop; }});
  }
  getContext() { return this.context; }
  toBlob(callback) { callback(new Blob([png(this.width,this.height,this.data)])); }
}
globalThis.HTMLCanvasElement ??= NativeCanvas;
globalThis.document ??= {createElement:() => new NativeCanvas()};
globalThis.ImageData ??= class {
  constructor(data,width,height) { Object.assign(this,{data,width,height}); }
};
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); }
};

export const CABINS = ['panorama','linear','analog'];

export function makeCabin(preset) {
  const scene = new THREE.Scene(), body = new THREE.Group();
  scene.add(body);
  const eye = new THREE.PerspectiveCamera(69,1,.035,5500);
  body.add(eye);
  const cockpit = createCockpit(scene,body,{paintDisplays:false});
  cockpit.setPreset(preset);
  const model = body.getObjectByName('cockpitStructure');
  const panels = createPanelAttention(body);
  return {body, eye, cockpit, model, panels};
}

export function trackNodes(root) {
  const list = [];
  root.traverse(node => list.push(node));
  return list;
}

function bakeInstances(node) {
  const base = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const copies = [];
  for (let i=0; i<node.count; i++) {
    node.getMatrixAt(i,matrix);
    const geometry = base.clone().applyMatrix4(matrix);
    if (node.instanceColor) {
      node.getColorAt(i,tint);
      const existing = geometry.getAttribute('color');
      const color = new Float32Array(geometry.getAttribute('position').count*3);
      for (let j=0; j<color.length; j+=3) {
        color[j] = tint.r * (existing ? existing.getX(j/3) : 1);
        color[j+1] = tint.g * (existing ? existing.getY(j/3) : 1);
        color[j+2] = tint.b * (existing ? existing.getZ(j/3) : 1);
      }
      geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
    }
    copies.push(geometry);
  }
  const material = node.material.clone();
  if (node.instanceColor) material.vertexColors = true;
  const baked = new THREE.Mesh(mergeGeometries(copies),material);
  baked.position.copy(node.position);
  baked.quaternion.copy(node.quaternion);
  baked.scale.copy(node.scale);
  baked.name = node.name;
  node.parent.add(baked);
  node.removeFromParent();
  for (const copy of copies) copy.dispose();
  base.dispose();
}

async function exportModel(root, filename, folder, manifest) {
  const original = trackNodes(root), model = root.clone(true), exported = trackNodes(model);
  manifest[filename] = Object.fromEntries(original.flatMap((node,index) => node.name ? [[index,node.name]] : []));
  for (const [index, node] of exported.entries()) {
    node.name = 'gull_' + index;
    node.userData = node.userData.breakaway_panel ? {breakaway_panel:true,combatPart:node.userData.combatPart} : {};
    if (node.isPoints) node.material = new THREE.PointsMaterial({vertexColors:true});
    if (node.isMesh && ((node.material.map?.isCanvasTexture && !node.material.map.image.data) || node.material.isShaderMaterial)) {
      node.material = new THREE.MeshBasicMaterial({color:0x091317});
    }
    // Static maps are batched for Godot without a vendor glTF instancing extension.
    if (node.isInstancedMesh) bakeInstances(node);
  }
  const glb = await new GLTFExporter().parseAsync(model,{onlyVisible:false,binary:true,trs:true});
  let packed=await embedForgeMaterials(glb);
  if(filename.startsWith('hull-')){
    const {fitGullSkin}=await import('./fit-gull-skin.mjs');
    const shell=await readFile(new URL('../assets/gull-refit/Gull-A.glb',import.meta.url));
    packed=fitGullSkin(packed,shell,manifest[filename]);
  }
  await writeFile(new URL(filename+'.glb',folder),packed);
}

export async function buildGodotAssets(folder) {
  await mkdir(folder,{recursive:true});
  const manifest = {};
  const stage = new THREE.Scene();
  const range = createRange(stage);
  const flight = new Flight();
  const hull = createAirframe(new THREE.Group(),flight);
  const arms = new Armament(flight,range,hull);
  for (const preset of CABINS) {
    const cabin = makeCabin(preset);
    await exportModel(cabin.model,'cab-'+preset,folder,manifest);
  }
  for (const id of Object.keys(FLIGHT_MAPS)) {
    range.reset('',id);
    const {site,marks} = range.visualModels;
    if(id==='reef')dressReefForExport(site);
    await exportModel(site,'map-'+id,folder,manifest);
    for (const [index,mark] of marks.entries()) await exportModel(mark,'mark-'+id+'-'+index,folder,manifest);
  }
  for (const id of Object.keys(ENEMIES)) {
    const art = createEnemyArt(id,{batch:true});
    art.animate(createEnemyMotion(id),0,0);
    await exportModel(art.root,'enemy-'+id,folder,manifest);
    if (id === 'skate') {
      await exportModel(createForgeFrame('aether').root,'wing-skate',folder,manifest);
    }
  }
  for (const loadout of ['close','remote']) {
    arms.reset(loadout);
    hull.update(flight);
    await exportModel(hull.root,'hull-'+loadout,folder,manifest);
  }
  await exportModel(range.visualModels.sky,'sky',folder,manifest);
  await exportModel(createEscortTransport(),'escort-transport',folder,manifest);
  await exportModel(createPatrolScenery(PATROL_LANDMARKS),'patrol-scenery',folder,manifest);
  await writeFile(new URL('nodes.json',folder), JSON.stringify(manifest));
}
