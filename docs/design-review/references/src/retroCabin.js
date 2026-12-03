import * as THREE from 'three';

// Coordinates are measured from the suited pilot's eye. +Z on each picture
// plane faces the seat. The video feed and the moulded rim share this datum.
export const RETRO_VIEWPORTS = [
  {id:'front', x:0, y:.175, z:-1.18, w:1.74, h:.88, yaw:0, corner:.047},
  {id:'left', x:-1.015, y:.115, z:-.848, w:.50, h:.61, yaw:1.035, corner:.027},
  {id:'right', x:1.015, y:.115, z:-.848, w:.50, h:.61, yaw:-1.035, corner:.027},
];

function paint(color,metalness,roughness) {
  return new THREE.MeshStandardMaterial({color,metalness,roughness,side:THREE.DoubleSide,
    emissive:color,emissiveIntensity:.047});
}
const coat = {
  blue:paint(0x3c4c66,.27,.57),
  high:paint(0x59677e,.24,.51),
  plum:paint(0x464757,.25,.64),
  shell:paint(0x2a3446,.32,.54),
  edge:paint(0x82878c,.58,.46),
  ivory:paint(0xbcb49e,.16,.63),
  ivoryShadow:paint(0x99917e,.24,.61),
  night:paint(0x101820,.12,.75),
  seal:paint(0x22272a,.03,.94),
  brass:paint(0xb5824d,.55,.46),
  red:paint(0xa74b3e,.23,.5),
  tape:paint(0x76644e,.01,.95),
  cold: new THREE.MeshBasicMaterial({color:0x9fac97,toneMapped:false}),
  pilot: new THREE.MeshBasicMaterial({color:0xffb262,toneMapped:false}),
};

function castFinish() {
  if(coat.blue.bumpMap) return;
  // High-frequency stippling is visible close to the equipment. The broader
  // mottling belongs to the coating and stays with the part as the head moves.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d'), img=ctx.createImageData(192,192);
  let seed=93877;
  const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
    const a=x/192*Math.PI*2,b=y/192*Math.PI*2;
    const macro=2*Math.sin(a*3+Math.cos(b*3))+2.1*Math.sin(b*5+a);
    const v=Math.floor(233+macro+sample()*16-(sample()<.017?18:0));
    const idx=4*(x+192*y);
    img.data[idx]=img.data[idx+1]=img.data[idx+2]=v;img.data[idx+3]=255;
  }
  ctx.putImageData(img,0,0);
  const color=new THREE.CanvasTexture(canvas);color.colorSpace=THREE.SRGBColorSpace;
  color.wrapS=color.wrapT=THREE.RepeatWrapping;color.anisotropy=4;
  const bump=color.clone();bump.colorSpace=THREE.NoColorSpace;bump.needsUpdate=true;
  for(const mat of [coat.blue,coat.high,coat.plum,coat.shell,coat.ivory,coat.ivoryShadow,coat.red]){
    mat.map=color;mat.bumpMap=bump;mat.bumpScale=.0007;mat.needsUpdate=true;
  }
}

function fixture(parent,x,y,z,ry=0,rx=0) {
  const group = new THREE.Group();
  group.position.set(x,y,z); group.rotation.set(rx,ry,0,'YXZ'); parent.add(group);
  return group;
}

function plateShape(parent,points,z,depth,mat,bevel=.0025) {
  const shape = new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const geometry = new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,
    bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:1,steps:1});
  const mesh = new THREE.Mesh(geometry,mat); mesh.position.z=z; parent.add(mesh); return mesh;
}

function clipped(w,h,cx,cy=cx) {
  const x=w*.5, y=h*.5;
  return [[-x+cx,-y],[x-cx,-y],[x,-y+cy],[x,y-cy],
    [x-cx,y],[-x+cx,y],[-x,y-cy],[-x,-y+cy]];
}

