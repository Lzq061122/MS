import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fitCabinLayer } from './cabinEnvelope.js';
import { createPilot } from './pilot.js';
import { createInstruments } from './instruments.js';
import { addCabinArmor, foldedSkin } from './cabinArt.js';
import { buildRetroCabin, RETRO_VIEWPORTS } from './retroCabin.js';
import { buildLinearSeat } from './linearSeat.js';
import { createOpticalGlass } from './opticalMonitors.js';
import { makePanoramaWall } from './panoramaDisplay.js';
import { readBlenderMeshes } from './blenderMeshes.js';
import cockpitFittings from './cockpitFittings.json' with { type: 'json' };

function material(color, metalness = 0.35, roughness = 0.55) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: color,
    emissiveIntensity: 0.09,
  });
}

const m = {
  hull: material(0x4d566a, 0.38, 0.47),
  roof: material(0x666c7b, 0.34, 0.55),
  frame: material(0x292d40, 0.52, 0.44),
  sill: material(0x535a72, 0.40, 0.49),
  trim: material(0x78868a, 0.72, 0.38),
  rubber: material(0x172227, 0.05, 0.85),
  well: material(0x101b20, 0.25, 0.79),
  dark: material(0x273238, 0.29, 0.72),
  bolt: material(0x8b9996, 0.8, 0.36),
  ochre: material(0xd09a54, 0.36, 0.46),
  ceramic: material(0xc7c8bf, 0.16, 0.35),
  ceramicShade: material(0x9fa7b4, 0.18, 0.44),
  ceramicEdge: material(0x687588, 0.33, 0.42),
  gunBlue: material(0x4a526d, 0.42, 0.49),
  sealBlue: material(0x222738, 0.18, 0.69),
  nickel: material(0x9ea9bd, 0.51, 0.31),
  coral: material(0xc25148, 0.24, 0.47),
  ice: new THREE.MeshBasicMaterial({color:0xacc7e0,toneMapped:false}),
  shellBlue: material(0x6c778b, 0.14, 0.59),
  sleeve: material(0x354251, 0.04, 0.89),
  sleeveLight: material(0xa9afae, 0.08, 0.74),
  seam: material(0x2b323d, 0.02, 0.90),
  glove: material(0xd1cbb9, 0.05, 0.72),
  glovePad: material(0x535968, 0.08, 0.70),
  boot: material(0x293237, 0.04, 0.91),
  band: material(0xaba78c, 0.29, 0.6),
  cyan: new THREE.MeshBasicMaterial({ color: 0x92e3d6, toneMapped: false }),
  warm: new THREE.MeshBasicMaterial({ color: 0xd9a36b, toneMapped: false }),
};
for (const key of ['ceramic','ceramicShade','ceramicEdge','gunBlue','sealBlue','nickel','ice']) {
  m[key].side = THREE.DoubleSide;
}

// A seamless woven bump map follows the moving sleeves' UVs. Its very shallow
// relief is chiefly visible when the pilot looks down at the pressure suit.
const weaveSize = 64;
const weave = new Uint8Array(weaveSize * weaveSize * 4);
for (let y=0;y<weaveSize;y++) {
  for (let x=0;x<weaveSize;x++) {
    const across=Math.cos(x*Math.PI/2)*(.5+.5*Math.cos(y*Math.PI/4));
    const along=Math.cos(y*Math.PI/2)*(.5-.5*Math.cos(x*Math.PI/4));
    const value=Math.round(124+42*(across+along));
    const offset=4*(y*weaveSize+x);
    weave[offset]=weave[offset+1]=weave[offset+2]=value;
    weave[offset+3]=255;
  }
}
const fabric=new THREE.DataTexture(weave,weaveSize,weaveSize);
fabric.wrapS=fabric.wrapT=THREE.RepeatWrapping;
fabric.repeat.set(6,8);
fabric.magFilter=THREE.LinearFilter;
fabric.minFilter=THREE.LinearMipmapLinearFilter;
fabric.generateMipmaps=true; fabric.needsUpdate=true;
for(const cloth of [m.sleeve,m.glove,m.seam]){
  cloth.bumpMap=fabric;
  cloth.bumpScale=.00065;
}

