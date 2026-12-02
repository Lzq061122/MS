import * as THREE from 'three';

const up = new THREE.Vector3(0, 1, 0);
const temp = new THREE.Vector3();
const localInverse = new THREE.Matrix4();
const clamp = (value) => THREE.MathUtils.clamp(Number(value) || 0, -1, 1);

function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Sections are built along local +Y so a pair of actual joint positions
// defines the limb without needing a different animation for each command.
function section(parent, kit, name, startRadius, endRadius, kind) {
  const { m, oval, box, bake } = kit;
  const bone = group(parent, name);
  const isBoot = kind === 'shin';
  const upper = kind === 'upper';
  const points = [
    [0, startRadius * 0.74],
    [0.06, startRadius * 0.92],
    [0.14, startRadius],
    [0.26, startRadius * 0.98],
    [0.4, startRadius * 0.89],
    [0.61, (startRadius + endRadius) * 0.49],
    [0.75, endRadius * 1.09],
    [0.89, endRadius * 1.03],
    [0.97, endRadius * 0.92],
    [1, endRadius * 0.72],
  ];
  const surface = new THREE.Mesh(
    new THREE.LatheGeometry(
      points.map(([y, r]) => new THREE.Vector2(r, y)),
      16,
    ),
    isBoot ? m.seam : m.sleeve,
  );
  bone.add(surface);
  for (const [t, radius, height] of [
    [0.1, startRadius * 1.07, 0.032],
    [0.73, endRadius * 1.17, 0.025],
    [0.79, endRadius * 1.15, 0.019],
  ]) {
    if (kind !== 'thigh') kit.cylinder(bone, 0, t, 0, radius, height, isBoot ? m.boot : m.seam);
  }
  if (kind === 'forearm' || isBoot) {
    // The forearm points towards the front of the cabin. Local +Z therefore
    // faces the pilot's eyes. The pressure shell wraps around the dorsal side,
    // across two articulated outer plates and the fabric between them.
    const armor=(rows,mat)=>{
      const spans=rows.map(([y,w,h])=>[
        [-w,y,h*.35],[-w*.82,y,h*.83],[-w*.39,y,h],[w*.35,y,h*1.06],[w*.79,y,h*.81],[w,y,h*.35]
      ]);
      kit.foldedSkin(bone,spans,[m.ceramicEdge,mat,mat,mat,m.ceramicShade]);
    };
    const r=startRadius;
    armor([[.16,r*.66,r*.99],[.22,r*.92,r*1.05],[.44,r*.93,r*1.08],[.55,r*.71,r*.99]],m.ceramicShade);
    armor([[.57,r*.69,r*.93],[.63,r*.88,r*.98],[.79,r*.75,r*.94],[.84,r*.52,r*.86]],m.ceramic);
    for (const x of [-1,1]) {
      const clasp=box(bone,x*r*.77,.45,r*.65,.009,.086,.010,m.ochre);
      clasp.rotation.z=-x*.08;
    }
    box(bone,0,.32,r*1.125,r*.56,.033,.002,m.sealBlue);
    box(bone,0,.36,r*1.125,r*.36,.012,.002,m.ice);
    kit.cylinder(bone, 0, 0.89, 0, endRadius * 1.09, 0.056, m.rubber);
    kit.cylinder(bone, 0, 0.93, 0, endRadius * 1.08, 0.025, isBoot ? m.frame : m.band);
  } else if (upper) {
    oval(bone, 0, 0.33, -startRadius * 0.42, startRadius * 0.94, 0.19, startRadius * 0.74, m.shellBlue);
    box(bone, 0, 0.34, -startRadius * 1.09, startRadius * 0.85, 0.046, 0.004, m.band);
  }
  bake(bone);
  return bone;
}