// The die-cast, lining and glass seal are contiguous folded surfaces with a
// real throat. An additional box under the face would cover its live picture.
function duct(parent,rings,materials) {
  const bins=new Map();
  for(let j=1;j<rings.length;j++) {
    const a=rings[j-1],b=rings[j],mat=materials[j-1];
    if(!bins.has(mat))bins.set(mat,{coords:[],uvs:[]});
    const {coords:arr,uvs}=bins.get(mat);
    for(let i=0;i<8;i++) {
      const k=(i+1)%8;
      arr.push(...a.points[i],a.z,...a.points[k],a.z,...b.points[k],b.z,
        ...a.points[i],a.z,...b.points[k],b.z,...b.points[i],b.z);
      const arc=Math.hypot(a.points[k][0]-a.points[i][0],a.points[k][1]-a.points[i][1])/.28;
      const thickness=Math.hypot(b.points[i][0]-a.points[i][0],b.points[i][1]-a.points[i][1],b.z-a.z)/.28;
      uvs.push(0,0,arc,0,arc,thickness,0,0,arc,thickness,0,thickness);
    }
  }
  for(const [mat,{coords,uvs}] of bins) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    g.computeVertexNormals(); parent.add(new THREE.Mesh(g,mat));
  }
}

const inscriptions=[
  ['FORWARD VISION','SENSOR PICTURE'], ['PORT','PERIPHERAL'], ['STARBOARD','PERIPHERAL'],
  ['VID / SELECT','SENSOR TRANSFER'], ['LIFT GUARD','AUXILIARY SENSOR'],
  ['CABIN AIR','RETURN FILTER'], ['RELEASE','ACCESS HATCH'],
  ['SIGNAL UNIT','VENTILATION'], ['OPTICS','ALIGNMENT'],
  ['DISPLAY BUS','ISOLATE BEFORE REMOVAL'], ['DRIVE','MANUAL TRANSLATION'],
  ['SIGHT','FINE CONTROL'], ['PULL','RELEASE'], ['TRIM','FOCUS'],
];

function legendAtlas() {
  const canvas=document.createElement('canvas'); canvas.width=768; canvas.height=128*inscriptions.length;
  const ctx=canvas.getContext('2d');
  inscriptions.forEach(([name,caption],i)=>{
    const y=i*128;
    ctx.fillStyle='#b6bbc0';ctx.font='bold 54px Bahnschrift, Arial, sans-serif';
    ctx.fillText(name,12,y+62,740);
    ctx.fillStyle='#d8aa72';ctx.font='bold 24px Consolas, monospace';
    ctx.fillText(caption,14,y+104,725);
  });
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return new THREE.MeshBasicMaterial({map,alphaTest:.22,depthWrite:false,toneMapped:false});
}
function legend(root,mat,id,x,y,z,width) {
  const g=new THREE.PlaneGeometry(width,width/6), uv=g.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setY(i,(uv.getY(i)+inscriptions.length-id-1)/inscriptions.length);
  const tag=new THREE.Mesh(g,mat);tag.position.set(x,y,z);root.add(tag);
}

function fastener(g,kit,x,y,z,r=.009) {
  const base=kit.cylinder(g,x,y,z,r,.005,coat.edge);base.rotation.x=Math.PI/2;
  const head=kit.cylinder(g,x,y,z+.003,r*.72,.005,coat.shell);head.rotation.x=Math.PI/2;
  const slot=kit.box(g,x,y,z+.0062,r*.95,.0015,.0013,coat.ivoryShadow);slot.rotation.z=.57;
}

function grille(g,kit,x,y,z,w,h,n,metal=coat.blue) {
  kit.plate(g,x,y,z,w,h,.012,.008,coat.night);
  for(let i=0;i<n;i++){
    const fin=kit.box(g,x-w*.45+(i+.5)*w*.90/n,y,z+.009,w*.43/n,h*.75,.015,metal);
    fin.rotation.z=-.12;
  }
}
function dialKnob(g,kit,x,y,z,r) {
  const {cylinder,box}=kit;
  for(const [offset,rad,d,mat] of [[0,r*1.30,.009,coat.night],[.008,r,.017,coat.edge],[.022,r*.89,.018,coat.blue]]){
    const rotor=cylinder(g,x,y,z+offset,rad,d,mat); rotor.rotation.x=Math.PI/2;
  }
  for(let i=0;i<9;i++) {
    const t=(i/8*230+155)*Math.PI/180;
    const index=box(g,x+Math.cos(t)*r*1.34,y+Math.sin(t)*r*1.34,z+.008,.0025,.005,.002,coat.ivoryShadow);
    index.rotation.z=t-Math.PI/2;
  }
  box(g,x,y+r*.40,z+.033,r*.12,r*.56,.002,coat.ivory);
}