const cube = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.SphereGeometry(1, 16, 10);
const post = new THREE.CylinderGeometry(1, 1, 1, 12);
const hex = new THREE.CylinderGeometry(1, 1, 1, 6);
const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(parent, geo, mat, x, y, z) {
  const object = new THREE.Mesh(geo, mat);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function box(parent, x, y, z, w, h, d, mat) {
  const object = mesh(parent, cube, mat, x, y, z);
  object.scale.set(w, h, d);
  return object;
}

function oval(parent, x, y, z, w, h, d, mat) {
  const object = mesh(parent, ball, mat, x, y, z);
  object.scale.set(w, h, d);
  return object;
}

function cylinder(parent, x, y, z, r, h, mat) {
  const object = mesh(parent, post, mat, x, y, z);
  object.scale.set(r, h, r);
  return object;
}

function screw(parent, x, y, z, r = 0.008) {
  const object = mesh(parent, hex, m.bolt, x, y, z);
  object.scale.set(r, 0.004, r);
  object.rotation.x = Math.PI / 2;
  return object;
}

function plate(parent, x, y, z, w, h, d, chamfer, mat) {
  const a = w / 2,
    b = h / 2;
  const c = Math.min(chamfer, a * 0.8, b * 0.8);
  const shape = new THREE.Shape();
  shape.moveTo(-a + c, -b);
  shape.lineTo(a - c, -b);
  shape.lineTo(a, -b + c);
  shape.lineTo(a, b - c);
  shape.lineTo(a - c, b);
  shape.lineTo(-a + c, b);
  shape.lineTo(-a, b - c);
  shape.lineTo(-a, -b + c);
  shape.closePath();
  const depth = Math.max(0.001, d - 0.003);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  return mesh(parent, geometry, mat, x, y, z);
}

function beam(parent, a, b, width, depth, mat) {
  const direction = b.clone().sub(a);
  const object = box(parent, 0, 0, 0, width, direction.length(), depth, mat);
  object.quaternion.setFromUnitVectors(Y, direction.normalize());
  object.position.copy(a).lerp(b, 0.5);
  return object;
}

function pipe(parent, points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points);
  return mesh(parent, new THREE.TubeGeometry(curve, 16, radius, 7, false), mat, 0, 0, 0);
}

// The dozens of fasteners, panel edges and ribs are fixed to one frame.
// Combine them locally so looking around the cabin remains inexpensive.
function bake(group) {
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  const meshes = [];
  const parts = new Map();
  group.traverse((object) => {
    if (object.isMesh) meshes.push(object);
  });
  for (const object of meshes) {
    const source = object.geometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld));
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    }
    if (!parts.has(object.material)) parts.set(object.material, []);
    parts.get(object.material).push(geometry);
    object.removeFromParent();
  }
  for (const [mat, list] of parts) {
    const geometry = mergeGeometries(list);
    for (const part of list) part.dispose();
    if (geometry) group.add(new THREE.Mesh(geometry, mat));
  }
}

