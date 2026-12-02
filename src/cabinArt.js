import * as THREE from 'three';

// Each strip is a set of connected cross-sections on the real part. Hard
// normals at a fold retain the bevel even when the cockpit is indirectly lit.
export function foldedSkin(parent, sections, materials) {
  const palettes = Array.isArray(materials) ? materials : [materials];
  const bins = new Map();
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < sections[i].length - 1; j++) {
      const mat = palettes[j % palettes.length];
      if (!bins.has(mat)) bins.set(mat, []);
      const points = bins.get(mat);
      const a = sections[i][j], b = sections[i + 1][j];
      const c = sections[i + 1][j + 1], d = sections[i][j + 1];
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  for (const [mat, coords] of bins) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(coords.length / 3 * 2), 2));
    geo.computeVertexNormals();
    parent.add(new THREE.Mesh(geo, mat));
  }
}

function shellFace(parent, outline, front, edge, depth = .024) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: .0025, bevelSize: .0035, bevelSegments: 1, steps: 1,
  });
  // bake() merges by a single material. Keep the frontal paint and the
  // machined edges separate, preserving their normals and the stamped outline.
  for (const g of geo.groups) {
    const piece = new THREE.BufferGeometry();
    for (const key of ['position', 'normal', 'uv']) {
      const source = geo.getAttribute(key);
      const size = source.itemSize;
      piece.setAttribute(key, new THREE.Float32BufferAttribute(source.array.slice(g.start * size, (g.start + g.count) * size), size));
    }
    parent.add(new THREE.Mesh(piece, g.materialIndex === 0 ? front : edge));
  }
  geo.dispose();
}

function panel(root, s, x, y, z, shape, paint, edge, depth = .024) {
  const part = new THREE.Group();
  part.position.set(s * x, y, z);
  root.add(part);
  shellFace(part, shape.map(([a,b]) => [s*a,b]), paint, edge, depth);
  return part;
}

const legends = ['CANOPY RELEASE', 'TRANSLATION', 'HAND AIM', 'MANUAL RELEASE'];
function engraving() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 40px Bahnschrift, Consolas, sans-serif';
  ctx.fillStyle = '#bac9ce';
  ctx.textBaseline = 'middle';
  legends.forEach((label, i) => {
    const y = i * 64 + 31;
    ctx.fillText(label, 90, y);
    ctx.fillRect(20, y - 13, 31, 4);
    ctx.fillRect(20, y - 2, 20, 4);
    ctx.fillRect(20, y + 9, 11, 4);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({map, alphaTest: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1});
}

function stencil(root, mat, id, x, y, z, width, yaw = 0) {
  const g = new THREE.PlaneGeometry(width, width / 16);
  const uvs = g.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) uvs.setY(i, (uvs.getY(i) + 3 - id) / 4);
  const label = new THREE.Mesh(g, mat);
  label.position.set(x, y, z);
  label.rotation.y = yaw;
  root.add(label);
}

function strut(root, kit, a, b, radius) {
  const { m, cylinder, V } = kit;
  const from = V(...a), to = V(...b), delta = to.clone().sub(from);
  const axis = delta.clone().normalize();
  for (const [lo, hi, r, mat] of [[0, .56, radius, m.frame], [.53,.61,radius * 1.17,m.nickel], [.59,.93,radius *.63,m.nickel],[.92,1,radius*.87,m.frame]]) {
    const mid = from.clone().lerp(to, (lo + hi) / 2);
    const rod = cylinder(root, mid.x,mid.y,mid.z,r,delta.length()*(hi-lo),mat);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), axis);
  }
}

function hinge(root, kit, s, x, y, z, radius) {
  const { m, cylinder, box } = kit;
  const stages = [[0,1,m.sealBlue],[.012,.86,m.nickel],[.017,.70,m.frame],[.021,.43,m.ochre],[.026,.22,m.rubber]];
  for(const [h,k,mat] of stages){
    const rim=cylinder(root,s*x,y,z+h,radius*k,.015,mat);
    rim.rotation.x=Math.PI/2;
  }
  const slot = box(root,s*x,y,z+.036,radius*.37,.005,.003,m.nickel);
  slot.rotation.z=s*.58;
}