function pictureSet(root,kit,spec,text) {
  const {box,plate}=kit, {w,h,corner}=spec;
  const big=spec.id==='front', u=big?1:.69;
  const group=fixture(root,spec.x,spec.y,spec.z,spec.yaw);
  const ring=(dw,dh,cornerAdd,z)=>({points:clipped(w+2*dw*u,h+2*dh*u,corner+cornerAdd*u),z:z*u});
  duct(group,[
    ring(.112,.115,.039,-.123),ring(.112,.115,.039,.013),ring(.093,.095,.026,.040),
    ring(.059,.060,.017,.048),ring(.047,.047,.013,.045),ring(.032,.032,.010,.029),
    ring(.015,.015,.003,.012),ring(.007,.007,0,.012),ring(-.001,-.001,0,.0005),
  ],[coat.shell,coat.blue,coat.high,coat.edge,coat.ivory,coat.ivoryShadow,coat.seal,coat.night]);
  plate(group,0,0,-.071,w+.03,h+.018,.055,.018,coat.night);
  for(const sx of [-1,1]) for(const sy of [-1,1]){
    const outX=w*.5+.075*u, outY=h*.5+.069*u;
    fastener(group,kit,sx*outX,sy*outY,.040*u,.010*u);
  }
  if(!big){
    const label=spec.id==='left'?1:2;
    legend(group,text,label,0,-h*.5-.047,.034,.24);
    const s=spec.id==='left'?-1:1;
    box(group,s*(w*.5+.065),0,.025,.013,.123,.033,coat.brass);
    return;
  }
  // Narrow, separate upper shade and lower case; the plateau in the lower-left
  // corner houses real trim controls. Neither follows the entire display rim.
  plateShape(group,[[-.945,.465],[-.887,.509],[-.455,.509],[-.410,.533],[.728,.533],
    [.782,.508],[.881,.508],[.948,.465],[.932,.456],[.65,.477],[-.50,.477],[-.87,.457]],.041,.080,coat.shell);
  const brow=[[-.73,.494],[-.65,.522],[-.221,.522],[-.190,.506],[.610,.506],[.644,.490],
    [.378,.483],[-.49,.483],[-.53,.488]];
  plateShape(group,brow,.122,.006,coat.high,.0015);
  legend(group,text,0,-.558,.495,.132,.255);
  for(const x of [-.323,-.302,-.281]) box(group,x,.499,.133,.012,.004,.002,coat.brass);
  plateShape(group,[[-.91,-.474],[-.728,-.474],[-.66,-.502],[-.105,-.502],[-.067,-.522],
    [.636,-.522],[.675,-.491],[.910,-.478],[.921,-.527],[.857,-.581],[.634,-.589],
    [.593,-.560],[-.697,-.560],[-.743,-.579],[-.855,-.579],[-.916,-.539]],.022,.030,coat.plum);
  for(const s of [-1,1]){
    const cheek=fixture(group,s*(w*.5+.071),.023,.035);
    plateShape(cheek,[[-.039,-.164],[.027,-.162],[.045,-.112],[.045,.107],
      [.020,.161],[-.035,.147],[-.044,.082]],0,.016,coat.high);
    for(const y of [-.105,.087])fastener(cheek,kit,0,y,.020,.0075);
    for(let i=0;i<4;i++)box(cheek,0,-.033+i*.016,.021,.043,.005,.003,coat.shell);
  }
  dialKnob(group,kit,-.778,-.527,.056,.019);
  dialKnob(group,kit,-.844,-.527,.056,.019);
  legend(group,text,13,-.703,-.528,.056,.065);
  grille(group,kit,.765,-.534,.060,.135,.033,10,coat.high);
}