function connect(bone, start, end) {
  temp.copy(end).sub(start);
  const distance = temp.length();
  bone.position.copy(start);
  bone.scale.y = distance;
  if (distance > 1e-5) bone.quaternion.setFromUnitVectors(up, temp.multiplyScalar(1 / distance));
}

function makeStick(root, kit, s) {
  const { m, oval, box, cylinder, plate, bake } = kit;
  const side = s < 0 ? 'left' : 'right';
  const base = group(root, side + 'ControlBase', s * 0.49, -0.462, -0.706);
  plate(base, 0, -0.013, 0, 0.195, 0.17, 0.03, 0.025, m.sill).rotation.x = -Math.PI / 2;
  cylinder(base, 0, 0.014, 0, 0.069, 0.019, m.frame);
  cylinder(base, 0, 0.025, 0, 0.056, 0.014, m.trim);
  oval(base, 0, 0.039, 0, 0.052, 0.037, 0.052, m.rubber);
  for (const dx of [-0.068, 0.068])
    for (const dz of [-0.052, 0.052]) {
      cylinder(base, dx, 0.005, dz, 0.006, 0.006, m.bolt);
    }
  bake(base);
  const gimbal = group(root, side + 'Gimbal', s * 0.49, -0.437, -0.706);
  const shaft = group(gimbal, side + 'Shaft');
  for (let i = 0; i < 4; i++) cylinder(shaft, 0, 0.012 + 0.011 * i, 0, 0.047 - 0.005 * i, 0.01, m.rubber);
  cylinder(shaft, 0, 0.069, 0, 0.022, 0.052, m.trim);
  bake(shaft);
  const grip = group(gimbal, side + 'Grip', 0, 0.111, 0);
  const casing = group(grip, side + 'GripCasing');
  oval(casing, 0, 0.04, 0, 0.033, 0.076, 0.04, m.rubber);
  const crown=plate(casing,0,.093,.001,.068,.031,.060,.009,m.gunBlue);
  crown.rotation.x=-.12;
  plate(casing,s*.021,.107,-.008,.016,.005,.035,.004,m.ceramicShade);
  for (const y of [0.01, 0.029, 0.046]) {
    oval(casing, 0, y, 0.005, 0.034, 0.006, 0.038, m.frame);
  }
  bake(casing);
  const rocker = group(grip, side + 'ThumbRocker', 0, 0.116, 0.012);
  box(rocker, -s * 0.014, 0, 0, 0.02, 0.008, 0.016, s < 0 ? m.warm : m.cyan);
  box(rocker, s * 0.011, 0, 0, 0.016, 0.008, 0.016, m.sill);
  if(s>0) box(rocker,-.004,.003,.004,.014,.007,.015,m.ochre);
  bake(rocker);
  const trigger = group(grip, side + 'Trigger', 0, 0.079, -0.034);
  box(trigger, 0, -0.01, 0, 0.026, 0.03, 0.012, m.ochre);
  const selector = group(grip, side + 'Selector', s<0?.017:-.004, s<0?.112:.119, 0.035);
  cylinder(selector, 0, 0, 0, 0.009, 0.01, m.band);
  return { base, gimbal, grip, rocker, trigger, selector };
}