function canopy(shell, kit, text) {
  const { m, V, beam, box } = kit;
  for(const s of [-1,1]){
    // An articulated halo carries load into the side of the capsule. Its pivot
    // and latch remain legible in the pilot's peripheral vision.
    panel(shell,s,0,0,-.978,[
      [.71,.635],[.82,.635],[.964,.544],[1.092,.405],[1.121,.340],
      [1.084,.318],[1.043,.367],[.917,.495],[.793,.574],[.711,.597]
    ],m.sealBlue,m.frame,.033);
    panel(shell,s,0,0,-.940,[
      [.765,.624],[.841,.624],[.959,.548],[.996,.506],[.957,.493],[.891,.539],[.764,.594]
    ],m.ceramic,m.ceramicEdge,.016);
    panel(shell,s,0,0,-.941,[
      [.987,.496],[1.027,.497],[1.099,.414],[1.100,.373],[1.070,.363],[1.020,.422],[.968,.470]
    ],m.ceramicShade,m.nickel,.016);
    hinge(shell, kit, s, 1.031,.431,-.909,.038);
    beam(shell,V(s*.762,.590,-.909),V(s*.900,.526,-.909),.006,.006,m.ice);
    strut(shell,kit,[s*1.081,.322,-.954],[s*1.104,-.118,-.912],.016);
    panel(shell,s,0,0,-.976,[
      [1.057,.302],[1.098,.325],[1.133,.192],[1.154,-.079],[1.128,-.260],[1.093,-.285],[1.093,.014]
    ],m.ceramicShade,m.sealBlue,.040);
    box(shell,s*1.10,-.155,-.913,.039,.087,.029,m.coral).rotation.z=s*.095;
    for(const h of [.524,.533,.542]) {
      const strip=box(shell,s*.914,h,-.916,.042,.003,.003,m.sealBlue);
      strip.rotation.z=-s*.43;
    }
    // The roof remains open in the central field; inward-facing rail cap only.
    panel(shell,s,0,0,-.961,[
      [.19,.608],[.706,.608],[.783,.637],[.73,.658],[.253,.654],[.19,.635]
    ],m.ceramicShade,m.sealBlue,.027);
    panel(shell,s,0,0,-.929,[[.40,.615],[.64,.615],[.663,.625],[.426,.625]],m.sealBlue,m.frame,.003);

    // Large side glazing is bounded by a jointed arch when the pilot looks off-axis.
    const side = new THREE.Group();
    side.position.set(s*1.035,-.09,.035);
    side.rotation.y=-s*Math.PI/2;
    shell.add(side);
    shellFace(side,[[-.43,-.12],[-.33,-.08],[.32,-.08],[.44,-.14],[.39,-.24],[-.42,-.24]],m.ceramicShade,m.frame,.048);
    shellFace(side,[[-.18,-.13],[.23,-.13],[.26,-.17],[-.15,-.17]],m.sealBlue,m.frame,.055);
    stencil(side,text,0,.014,-.150,.064,.37);
    const latch=box(side,.29,-.169,.081,.10,.035,.032,m.coral);
    latch.rotation.z=-.12;
    strut(side,kit,[-.39,-.09,.09],[-.26,.20,.08],.014);
  }
}