function sideLiner(root,kit,s,text) {
  const {box,plate,beam,pipe,V}=kit;
  // A sloping equipment trunk meets the rear bulkhead. The inboard face of
  // this wall is continuous even beyond the physical side monitor.
  const wall=fixture(root,s*1.164,.022,.025,-s*Math.PI/2);
  box(wall,0,0,-.078,2.34,1.76,.13,coat.shell);
  for(const [x,w,h] of [[-.84,.45,.67],[-.29,.56,.63],[.31,.55,.68],[.82,.41,.64]]){
    // Recess the foremost service panel behind the side-view tube. The
    // returning edge of the glass comes within 30 mm of the pressure wall.
    const setback=s*x<-.52?-.096:0;
    plate(wall,x,.205,-.004+setback,w,h,.050,.053,coat.plum);
    plate(wall,x,.212,.026+setback,w-.065,h-.078,.025,.051,coat.blue);
    const detail=fixture(wall,x,.218,.042+setback);
    for(const y of [-.21,-.14,.14,.21])box(detail,0,y,0,w*.68,.007,.008,coat.shell);
    for(const sx of [-1,1])fastener(detail,kit,sx*(w*.5-.065),0,.002,.008);
  }
  const back=s*.57;
  const manifold=fixture(wall,back,-.176,.067);
  plate(manifold,0,0,0,.49,.233,.100,.045,coat.shell);
  plate(manifold,0,.004,.062,.438,.172,.035,.027,coat.ivoryShadow);
  grille(manifold,kit,-.049,.005,.088,.235,.112,13,coat.shell);
  legend(manifold,text,5,.137,.042,.083,.110);
  for(let i=0;i<3;i++)box(manifold,.13,-.019-i*.015,.083,.077,.005,.004,coat.shell);
  for(const z of [-.39,.32,.88]){
    pipe(root,[V(s*1.124,-.18,z),V(s*1.079,-.09,z),V(s*1.083,.39,z),
      V(s*.931,.605,z-.077),V(s*.721,.723,z-.106)],.030,coat.shell);
    beam(root,V(s*1.066,.31,z+.015),V(s*.957,.512,z-.042),.042,.052,coat.high);
    const clamp=fixture(root,s*1.054,.32,z,-s*Math.PI/2);
    plate(clamp,0,0,0,.106,.052,.043,.011,coat.ivoryShadow);
  }
  for(let i=0;i<3;i++){
    const a=-.258-.032*i;
    pipe(root,[V(s*1.067,a,.88),V(s*1.011,a,.73),V(s*1.009,a,.22),
      V(s*1.014,a,-.27),V(s*1.018,a-.04,-.52)],.009,i===1?coat.tape:coat.seal);
  }
  for(const z of [.66,.37,.04,-.27]) box(root,s*1.008,-.287,z,.035,.097,.023,coat.edge);
  // Transfer the weight of the armrest into the side wall. Its inner edge is
  // kept behind the pilot's grip and outside the R-key reach envelope.
  const pod=fixture(root,s*.74,-.565,-.32);
  plate(pod,0,0,0,.468,.245,.875,.055,coat.shell);
  // The elbow is at |x|=.435. A sliding inboard carriage carries the cushion
  // beneath it; the forward end is left open for the wrist to pull off the grip.
  for(const z of [-.020,.164]) {
    beam(pod,V(-s*.225,.055,z),V(-s*.320,.072,z),.035,.041,coat.edge);
    box(pod,-s*.235,.064,z,.052,.056,.060,coat.high);
  }
  const arm=fixture(pod,-s*.283,.101,.108,0,-Math.PI/2);
  plate(arm,0,0,0,.168,.332,.042,.032,coat.night);
  plate(arm,0,0,.024,.157,.303,.029,.029,coat.plum);
  for(let i=-2;i<=2;i++)box(arm,0,.047*i,.040,.125,.003,.005,coat.seal);
  const access=fixture(root,s*.532,-.582,-.333,-s*Math.PI/2);
  plate(access,0,0,0,.617,.163,.033,.017,coat.night);
  plate(access,0,0,.021,.577,.132,.024,.013,coat.blue);
  for(const xx of [-.259,.259])for(const yy of [-.043,.043])fastener(access,kit,xx,yy,.034,.006);
  plate(access,.132,0,.035,.104,.041,.006,.007,coat.night);
  box(access,.132,.007,.041,.065,.008,.009,coat.edge);
  legend(access,text,9,-.092,.006,.035,.219);
  const plinth=fixture(root,s*.493,-.481,-.704,0,-Math.PI/2);
  plate(plinth,0,0,0,.253,.240,.085,.029,coat.blue);
  plate(plinth,0,0,.044,.220,.204,.021,.023,coat.ivoryShadow);
  legend(plinth,text,s<0?10:11,0,-.086,.057,.151);
}