function buildFront(shell) {
  // This is the pressure bulkhead behind the lower instrument rack. The
  // side pods and pedals are mounted against it, with the outside above it.
  plate(shell, 0, -0.714, -1.118, 2.3, 0.707, 0.092, 0.08, m.dark);
  plate(shell, 0, -0.572, -1.097, 0.73, 0.421, 0.056, 0.044, m.hull);
  plate(shell, 0, -0.563, -1.058, 0.63, 0.146, 0.035, 0.021, m.frame);
  plate(shell, 0, -0.561, -1.035, 0.54, 0.092, 0.019, 0.011, m.rubber);
  for (let i = 0; i < 5; i++) {
    const grille = box(shell, 0, -0.59 + i * 0.014, -1.021, 0.511, 0.006, 0.022, m.sill);
    grille.rotation.x = -0.36;
  }
  for (const s of [-1, 1]) {
    screw(shell, s * 0.292, -0.61, -1.032, 0.007);
    screw(shell, s * 0.292, -0.511, -1.032, 0.007);
    const support = plate(shell, s * 0.53, -0.424, -1.066, 0.39, 0.32, 0.077, 0.03, m.hull);
    support.rotation.y = -s * 0.21;
    const mount = plate(shell, s * 0.395, -0.34, -0.972, 0.195, 0.101, 0.137, 0.017, m.frame);
    mount.rotation.y = -s * 0.19;
    beam(shell, V(s * 0.43, -0.395, -1.036), V(s * 0.393, -0.298, -0.906), 0.08, 0.047, m.sill);
    const shoulder = plate(shell, s * 0.785, -0.43, -1.064, 0.175, 0.29, 0.08, 0.034, m.frame);
    shoulder.rotation.y = -s * 0.28;
    for (const j of [-1, 0, 1]) {
      const vent = box(shell, s * 0.786, -0.44 + j * 0.036, -1.009, 0.104, 0.011, 0.015, m.rubber);
      vent.rotation.y = -s * 0.29;
    }
    beam(shell, V(s * 0.335, -0.466, -1.051), V(s * 0.396, -0.426, -1.038), 0.028, 0.033, m.trim);
    beam(shell, V(s * 0.356, -0.513, -1.058), V(s * 0.356, -0.807, -1.067), 0.041, 0.041, m.frame);
    plate(shell, s * 0.14, -0.723, -1.05, 0.245, 0.155, 0.033, 0.023, m.sill);
    plate(shell, s * 0.14, -0.723, -1.027, 0.187, 0.104, 0.023, 0.013, m.dark);
    box(shell, s * 0.14, -0.719, -1.01, 0.078, 0.012, 0.02, m.ochre);
  }
  for (const s of [-1, 1]) {
    // Low front coaming splits into three independently mounted instrument pods.
    beam(shell, V(s * 0.34, -0.335, -1.075), V(s * 0.6, -0.31, -1.04), 0.035, 0.093, m.sill);
    beam(shell, V(s * 0.6, -0.31, -1.04), V(s * 0.97, -0.33, -0.96), 0.037, 0.093, m.sill);
    beam(shell, V(s * 0.97, -0.33, -0.96), V(s * 1.14, -0.44, -0.61), 0.055, 0.085, m.sill);
    beam(shell, V(s * 0.34, -0.351, -1.04), V(s * 0.92, -0.375, -0.95), 0.065, 0.06, m.dark);
    for (const x of [0.407, 0.46, 0.52]) {
      const edge = box(shell, s * x, -0.335, -1.012, 0.027, 0.006, 0.025, m.rubber);
      edge.rotation.y = -s * 0.15;
    }
    const lower = plate(shell, s * 0.76, -0.55, -0.957, 0.47, 0.2, 0.15, 0.04, m.frame);
    lower.rotation.y = -s * 0.34;
    const corner = plate(shell, s * 0.95, -0.4, -0.84, 0.19, 0.14, 0.075, 0.027, m.hull);
    corner.rotation.y = -s * 0.6;
    screw(shell, s * 0.93, -0.42, -0.785);
  }
  beam(shell, V(-0.34, -0.331, -1.154), V(0.34, -0.331, -1.154), 0.033, 0.065, m.frame);
}