function makeHand(stick, kit, s) {
  const { m, oval, box, bake, V } = kit;
  const side = s < 0 ? 'left' : 'right';
  const rest = V(s*.054,.045,.006);
  const hand = group(stick.grip, side + 'Hand', rest.x,rest.y,rest.z);
  const palm = group(hand, side + 'Palm');
  oval(palm, 0, .002, .004, .020, .049, .034, m.glove);
  oval(palm, s*.012, .004, .005, .015, .043, .032, m.glovePad);
  const guard=kit.plate(palm,s*.023,.004,.003,.047,.063,.009,.008,m.ceramicShade);
  guard.rotation.y=s*1.44;
  for (let i = 0; i < 4; i++) {
    const knuckle = oval(palm, s*.008, .027-i*.018, -.017, .014,.008,.012,m.glove);
    knuckle.rotation.z = s * 0.23;
  }
  for (let i = 0; i < 3; i++) {
    const stitch = box(palm, s*.028, .003, -.010+i*.008,.002,.029,.002,m.gunBlue);
    stitch.rotation.z = -s * 0.12;
  }
  const wrist = group(hand, side + 'WristAnchor', s*.01,-.037,.065);
  const cuffs = group(hand, side + 'WristCuff', s*.011,-.032,.050);
  oval(cuffs, 0,0,0,.030,.024,.023,m.rubber);
  bake(cuffs);
  const fingers = [];
  let indexContact;
  for (let i = 0; i < 4; i++) {
    const finger = group(hand, side + 'Finger' + i,-s*.004,.027-i*.018,-.018);
    const a=V(0,0,0), b=V(-s*.009,-.001,-.022);
    const c=V(-s*.031,-.002,-.035), tip=V(-s*(i===0?.049:.054),-.003,-.037);
    const pad=(from,to,r,mat)=>{
      const mid=from.clone().lerp(to,.5);
      const bone=oval(finger,mid.x,mid.y,mid.z,r,from.distanceTo(to)*.5+r*.37,r,mat);
      bone.quaternion.setFromUnitVectors(up,to.clone().sub(from).normalize());
    };
    pad(a,b,.0083,m.glove);pad(b,c,.0080,m.glove);pad(c,tip,.0075,m.glove);
    oval(finger,b.x,b.y,b.z,.0087,.0085,.009,m.glovePad);
    oval(finger,c.x,c.y,c.z,.008,.0076,.008,m.glovePad);
    oval(finger,tip.x,tip.y,tip.z,.007,.007,.0075,m.glove);
    bake(finger);
    if (i===0) indexContact=group(finger,side+'IndexContact',tip.x,tip.y,tip.z-.0075);
    fingers.push(finger);
  }
  const thumb = group(hand, side + 'Thumb', -s*.004,.028,.020);
  const a=V(0,0,0), b=V(-s*.013,.061,.009), c=V(-s*.054,.060,-.012);
  for(const [from,to] of [[a,b],[b,c]]){
    const mid=from.clone().lerp(to,.5);
    const bone=oval(thumb,mid.x,mid.y,mid.z,.0095,from.distanceTo(to)*.5+.004,.0095,m.glove);
    bone.quaternion.setFromUnitVectors(up,to.clone().sub(from).normalize());
  }
  oval(thumb,b.x,b.y,b.z,.010,.010,.011,m.glovePad);
  oval(thumb,c.x,c.y,c.z,.010,.008,.010,m.glove);
  bake(thumb);
  bake(palm);
  return { hand, rest, wrist, fingers, thumb, indexContact };
}

function makeHoldKey(root, kit) {
  const {m,plate,box,bake}=kit;
  const bracket=group(root,'instrumentHoldBracket');
  kit.beam(bracket,kit.V(-.430,-.463,-.721),kit.V(-.362,-.360,-.764),.035,.038,m.gunBlue);
  kit.beam(bracket,kit.V(-.409,-.458,-.751),kit.V(-.344,-.368,-.772),.014,.017,m.nickel);
  bake(bracket);
  const mount=group(root,'instrumentHoldMount',-.355,-.345,-.750);
  mount.rotation.set(-.59,.19,0,'YXZ');
  const socket=group(mount,'instrumentHoldSocket');
  plate(socket,0,-.008,-.013,.083,.081,.036,.013,m.frame);
  plate(socket,0,0,.011,.060,.047,.018,.008,m.rubber);
  // The bezel remains on the chassis while the keycap and its legend travel.
  box(socket,0,.030,.014,.047,.004,.007,m.ochre);
  bake(socket);
  const cap=group(mount,'instrumentHoldKey',0,0,.030);
  plate(cap,0,0,-.0055,.048,.033,.009,.005,m.ochre);
  for(const x of [-.006,.006])box(cap,x,.001,-.0003,.004,.014,.001,m.sealBlue);
  bake(cap);
  return {mount,cap};
}