function pressureShell(root,kit,text) {
  const {box,plate,beam,V,pipe}=kit;
  box(root,0,-.03,-1.387,2.53,1.83,.13,coat.shell);
  box(root,0,.827,-.06,2.41,.14,2.73,coat.shell);
  box(root,0,-.954,-.05,2.41,.14,2.68,coat.night);
  box(root,0,-.017,1.22,2.45,1.86,.15,coat.plum);
  for(const s of [-1,1]) {
    sideLiner(root,kit,s,text);
    // The head cushion is held by two removable cheeks. A separate air outlet
    // clears the helmet and the backrest on each side.
    const cheek=fixture(root,s*.228,.011,.326,-s*.44);
    plate(cheek,0,.01,0,.130,.215,.144,.033,coat.shell);
    plate(cheek,0,.015,-.068,.112,.189,.032,.031,coat.ivoryShadow);
    kit.oval(cheek,0,.014,-.096,.069,.094,.046,coat.seal);
    beam(root,V(s*.242,-.177,.503),V(s*.230,.028,.396),.043,.051,coat.edge);
    const outlet=fixture(root,s*.376,.184,.648,Math.PI-s*.20,-.08);
    plate(outlet,0,0,-.025,.193,.184,.103,.033,coat.plum);
    const tubeAxis=pipe(root,[V(s*.846,.592,.75),V(s*.756,.545,.74),V(s*.507,.486,.735),
      V(s*.417,.366,.725),V(s*.376,.199,.708)],.042,coat.seal);
    tubeAxis.name='headrestAirHose';
    for(const [dep,rad,mat] of [[.019,.077,coat.edge],[.029,.066,coat.night]]) {
      const collar=kit.cylinder(outlet,0,0,dep,rad,.017,mat);collar.rotation.x=Math.PI/2;
    }
    for(let n=-2;n<=2;n++){
      const y=n*.018, w=2*Math.sqrt(.058*.058-y*y);
      box(outlet,0,y,.043,w,.008,.011,coat.ivoryShadow);
    }
    // Folded returns enclosing the corners of the front wall continue behind
    // the side feeds and prevent seams of starfield during off-axis head turns.
    const corner=fixture(root,s*1.116,.096,-.973,-s*.7);
    box(corner,0,0,-.134,.72,1.43,.14,coat.plum);
    const jamb=fixture(root,s*.969,.188,-1.064,-s*.37);
    plate(jamb,0,.004,-.085,.150,.860,.065,.035,coat.blue);
    for(const y of [-.23,.241]){
      plate(jamb,0,y,-.038,.129,.115,.023,.019,coat.plum);
      for(const dx of [-.038,.038]) fastener(jamb,kit,dx,y,-.025,.007);
    }
    const wing=fixture(root,s*.91,.552,-.756,-s*.63,.055);
    plateShape(wing,[[-.248,-.023],[-.160,.024],[-.09,.058],[.16,.062],[.245,.027],
      [.250,.130],[-.210,.130],[-.274,.071]],-.035,.078,coat.blue);
    const overhead=fixture(root,s*.61,.706,-.266,0,Math.PI/2);
    plate(overhead,0,0,0,.77,1.54,.082,.065,coat.blue);
    plate(overhead,0,.012,.049,.652,1.384,.038,.046,coat.plum);
    for(const y of [-.42,-.13,.16,.45]) {
      plate(overhead,0,y,.069,.54,.228,.021,.030,coat.high);
      for(const dx of [-.220,.220])fastener(overhead,kit,dx,y,.083,.007);
    }
    const lamp=fixture(root,s*.603,.694,-.790,0,Math.PI/2);
    plate(lamp,0,0,0,.286,.103,.033,.022,coat.night);
    plate(lamp,0,0,.018,.194,.052,.006,.012,coat.ivory);
    for(let j=-3;j<=3;j++)box(lamp,j*.025,0,.024,.004,.052,.003,coat.plum);
    beam(root,V(s*.73,.622,-.987),V(s*.915,.586,-.830),.049,.070,coat.high);
    // An aft access hatch, its paired linkages and a restrained mechanical release.
    const rear=fixture(root,s*.733,.032,1.088,Math.PI);
    plate(rear,0,0,0,.355,1.13,.076,.059,coat.blue);
    for(const y of [-.354,.329])plate(rear,0,y,.050,.265,.204,.028,.025,coat.plum);
    pipe(rear,[V(-.082,.180,.076),V(-.08,.277,.089),V(.07,.296,.089),V(.085,.331,.078)],.012,coat.ivoryShadow);
  }
  const door=fixture(root,0,-.045,1.067,Math.PI);
  plate(door,0,0,0,1.02,1.42,.090,.132,coat.night);
  plate(door,0,0,.048,.925,1.331,.083,.116,coat.blue);
  const leaf=[[-.38,-.49],[-.31,-.571],[.228,-.571],[.365,-.451],[.361,.451],[.269,.553],
    [-.21,.554],[-.366,.435]];
  plateShape(door,leaf,.088,.025,coat.high);
  plate(door,.097,-.059,.134,.265,.139,.030,.019,coat.shell);
  legend(door,text,6,.098,-.039,.151,.234);
  const latch=kit.pipe(door,[V(-.036,-.112,.126),V(-.032,-.119,.174),V(.143,-.119,.174),V(.152,-.108,.126)],.014,coat.red);
  latch.name='retroHatchHandle';
  for(const y of [-.389,.404])for(const sx of [-1,1])fastener(door,kit,sx*.298,y,.117,.010);
  const brow=fixture(root,0,.681,-1.113);
  plate(brow,0,0,0,.554,.105,.110,.027,coat.plum);
  grille(brow,kit,.112,0,.068,.166,.045,11,coat.high);
  legend(brow,text,7,-.105,0,.058,.175);
}

