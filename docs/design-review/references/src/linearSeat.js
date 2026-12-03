import * as THREE from 'three';

const rad = THREE.MathUtils.degToRad;
const vec = (a) => new THREE.Vector3(...a);
const up = new THREE.Vector3(0, 1, 0);
// Physical glass centers in eye coordinates, then width, height, yaw and
// pitch. The live screen and its independent carrier share these datums.
export const LINEAR_DISPLAY_MOUNTS = {
  navigation: [-.440,-.218,-.962,.430,.155,.31,-.18],
  actuator: [-.775,-.245,-.900,.235,.126,.60,-.25],
  limb: [.445,-.183,-.922,.306,.166,-.34,-.16],
  fire: [.438,-.405,-.880,.338,.084,-.32,-.37],
};

function displayBack(key) {
  const [x,y,z,,,yaw,pitch]=LINEAR_DISPLAY_MOUNTS[key];
  const rotation=new THREE.Euler(pitch,yaw,0,'YXZ');
  const point=new THREE.Vector3(0,0,-.053).applyEuler(rotation).add(new THREE.Vector3(x,y,z));
  return { pos:point.toArray(), rotation };
}

const finish = (color, metalness, roughness) =>
  new THREE.MeshStandardMaterial({
    color, metalness, roughness, emissive: color, emissiveIntensity: .09, side: THREE.DoubleSide,
  });

const paint = {
  pearl: finish(0xc8cbc0, .22, .48),
  chalk: finish(0x9eaaa2, .27, .53),
  teal: finish(0x365b59, .35, .53),
  jade: finish(0x718d80, .28, .52),
  metal: finish(0x788b87, .55, .37),
  night: finish(0x202e31, .27, .66),
  belt: finish(0x404e50, .11, .8),
  copper: finish(0xb67e4d, .43, .47),
  red: finish(0xb54b3e, .23, .53),
};

// The projection surface is seen from within. Its backing is opaque above the
// upper course and below the last row. The picture between them is the live scene.
const centerY = -.058, centerZ = .105, radius = 1.81;
function domePoint(azimuth, elevation, r = radius) {
  const a = rad(azimuth), b = rad(elevation), circle = r * Math.cos(b);
  return [Math.sin(a) * circle, centerY + r * Math.sin(b), centerZ - Math.cos(a) * circle];
}

function upperEdge(a) {
  return 27.6 + 4.1 * Math.cos(rad(a * 2 + 17)) + 1.7 * Math.sin(rad(a - 21));
}
function lowerEdge(a) {
  return -29.7 - 4.6 * Math.cos(rad(a + 16)) + 3.3 * Math.sin(rad(a * 2 - 23));
}