function fitAccessories(root,kit,arms,legs,key) {
  const variants = new Map();
  const {m,plate,box,cylinder,pipe,V,bake}=kit;
  for(const style of ['analog','linear','panorama']){
    const groups=[];
    const layer=(parent,name)=>{
      const child=group(parent,name);
      groups.push(child);
      return child;
    };
    for(const {s,stick} of arms){
      const handle=layer(stick.grip,style+'GripGuard');
      if(style==='analog'){
        // A squared metal trigger bow, and a tactile thumb stop for gloves.
        pipe(handle,[V(-s*.019,-.025,-.018),V(-s*.031,.000,-.069),V(-s*.034,.060,-.072),V(-s*.028,.080,-.038)],.005,m.ochre);
        const guard=plate(handle,-s*.027,.091,-.006,.012,.039,.037,.005,m.gunBlue);
        guard.rotation.z=-s*.12;
        const base=layer(stick.base,style+'ControlGate');
        plate(base,0,.002,0,.191,.173,.018,.015,m.ochre).rotation.x=-Math.PI/2;
      } else if(style==='linear'){
        cylinder(handle,0,-.015,0,.031,.018,m.nickel);
        const bow=[V(-s*.014,-.016,-.024),V(-s*.037,.016,-.065),V(-s*.040,.067,-.064),V(-s*.024,.092,-.035)];
        pipe(handle,bow,.005,m.ice);
        const base=layer(stick.base,style+'ControlGate');
        const ring=new THREE.Mesh(new THREE.TorusGeometry(.074,.005,6,32),m.cyan);
        ring.rotation.x=Math.PI/2;ring.position.y=.011;base.add(ring);
      } else {
        const flank=plate(handle,-s*.030,.046,.005,.012,.086,.035,.005,m.ceramic);
        flank.rotation.z=-s*.12;
        plate(handle,-s*.024,.090,-.014,.022,.030,.033,.006,m.coral);
        const base=layer(stick.base,style+'ControlGate');
        plate(base,-s*.067,.011,.028,.042,.142,.012,.011,m.ceramic).rotation.x=-Math.PI/2;
      }
    }
    for(const {s,foot} of legs){
      const footrest=layer(foot.pedal,style+'HeelCup');
      if(style==='analog'){
        for(const d of [-1,1])box(footrest,d*.075,.021,.036,.014,.055,.14,m.ochre);
      } else if(style==='linear'){
        pipe(footrest,[V(-.075,.001,.052),V(-.080,.038,.105),V(0,.059,.132),V(.080,.038,.105),V(.075,.001,.052)],.006,m.nickel);
      } else {
        const heel=plate(footrest,s*.069,.037,.020,.022,.074,.119,.011,m.ceramicShade);
        heel.rotation.z=s*.16;
      }
    }
    const shroud=layer(key.mount,style+'HoldKeyBezel');
    if(style==='analog'){
      box(shroud,-.040,.001,.011,.010,.064,.024,m.ochre);
      box(shroud,.040,.001,.011,.010,.064,.024,m.ochre);
    } else if(style==='linear'){
      pipe(shroud,[V(-.039,-.022,.006),V(-.037,.030,.006),V(0,.040,.006),V(.037,.03,.006),V(.039,-.022,.006)],.004,m.nickel);
    } else {
      plate(shroud,0,-.016,-.018,.111,.095,.026,.017,m.ceramic);
    }
    groups.forEach(bake);
    variants.set(style,groups);
  }
  return (selection)=>{for(const [id,objects] of variants)for(const object of objects)object.visible=id===selection;};
}