// These four receiver positions match the faces owned by instruments.js. Keep
// the rack behind its monitor: local +Z is towards the pilot for every face.
const receivers = [
  [-.018,-.373,-.979,.421,.202,.02,-.21],
  [-.480,-.278,-.985,.204,.209,.31,-.22],
  [.365,-.307,-.959,.248,.154,-.35,-.24],
  [.055,-.532,-.924,.265,.083,-.10,-.49],
];
function lowerRack(root,kit,text) {
  const {plate,beam,box,V,pipe}=kit;
  const dash=fixture(root,0,-.008,-1.22);
  plateShape(dash,[[-1.157,-.867],[-1.14,-.426],[-.929,-.287],[-.638,-.273],[-.467,-.330],
    [-.304,-.337],[-.221,-.273],[.259,-.273],[.317,-.330],[.448,-.343],[.653,-.278],
    [.917,-.309],[1.149,-.433],[1.154,-.873]],-.065,.119,coat.blue);
  const kick=fixture(root,-.012,-.684,-1.107,.02,-.02);
  plateShape(kick,[[-.352,-.12],[-.298,-.158],[.394,-.158],[.467,-.093],[.443,.091],
    [.312,.146],[-.266,.147],[-.355,.109]],-.026,.054,coat.shell);
  grille(kick,kit,.015,-.038,.034,.365,.094,20,coat.plum);
  for(const x of [-.269,.291])fastener(kick,kit,x,-.029,.031,.01);
  const dashSupports=[
    [[-.770,-.393,-1.12],[-.490,-.353,-1.068],.079,.097],
    [[-.770,-.407,-1.13],[-.887,-.354,-.749],.063,.091],
    [[-.184,-.556,-1.15],[-.196,-.399,-1.049],.058,.087],
    [[.234,-.556,-1.15],[.188,-.398,-1.045],.058,.087],
    [[.711,-.494,-1.14],[.385,-.365,-1.025],.076,.070],
    [[.598,-.578,-1.12],[.155,-.548,-.995],.068,.095],
  ];
  for(const [p,q,w,d] of dashSupports) beam(root,V(...p),V(...q),w,d,coat.shell);
  receivers.forEach(([x,y,z,w,h,yaw,pitch],i)=>{
    const rack=fixture(root,x,y,z,yaw,pitch);
    // A dark gap around a removable cassette separates it visually from the
    // structural tray. Backs and connectors remain present on the GLB asset.
    plate(rack,0,-.004,-.112,w+.099,h+.092,.129,.023,i===1?coat.ivoryShadow:coat.blue);
    plate(rack,0,-.003,-.060,w+.083,h+.071,.035,.016,coat.night);
    for(const sx of [-1,1]) {
      const xEdge=sx*(w*.5+.041);
      plate(rack,xEdge,-.012,-.043,.025,h*.72,.032,.007,i===2?coat.ivoryShadow:coat.high);
      fastener(rack,kit,xEdge,-.012-h*.218,-.024,.005);
      fastener(rack,kit,xEdge,-.012+h*.218,-.024,.005);
    }
    if(i!==0) return;
    pipe(rack,[V(-.11,-.117,-.102),V(-.117,-.159,-.096),V(-.212,-.195,-.145),
      V(-.273,-.184,-.20)],.010,coat.tape);
    for(const sx of [-1,1]){
      const clip=plate(rack,sx*.207,-.115,-.038,.043,.022,.039,.005,coat.brass);
      clip.rotation.x=.19;
    }
  });

  // Closed safety guard over the auxiliary sensor transfer selector, displaced
  // to the left of the normal aiming and fingertip hold path.
  const routing=fixture(root,-.856,-.322,-.760,.691,-.30);
  plate(routing,0,0,-.049,.227,.247,.095,.035,coat.high);
  plate(routing,0,0,.006,.198,.204,.025,.021,coat.shell);
  legend(routing,text,3,0,.068,.020,.165);
  const guard=fixture(routing,0,.006,.026);
  plateShape(guard,[[-.073,-.044],[.064,-.044],[.072,-.026],[.069,.029],[.050,.047],[-.048,.047],
    [-.070,.031]],-.003,.027,coat.red);
  plateShape(guard,[[-.058,-.032],[-.038,-.043],[.058,-.043],[.06,-.028],[.047,-.021],[-.048,-.021]],.024,.012,coat.ivoryShadow,.001);
  legend(guard,text,4,-.002,.009,.028,.114);
  const spindle=kit.cylinder(routing,0,.047,.038,.007,.151,coat.edge);spindle.rotation.z=Math.PI/2;
  for(const x of [-.085,.085])fastener(routing,kit,x,-.073,.024,.006);
  const handle=fixture(root,-.783,-.454,-.700,.72,-.40);
  plate(handle,0,-.012,-.006,.251,.075,.052,.011,coat.blue);
  pipe(handle,[V(-.096,0,0),V(-.091,.013,.041),V(-.075,.016,.050),V(.078,.016,.050),
    V(.092,.013,.041),V(.094,0,0)],.010,coat.edge);
  const grip=kit.cylinder(handle,0,.016,.050,.015,.130,coat.seal);grip.rotation.z=Math.PI/2;
  for (const s of [-1,1]) {
    const well=fixture(root,s*.302,-.717,-1.080,0,-.087);
    plate(well,0,0,0,.258,.241,.054,.029,coat.plum);
    for(const x of [-.098,.098])box(well,x,0,.032,.012,.190,.014,coat.edge);
    for(const y of [-.065,-.018,.033])box(well,0,y,.034,.159,.014,.012,coat.shell);
  }
}

