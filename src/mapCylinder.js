import * as THREE from 'three';

// The camera starts near the axis. Positive local y points towards the air
// inside the port, so the same deck furniture can sit anywhere on its curved wall.
export function createCylinderPort() {
  const root = new THREE.Group();
  root.name = '弦光内港';
  const sectors = 28, radius = 108, centerY = 15, turn = Math.PI * 2;
  const angle = sector => sector * turn / sectors;
  const wall = (a, inset, across, z) => [
    (radius - inset) * Math.sin(a) + across * Math.cos(a),
    centerY - (radius - inset) * Math.cos(a) + across * Math.sin(a), z,
  ];
  const paint = {
    concrete:0x9bafa5, light:0xcad1b8, pistachio:0x9baf75, moss:0x5d806b,
    glass:0x406c66, darkGlass:0x20383b, rib:0x536369, iron:0x36494e, navy:0x243638,
    ochre:0xc48c4f, rust:0xa36146, ivory:0xe0dac1, tank:0x819897,
    sunlight:0xffe4a7, window:0xc1dcda, warm:0xf8c078, mint:0x89e1cb,
  };
  const shell = new THREE.MeshStandardMaterial({color:0xffffff, roughness:.76, metalness:.17, emissive:0x162322, emissiveIntensity:.52});
  const lamps = new THREE.MeshBasicMaterial({color:0xffffff});
  const box = new THREE.BoxGeometry(1,1,1);
  const pipe = new THREE.CylinderGeometry(1,1,1,10);
  const round = new THREE.CylinderGeometry(1,1,1,24);
  const flatBox = new THREE.BoxGeometry(1,1,1);
  const batches = new Map(), matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), scale = new THREE.Vector3();
  const rot = new THREE.Quaternion(), zAxis = new THREE.Vector3(0,0,1), upright = new THREE.Vector3(0,1,0);
  const vec = new THREE.Vector3(), identity = new THREE.Quaternion(), color = new THREE.Color();
  function item(shape, lit, xyz, size, q, tint) {
    const key = shape.id * 2 + (lit ? 1 : 0);
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = {shape, lit, transforms:[], colors:[]});
    batch.transforms.push(matrix.compose(pos.fromArray(xyz), q, scale.fromArray(size)).clone());
    batch.colors.push(tint);
  }
  function block(tint, x,y,z, w,h,d, lit=false) {
    item(box, lit, [x,y,z], [w,h,d], identity, tint);
  }
  function panel(a, inset, shift, z, w,h,d, tint, lit=false) {
    item(flatBox, lit, wall(a,inset,shift,z), [w,h,d], rot.setFromAxisAngle(zAxis,a), tint);
  }
  function bar(a,b,r,tint,lit=false) {
    vec.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const length=vec.length();
    rot.setFromUnitVectors(upright, vec.normalize());
    item(pipe,lit,[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5],[r,length,r],rot,tint);
  }
  function drum(tint,x,y,z,r,depth) {
    item(round,false,[x,y,z],[r,depth,r],rot.setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2),tint);
  }

  // These continuous quadrilaterals close the spaces behind the replaceable
  // pressure liners and form the sloped, slightly eccentric end bulkheads.
  const vertices=[], colors=[];
  function quad(a,b,c,d,tint) {
    color.setHex(tint);
    for (const point of [a,b,c,a,c,d]) {
      vertices.push(...point); colors.push(color.r,color.g,color.b);
    }
  }
  for (let s=0; s<sectors; s++) {
    const a=angle(s), b=angle(s+1), mid=(a+b)/2;
    quad(wall(a,-1.7,0,143),wall(b,-1.7,0,143),wall(b,-1.7,0,-284),wall(a,-1.7,0,-284),paint.iron);
    const broad = 2*(radius-.8)*Math.tan(Math.PI/sectors);
    const glassBay = s===1 || s===2 || s===13 || s===14 || s===23;
    const field = s===3 || s===4 || s===25 || s===26;
    for(let z=-255, j=0; z<144; z+=47, j++) {
      const hullColor = glassBay ? paint.darkGlass : field ? paint.moss : (s+j)%4===0 ? paint.tank : paint.concrete;
      panel(mid,.7,0,z,broad-.23,.85,46.6,hullColor);
      if (glassBay) {
        // Long windows sit under the same low roof. Dark mullions divide each
        // bay; the strips of light make the curved circumference readable.
        for(let k=-1; k<=1; k++) {
          panel(mid,1.2,k*6.8,z,5.95,.16,43.8,paint.glass);
          panel(mid,1.32,k*6.8-2.48,z,.35,.10,41.5,s===13?paint.sunlight:paint.window,true);
        }
        for(const dz of [-14,0,14]) panel(mid,1.51,0,z+dz,broad-.9,.4,.36,paint.rib);
      } else if (field) {
        for(let k=-2; k<=2; k++) {
          panel(mid,1.30,k*4.1,z,3.48,.32,39.3,(k+j)%2===0 ? paint.pistachio : paint.moss);
          panel(mid,1.51,k*4.1,z-8,3.62,.1,.48,paint.light);
        }
      }
    }
    for(const z of [-259,-181,-102,-23,56,130]) {
      bar(wall(a,1.5,0,z),wall(b,1.5,0,z),1.55,paint.rib);
      panel(mid,3,0,z,broad*.77,3.0,3.6,paint.light);
      panel(mid,4.54,0,z,broad*.62,.24,1.6,paint.rib);
    }
    for(const [endZ, endX, endY, throatZ] of [[-267,-13,10,-290],[132,0,15,149]]) {
      const gatePoint=(theta,r)=>[endX+r*Math.sin(theta),endY-r*Math.cos(theta),throatZ];
      quad(wall(a,0,0,endZ),wall(b,0,0,endZ),gatePoint(b,31),gatePoint(a,31),s%4===0?paint.tank:paint.rib);
      bar(wall(a,0,0,endZ),gatePoint(a,31),.66,paint.iron);
      if (s%2===0) bar(gatePoint(a,32),gatePoint(b,32),.65,paint.ochre);
    }
  }
  function airlock(x,y,z,back=false) {
    const front=back?-1:1;
    drum(paint.navy,x,y,z,32,3);
    drum(paint.concrete,x,y,z+front*1.6,28.5,.54);
    drum(paint.iron,x,y,z+front*2.15,25.3,.9);
    for (const side of [-1,1]){
      block(paint.tank,x+side*8.25,y,z+front*2.8,16,24,1.2);
      block(paint.rib,x+side*8.25,y+.6,z+front*3.51,13.4,19.8,.65);
      for (let j=0;j<4;j++) {
        block(paint.concrete,x+side*8.25,y-6.7+j*4.4,z+front*3.99,12.0,3.6,.45);
      }
      block(paint.ochre,x+side*17.8,y,z+front*3.9,2.1,27,1.5);
      block(paint.sunlight,x+side*18.1,y,z+front*4.72,.45,23,.1,true);
    }
    block(paint.ivory,x,y+16.5,z+front*3.7,34,4,2.4);
    block(paint.darkGlass,x,y+16.5,z+front*4.98,27,2.22,.38);
    for(let j=0;j<7;j++)block(paint.window,x-11.5+j*3.75,y+16.55,z+front*5.19,2.75,1.3,.09,true);
  }
  airlock(-13,10,-289); airlock(0,15,148,true);
  const backing = new THREE.BufferGeometry();
  backing.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  backing.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  backing.computeVertexNormals();
  const skin=shell.clone();skin.vertexColors=true;skin.side=THREE.DoubleSide;
  const pressureShell=new THREE.Mesh(backing,skin);pressureShell.name='筒壁与两端承压壁';
  root.add(pressureShell);

  // Office and depot terraces have windows on the inhabited side and on the
  // roof fascia facing the camera, so their scale survives both fly-by views.
  function building(a,shift,z,w,h,d,windowColor) {
    panel(a,2+h/2,shift,z,w,h,d,paint.light);
    panel(a,2.35+h,shift,z,w+.65,.75,d+.75,paint.rib);
    panel(a,3.0+h,shift,z+.5,w*.58,.8,d*.42,paint.tank);
    for(let y=3.7;y<h+1.3;y+=3.2) {
      panel(a,y,shift,z+d*.5+.055,w-.9,.95,.12,paint.darkGlass);
      const count=Math.max(2,Math.floor(w/2.25));
      for(let k=0;k<count;k++) {
        if ((k+Math.floor(y))%5===0) continue;
        panel(a,y,shift+(k-(count-1)/2)*(w-1.1)/count,z+d*.5+.14,(w-1.1)/count*.63,.63,.1,windowColor,true);
      }
    }
  }
  for(const sector of [-6,-4,-1,0,5,6,7,9,17,20]) {
    const a=angle(sector+.46);
    for(let j=0;j<6;j++) {
      const z=97-j*62+(sector%3)*4;
      const high=(sector+2*j+14)%5===0;
      building(a,high?-4.1:3.5,z,high?10.0:14.5,high?21:8+(j%2)*2, high?12:21, sector%2===0?paint.window:paint.warm);
    }
  }

  // A terraced group reads as a neighborhood in a single window. Villas at
  // different depths overlap and the sawtooth roofs cast a distinct outline.
  for (const [sector,z,across,h] of [
    [2.85,-115,-2,13], [3.22,-140,2,17], [3.53,-114,3,21],
    [3.95,-147,1,27], [4.38,-131,-3,17], [4.85,-157,2,22],
    [5.24,-185,3,12], [5.55,-155,1,17], [3.87,-177,-4,12],
  ]) {
    const a=angle(sector), w=7.2;
    building(a,across,z,w,h,13,paint.window);
    panel(a,h+4.2,across-1.4,z,w*.62,2.3,8.5,paint.concrete);
    panel(a,h+5.43,across-1.4,z,w*.70,.28,9.2,paint.rust);
    panel(a,h-1.4,across,z+6.72,w+.65,.48,.77,paint.ochre);
  }
  // The sloped panes and straw-colored glazing bars belong to two actual
  // greenhouse roofs. Between the glass lanes the floor remains accessible.
  for(const [sector,z] of [[-3.2,-91],[-4.04,-142]]) {
    const a=angle(sector), z0=z-26, z1=z+26;
    panel(a,2.35,0,z,16.4,2.6,53,paint.moss);
    const roof = (index,zPos) => {
      const arch=index*Math.PI/5;
      return wall(a,4+6*Math.sin(arch),7.8*Math.cos(arch),zPos);
    };
    for (let j=0;j<5;j++) {
      const front=roof(j,z0), next=roof(j+1,z0);
      const midShift=(7.8*Math.cos(j*Math.PI/5)+7.8*Math.cos((j+1)*Math.PI/5))*.5;
      const midInset=4+3*(Math.sin(j*Math.PI/5)+Math.sin((j+1)*Math.PI/5));
      const slope=Math.atan2(next[1]-front[1],next[0]-front[0]);
      const width=Math.hypot(next[0]-front[0],next[1]-front[1]);
      item(flatBox,false,wall(a,midInset,midShift,z),[width,.24,52],rot.setFromAxisAngle(zAxis,slope),j%2?paint.glass:paint.tank);
      for(const zz of [-26,-13,0,13,26])bar(roof(j,z+zz),roof(j+1,z+zz),.32,paint.light);
      bar(roof(j,z0),roof(j,z1),.22,paint.ochre);
    }
  }

  // The off-axis artificial sun is a continuous suspended ribbon. The return
  // pipes and regularly spaced louver gaps show forward speed against the roof.
  for(let z=-236;z<=106;z+=38) {
    block(paint.rib,7,62,z,12.3,5.4,37.7);
    block(paint.ochre,7,59.1,z,10.3,1.0,34.6);
    block(paint.sunlight,7,58.53,z,8.8,.18,31.8,true);
    for(const side of [-1,1]){
      bar([7+side*7.1,61,z-19],[7+side*7.1,61,z+19],.85,paint.iron);
      block(paint.ivory,7+side*6.2,61,z+16,1.7,7.1,2.7);
    }
    for(const dz of [-9,0,9]) block(paint.rib,7,58.3,z+dz,10,.38,1.12);
    if((z+236)%76===0) {
      bar([3,63,z],[-33,111,z],.9,paint.rib);
      bar([11,63,z],[41,107,z-9],.8,paint.rib);
    }
  }
  const digits = {2:'abged',3:'abgcd',4:'fgbc',6:'afgedc'};
  function berthNumber(n,x,y,z,u) {
    block(paint.iron,x,y,z,3.15*u,4.65*u,.44);
    const segments = {a:[0,1.54,1.72,.27],d:[0,-1.54,1.72,.27],g:[0,0,1.72,.27],
      b:[.95,.8,.27,1.25],c:[.95,-.8,.27,1.25],e:[-.95,-.8,.27,1.25],f:[-.95,.8,.27,1.25]};
    for(const key of digits[n]) {
      const [dx,dy,w,h]=segments[key];
      block(paint.sunlight,x+dx*u,y+dy*u,z+.24,w*u,h*u,.09,true);
    }
  }
  // The left service decks reach toward the flyable lane, with sloping
  // underside trusses and people-sized crew doors below the glazed gallery.
  function terrace(x,y,z,id) {
    const left=x<0, side=left?-1:1;
    block(paint.tank,x+side*15,y,z,39,2.0,38);
    block(paint.rib,x+side*9,y-2.5,z,28,3.1,36);
    block(paint.ochre,x-side*4.7,y,z,1.1,2.4,38);
    for(const dz of [-15,-5,5,15]) {
      bar([x-side*4.1,y-1.2,z+dz],[x+side*35,y-18,z+dz],.54,paint.rib);
      block(paint.sunlight,x-side*4.7,y+1.24,z+dz,1.1,.3,1.1,true);
      block(paint.ivory,x+side*5,y+1.1,z+dz,9,.11,.72);
    }
    for(const dz of [-16,16]) {
      block(paint.ivory,x+side*11,y+2.25,z+dz,2.0,2.6,1.8);
      block(paint.mint,x+side*11,y+3.65,z+dz,1.8,.26,1.6,true);
      bar([x+side*24,y-2,z+dz],[x+side*42,y-38,z+dz],1.1,paint.iron);
    }
    block(paint.light,x+side*22,y+4.1,z-2,11,6.5,21);
    block(paint.darkGlass,x+side*22,y+5.3,z+8.65,9.7,2.3,.42);
    for(const dx of [-3.5,-1,1.5,4])block(paint.window,x+side*22+dx,y+5.35,z+8.90,1.8,1.22,.1,true);
    block(paint.rib,x+side*22,y+1.95,z+8.65,1.5,1.9,.32);
    berthNumber(id,x+side*8,y+.15,z+19.3,1.45);
  }
  terrace(-29,-10,-48,2); terrace(35,-16,-105,3);
  terrace(-32,1,-177,4); terrace(51,6,-215,6);
  // Faceted, glass-fronted transfer tower; a narrow bridge connects it to the
  // inhabited wall. It sits to starboard of the recessed axial gate.
  const tx=41,tz=-202;
  drum(paint.iron,tx,20,tz,10.2,13);
  drum(paint.ochre,tx,20,tz+6.6,8.4,.5);
  drum(paint.darkGlass,tx,20,tz+7,7.7,.7);
  for(let vane=0;vane<8;vane++) {
    const a=vane*turn/8;
    item(flatBox,false,[tx+4.8*Math.cos(a),20+4.8*Math.sin(a),tz+7.53],[4.1,1.2,.48],rot.setFromAxisAngle(zAxis,a+.28),paint.tank);
  }
  drum(paint.light,tx,20,tz+7.92,1.8,.65);
  block(paint.concrete,tx,8,tz,11.7,59,11.4);
  for (const dx of [-6.2,6.2]) {
    block(paint.ochre,tx+dx,9,tz,1.6,63,11.9);
    block(paint.mint,tx+dx,9,tz+5.99,.5,54,.12,true);
  }
  for(let i=0;i<8;i++) {
    block(paint.darkGlass,tx, -14+i*7,tz+5.8,10.4,5.3,.4);
    for(let j=-1;j<=1;j++)block(paint.window,tx+j*3.1,-12.9+i*7,tz+6.05,2.34,1.35,.1,true);
  }
  block(paint.ivory,tx,41,tz,19,3.9,18);
  block(paint.rib,72,23,tz,52,2.4,8);
  for(let i=0;i<7;i++)bar([48+i*7,23,tz+3.8],[55+i*7,28,tz+3.8],.36,paint.light);
  bar([48,28,tz+3.8],[100,28,tz+3.8],.42,paint.rib);
  for(const {shape,lit,transforms,colors:tints} of batches.values()) {
    const m=new THREE.InstancedMesh(shape,lit?lamps:shell,transforms.length);
    for(let i=0;i<transforms.length;i++) {
      m.setMatrixAt(i,transforms[i]);m.setColorAt(i,color.setHex(tints[i]));
    }
    m.name=lit?'窗格、泊位标志与灯带':'筒壁衬板与港务设施';
    if(lit)m.userData.visualOnly=true;
    m.computeBoundingSphere();root.add(m);
  }
  return root;
}