function buildBay(shell) {
  // Floors, roof and aft bulkhead let a pilot inspect a full interior.
  box(shell, 0, -0.9, -0.06, 2.26, 0.1, 2.52, m.dark);
  box(shell, 0, 0.76, 0.18, 2.24, 0.09, 2.0, m.roof);
  box(shell, 0, -0.01, 1.12, 2.23, 1.57, 0.1, m.hull);
  for (const s of [-1, 1]) {
    box(shell, s * 1.12, -0.53, 0.1, 0.12, 0.76, 2.14, m.hull);
    box(shell, s * 1.12, 0.18, 0.86, 0.12, 0.79, 0.44, m.roof);
    beam(shell, V(s * 1.12, -0.2, -0.84), V(s * 1.12, -0.2, 0.89), 0.06, 0.065, m.sill);
    beam(shell, V(s * 0.835, 0.626, -0.93), V(s * 0.89, 0.7, 0.95), 0.07, 0.11, m.frame);
    for (const z of [-0.34, 0.37, 0.91]) {
      beam(shell, V(s * 1.1, -0.22, z), V(s * 1.1, 0.42, z + 0.08), 0.056, 0.062, m.frame);
      beam(shell, V(s * 1.1, 0.42, z + 0.08), V(s * 0.86, 0.7, z + 0.14), 0.056, 0.065, m.frame);
    }
    for (const z of [-0.74, -0.34, 0.06, 0.46, 0.86]) {
      const panel = plate(shell, s * 1.047, -0.46, z, 0.34, 0.35, 0.024, 0.031, m.sill);
      panel.rotation.y = (-s * Math.PI) / 2;
      for (const dz of [-0.09, 0, 0.09]) {
        box(shell, s * 1.03, -0.53, z + dz, 0.018, 0.075, 0.04, m.rubber);
      }
    }
    const console = plate(shell, s * 0.66, -0.59, -0.52, 0.44, 0.29, 0.81, 0.043, m.frame);
    console.rotation.z = s * 0.07;
    const armrest = box(shell, s * 0.57, -0.414, -0.31, 0.28, 0.067, 0.33, m.rubber);
    armrest.rotation.x = 0.05;
    for (let i = 0; i < 7; i++)
      box(shell, s * 0.57, -0.376, -0.43 + i * 0.04, 0.22, 0.006, 0.014, m.dark);
    const handrail = [
      V(s * 0.88, -0.23, -0.73),
      V(s * 0.84, -0.18, -0.65),
      V(s * 0.84, -0.17, -0.43),
      V(s * 0.88, -0.23, -0.36),
    ];
    pipe(shell, handrail, 0.012, m.ochre);
    for (const z of [-0.81, -0.88]) {
      const switchBase = box(shell, s * 0.83, -0.436, z, 0.076, 0.022, 0.035, m.rubber);
      switchBase.rotation.y = -s * 0.2;
      box(shell, s * 0.83, -0.42, z, 0.048, 0.016, 0.021, m.sill);
    }
    pipe(
      shell,
      [
        V(s * 0.98, -0.29, 0.9),
        V(s * 1.0, -0.3, 0.31),
        V(s * 0.98, -0.31, -0.46),
        V(s * 0.89, -0.44, -0.77),
      ],
      0.02,
      m.rubber,
    );
    for (const x of [0.38, 0.49]) box(shell, s * x, -0.837, -0.53, 0.026, 0.035, 1.15, m.frame);
    const roofPanel = plate(shell, s * 0.51, 0.704, 0.1, 0.69, 1.19, 0.033, 0.025, m.hull);
    roofPanel.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++)
      box(shell, s * 0.55, 0.683, -0.22 + i * 0.072, 0.27, 0.012, 0.024, m.dark);
    box(shell, s * 0.78, 0.62, 0.05, 0.037, 0.035, 0.37, m.frame);
    box(shell, s * 0.78, 0.598, 0.05, 0.014, 0.008, 0.29, m.cyan);
    for (const dz of [-0.25, -0.19, -0.13]) box(shell, s * 0.95, -0.204, dz, 0.09, 0.008, 0.02, m.ochre);
  }
  const rearDoor = plate(shell, 0, -0.01, 1.042, 0.99, 1.24, 0.06, 0.16, m.frame);
  rearDoor.rotation.y = Math.PI;
  plate(shell, 0, -0.01, 0.996, 0.85, 1.07, 0.055, 0.13, m.sill);
  box(shell, 0.26, 0.02, 0.95, 0.15, 0.038, 0.06, m.ochre);
  for (const x of [-0.22, 0.22]) box(shell, x, -0.83, -0.4, 0.13, 0.02, 1.08, m.sill);
}