function mechanicalGauge(root,moving,kit,text) {
  // A single dual-instrument head above the right thigh is independent of the
  // computer readouts. Silver quadrant markings, pivots and moving pointers
  // have different depths, as in actual electromechanical meters.
  const g=fixture(root,.820,-.335,-.803,-.585,-.245);
  const mechs=fixture(moving,.820,-.335,-.803,-.585,-.245);
  const {box,plate,cylinder}=kit;
  plate(g,0,0,-.039,.280,.204,.106,.019,coat.plum);
  plate(g,0,0,.018,.262,.184,.019,.014,coat.ivoryShadow);
  plate(g,0,.002,.030,.237,.162,.014,.009,coat.night);
  const c=document.createElement('canvas'); c.width=536;c.height=332;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#343a37';ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle='#747464';ctx.lineWidth=2;ctx.strokeRect(7,7,522,318);
  const cx=[141,395]; const cy=220;
  const tickAngle=f=>(-151+122*f)*Math.PI/180;
  for(const [idx,max,unit] of [[0,100,'m/s'],[1,90,'°/s']]){
    const X=cx[idx];
    for(let i=0;i<=20;i++){
      const a=tickAngle(i/20),co=Math.cos(a),sn=Math.sin(a),major=i%5===0;
      ctx.strokeStyle=i>=17?'#d99a73':'#ddd4b8';ctx.lineWidth=major?4:2;
      ctx.beginPath();ctx.moveTo(X+co*(major?80:89),cy+sn*(major?80:89));
      ctx.lineTo(X+co*101,cy+sn*101);ctx.stroke();
      if(major){ctx.font='bold 19px Consolas';ctx.textAlign='center';ctx.fillStyle='#e1d7bb';
        ctx.fillText(String(Math.round(max*i/20)),X+co*120,cy+sn*120+5);}
    }
    ctx.font='bold 25px Consolas';ctx.fillStyle='#ead6b2';ctx.textAlign='center';
    ctx.fillText(unit,X,260);
    ctx.font='bold 15px Bahnschrift, Arial';ctx.fillText(idx===0?'VELOCITY':'BODY RATE',X,291);
  }
  ctx.fillStyle='#837d6b';ctx.fillRect(263,53,3,226);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const w=.220,h=.140;
  const paper=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  paper.position.z=.040;g.add(paper);
  const arms=cx.map((px,i)=>{
    const pivot=fixture(mechs,(px/c.width-.5)*w,(.5-cy/c.height)*h,.043);
    pivot.name=i===0?'analogSpeedNeedle':'analogTurnNeedle';
    box(pivot,.018,0,0,.042,.0022,.0014,coat.pilot);
    const disk=cylinder(pivot,0,0,.001,.004,.003,coat.ivoryShadow);disk.rotation.x=Math.PI/2;
    return pivot;
  });
  for(const s of [-1,1])for(const t of [-1,1])fastener(g,kit,s*.117,t*.078,.032,.0045);
  const service=fixture(root,.814,-.505,-.754,-.595,-.357);
  plate(service,0,0,-.022,.256,.104,.072,.018,coat.blue);
  grille(service,kit,.067,-.001,.018,.084,.042,6,coat.high);
  legend(service,text,9,-.054,.003,.017,.139);
  return flight=>{
    const v=flight.velocity?.length?.()||0, turn=THREE.MathUtils.radToDeg(flight.angularVelocity?.length?.()||0);
    arms[0].rotation.z=-tickAngle(Math.min(1,v/100));
    arms[1].rotation.z=-tickAngle(Math.min(1,turn/90));
  };
}

export function buildRetroCabin(structure,kit,moving) {
  castFinish();
  const text=legendAtlas();
  pressureShell(structure,kit,text);
  for(const spec of RETRO_VIEWPORTS)pictureSet(structure,kit,spec,text);
  lowerRack(structure,kit,text);
  return mechanicalGauge(structure,moving,kit,text);
}