function patch(root, columns, rows, at, mat) {
  const xyz = [], uv = [], index = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns, v = j / rows;
      xyz.push(...at(u, v));
      uv.push(u, v);
      if (i && j) {
        const c = j * (columns + 1) + i, d = c - 1, b = c - columns - 1, a = b - 1;
        index.push(a, b, d, b, c, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  root.add(new THREE.Mesh(geometry, mat));
}

function domeBand(root, a, b, low, high, mat, r = radius) {
  patch(root, Math.ceil((b - a) / 4), 5, (u, v) => {
    const bearing = a + (b - a) * u;
    return domePoint(bearing, low(bearing) * (1 - v) + high(bearing) * v, r);
  }, mat);
}

function tubeBetween(root, kit, from, to, radius, mat) {
  const a = vec(from), b = vec(to), delta = b.clone().sub(a);
  const mid = a.clone().lerp(b, .5);
  const rod = kit.cylinder(root, mid.x, mid.y, mid.z, radius, delta.length(), mat);
  rod.quaternion.setFromUnitVectors(up, delta.normalize());
}

function damper(root, kit, from, to, size) {
  const a = vec(from), b = vec(to);
  const on = (t) => a.clone().lerp(b, t).toArray();
  tubeBetween(root, kit, from, to, size * .41, paint.metal);
  for (const [i, j, mult, mat] of [
    [.025, .115, 1.04, paint.night], [.115, .47, 1, paint.teal], [.25, .28, 1.06, paint.jade],
    [.452, .54, 1.1, paint.metal], [.537, .57, .73, paint.belt], [.84, .91, .72, paint.copper],
    [.9, .976, .84, paint.night],
  ]) tubeBetween(root, kit, on(i), on(j), size * mult, mat);
}

function hinge(root, kit, x, y, z, r, s) {
  for (const [out, thickness, rel, mat] of [
    [0, .066, 1, paint.teal], [.037, .013, .9, paint.metal], [.047, .012, .64, paint.night],
    [.055, .009, .41, paint.chalk],
  ]) {
    const c = kit.cylinder(root, x + s*out, y, z, r*rel, thickness, mat);
    c.rotation.z = Math.PI/2;
  }
  kit.box(root,x+s*.063,y,z,.005,.007,r*.5,paint.night).rotation.x = -.4;
}

// A slotted forged link has two load paths around a real opening. The link's
// plane follows its two pivots, and its cover faces the seated technician.
function forgedLink(root, kit, a, b, r, s) {
  const start=vec(a), end=vec(b), span=start.distanceTo(end);
  const mid=start.clone().lerp(end,.5), X=end.clone().sub(start).normalize();
  const Y=mid.clone().negate().cross(X).normalize(), Z=X.clone().cross(Y);
  const carrier=new THREE.Group();
  carrier.position.copy(mid);
  carrier.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z));
  root.add(carrier);
  const l=span/2, shoulder=s*r*.39;
  const outline=new THREE.Shape();
  outline.moveTo(-l-r*.86,-r*.40);
  outline.lineTo(-l-r*.66,r*.57); outline.lineTo(-l+r*.04,r);
  outline.lineTo(0,r*.68+shoulder); outline.lineTo(l-r*.32,r);
  outline.lineTo(l+r*.71,r*.67); outline.lineTo(l+r*.88,-r*.34);
  outline.lineTo(l+r*.34,-r*.84); outline.lineTo(0,-r*.56+shoulder);
  outline.lineTo(-l+r*.02,-r); outline.closePath();
  const aperture=new THREE.Path();
  aperture.moveTo(-l+r*.84,r*.10); aperture.lineTo(-l+r*.96,r*.44);
  aperture.lineTo(l-r*.89,r*.37); aperture.lineTo(l-r*.79,r*.02);
  aperture.lineTo(0,-r*.19+shoulder); aperture.closePath();
  outline.holes.push(aperture);
  const g=new THREE.ExtrudeGeometry(outline,{depth:r*.48,bevelEnabled:true,bevelThickness:.0025,bevelSize:.003,bevelSegments:1,steps:1});
  g.translate(0,0,-r*.40);
  carrier.add(new THREE.Mesh(g,paint.chalk));
  for(const x of [-l,l]){
    for(const [rr,z,d,mat] of [[.77,.12,.21,paint.teal],[.59,.29,.14,paint.copper],[.40,.39,.12,paint.night],[.21,.46,.10,paint.metal]]){
      kit.cylinder(carrier,x,0,r*z,r*rr,r*d,mat).rotation.x=Math.PI/2;
    }
    kit.box(carrier,x,0,r*.533,r*.21,.003,.002,paint.night).rotation.z=-.4;
  }
  return carrier;
}

// Each longitudinal section is a manufactured shell with a flatter top and
// chamfered lower return. The shell is closed at both ends.
function spindle(root, kit, s, sections, palette) {
  const rings = sections.map(([x, y, z, w, h]) => [
    [-.69,1],[.58,1],[1,.51],[.93,-.36],[.48,-1],[-.55,-1],[-1,-.53],[-1,.5],[-.69,1],
  ].map(([u,v]) => [s * (x+u*w), y+v*h, z]));
  kit.foldedSkin(root, rings, palette);
  for (const ring of [rings[0], rings[rings.length-1]]) {
    const mid = [0,0,0];
    for (const p of ring.slice(0,-1)) p.forEach((a,i) => mid[i] += a/8);
    kit.foldedSkin(root,[ring,ring.map(() => mid)],paint.night);
  }
}