function consoleShoulder(root,kit,s,text) {
  const {m,box,beam,V,plate}=kit;
  // The top deck is a folded pressing with a recessed black rail. The differing
  // nose, mid and wing sections give it mass from the seat and from a side view.
  const tops = [
    [.39,-.30,-1.081,.095], [.57,-.254,-1.027,.16], [.70,-.252,-.968,.226],
    [.91,-.238,-.905,.25], [1.045,-.305,-.815,.24], [1.08,-.398,-.730,.20],
  ];
  const sections=tops.map(([x,y,z,d]) => [
    [s*x,y-.061,z-.050],[s*x,y+.002,z-.042],[s*x,y+.010,z+.010],
    [s*x,y-.024,z+d*.64],[s*x,y-.060,z+d],[s*x,y-.14,z+d-.006]
  ]);
  // The folded shell is double sided to also close the undersides at high look angles.
  foldedSkin(root,sections,[m.sealBlue,m.nickel,m.ceramic,m.ceramicShade,m.sealBlue]);
  const cheek=panel(root,s,0,0,-.899,[
    [.61,-.32],[.70,-.31],[.77,-.326],[.83,-.371],[.92,-.378],[.985,-.413],
    [.96,-.469],[.80,-.458],[.721,-.404],[.63,-.391]
  ],m.ceramicShade,m.gunBlue,.025);
  cheek.rotation.y=-s*.12;
  // Long black cooling inset and its copper-coloured release, built flush to the folded deck.
  const vent=new THREE.Group();
  vent.position.set(s*.787,-.266,-.839);
  vent.rotation.order='YXZ';
  vent.rotation.set(-1.18,-s*.22,s*.04,'YXZ');
  root.add(vent);
  plate(vent,0,0,0,.207,.080,.009,.012,m.sealBlue);
  for(let i=0;i<6;i++){
    const fin=box(vent,-.076+i*.029,0,.011,.009,.052,.011,m.gunBlue);
    fin.rotation.z=s*.17;
  }
  hinge(root,kit,s,.655,-.337,-.866,.033);
  strut(root,kit,[s*.68,-.388,-.852],[s*.565,-.507,-.684],.022);
  beam(root,V(s*.585,-.358,-.88),V(s*.665,-.325,-.896),.008,.012,m.ice);

  // Each physical controller has a clean removable surround, an inset cradle
  // and an engraved function on a separate service strip.
  const cradle=new THREE.Group();
  cradle.position.set(s*.526,-.453,-.636);
  cradle.rotation.x=-Math.PI/2+.045;
  root.add(cradle);
  shellFace(cradle,[
    [-.169,-.151],[-.112,-.211],[.131,-.211],[.188,-.141],[.166,.124],
    [.118,.177],[-.106,.177],[-.167,.109]
  ],m.ceramicShade,m.gunBlue,.014);
  shellFace(cradle,[
    [-.117,-.105],[-.072,-.151],[.083,-.151],[.127,-.095],[.108,.078],
    [.079,.105],[-.089,.105],[-.116,.068]
  ],m.sealBlue,m.gunBlue,.020);
  const face=new THREE.Group();
  face.position.set(s*.755,-.391,-.735);
  face.rotation.y=-s*.32;
  root.add(face);
  shellFace(face,[[-.112,-.036],[.103,-.036],[.118,-.019],[.095,.028],[-.101,.028]],m.sealBlue,m.gunBlue,.013);
  stencil(face,text,s<0?1:2,0,-.003,.021,.215);
}

export function addCabinArmor(shell, kit) {
  const {m,box,beam,V}=kit;
  const labels=engraving();
  canopy(shell,kit,labels);
  for(const s of [-1,1]){
    consoleShoulder(shell,kit,s,labels);
    // A single dark spine supports the central display and the two folding wings.
    panel(shell,s,0,0,-1.097,[
      [.239,-.551],[.321,-.477],[.339,-.386],[.382,-.346],[.396,-.275],
      [.372,-.255],[.310,-.306],[.272,-.354],[.246,-.443],[.195,-.514]
    ],m.ceramic,m.gunBlue,.024);
    strut(shell,kit,[s*.315,-.413,-1.003],[s*.363,-.298,-.944],.014);
    beam(shell,V(s*.198,-.591,-1.009),V(s*.156,-.658,-1.008),.025,.030,m.nickel);
    panel(shell,s,0,0,-1.052,[[.241,-.571],[.176,-.633],[.122,-.669],[.071,-.667],[.091,-.631],[.167,-.577]],m.ceramicShade,m.gunBlue,.015);
  }
  const release=panel(shell,1,0,0,-1.031,[[-.09,-.637],[.09,-.637],[.107,-.614],[.084,-.592],[-.083,-.592],[-.107,-.614]],m.sealBlue,m.gunBlue,.017);
  const slot = kit.plate(shell,0,-.193,-1.017,.326,.022,.042,.008,m.sealBlue);
  slot.rotation.x = -.19;
  for (const s of [-1,1]) {
    kit.plate(shell,s*.158,-.211,-1.007,.027,.049,.044,.006,m.ceramicEdge);
    kit.screw(shell,s*.158,-.211,-.983,.005);
  }
  box(shell,0,-.183,-1.008,.256,.004,.009,m.ice);
  stencil(release,labels,3,0,-.613,.019,.19);
  box(shell,0,-.644,-.994,.110,.020,.024,m.coral);
}