export function createCockpit(scene, body, {paintDisplays = true} = {}) {
  const cabin = new THREE.Group();
  cabin.name = 'cockpitStructure';
  body.add(cabin);
  const shell = new THREE.Group();
  shell.name = 'seatCushions';
  cabin.add(shell);
  for (const s of [-1, 1]) {
    const cushion = oval(shell, s * 0.3, -0.23, 0.4, 0.11, 0.3, 0.13, m.rubber);
    cushion.rotation.z = -s * 0.16;
    beam(shell, V(s * 0.31, -0.7, -0.01), V(s * 0.39, 0.14, 0.46), 0.075, 0.13, m.frame);
  }
  plate(shell, 0, -0.37, 0.33, 0.62, 0.81, 0.15, 0.093, m.rubber).rotation.x = -0.15;
  plate(shell, 0, 0.0, 0.38, 0.32, 0.27, 0.13, 0.084, m.rubber);
  box(shell, 0, -0.65, -0.13, 0.7, 0.14, 0.75, m.rubber);
  for (let i = 0; i < 9; i++) box(shell, 0, -0.55 + 0.066 * i, 0.241, 0.42, 0.013, 0.018, m.dark);
  bake(shell);
  const kit = { m, box, oval, screw, plate, cylinder, beam, pipe, bake, V, foldedSkin };
  const readDisplays = createInstruments(cabin, kit);
  const animatePilot = createPilot(cabin, kit);
  const cool = new THREE.PointLight(0xc4ccff, 2.8, 3.6, 2);
  cool.position.set(-0.48, 0.4, 0.11);
  cabin.add(cool);
  const amber = new THREE.PointLight(0xaad8e7, 1.20, 2.8, 2);
  amber.position.set(0.77, 0.13, -0.3);
  cabin.add(amber);
  const builders = { panorama: addCabinArmor, analog: buildRetroCabin, linear: buildLinearSeat };
  const variants = new Map();
  let current = '';
  function mountFittings(key, layer) {
    const authored = readBlenderMeshes(cockpitFittings[key]);
    const panels = [];
    for (const group of [...authored.children[0].children]) {
      const parent = group.name === 'cockpitStructure' ? layer : cabin.getObjectByName(group.name);
      if (!parent) throw Error('Missing cockpit mount: ' + group.name);
      group.name = key + '-' + group.name + '-fittings';
      parent.add(group);
      if (parent !== layer) panels.push(group);
    }
    return panels;
  }
  function setPreset(id) {
    const key = Object.hasOwn(builders,id) ? id : 'panorama';
    if (key === current) return;
    if (current) {
      const previous = variants.get(current);
      previous.layer.visible = false;
      for (const panel of previous.fittings) panel.visible = false;
    }
    if (!variants.has(key)) {
      const layer = new THREE.Group();
      layer.name = 'cockpit-' + key;
      cabin.add(layer);
      const structure=new THREE.Group(), moving=new THREE.Group();
      layer.add(structure,moving);
      if (key === 'panorama') {
        buildFront(structure);
        buildBay(structure);
      }
      const tick=builders[key](structure,kit,moving);
      bake(structure);
      if (key === 'panorama') layer.add(makePanoramaWall());
      if (key === 'analog') for (const spec of RETRO_VIEWPORTS) layer.add(createOpticalGlass(spec));
      const fittings=mountFittings(key, layer);
      fitCabinLayer(layer);
      variants.set(key,{layer,tick,fittings});
    }
    const active = variants.get(key);
    active.layer.visible = true;
    for (const panel of active.fittings) panel.visible = true;
    animatePilot.setPreset(key);
    readDisplays.setPreset(key);
    cool.color.setHex(key === 'linear' ? 0xbde0dc : key === 'analog' ? 0xd9d1bb : 0xc4ccff);
    amber.color.setHex(key === 'linear' ? 0x89d2c1 : key === 'analog' ? 0xf0c48e : 0xaad8e7);
    current = key;
  }
  return {
    setPreset,
    update(dt, flight, input, info) {
      if (info.preset) setPreset(info.preset);
      animatePilot(dt, flight, input, info);
      variants.get(current)?.tick?.(flight);
      if (paintDisplays) readDisplays(dt, flight, input, info);
    },
  };
}