const labels = ['SUSPENSION   /   RELEASE','DISPLAY CARRIER','PEDAL TRAVEL','OPTICAL SERVICE','HEAD SUPPORT','SEAT RAIL'];
function legendMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 46px Consolas, monospace';
  ctx.fillStyle = '#dce6db'; ctx.textBaseline = 'middle';
  for (const [i, label] of labels.entries()) {
    const y = 64*i+32;
    ctx.fillRect(4,y-13,7,26); ctx.fillRect(17,y-13,7,26);
    ctx.fillText(label,47,y+1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, alphaTest: .38, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
}

function mark(root, ink, row, pos, width, rotation) {
  const g = new THREE.PlaneGeometry(width, width/16);
  const uv = g.getAttribute('uv');
  for (let i=0;i<uv.count;i++) uv.setY(i, (uv.getY(i)+labels.length-1-row)/labels.length);
  const part = new THREE.Mesh(g,ink);
  part.position.fromArray(pos); part.rotation.set(...rotation, 'YXZ');
  root.add(part);
}

function makeDome(root, kit, ink) {
  const plus = (fn, d) => (a) => fn(a)+d;
  const bounds = [-180,-142,-91,-48,7,59,101,148,180];
  const glass = new THREE.MeshBasicMaterial({
    color: 0x85958d, transparent: true, opacity: .025, depthWrite: false,
    toneMapped: false, side: THREE.FrontSide,
  });
  for (let i=1;i<bounds.length;i++) {
    const a=bounds[i-1], b=bounds[i];
    domeBand(root, a, b, lowerEdge, upperEdge, glass, radius+.025);
    domeBand(root,a,b,upperEdge,() => 88,paint.night,radius+.017);
    domeBand(root,a+.26,b-.26,plus(upperEdge,.75),plus(upperEdge,5.0),i%3===0?paint.teal:paint.belt);
    domeBand(root,a+.27,b-.27,plus(upperEdge,5.6),() => 86,i%3===1?paint.chalk:paint.jade);
    domeBand(root,a+.35,b-.35,upperEdge,plus(upperEdge,.47),paint.metal,radius-.012);
    domeBand(root,a,b,() => -89,lowerEdge,paint.night,radius+.024);
    domeBand(root,a+.26,b-.26,plus(lowerEdge,-4.9),plus(lowerEdge,-.55),paint.teal);
    domeBand(root,a+.28,b-.28,() => -83,plus(lowerEdge,-5.35),i%2?paint.chalk:paint.jade);
    domeBand(root,a+.5,b-.5,plus(lowerEdge,-.27),lowerEdge,paint.metal);
  }
  // Fine butt joints in the active projection field. The centered forward tile
  // spans the aiming area; its edges sweep outwards near the ceiling.
  for(const [base, slope] of [[-142,6],[-92,-5],[-47,-10],[52,9],[99,-6],[150,5]]) {
    const lo=lowerEdge(base), hi=upperEdge(base);
    patch(root,1,22,(u,v) => {
      const a = base + slope*(v-.5) + .6*Math.sin(v*Math.PI) + (u-.5)*.23;
      return domePoint(a,lo+(hi-lo)*v,radius+.012);
    },paint.belt);
  }
  for(const a of [-122,-84,-43,-5,34,78,119,157]){
    const bottom = plus(upperEdge,2.22);
    domeBand(root,a-5.8,a+5.8,bottom,plus(bottom,1.47),paint.night,radius-.013);
    for(let j=0;j<9;j++){
      const start=a-4.72+1.1*j;
      domeBand(root,start,start+.22,plus(bottom,.27),plus(bottom,1.2),paint.metal,radius-.018);
    }
    domeBand(root,a+6.8,a+7.45,plus(bottom,.43),plus(bottom,1.13),paint.copper,radius-.018);
  }
  // Two service heads clip across the upper-panel joint. Their different
  // bearings keep the central view clear and give the rim a visible depth.
  for(const bearing of [-34,78]){
    const elevation=upperEdge(bearing)+.30;
    const p=domePoint(bearing,elevation,radius-.041);
    const head=rootOf(root,'linearProjectionServiceHead',...p);
    head.rotation.set(rad(elevation),rad(-bearing),0,'YXZ');
    kit.plate(head,0,.044,0,.296,.143,.056,.031,paint.teal);
    kit.plate(head,-.011,.047,.028,.231,.107,.014,.022,paint.chalk);
    kit.plate(head,-.024,.049,.039,.153,.062,.011,.012,paint.night);
    for(const [x,r,mat] of [[-.059,.016,paint.metal],[-.016,.012,paint.jade]]){
      kit.cylinder(head,x,.051,.046,r+.002,.008,paint.belt).rotation.x=Math.PI/2;
      kit.cylinder(head,x,.051,.051,r*.64,.004,mat).rotation.x=Math.PI/2;
    }
    kit.box(head,.032,.049,.048,.020,.004,.003,paint.copper);
    for(const x of [-.113,.096]) kit.screw(head,x,.049,.038,.007);
    mark(head,ink,3,[.003,.005,.038],.142,[0,0,0]);
  }
  const az = -40, el = upperEdge(az)+8.2;
  mark(root,ink,3,domePoint(az,el,radius-.018),.28,[rad(el),rad(-az),0]);
  const ceiling = kit.cylinder(root,0,centerY+radius-.006,centerZ,.15,.014,paint.belt);
  ceiling.name='linearProjectionDomeCrown';
}

function swingPod(root, kit, ink, s) {
  const { box, beam, pipe, V }=kit;
  const a = s<0?'Port':'Starboard';
  const pod = new THREE.Group();
  pod.name='linear'+a+'FloatingArmPod'; root.add(pod);
  // Control bases land on the upper face at x = ±.49, z = -.706.
  spindle(pod,kit,s,[
    [.378,-.535,.198,.05,.053],[.428,-.502,.048,.088,.079],[.502,-.466,-.278,.124,.080],
    [.526,-.484,-.50,.133,.080],[.505,-.527,-.713,.146,.052],[.505,-.548,-.834,.138,.048],
    [.512,-.540,-.865,.085,.034],
  ],[paint.night,paint.jade,paint.pearl,paint.chalk,paint.teal,paint.night,paint.teal,paint.jade]);
  spindle(pod,kit,s,[
    [.411,-.428,.044,.064,.015],[.481,-.397,-.208,.096,.027],
    [.501,-.394,-.352,.096,.029],[.519,-.418,-.492,.088,.018],
  ],[paint.belt,paint.night,paint.belt]);
  // Insulation pad and a positive stop at its front end.
  for(let i=0;i<6;i++) {
    const x=.472+i*.006,z=-.151-i*.05;
    const strip=box(pod,s*x,-.372+Math.abs(2.4-i)*-.002,z,.15,.004,.005,paint.night);
    strip.rotation.y=-s*.11;
  }
  pipe(pod,[V(s*.388,-.570,.19),V(s*.472,-.592,-.16),V(s*.577,-.595,-.527),V(s*.583,-.58,-.76)],.017,paint.metal);
  const bracket=[s*.552,-.554,-.575];
  hinge(pod,kit,...bracket,.076,s);
  hinge(pod,kit,s*.394,-.562,.137,.077,s);
  damper(pod,kit,[s*.409,-.620,.148],[s*.559,-.601,-.57],.032);
  // A high and a low display share this shoulder. The spine is outside the
  // display face at neutral eye angle; the rear VESA lands meet its true back.
  const fork=[s*.708,-.430,-.855];
  const upperDisplay=displayBack(s<0?'navigation':'limb'), lowerDisplay=displayBack(s<0?'actuator':'fire');
  const high=upperDisplay.pos, low=lowerDisplay.pos;
  beam(pod,V(...bracket),V(...fork),.074,.083,paint.teal);
  beam(pod,V(s*.590,-.536,-.619),V(s*.715,-.448,-.850),.028,.035,paint.pearl);
  hinge(pod,kit,...fork,.055,s);
  const elbow=[s*.682,high[1]-.014,high[2]-.035];
  beam(pod,V(...fork),V(...elbow),.043,.044,paint.metal);
  beam(pod,V(...elbow),V(...high),.054,.049,paint.teal);
  beam(pod,V(...fork),V(...low),.040,.044,paint.teal);
  const lowerPivot=s<0?[-.824,-.466,-.970]:[.735,-.456,-.774];
  const outboard=s<0?[-.969,-.300,-1.09]:[.826,-.283,-.899];
  const upperPivot=s<0?[-.885,high[1]-.018,-1.17]:[.761,high[1]-.018,high[2]-.042];
  forgedLink(pod,kit,lowerPivot,outboard,.045,s);
  forgedLink(pod,kit,outboard,upperPivot,.035,-s);
  beam(pod,V(...bracket),V(...lowerPivot),.065,.054,paint.teal);
  beam(pod,V(...upperPivot),V(...elbow),.047,.044,paint.teal);
  damper(pod,kit,[s*.635,-.550,-.671],outboard,.022);
  for(const {pos:p,rotation} of [upperDisplay,lowerDisplay]){
    const mount=kit.plate(pod,p[0],p[1],p[2],.123,.076,.027,.014,paint.night);
    mount.rotation.copy(rotation);
  }
  pipe(pod,[V(s*.601,-.558,-.607),V(s*.657,-.550,-.74),V(s*.702,-.450,-.864),V(s*.660,elbow[1],elbow[2]-.014),V(high[0],high[1]-.034,high[2]-.024)],.009,paint.night);
  // Lock-and-release paddle lies outside the grip's hand travel.
  const latch = kit.plate(pod,s*.632,-.493,-.604,.039,.080,.012,.008,paint.copper);
  latch.rotation.set(-1.3,-s*.23,0,'YXZ');
  mark(pod,ink,1,[s*.635,-.502,-.746],.087,[-1.12,-s*.25,0]);
}

function rearAndSled(root, kit, ink) {
  const {box, beam, pipe, plate, V}=kit;
  const beamAt=(a,b,w,d,mat)=>beam(root,vec(a),vec(b),w,d,mat);
  // The shared backrest is very close to the eye when looking over a shoulder.
  // A tailored two-piece facing follows its actual tilted face.
  const back=rootOf(root,'linearSeatBackUpholstery',0,-.37,.33);
  back.rotation.x=-.15;
  for(const s of [-1,1]){
    const onPad=(u,v,offset=0)=>{
      const span=.233-.052*Math.pow((v-.55)*1.85,2);
      const y=-.294+.665*v;
      const round=Math.sin(Math.PI*u)*Math.sin(Math.PI*v);
      return [s*(.016+span*u),y,-.081-.010*round+offset];
    };
    patch(back,12,16,onPad,paint.belt);
    for(const u of [.075,.92]){
      const edge=Array.from({length:12},(_,i)=>vec(onPad(u,.035+.93*i/11,-.0018)));
      pipe(back,edge,.0017,paint.night);
    }
    for(const v of [.27,.46,.65,.82]){
      const seam=Array.from({length:11},(_,i)=>vec(onPad(.07+.86*i/10,v+.015*Math.sin(i*Math.PI/10),-.0021)));
      pipe(back,seam,.0017,paint.night);
    }
    const anchor=rootOf(back,'linearHarnessKeeper',s*.202,.335,-.087);
    anchor.rotation.z=-s*.18;
    plate(anchor,0,0,-.002,.058,.071,.018,.008,paint.teal);
    for(const h of [-.024,.024])box(anchor,0,h,-.014,.039,.009,.008,paint.metal);
    box(anchor,0,-.085,-.011,.034,.147,.008,paint.night);
    box(anchor,s*.011,-.085,-.016,.002,.147,.003,paint.copper);
  }
  for(const s of [-1,1]){
    // The seat floats on two linear runners. The casing, sliding shoe, pin
    // and exposed ground rod are separate surfaces with actual depth.
    const railA=[s*.835,-.47,-.38], railB=[s*.833,-.15,.91];
    const A=vec(railA), B=vec(railB), on=(t)=>A.clone().lerp(B,t).toArray();
    beamAt(railA,railB,.073,.072,paint.night);
    for(const offset of [-.046,.046]){
      const p=(t)=>{const v=on(t);v[0]+=offset;v[1]+=.034;return v;};
      tubeBetween(root,kit,p(0),p(1),.011,paint.metal);
    }
    for(const t of [.09,.55,.86]){
      const p=on(t);
      spindle(root,kit,s,[[.832,p[1]+.038,p[2]-.055,.061,.031],[.832,p[1]+.044,p[2],.074,.040],[.832,p[1]+.038,p[2]+.055,.061,.031]], [paint.chalk,paint.teal,paint.night]);
    }
    damper(root,kit,[s*.380,-.606,.019],[s*.805,-.331,.16],.043);
    damper(root,kit,[s*.375,-.478,.342],[s*.814,-.216,.65],.040);
    tubeBetween(root,kit,[s*.406,-.54,.35],[s*.801,-.317,.18],.019,paint.metal);
    hinge(root,kit,s*.39,-.583,.015,.058,s);
    for(const [y,z] of [[-.45,-.28],[-.163,.838]]){
      beamAt([s*.824,y,z],[s*1.29,y-.31,z+.09],.073,.09,paint.teal);
      beamAt([s*1.29,y-.31,z+.09],[s*1.52,y-.62,z+.3],.10,.13,paint.belt);
    }
    // Outboard trolley takes the seat load back to the pressure shell. It is
    // low in front and rises behind the shoulder, where the aft guides live.
    const runner=(offset,mat,r)=>pipe(root,[
      V(s*(1.43+offset),-.88,-.64),V(s*(1.46+offset),-.686,-.15),V(s*(1.42+offset),-.442,.45),
      V(s*(1.22+offset),-.247,.92),V(s*(.88+offset),-.114,1.31),
    ],r,mat);
    runner(0,paint.teal,.049); runner(-.052,paint.metal,.013);
    for(const [x,y,z] of [[1.45,-.758,-.35],[1.41,-.438,.45],[1.23,-.267,.91]]){
      hinge(root,kit,s*x,y,z,.096,-s);
      beamAt([s*x,y,z],[s*(x+.08),y-.18,z+.07],.08,.11,paint.chalk);
    }
    // Pedal carriage and floor plate move with the suspended seat, leaving an
    // open gap between the toe shelf and bowl-shaped lower screen enclosure.
    spindle(root,kit,s,[
      [.225,-.790,.100,.068,.051],[.277,-.780,-.330,.106,.058],
      [.292,-.762,-.750,.107,.058],[.301,-.739,-1.110,.104,.046],[.301,-.731,-1.214,.076,.024],
    ],[paint.belt,paint.chalk,paint.teal,paint.night,paint.night]);
    beamAt([s*.20,-.756,-.224],[s*.36,-.652,-1.065],.031,.049,paint.metal);
    for(const z of [-.45,-.53,-.61,-.69,-.77]){
      box(root,s*.295,-.704,z,.151,.007,.018,paint.night);
    }
    beamAt([s*.298,-.740,-1.076],[s*.303,-.675,-1.091],.117,.048,paint.night);
    mark(root,ink,2,[s*.30,-.682,-.824],.123,[-Math.PI/2,0,0]);

    // Shoulder keeper and removable cable reel face the seat. Their sections
    // are visible at oblique angles over either shoulder.
    spindle(root,kit,s,[
      [.33,-.19,.399,.044,.18],[.397,-.12,.473,.089,.259],
      [.430,-.118,.592,.100,.288],[.422,-.136,.684,.076,.252],
    ],[paint.pearl,paint.chalk,paint.teal,paint.night,paint.teal,paint.chalk,paint.pearl,paint.belt]);
    hinge(root,kit,s*.506,-.062,.537,.102,s);
    pipe(root,[V(s*.446,.150,.566),V(s*.533,.214,.615),V(s*.591,.173,.646),V(s*.598,.058,.657)],.019,paint.copper);
    for(let i=0;i<4;i++){
      const rib=box(root,s*.460,-.082+i*.044,.454,.088,.016,.018,paint.night);
      rib.rotation.z=s*.18;
    }
    const aft=rootOf(root,'linearAftService',s*1.093,-.053,.444);
    aft.rotation.y=-s*rad(112);
    // Raised roller case over the side isolator; its outboard mounting foot
    // follows the curved wall rather than a rear wall in the pilot's face.
    spindle(aft,kit,1,[[0,-.017,-.14,.186,.14],[0,0,-.10,.224,.181],[0,.002,-.054,.216,.185],[0,.018,-.010,.198,.150]], [paint.chalk,paint.jade,paint.teal,paint.night,paint.teal]);
    plate(aft,-.022,.014,.004,.327,.249,.025,.046,paint.night);
    plate(aft,-.052,.009,.022,.219,.190,.018,.033,paint.jade);
    for(let j=0;j<5;j++) box(aft,-.052,.061-.025*j,.036,.141,.009,.009,paint.night);
    plate(aft,.114,.012,.024,.041,.169,.017,.012,paint.copper);
    for(const y of [-.052,.075]) kit.screw(aft,.113,y,.039,.009);
    mark(aft,ink,0,[-.003,-.112,.019],.231,[0,0,0]);
    forgedLink(root,kit,[s*.846,-.317,.236],[s*1.019,-.165,.472],.047,s);
    beamAt([s*1.122,-.164,.471],[s*1.426,-.430,.45],.081,.093,paint.teal);
    pipe(root,[V(s*.417,-.282,.633),V(s*.556,-.386,.714),V(s*.707,-.342,.862),V(s*.801,-.30,.932)],.022,paint.belt);
  }
  spindle(root,kit,1,[[0,-.645,.54,.065,.08],[0,-.706,.29,.202,.083],[0,-.738,.01,.245,.061],[0,-.765,-.30,.152,.046]], [paint.chalk,paint.teal,paint.night]);
  const head = rootOf(root,'linearHeadrestReceiver',0,.022,.529);
  plate(head,0,0,0,.352,.259,.085,.049,paint.teal);
  plate(head,0,.01,.05,.292,.194,.021,.027,paint.chalk);
  for(const s of [-1,1]) {
    beam(head,V(s*.113,-.096,0),V(s*.209,-.219,.068),.027,.033,paint.metal);
    box(head,s*.103,.109,-.003,.022,.022,.075,paint.copper);
  }
  mark(head,ink,4,[0,.006,.065],.18,[0,0,0]);
}

function rootOf(parent, name, x, y, z) {
  const node=new THREE.Group();
  node.name=name; node.position.set(x,y,z); parent.add(node); return node;
}

export function buildLinearSeat(structure, kit, moving) {
  const ink=legendMaterial();
  const enclosure=rootOf(structure,'linearSegmentedProjectionDome',0,0,0);
  makeDome(enclosure,kit,ink);
  const sled=rootOf(structure,'linearIsolationSeatSled',0,0,0);
  rearAndSled(sled,kit,ink);
  for(const s of [-1,1]) swingPod(sled,kit,ink,s);
}