function makeFoot(root, kit, s) {
  const { m, box, oval, plate, beam, bake, V } = kit;
  const side = s < 0 ? 'left' : 'right';
  const base = group(root, side + 'PedalBase', s * 0.302, -0.647, -1.016);
  beam(base, V(0, -0.081, 0.11), V(0, 0.035, -0.1), 0.139, 0.042, m.frame);
  box(base, 0, -0.06, 0.016, 0.17, 0.025, 0.34, m.rubber);
  bake(base);
  const pedal = group(root, side + 'Pedal', s * 0.302, -0.599, -1.024);
  const pad = group(pedal, side + 'Footplate');
  plate(pad, 0, 0, 0, 0.174, 0.33, 0.024, 0.025, m.sill).rotation.x = -1.12;
  for (let i = 0; i < 7; i++) {
    box(pad, 0, -0.052 + i * 0.017, 0.123 - i * 0.034, 0.136, 0.009, 0.013, m.rubber);
  }
  bake(pad);
  const shoe = group(pedal, side + 'Boot', 0, 0.043, 0.024);
  const boot = group(shoe, side + 'BootShell');
  oval(boot, 0, 0.018, 0.005, 0.07, 0.061, 0.132, m.boot);
  oval(boot, 0, 0.024, -0.072, 0.07, 0.043, 0.065, m.glovePad);
  oval(boot, 0, 0.055, 0.007, 0.062, 0.031, 0.08, m.sleeveLight);
  for (let i = 0; i < 3; i++) {
    const strap = box(boot, 0, 0.068, 0.035 - i * 0.023, 0.109, 0.013, 0.012, m.seam);
    strap.rotation.x = -0.13;
  }
  bake(boot);
  const ankle = group(shoe, side + 'AnkleAnchor', 0, 0.066, 0.084);
  return { pedal, ankle };
}

