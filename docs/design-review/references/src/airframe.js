import * as THREE from 'three';
import { buildIndustrialTorso } from './industrialChassis.js';
import { buildGullArm } from './gullArms.js';
import { buildGullFoot, buildGullLeg } from './gullLegs.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mountHandles } from './mechanicalHand.js';
import { makeArmament } from './armamentArt.js';
import { FUNNEL_DOCKS, hammerHeadOffset } from './armamentLayout.js';
import { mountGullArtwork } from './gullBlenderRig.js';
import { GULL_SCALE } from './gullFrame.js';
import { mountRangefinder } from './weaponModels.js';

// Clipped rectangular sections give outer panels distinct faces at monitor
// scale. Sections are specified as height, width, depth and fore/aft offset.
function shellGeometry(sections) {
  const rings = sections.map(([y, w, h, z]) => {
    const x = w * 0.5,
      d = h * 0.5,
      cutX = x * 0.3,
      cutZ = d * 0.36;
    return [
      [-x + cutX, -d],
      [x - cutX, -d],
      [x, -d + cutZ],
      [x, d - cutZ],
      [x - cutX, d],
      [-x + cutX, d],
      [-x, d - cutZ],
      [-x, -d + cutZ],
    ].map(([a, b]) => [a, y, b + z]);
  });
  const vertices = [];
  const face = (a, b, c) => vertices.push(...a, ...b, ...c);
  for (let j = 0; j < rings.length - 1; j++) {
    const lower = rings[j],
      upper = rings[j + 1];
    for (let i = 0; i < lower.length; i++) {
      const k = (i + 1) % lower.length;
      face(lower[i], upper[i], lower[k]);
      face(lower[k], upper[i], upper[k]);
    }
  }
  const bottom = rings[0],
    top = rings[rings.length - 1];
  for (let i = 1; i < bottom.length - 1; i++) {
    face(bottom[0], bottom[i], bottom[i + 1]);
    face(top[0], top[i + 1], top[i]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function batchArmor(owner, moving, vertexFinish) {
  const buckets = new Map();
  owner.updateWorldMatrix(true, true);
  const inverse = owner.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4();
  function collect(node) {
    if (node !== owner && moving.has(node)) return;
    for (const child of node.children) collect(child);
    if (!node.isMesh || node.name || node.material.transparent) return;
    const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    geometry.deleteAttribute('uv');
    geometry.clearGroups();
    geometry.applyMatrix4(transform.multiplyMatrices(inverse, node.matrixWorld));
    if (vertexFinish) {
      const color = node.material.color;
      const colors = new Float32Array(3 * geometry.getAttribute('position').count);
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = color.r;
        colors[i + 1] = color.g;
        colors[i + 2] = color.b;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const finish = vertexFinish || node.material;
    if (!buckets.has(finish)) buckets.set(finish, []);
    buckets.get(finish).push({ node, geometry });
  }
  collect(owner);
  for (const [material, items] of buckets) {
    const geometry = mergeGeometries(items.map((item) => item.geometry));
    for (const item of items) {
      item.node.removeFromParent();
      item.geometry.dispose();
    }
    const section = new THREE.Mesh(geometry, material);
    section.name = owner.name + ' • ' + material.name;
    owner.add(section);
  }
}

// The external shell shares the same torso origin, pivots and arm/device poses
// as the mass model. The eye sits inside the chest plating.
export function createAirframe(body, flight, { editable = false } = {}) {
  const root = new THREE.Group();
  root.name = 'airframe';
  root.userData = { design: '砾鸥', livery: 'GULL', metersPerUnit: 1, forward: '-Z', up: '+Y' };
  body.add(root);
  const mat = (c, metal = 0.5, rough = 0.56) =>
    new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough });
  const armor = mat(0xa8a99f, 0.38, 0.58),
    white = mat(0xd9d5ca, 0.24, 0.55),
    dark = mat(0x272c34, 0.62, 0.49),
    mid = mat(0x64707b, 0.68, 0.43),
    accent = mat(0xc56d2d, 0.4, 0.43);
  const blue = mat(0x303b54, 0.42, 0.49),
    vent = mat(0x13191f, 0.39, 0.68),
    titanium = mat(0xa6aaa4, 0.87, 0.32),
    ceramic = mat(0xb79565, 0.5, 0.52);
  const sensor = new THREE.MeshBasicMaterial({ color: 0x63e7ff });
  const machined = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.65,
    roughness: 0.45,
    vertexColors: true,
  });
  for (const [material, name] of [
    [armor, 'Warm gray alloy'],
    [white, 'Bone white enamel'],
    [dark, 'Graphite joint'],
    [mid, 'Machined steel'],
    [accent, 'Port orange'],
    [blue, 'Slate blue enamel'],
    [vent, 'Recess'],
    [titanium, 'Pin metal'],
    [ceramic, 'Copper ceramic'],
    [sensor, 'Optical glass'],
    [machined, 'Nozzle assembly'],
  ]) {
    material.name = name;
  }
  const box = new THREE.BoxGeometry(1, 1, 1),
    cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  const beveled = shellGeometry([
    [-0.5, 0.77, 0.74, 0.03],
    [-0.3, 1, 1, 0],
    [0.3, 1, 0.96, 0],
    [0.5, 0.77, 0.79, 0.035],
  ]);
  const bell = new THREE.CylinderGeometry(1, 0.61, 1, 16, 1, true);
  const innerBell = bell.clone();
  const innerIndices = innerBell.index.array;
  for (let i = 0; i < innerIndices.length; i += 3)
    [innerIndices[i + 1], innerIndices[i + 2]] = [innerIndices[i + 2], innerIndices[i + 1]];
  for (let i = 0; i < innerBell.attributes.normal.array.length; i++)
    innerBell.attributes.normal.array[i] *= -1;
  const lip = new THREE.TorusGeometry(1, 0.105, 5, 16);
  const slotRim = new THREE.TorusGeometry(1, 0.135, 5, 12);
  const circle = new THREE.CircleGeometry(1, 16);
  const localUp = new THREE.Vector3(0, 1, 0);
  function solid(parent, geom, x, y, z, w, h, d, material) {
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  const block = (parent, x, y, z, w, h, d, m) => solid(parent, box, x, y, z, w, h, d, m);
  const shell = (parent, x, y, z, w, h, d, m, geometry = beveled) =>
    solid(parent, geometry, x, y, z, w, h, d, m);
  // Draw a panel perimeter in its own face plane. Gaps between adjacent
  // perimeters expose the recessed substrate even when seen close up.
  function panel(parent, x, y, z, outline, depth, bevel, finish, mirror = 1) {
    const shape = new THREE.Shape();
    outline.forEach(([px, py], i) => (i ? shape.lineTo(mirror * px, py) : shape.moveTo(mirror * px, py)));
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: 1,
    });
    return solid(parent, geometry, x, y, z, 1, 1, 1, finish);
  }
  function rod(parent, from, to, radius, finish) {
    const start = new THREE.Vector3(...from),
      end = new THREE.Vector3(...to);
    const delta = end.clone().sub(start),
      center = start.addScaledVector(delta, 0.5);
    const item = solid(
      parent,
      cylinder,
      center.x,
      center.y,
      center.z,
      radius,
      delta.length(),
      radius,
      finish,
    );
    item.quaternion.setFromUnitVectors(localUp, delta.normalize());
    return item;
  }
  function axle(parent, x, y, z, radius, span, sign) {
    const axis = solid(parent, cylinder, x, y, z, radius * 0.48, span * 0.82, radius * 0.48, titanium);
    axis.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      const journal = solid(
        parent,
        cylinder,
        x + side * span * 0.34,
        y,
        z,
        radius,
        span * 0.32,
        radius,
        dark,
      );
      journal.rotation.z = Math.PI / 2;
      const keeper = solid(
        parent,
        cylinder,
        x + side * span * 0.17,
        y,
        z,
        radius * 0.8,
        span * 0.055,
        radius * 0.8,
        mid,
      );
      keeper.rotation.z = Math.PI / 2;
    }
    const hub = solid(
      parent,
      cylinder,
      x + sign * span * 0.5,
      y,
      z,
      radius * 0.77,
      0.12,
      radius * 0.77,
      titanium,
    );
    hub.rotation.z = Math.PI / 2;
    const bearing = solid(
      parent,
      slotRim,
      x + sign * (span * 0.5 + 0.077),
      y,
      z,
      radius * 0.54,
      radius * 0.54,
      radius * 0.54,
      blue,
    );
    bearing.rotation.y = Math.PI / 2;
    const pin = solid(
      parent,
      cylinder,
      x + sign * (span * 0.5 + 0.08),
      y,
      z,
      radius * 0.27,
      0.14,
      radius * 0.27,
      ceramic,
    );
    pin.rotation.z = Math.PI / 2;
  }
  // The pilot views the training range through external panorama sensors.
  const fixed = new THREE.Group();
  fixed.name = 'torsoStructure';
  root.add(fixed);
  function rigidSection(name) {
    const section = new THREE.Group();
    section.name = name;
    fixed.add(section);
    return section;
  }
  const head = rigidSection('headOptics'),
    waist = rigidSection('pelvisAndSkirts'),
    pack = rigidSection('propulsionPack');
  function module(parent, name, role) {
    const group = new THREE.Group();
    group.name = name;
    group.userData.serviceRole = role;
    parent.add(group);
    return group;
  }
  const chassisKit={block,shell,solid,cylinder,panel,rod,axle,lip,module,
    white,armor,blue,mid,dark,vent,ochre:accent,sensor,titanium,ceramic,loft:shellGeometry};
  buildIndustrialTorso(chassisKit,fixed,head,waist,pack,flight);
  const joints = {};
  for (const [name, limb] of Object.entries(flight.body.limbs)) {
    const arm = name.endsWith('Arm'),
      g = new THREE.Group();
    g.name = name;
    g.position.copy(limb.pivot);
    root.add(g);
    const elbow = new THREE.Group();
    elbow.name = name + (arm ? 'Elbow' : 'Knee');
    elbow.position.copy(limb.upper);
    g.add(elbow);
    joints[name] = { shoulder: g, elbow };
    if (arm) buildGullArm(chassisKit,name,g,elbow);
    else buildGullLeg(chassisKit,name,g,elbow);
    const end = new THREE.Group();
    end.name = name + (arm ? 'Wrist' : 'Ankle');
    end.position.copy(limb.lower);
    elbow.add(end);
    if (!arm) buildGullFoot(chassisKit,end,name);
    joints[name].end = end;

  }
  const device = new THREE.Group();
  device.name = 'trainingDevice';
  root.add(device);
  const receiver=new THREE.Group();
  receiver.name='trainingReceiver';
  receiver.userData.serviceRole='equipment';
  device.add(receiver);
  shell(receiver, 0, 0, -.46, .53, .43, 1.05, mid);
  shell(receiver, 0, .19, -.49, .59, .16, .97, white);
  block(receiver, 0, 0.01, -1.06, 0.45, 0.46, 0.53, dark);
  block(receiver, 0, 0, -1.34, 0.31, 0.3, 0.05, sensor);
  block(receiver, .273, 0, -.190, .025, .18, .20, accent);
  shell(receiver, 0, 0.32, -0.23, 0.4, 0.22, 0.48, blue);
  solid(receiver,slotRim,0,.31,-.503,.095,.095,.095,titanium);
  const sightLens=solid(receiver,circle,0,.31,-.510,.065,.065,1,sensor);
  sightLens.rotation.y=Math.PI;
  for (const z of [-.72, -.51, -.30]) {
    shell(receiver, -.25, .075, z, .12, .29, .12, dark);
    shell(receiver, .25, .075, z, .12, .29, .12, dark);
  }
  mountHandles(device,{rubber:vent,mid,accent,armor,dark,titanium});
  mountRangefinder(receiver);
  const flameGeometry = new THREE.ConeGeometry(1, 1, 12, 1, true);
  flameGeometry.translate(0, 0.5, 0);
  const hot = new THREE.MeshBasicMaterial({
    color: 0xbeffff,
    transparent: true,
    opacity: 0.93,
    depthWrite: false,
  });
  const gas = new THREE.MeshBasicMaterial({
    color: 0x399ce2,
    transparent: true,
    opacity: 0.39,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const outletMesh = new Map();
  const sectionOwners = new Set([root, fixed, head, waist, pack, device,
    ...Object.values(joints).flatMap((j) => [j.shoulder, j.elbow, j.end])]);
  device.userData.serviceRole = 'equipment';
  for (const [name,joint] of Object.entries(joints)) {
    joint.end.userData.serviceRole = name.endsWith('Arm') ? 'equipment' : 'armor';
  }
  const nozzles = new Set();
  for (const port of flight.nozzles) {
    const holder = new THREE.Group(),
      plume = new THREE.Group();
    holder.name = 'nozzle:' + port.id;
    plume.name = 'plume:' + port.id;
    holder.position.copy(port.position);
    holder.quaternion.setFromUnitVectors(localUp, port.exhaust);
    holder.userData = {
      nozzle: port.id,
      serviceRole: 'equipment',
      type: port.kind,
      bank: port.bank,
      forceDirection: port.direction.toArray(),
      capacityN: port.capacity,
    };
    root.add(holder);
    holder.add(plume);
    const main = port.kind === 'main',
      radius = main ? 0.54 : 0.108,
      depth = main ? 0.8 : 0.21;
    holder.userData.exitRadiusMetres = radius;
    holder.userData.visiblePlumeMetres = main ? 3.55 : 0.55;
    shell(holder, 0, -depth * 0.92, 0, 2.42 * radius, main ? 0.56 : 0.22, 2.42 * radius, main ? blue : armor);
    solid(holder, bell, 0, -depth * 0.5, 0, radius, depth, radius, main ? mid : dark);
    const rim = solid(holder, lip, 0, 0, 0, radius, radius, radius, main ? titanium : ceramic);
    rim.rotation.x = -Math.PI / 2;
    solid(holder, innerBell, 0, -0.27 * depth, 0, radius * 0.86, depth * 0.51, radius * 0.86, vent);
    const recessed = solid(holder, circle, 0, -0.49 * depth, 0, radius * 0.69, radius * 0.69, 1, dark);
    recessed.rotation.x = -Math.PI / 2;
    const innerRing = solid(
      holder,
      slotRim,
      0,
      -depth * 0.37,
      0,
      radius * 0.59,
      radius * 0.59,
      radius * 0.59,
      main ? ceramic : mid,
    );
    innerRing.rotation.x = -Math.PI / 2;
    for (let i = 0; i < (main ? 12 : 6); i++) {
      const t = (i * Math.PI * 2) / (main ? 12 : 6),
        r = radius * 0.85;
      const rib = block(
        holder,
        r * Math.cos(t),
        -depth * 0.26,
        r * Math.sin(t),
        radius * 0.12,
        depth * 0.47,
        radius * 0.12,
        main ? ceramic : mid,
      );
      rib.rotation.y = -t;
    }
    const inner = solid(
      plume,
      flameGeometry,
      0,
      -0.032,
      0,
      radius * 0.68,
      main ? 1.8 : 0.55,
      radius * 0.68,
      hot,
    );
    const outer = solid(plume, flameGeometry, 0, 0, 0, radius * 0.84, holder.userData.visiblePlumeMetres, radius * 0.84, gas);
    inner.renderOrder = 2;
    outer.renderOrder = 3;
    plume.visible = false;
    plume.scale.setScalar(0);
    nozzles.add(holder);
    if (editable) {
      for (const mesh of holder.children) {
        if (!mesh.isMesh) continue;
        const source = mesh.material.color,
          geometry = mesh.geometry.clone();
        const colors = new Float32Array(3 * geometry.attributes.position.count);
        for (let i = 0; i < colors.length; i += 3) {
          colors[i] = source.r;
          colors[i + 1] = source.g;
          colors[i + 2] = source.b;
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mesh.userData.finish = mesh.material.name;
        mesh.geometry = geometry;
        mesh.material = machined;
      }
    } else batchArmor(holder, new Set([plume]), machined);
    outletMesh.set(port.id, { holder, plume });
  }
  mountGullArtwork(root,flight,editable,joints);
  root.traverse(node => {
    if (node.isGroup && !nozzles.has(node) && (node.userData.serviceRole || node.userData.articulated)) sectionOwners.add(node);
  });
  if (editable) {
    const counts = new Map();
    root.traverse((node) => {
      if (node.name || !node.parent) return;
      const group = node.parent.name || 'component';
      const finish = node.userData.finish || node.material?.name || (node.isMesh ? 'surface' : 'mount');
      const stem = group + ' / ' + finish;
      const number = (counts.get(stem) || 0) + 1;
      counts.set(stem, number);
      node.name = stem + ' ' + String(number).padStart(2, '0');
    });
  } else {
    const boundaries = new Set([...sectionOwners,...nozzles]);
    for (const owner of sectionOwners) batchArmor(owner,boundaries);
  }
  function identifySurfaces(node, role, group) {
    if (node.userData.serviceRole) { role=node.userData.serviceRole; group=node.name; }
    if (node.isMesh) {
      node.userData.serviceRole=role;
      node.userData.serviceModule=group;
    }
    for (const child of node.children) identifySurfaces(child,role,group);
  }
  identifySurfaces(root,'frame','torsoStructure');
  // The sensor feed masks the airframe it is mounted on, including its held
  // equipment. Its complete articulated geometry still drives the muzzle and
  // the independent cockpit pose readout, without occluding nearby beacons.
  root.traverse((n) => n.layers.set(1));
  let armament, weaponState;
  function setArmament(state) {
    weaponState=state;
    if(!armament && !state?.loadout)return;
    if(!armament)armament=makeArmament(chassisKit,device,root,receiver,joints.leftArm.elbow,assembly=>{
      const groups=new Set();
      assembly.traverse(o=>{if(o.isGroup)groups.add(o);});
      if(!editable)for(const g of groups)batchArmor(g,groups);
      identifySurfaces(assembly,'equipment',assembly.name);
      assembly.traverse(o=>{o.layers.mask=root.layers.mask;});
    });
    armament.set(state,flight.body.gripRoll);
  }
  const tip = new THREE.Vector3();
  // Hip skirts hinge on the same bearing as the leg. The mounting slides
  // part slightly when armed to clear the author's overlapping parked plates.
  const aprons=[];
  for(const [side,prefix,sign] of [['left','port',-1],['right','starboard',1]]) {
    for(const [part,x,z] of [['FlankApron',.12,0],['HipApron',.04,-.09],['RearApron',.06,.14]]) {
      const group=root.getObjectByName(prefix+part);
      aprons.push({group,leg:side+'Leg',delta:new THREE.Vector3(sign*x,0,z).multiplyScalar(GULL_SCALE)});
    }
  }
  let bindPose=false;
  function showBindPose() {
    bindPose=true; device.visible=false;
    for(const {group} of aprons){group.position.set(0,0,0);group.quaternion.identity();}
    for(const [name,j] of Object.entries(joints)) {
      if(j.showBind)j.showBind();
      else {j.shoulder.quaternion.identity();j.elbow.quaternion.identity();j.end.quaternion.identity();}
    }
  }
  function update(f) {
    if(bindPose){device.visible=true;bindPose=false;}
    armament?.setGuard(f.sortie?.shieldFraction ?? 0);
    for (const port of f.nozzles) {
      const { plume } = outletMesh.get(port.id);
      const active = port.force > 0.001;
      plume.visible = active;
      if (active) {
        const radiusScale = Math.pow(port.level, 0.28);
        plume.scale.set(radiusScale, Math.sqrt(port.level), radiusScale);
      } else plume.scale.setScalar(0);
    }
    const exchange=f.body.exchange;
    const outgoing=exchange && exchange.progress<.5;
    const handWeapon=exchange ? (outgoing?exchange.from:exchange.to) : f.heldEquipment;
    const melee=handWeapon==='saber'||handWeapon==='hammer';
    const seated=exchange ? 1-THREE.MathUtils.smoothstep(outgoing?exchange.oldRack:exchange.newRack,0,.35) : 1;
    const chamber=THREE.MathUtils.smoothstep(f.strokeElbow,0,.48);
    const tension=THREE.MathUtils.smoothstep(f.body.hammerLength,0,1.6);
    let pressure=0;
    if(f.strokeActive && !exchange) {
      if(handWeapon==='saber') {
        const t=weaponState?.actionProgress ?? 0;
        pressure=THREE.MathUtils.smoothstep(t,0,.22)*(1-THREE.MathUtils.smoothstep(t,.73,.99));
      } else if(handWeapon==='hammer') {
        pressure=Math.max(chamber,tension,THREE.MathUtils.smoothstep(Math.abs(f.castAzimuth),0,.70));
      }
    }
    for (const [name, j] of Object.entries(joints)) {
      const limb = f.body.limbs[name];
      j.shoulder.quaternion.copy(limb.parts[0].rot);
      j.trimShoulder?.(limb.parts[0].rot);
      j.elbow.rotation.set(limb.elbow,0,0);
      if (name === 'rightArm') {
        j.end.quaternion.copy(limb.parts[1].rot).invert().multiply(f.body.rightHandRotation);
        j.fingers(exchange ? 1-.23*Math.min(exchange.oldRack,exchange.newRack) : 1,handWeapon,pressure,seated);
      } else if (name === 'leftArm') {
        j.end.quaternion.copy(limb.parts[1].rot).invert().multiply(f.body.leftHandRotation);
        const freeCurl=.20+.24*chamber-.09*pressure;
        j.fingers(melee ? THREE.MathUtils.lerp(f.supportClosure,freeCurl,seated) : f.supportClosure);
      }
    }
    for (const {group,leg,delta} of aprons) {
      const limb=f.body.limbs[leg];
      group.quaternion.copy(limb.parts[0].rot);
      group.position.copy(delta).sub(limb.pivot).applyQuaternion(group.quaternion).add(limb.pivot);
    }
    device.position.copy(f.body.device.pos);
    device.quaternion.copy(f.body.device.rot);
    if(f.body.exchange)armament?.poseExchange();
  }
  function muzzle(f, out) {
    if(armament)armament.muzzlePoint(tip);else tip.set(0,0,-1.38*GULL_SCALE);
    tip.applyQuaternion(f.body.device.rot).add(f.body.device.pos);
    return out.copy(tip).applyQuaternion(f.orientation).add(f.bodyOrigin);
  }
  function meleeTip(f, blade, length, out) {
    muzzle(f,out);
    if(blade)tip.set(0,length,0).applyQuaternion(f.body.device.rot);
    else hammerHeadOffset(tip,length,f.body.hammerAzimuth,f.body.hammerLift).applyQuaternion(f.body.device.rot);
    return out.add(tip.applyQuaternion(f.orientation));
  }
  function funnelDock(i,f,out) {
    return out.fromArray(FUNNEL_DOCKS[i]).applyQuaternion(f.orientation).add(f.bodyOrigin);
  }
  return { root, nozzles: outletMesh, update, showBindPose, muzzle, meleeTip, setArmament, funnelDock };
}