export function createPilot(root, kit) {
  const { m, oval, box, plate, bake, V } = kit;
  const rig = group(root, 'pilot');
  const body=group(rig,'pilotHarness');
  oval(body,0,-.405,.077,.219,.232,.138,m.sleeve);
  oval(body,0,-.538,-.044,.222,.119,.157,m.sleeve);
  for(const s of [-1,1]){
    kit.beam(body,V(s*.177,-.255,.014),V(s*.076,-.492,-.101),.045,.015,m.sealBlue);
    kit.beam(body,V(s*.088,-.467,-.094),V(s*.046,-.517,-.123),.047,.017,m.band);
    const fitting=plate(body,s*.118,-.397,-.072,.060,.047,.016,.006,m.nickel);
    fitting.rotation.set(-.47,0,s*.32);
    kit.beam(body,V(s*.17,-.550,-.118),V(s*.041,-.516,-.134),.045,.012,m.gunBlue);
  }
  const release=kit.cylinder(body,0,-.520,-.143,.044,.024,m.ochre);
  release.rotation.x=Math.PI/2;
  const releaseSlot=box(body,0,-.520,-.159,.047,.007,.006,m.sealBlue);
  releaseSlot.rotation.z=.28;
  bake(body);
  const legs = [],
    arms = [];
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'left' : 'right';
    const stick = makeStick(rig, kit, s);
    const hand = makeHand(stick, kit, s);
    const shoulder = V(s * 0.269, -0.182, 0.108);
    const elbow = V(s * 0.435, -0.372, -0.235);
    const upper = section(rig, kit, side + 'UpperArm', 0.097, 0.068, 'upper');
    const forearm = section(rig, kit, side + 'Forearm', 0.068, 0.05, 'forearm');
    const cuffPosition = V(0, 0, 0);
    arms.push({ s, stick, hand, shoulder, elbow, upper, forearm, cuffPosition });
    const foot = makeFoot(rig, kit, s);
    const hip = V(s * 0.177, -0.536, -0.005);
    const knee = V(s * 0.286, -0.421, -0.638);
    const thigh = section(rig, kit, side + 'Thigh', 0.091, 0.066, 'thigh');
    const shin = section(rig, kit, side + 'Shin', 0.066, 0.054, 'shin');
    const kneepad = group(rig, side + 'Knee');
    oval(kneepad, 0, 0, 0, 0.068, 0.067, 0.066, m.seam);
    oval(kneepad, 0, 0.06, -0.005, 0.052, 0.015, 0.042, m.shellBlue);
    for (const n of [-1, 0, 1]) {
      const groove = box(kneepad, 0, 0.074, -0.005 + n * 0.014, 0.049, 0.003, 0.004, m.seam);
      groove.rotation.x = -0.22;
    }
    bake(kneepad);
    legs.push({ s, hip, knee, thigh, shin, kneepad, foot, anklePosition: V(0, 0, 0) });
  }
  const state = {
    x: 0,
    y: 0,
    z: 0,
    lookX: 0,
    lookY: 0,
    roll: 0,
    brake: 0,
    boost: 0,
    hold: 0,
    align: 0,
    trigger: 0,
    equipment: 0,
    remote: 0,
    measure: 0,
  };
  const holdKey=makeHoldKey(rig,kit);
  const setAccessories=fitAccessories(rig,kit,arms,legs,holdKey);
  const keyTarget=new THREE.Vector3(),currentTip=new THREE.Vector3();
  const pressNormal=new THREE.Vector3(),localFinger=new THREE.Quaternion(),surfacePoint=new THREE.Vector3();
  const animate = (dt, flight, input, info = {}) => {
    const reach=Math.max(0,Math.min(1,Number(info.panelPress)||0));
    const travel=Math.min(1,reach/.83);
    const stroke=Math.max(0,(reach-.83)/.17);
    holdKey.cap.position.z=.030-.009*stroke;
    const k = 1 - Math.exp(-Math.max(0, dt) * 25);
    const request = {
      x: clamp(input.x),
      y: clamp(input.y),
      z: clamp(input.z),
      lookX: clamp(input.stickX),
      lookY: clamp(input.stickY),
      roll: clamp(input.roll),
      brake: input.brake ? 1 : 0,
      boost: input.boost ? 1 : 0,
      hold: input.hold ? 1 : 0,
      align: input.align ? 1 : 0,
      trigger: input.trigger ? 1 : 0,
      equipment: input.equipmentPulse ? 1 : 0,
      remote: input.remotePulse ? 1 : 0,
      measure: input.measurePulse ? 1 : 0,
    };
    for (const key of Object.keys(state)) state[key] += (request[key] - state[key]) * k;
    rig.updateWorldMatrix(true, false);
    localInverse.copy(rig.matrixWorld).invert();
    for (const { s, stick, hand, shoulder, elbow, upper, forearm, cuffPosition } of arms) {
      const left = s < 0;
      const dx = left ? state.x : state.lookX;
      const dy = left ? state.z : state.lookY;
      stick.gimbal.rotation.z = -dx * (left ? 0.25 : 0.32);
      stick.gimbal.rotation.x = -dy * (left ? 0.24 : 0.28);
      stick.gimbal.position.set(
        s * 0.49 + (left ? state.x * 0.041 : 0),
        -0.437 + (left ? state.y * 0.04 : 0),
        -0.706 - (left ? state.z * 0.043 : 0),
      );
      const rocker = left ? state.brake : state.hold - state.align;
      const pull = left ? state.boost : Math.max(state.trigger,state.measure*.46);
      // The right hat tilts for attitude control and presses inward for remote units.
      const command = left ? 0 : state.remote;
      const select = left ? 0 : state.equipment*(1-command);
      stick.rocker.position.y = .116-command*.002;
      stick.rocker.rotation.z = rocker * 0.22;
      stick.trigger.rotation.x = -pull * .26;
      stick.selector.position.y = left ? .112 : .119 - select*.002;
      hand.thumb.rotation.x = select*.30 + command*.07;
      hand.thumb.position.y = .028 - .0015*Math.abs(rocker)*(1-Math.max(command,select))
        - select*.004 - command*.0053;
      hand.thumb.rotation.z = rocker * .013;
      hand.fingers[0].position.z = -.018 + pull*.0045;
      if (left) {
        const opening = THREE.MathUtils.smoothstep(travel,0,.15);
        const depart = THREE.MathUtils.smoothstep(travel,.10,.38);
        const approach = THREE.MathUtils.smoothstep(travel,.36,.88);
        const lower = THREE.MathUtils.smoothstep(travel,.70,1);
        hand.hand.position.copy(hand.rest);
        hand.hand.rotation.set(-approach*.30,approach*.18,-approach*.21);
        for(const [i,finger] of hand.fingers.entries())
          finger.rotation.y=-s*opening*(i===0 ? 1.04 : .54);
        hand.thumb.rotation.z -= s*opening*.31;
        if (travel>0) {
          // Clear the crown on the outboard side before crossing to the console.
          hand.hand.position.x += s*.063*opening;
          hand.hand.position.y += .154*depart;
          hand.hand.position.z += .061*THREE.MathUtils.smoothstep(travel,.22,.40);
          // The foremost point of the curved fingertip changes with approach
          // angle. Seat its actual glove surface on the travelling key face.
          const index=hand.fingers[0];
          holdKey.cap.updateWorldMatrix(true,false);
          pressNormal.set(0,0,-1).transformDirection(holdKey.cap.matrixWorld)
            .applyQuaternion(index.getWorldQuaternion(localFinger).invert());
          let extent=-Infinity;
          for(const skin of index.children) {
            if(!skin.isMesh)continue;
            const vertices=skin.geometry.attributes.position;
            for(let j=0;j<vertices.count;j++){
              surfacePoint.fromBufferAttribute(vertices,j);
              const projection=surfacePoint.dot(pressNormal);
              if(projection>extent){extent=projection;hand.indexContact.position.copy(surfacePoint);}
            }
          }
          keyTarget.set(0,0,.0003);holdKey.cap.localToWorld(keyTarget);
          hand.indexContact.getWorldPosition(currentTip);
          stick.grip.worldToLocal(keyTarget);
          stick.grip.worldToLocal(currentTip);
          keyTarget.sub(currentTip);
          hand.hand.position.x += keyTarget.x*approach;
          hand.hand.position.z += keyTarget.z*approach;
          hand.hand.position.y += keyTarget.y*lower;
        }
      }
      hand.wrist.updateWorldMatrix(true, false);
      cuffPosition.setFromMatrixPosition(hand.wrist.matrixWorld).applyMatrix4(localInverse);
      elbow.set(s * 0.435 + dx * 0.024 + (left?travel*.040:0), -0.372 + (left ? state.y * 0.02 + travel*.014 : 0), -0.235 - dy * 0.022 -(left?travel*.036:0));
      connect(upper, shoulder, elbow);
      connect(forearm, elbow, cuffPosition);
    }
    for (const { s, hip, knee, thigh, shin, kneepad, foot, anklePosition } of legs) {
      const press = s * state.roll;
      foot.pedal.position.set(s * 0.302, -0.599 - press * 0.013, -1.024 - press * 0.066);
      foot.pedal.rotation.x = -press * 0.19;
      foot.ankle.updateWorldMatrix(true, false);
      anklePosition.setFromMatrixPosition(foot.ankle.matrixWorld).applyMatrix4(localInverse);
      knee.set(s * 0.286, -0.421 - press * 0.012, -0.638 - press * 0.027);
      kneepad.position.copy(knee);
      kneepad.rotation.x = press * 0.12;
      connect(thigh, hip, knee);
      connect(shin, knee, anklePosition);
    }
  };
  animate.setPreset=setAccessories;
  return animate;
}
