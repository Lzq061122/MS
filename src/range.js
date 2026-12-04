import * as THREE from 'three';
import { createStation } from './station.js';
import { createEnemyDrill } from './enemyDrill.js';
import { FLIGHT_MAPS } from './flightMaps.js';
import { createNavigationCourse } from './navigationCourse.js';
import { createMapContact } from './mapContact.js';
import { ENCOUNTER_ID, ENCOUNTER_MAP } from './encounter.js';

const tau = Math.PI * 2;

function seededRandom() {
  let seed = 1861;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeSky() {
  const sky = new THREE.Group();
  const random = seededRandom();
  const cells = new Float32Array(256 * 256);
  for (let i = 0; i < cells.length; i++) cells[i] = random();
  function noise(x, y) {
    let fx = x - Math.floor(x);
    let fy = y - Math.floor(y);
    fx *= fx * (3 - 2 * fx);
    fy *= fy * (3 - 2 * fy);
    const ix = Math.floor(x) & 255;
    const iy = Math.floor(y) & 255;
    const nx = (ix + 1) & 255;
    const ny = (iy + 1) & 255;
    const a = cells[iy * 256 + ix] * (1 - fx) + cells[iy * 256 + nx] * fx;
    const b = cells[ny * 256 + ix] * (1 - fx) + cells[ny * 256 + nx] * fx;
    return a * (1 - fy) + b * fy;
  }
  const width = 768;
  const height = 384;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const v = y / height;
      const drift = noise(x * 0.01, 53) - 0.5;
      const d = (v - 0.57 - 0.27 * Math.sin(u * tau + 1.85) - drift * 0.06) * 9.6;
      const grain =
        noise(x * 0.013 + 42, y * 0.017) * 0.47 +
        noise(x * 0.037, y * 0.047 + 18) * 0.3 +
        noise(x * 0.084, y * 0.14) * 0.17 +
        noise(x * 0.29, y * 0.32) * 0.06;
      const ribbon = Math.exp(-d * d);
      const rift = Math.exp(-42 * (d + 0.25 + drift * 0.72) ** 2);
      const band = ribbon * Math.max(0, (grain - 0.21) * 1.8) * (1 - 0.64 * rift);
      const i = 4 * (y * width + x);
      pixels[i] = 4 + band * 38;
      pixels[i + 1] = 8 + band * 38;
      pixels[i + 2] = 14 + band * 46;
      pixels[i + 3] = 255;
    }
  }
  const dust = new THREE.DataTexture(pixels, width, height);
  dust.colorSpace = THREE.SRGBColorSpace;
  dust.magFilter = THREE.LinearFilter;
  dust.minFilter = THREE.LinearFilter;
  dust.needsUpdate = true;
  const background = new THREE.Mesh(
    new THREE.SphereGeometry(3420, 52, 30),
    new THREE.MeshBasicMaterial({
      map: dust,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  background.renderOrder = -10;
  sky.add(background);

  const count = 14500;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const hues = [0xc9dfed, 0xc4d2f5, 0xdce6ed, 0xecddc2, 0xadc8db].map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const angle = random() * tau;
    const ordered = i % 3 === 0;
    const h = ordered
      ? Math.sin(Math.PI * (0.07 + 0.27 * Math.sin(angle + 1.85) + 0.1 * (random() + random() - 1)))
      : random() * 2 - 1;
    const r = Math.sqrt(1 - h * h);
    positions.set([-3180 * Math.cos(angle) * r, 3180 * h, 3180 * Math.sin(angle) * r], i * 3);
    const tint = hues[Math.floor(random() * hues.length)];
    const brightness = (ordered ? 0.09 : 0.15) + Math.pow(random(), 2.8) * 0.77;
    colors.set([tint.r * brightness, tint.g * brightness, tint.b * brightness], i * 3);
    sizes[i] = 1.02 + Math.pow(random(), 4) * (ordered ? 1.36 : 2.35);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('starSize', new THREE.BufferAttribute(sizes, 1));
  const stars = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute float starSize; varying vec3 starColor;
      void main() { starColor = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = starSize; }`,
      fragmentShader: `varying vec3 starColor;
      void main() { float r = length(gl_PointCoord - vec2(.5)) * 2.;
        gl_FragColor = vec4(starColor, 1. - smoothstep(.16, 1., r));
        #include <colorspace_fragment>
      }`,
    }),
  );
  stars.renderOrder = -9;
  sky.add(stars);
  return sky;
}

function makePlanet() {
  const surface = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 surface; varying vec3 viewNormal; varying vec3 viewPos;
      void main() { surface = normal; viewNormal = normalMatrix * normal;
        vec4 v = modelViewMatrix * vec4(position, 1.); viewPos = v.xyz;
        gl_Position = projectionMatrix * v; }`,
    fragmentShader: `
      varying vec3 surface; varying vec3 viewNormal; varying vec3 viewPos;
      float hash3(vec3 p) {
        p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z);
      }
      float noise3(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),
          mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),
          mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float terrain(vec3 p) {
        float f = 0.; float s = .52;
        for (int i=0;i<5;i++) { f+=s*noise3(p); p=p*2.14+vec3(13.7,7.4,8.6); s*=.48; }
        return f;
      }
      void main() {
        vec3 p=normalize(surface);
        float l=dot(p,normalize(vec3(-.86,.40,.22)));
        vec3 polar=vec3(.28,.96,0.);
        vec3 east=vec3(.96,-.28,0.);
        float lat=asin(clamp(dot(p,polar),-1.,1.));
        float lon=atan(dot(p,east),p.z);
        vec2 storm=(vec2(lon,lat)-vec2(-.33,.26))/vec2(.46,.18);
        float radius=length(storm);
        float spin=2.7*exp(-1.33*radius*radius);
        float wind=terrain(p*3.8+vec3(8.,1.,4.));
        float twistedLatitude=.26+.18*(storm.x*sin(spin)+storm.y*cos(spin));
        float belt=twistedLatitude+.066*(wind-.5)+.014*sin(5.*lon+8.*lat)*cos(lat);
        float major=.5+.5*sin(11.*belt+1.65*sin(3.3*belt-.5));
        float ribbons=.5+.5*sin(35.*belt+3.6*wind+.64*sin(9.*belt));
        float wisps=terrain(vec3(p.x*7.,belt*38.,p.z*7.)+vec3(2.4,4.4,1.5));
        vec3 base=mix(vec3(.082,.155,.205),vec3(.245,.35,.39),major);
        base=mix(base,vec3(.42,.49,.50),(.12+.37*major)*ribbons);
        base+=vec3(.045,.052,.054)*(wisps-.46);
        float highCloud=smoothstep(.35,.58,wisps)*smoothstep(.63,.93,ribbons);
        base=mix(base,vec3(.49,.56,.565),highCloud*.28);
        float day=smoothstep(-.24,.89,l);
        float rim=pow(1.-max(0.,dot(normalize(viewNormal),normalize(-viewPos))),3.2);
        vec3 col=base*(.021+day*.95)+rim*(.09+.88*day)*vec3(.15,.32,.46);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(350, 112, 64), surface);
  planet.position.set(-880, 310, -2010);
  return planet;
}

function makeTarget(name, x, y, z, tint, radius) {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  const lit = new THREE.MeshBasicMaterial({ color: tint });
  const armor = new THREE.MeshStandardMaterial({ color: 0x78868a, roughness: 0.65, metalness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x35464c, roughness: 0.74, metalness: 0.25 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.6, 1), armor);
  const front = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.34, radius * 0.39, radius * 0.49, 12),
    dark,
  );
  front.rotation.x = Math.PI / 2;
  front.position.z = radius * 0.52;
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.3, 18), lit);
  lamp.position.z = radius * 0.774;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.81, radius * 0.07, 5, 40), lit);
  collar.position.z = 0.06;
  root.add(body, front, lamp, collar);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.43, radius * 0.18, radius * 0.35), dark);
    grip.position.set(Math.cos(a) * radius * 0.7, Math.sin(a) * radius * 0.7, 0);
    grip.rotation.z = a;
    root.add(grip);
  }
  const target = { name, position: root.position, velocity: new THREE.Vector3(), radius };
  root.children.forEach((mesh) => {
    mesh.userData.target = target;
  });
  return { root, target, lit, tint };
}

function makeLane() {
  const root = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x526878, metalness: 0.35, roughness: 0.82 });
  const signal = new THREE.MeshBasicMaterial({ color: 0x75d8da });
  const foot = new THREE.CylinderGeometry(0.5, 0.72, 1.1, 6);
  const lamp = new THREE.BoxGeometry(0.77, 0.26, 0.7);
  for (const [x, y, z] of [
    [-17, -6, -31],
    [12, -7, -44],
    [-25, -8, -69],
    [22, -9, -85],
    [-32, -9, -132],
    [29, -11, -146],
    [-38, -10, -197],
    [36, -12, -209],
    [-45, -12, -272],
    [42, -12, -284],
  ]) {
    const housing = new THREE.Mesh(foot, metal);
    housing.position.set(x, y, z);
    const slit = new THREE.Mesh(lamp, signal);
    slit.position.set(x, y + 0.57, z);
    root.add(housing, slit);
  }
  // Near fiducials give the independent side feeds parallax while coasting.
  // The port ladder has two amber lamps, the starboard ladder one cyan lamp.
  const white = new THREE.MeshStandardMaterial({color:0xc6c9c2,roughness:.68,metalness:.25});
  const amber = new THREE.MeshBasicMaterial({color:0xe5aa68});
  const batches = new Map();
  const post = new THREE.BoxGeometry(1,1,1), transform = new THREE.Object3D();
  for (const side of [-1,1]) {
    const frame = new THREE.Object3D();
    frame.position.set(side < 0 ? -23 : 32, side < 0 ? 1.8 : -1.6, side < 0 ? -19 : -26);
    frame.rotation.set(0,side>0 ? -.84 : .85,side>0 ? -.26 : .17);
    frame.updateMatrix();
    function part(x,y,z,w,h,d,material,angle=0) {
      transform.position.set(x,y,z); transform.rotation.set(0,0,angle); transform.scale.set(w,h,d);
      transform.updateMatrix();
      if (!batches.has(material)) batches.set(material,[]);
      batches.get(material).push(frame.matrix.clone().multiply(transform.matrix));
    }
    for (const rail of [-.66,.66]) part(rail,0,0,.14,5.4,.21,white);
    for (let i=0;i<4;i++) {
      part(0,-2.38+i*1.25,0,1.39,.11,.16,metal);
      part(0,-1.75+i*1.25,-.025,.085,1.82,.11,metal,(i%2?1:-1)*.805);
    }
    part(0,-2.61,0,1.74,.55,.75,metal);
    part(0,2.51,0,2.56,.41,.56,white);
    for(const x of side<0?[-.76,.76]:[0]) {
      part(x,2.83,0,.49,.32,.35,metal);
      part(x,3.03,.01,.38,.14,.30,side<0?amber:signal);
    }
  }
  for (const [material,matrices] of batches) {
    const truss = new THREE.InstancedMesh(post,material,matrices.length);
    matrices.forEach((matrix,i)=>truss.setMatrixAt(i,matrix));
    truss.computeBoundingSphere();
    root.add(truss);
  }
  return root;
}

export const EXTERIOR_LAYER = 2;

export const SHELL_SPEED = 72;

export function createRange(scene) {
  const sky = makeSky();
  const planet = makePlanet();
  const originalSite = new THREE.Group();
  originalSite.add(createStation(),makeLane());
  scene.add(sky, planet);
  const fill = new THREE.HemisphereLight(0xa5c4da, 0x56616e, 1.05);
  const sun = new THREE.DirectionalLight(0xffdfb6, 2.25);
  sun.position.set(-60, 80, 45);
  const reflectedLight = new THREE.DirectionalLight(0xcde8f5,0);
  reflectedLight.position.set(42,10,60);
  reflectedLight.layers.set(EXTERIOR_LAYER);
  scene.add(fill, sun, reflectedLight);

  const originalMarks = [
    makeTarget('黄色信标', -10, 0, -100, 0xffbf52, 2.15),
    makeTarget('蓝色基准标', 10, 1, -73, 0x6fc8ff, 1.75),
    makeTarget('移动训练标', 0, 0, -127, 0xff9373, 2.1),
    makeTarget('近接练习标', 2.38, 1.26, -9.7, 0xf49cdb, 1.03),
  ];
  let marks = originalMarks, site, course, resolveContact, mapId;
  let protectedTarget = null, protectedHit = null;
  let navigationTraining = true;
  let patrolScenery = null;
  const previousPosition = new THREE.Vector3();
  const lastHitPoint = new THREE.Vector3();
  const previousTorso = new THREE.Vector3();
  let hasPreviousTorso = false;
  const preContactVelocity = new THREE.Vector3();
  let touching = false;
  const scenery = [];
  let effects=null;
  const emit=(event)=>effects?.(event);
  const drill = createEnemyDrill(scene, scenery, EXTERIOR_LAYER,emit);
  let solids = [];
  const ray = new THREE.Raycaster();
  ray.layers.enable(EXTERIOR_LAYER);
  const axis = new THREE.Vector3(0, 1, 0);
  const pulseTemplate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 1, 6),
    new THREE.MeshBasicMaterial({ color: 0xbbfff2, transparent: true, depthWrite: false }),
  );
  const beams=Array.from({length:5},()=>{
    const beam=new THREE.Mesh(pulseTemplate.geometry,pulseTemplate.material.clone());
    beam.visible=false;
    scene.add(beam);
    return beam;
  });
  const shells=[];
  const shellShape=new THREE.SphereGeometry(.23,12,8);
  const shellPaint=new THREE.MeshBasicMaterial({color:0xffc881});
  const stepVector=new THREE.Vector3();
  for (const root of [sky, planet, ...beams]) {
    root.traverse(object => object.layers.set(EXTERIOR_LAYER));
  }
  for (const lamp of [fill, sun]) lamp.layers.enable(EXTERIOR_LAYER);
  let elapsed = 0;
  let selected = 0;
  let hits = 0;
  let impactSpeed = 0;
  let nextBeam = 0;
  let flashTime = 0;
  let flashed = null;

  function disposeStatic(root) {
    const hardware=new Set(), materials=new Set();
    root.traverse(node=>{
      if(!node.isMesh)return;
      if(node.isInstancedMesh)node.dispose();
      hardware.add(node.geometry);
      for(const m of Array.isArray(node.material)?node.material:[node.material])materials.add(m);
    });
    for(const geom of hardware)geom.dispose();
    const textures=new Set();
    for(const mat of materials){
      for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);
      mat.dispose();
    }
    for(const texture of textures)texture.dispose();
  }
  function changeSite(id) {
    if (id===mapId)return;
    for(const mark of marks)scene.remove(mark.root);
    if(course)for(const mark of course.marks)disposeStatic(mark.root);
    if(site){
      scene.remove(site);
      if(site!==originalSite)disposeStatic(site);
    }
    mapId=id;
    const spec=FLIGHT_MAPS[id];
    site=spec.create ? spec.create() : originalSite;
    course=spec.route ? createNavigationCourse(spec) : null;
    marks=course ? course.marks : originalMarks;
    scene.add(site,...marks.map(mark=>mark.root));
    refreshScenery();
    for(const mark of marks)mark.root.traverse(node=>node.layers.set(EXTERIOR_LAYER));
    reflectedLight.intensity = id==='reef' ? .95 : id==='bastion' ? .52 : id==='yard' ? .28 : 0;
    planet.visible=id==='station' || id==='yard';
  }
  function refreshScenery() {
    scenery.length = 0;
    for (const root of [site, patrolScenery]) {
      if (!root) continue;
      root.updateWorldMatrix(true,true);
      root.traverse(node => {
        node.layers.set(EXTERIOR_LAYER);
        if (node.isMesh && !node.userData.visualOnly) scenery.push(node);
      });
    }
    resolveContact = course ? createMapContact(scenery) : null;
  }
  function moveTarget() {
    const target = marks[2].target;
    const a = elapsed * 0.19;
    target.position.set(12 + 21 * Math.sin(a), 5 + 3 * Math.sin(a * 0.8), -130 - 4 * Math.cos(a));
    target.velocity.set(3.99 * Math.cos(a), 0.456 * Math.cos(a * 0.8), 0.76 * Math.sin(a));
  }
  function update(dt, flight) {
    elapsed += dt;
    impactSpeed = 0;
    if (!drill.state && !course) moveTarget();
    if (resolveContact && flight?.velocity?.isVector3) {
      preContactVelocity.copy(flight.velocity);
      // The torso stays around the cabin eye while the centre of mass moves
      // with the arms and equipment. Sweep the chest from its own last pose.
      const torso=flight.bodyOrigin||flight.position;
      touching=resolveContact(hasPreviousTorso?previousTorso:torso,flight,torso);
      previousTorso.copy(torso);
      hasPreviousTorso=true;
      if (touching) {
        const lostVelocity = preContactVelocity.sub(flight.velocity);
        impactSpeed = lostVelocity.length();
        if (dt > 0 && flight.acceleration) flight.acceleration.addScaledVector(lostVelocity, -1 / dt);
      }
    }
    if(navigationTraining && course && !drill.state && flight?.position?.isVector3){
      const oldStage=course.state.stage;
      if(course.update(dt,previousPosition,flight.position,flight.velocity?.length() ?? Infinity) && selected===oldStage)
        selected=course.state.stage;
    }
    if(flight?.position?.isVector3)previousPosition.copy(flight.position);
    if (flight?.position?.isVector3) sky.position.copy(flight.position);
    for(const beam of beams) if(beam.visible) {
      beam.userData.remaining-=dt;
      beam.visible=beam.userData.remaining>0;
      beam.material.opacity=Math.max(0,beam.userData.remaining/.14);
    }
    if (drill.state) drill.update(dt, flight.position, drawPulse, flight, resolveContact, protectedTarget, protectedHit);
    for(let i=shells.length-1;i>=0;i--) {
      const projectile=shells[i];
      stepVector.copy(projectile.velocity).multiplyScalar(dt);
      const distance=stepVector.length();
      const touch=distance>0?firstContact(projectile.mesh.position,stepVector,distance):null;
      projectile.time+=dt;
      if(touch||projectile.time>=7) {
        if(touch)register(touch,'训练筒弹',projectile.mesh.id);
        scene.remove(projectile.mesh);
        shells.splice(i,1);
      } else projectile.mesh.position.add(stepVector);
    }
    if (flashTime > 0) {
      flashTime = Math.max(0, flashTime - dt);
      if (!flashTime) flashed.lit.color.setHex(flashed.tint);
    }
  }
  function firstContact(origin, direction, reach=900) {
    if (direction.lengthSq() < 1e-12) return null;
    // Intersect the rendered device and station hardware, including the empty
    // space between the beacon's marker ring and pressure case.
    if (drill.state) drill.syncContact();
    else for (const mark of marks) mark.root.updateWorldMatrix(true, true);
    ray.ray.origin.copy(origin);
    ray.ray.direction.copy(direction).normalize();
    ray.far = reach;
    return ray.intersectObjects(solids, false)[0] ?? null;
  }
  function measure(origin, direction) {
    return firstContact(origin, direction)?.distance ?? null;
  }
  // Environment queries exclude the player, target and beacons.
  const mapRay=new THREE.Raycaster();
  mapRay.layers.enable(EXTERIOR_LAYER);
  const corridor=new THREE.Vector3();
  function obstacleDistance(origin,direction,length) {
    if(length<1e-6)return length;
    mapRay.set(origin,direction);mapRay.far=length;
    return mapRay.intersectObjects(scenery,false)[0]?.distance ?? length;
  }
  function travelClear(a,b,padding=0) {
    corridor.subVectors(b,a);
    const length=corridor.length();
    if(length<1e-6)return true;
    corridor.multiplyScalar(1/length);
    return obstacleDistance(a,corridor,length+padding)>=length+padding-1e-5;
  }
  function coverBetween(origin, point) {
    stepVector.subVectors(point,origin);
    const contact = firstContact(origin,stepVector,stepVector.length());
    return !!contact && !contact.object.userData.target;
  }
  function drawPulse(origin, direction, distance, tint) {
    const pulseMesh=beams[nextBeam++%beams.length];
    pulseMesh.material.color.setHex(tint);
    pulseMesh.position.copy(origin).addScaledVector(direction, distance / 2);
    pulseMesh.quaternion.setFromUnitVectors(axis, direction);
    pulseMesh.scale.y = distance;
    pulseMesh.visible = true;
    pulseMesh.material.opacity = 1;
    pulseMesh.userData.remaining = .14;
  }
  function shoot(origin, direction, tint=0xbbfff2, device='光束步枪') {
    if (direction.lengthSq() < 1e-12) return false;
    const contact = firstContact(origin, direction);
    emit({kind:'muzzle',position:origin.toArray(),direction:direction.toArray(),device});
    drawPulse(origin, ray.ray.direction, contact?.distance ?? ray.far, tint);
    if (drill.encounter && !contact?.object.userData.target)
      drill.encounter.report(contact ? device + '被断桥或残骸挡住' : device + '未触及折肩');
    return register(contact, device);
  }
  function register(contact, device, shellId=null) {
    if(contact){
      const normal=contact.face.normal.clone().transformDirection(contact.object.matrixWorld);
      emit({kind:'surface',position:contact.point.toArray(),direction:normal.toArray(),device,shellId,
        owner:contact.object.userData.target===drill.target&&drill.target?'enemy':'world'});
    }
    if (!contact?.object.userData.target || drill.encounter?.state.outcome) return false;
    lastHitPoint.copy(contact.point);
    hits++;
    if (contact.object.userData.target === drill.target) {
      const before=drill.encounter?{...drill.encounter.state.enemy}:null;
      drill.hit(contact.object, device);
      if(before) {
        const after=drill.encounter.state.enemy;
        const part=['chest','drive','wrist'].find(k=>after[k]>before[k]);
        if(part)emit({kind:'shed',owner:'enemy',part,shellId,node:contact.object.name,position:contact.point.toArray(),direction:contact.face.normal.clone().transformDirection(contact.object.matrixWorld).toArray(),velocity:drill.target.velocity.toArray(),center:drill.target.position.toArray(),
          angular:drill.angularVelocity.toArray(),node:contact.object.name,disabled:after.chest>=2||after.drive>0&&after.wrist>0});
      }
      return true;
    }
    if (flashed) flashed.lit.color.setHex(flashed.tint);
    flashed = marks.find((m) => m.target === contact.object.userData.target);
    flashed.lit.color.setHex(0xffffff);
    flashTime = 0.25;
    return true;
  }
  function fireFriendly(origin, direction, device = '僚机光束') {
    if (!drill.state || drill.state.outcome || !direction.lengthSq()) return false;
    const contact = firstContact(origin,direction);
    drawPulse(origin,ray.ray.direction,contact?.distance ?? ray.far,0x78daca);
    if (contact?.object.userData.target !== drill.target) return false;
    const points = drill.state.playerPoints;
    drill.hit(contact.object,device);
    return drill.state.playerPoints > points;
  }
  // Return null for a clear path, false on scenery, true on a scored target.
  function sweep(start,end,device='光束军刀') {
    const vector=stepVector.subVectors(end,start);
    const touch=firstContact(start,vector,vector.length());
    if (drill.encounter && touch && !touch.object.userData.target)
      drill.encounter.report(device + '触及断桥或残骸');
    return touch?register(touch,device):null;
  }
  function launch(origin,direction,drift) {
    const mesh=new THREE.Mesh(shellShape,shellPaint);
    emit({kind:'muzzle',position:origin.toArray(),direction:direction.toArray(),device:'训练筒弹',shellId:mesh.id});
    mesh.name='训练筒弹';
    mesh.layers.set(EXTERIOR_LAYER);
    mesh.position.copy(origin);
    mesh.scale.set(1,1,3.6);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),direction);
    scene.add(mesh);
    shells.push({mesh,velocity:drift.clone().addScaledVector(direction,SHELL_SPEED),time:0});
  }
  function reset(opponent = drill.state?.id, nextMap = mapId ?? 'station', worldOffset) {
    protectedTarget = protectedHit = null;
    selected = 0;
    hits = 0;
    impactSpeed = 0;
    elapsed = 0;
    for(const beam of beams)beam.visible=false;
    for(const projectile of shells)scene.remove(projectile.mesh);
    shells.length=0;
    flashTime = 0;
    if (flashed) flashed.lit.color.setHex(flashed.tint);
    flashed = null;
    changeSite(opponent===ENCOUNTER_ID?ENCOUNTER_MAP:Object.hasOwn(FLIGHT_MAPS,nextMap)?nextMap:'station');
    previousPosition.set(0,0,0);
    hasPreviousTorso=false;
    touching=false;
    sky.position.set(0, 0, 0);
    if(course)course.reset();
    else moveTarget();
    // Inside the structures the same pilot follows a shorter, slower exercise path.
    drill.select(opponent,course ? .4 : 1,worldOffset);
    for (const mark of marks) mark.root.visible = navigationTraining && !drill.state;
    solids = [...scenery,...(drill.state ? drill.solids : navigationTraining ? marks.flatMap(m=>m.root.children) : [])];
  }
  reset();
  return {
    update,
    shoot,
    fireFriendly,
    drawPulse,
    setDrillAimTarget(position, onHit) {
      protectedTarget = position;
      protectedHit = onHit;
    },
    setNavigationTraining(enabled) { navigationTraining = enabled; },
    setPatrolScenery(root) {
      if (root === patrolScenery) return;
      if (patrolScenery) scene.remove(patrolScenery);
      patrolScenery = root;
      if (root) scene.add(root);
      refreshScenery();
    },
    resolveFriendlyContact(previous, body) {
      return resolveContact?.(previous,body,body.position) ?? false;
    },
    sweep,
    launch,
    get projectileCount(){return shells.length;},
    get lastHitPoint(){return lastHitPoint;},
    get lastHitBeacon(){return flashed?.target ?? null;},
    measure,
    coverBetween,
    obstacleDistance, travelClear,
    onEffects(handler){effects=handler;},
    reset,
    drill,
    get encounter(){return drill.encounter;},
    get visualModels(){
      return {site, sky, planet, marks:marks.map(mark => mark.root), beams, shells:shells.map(shell => shell.mesh)};
    },
    get mapId(){return mapId;},
    get course(){return drill.state ? null : course?.state ?? null;},
    get touching(){return touching;},
    get impactSpeed(){return impactSpeed;},
    selectNext() {
      if (drill.state) return drill.target;
      selected = (selected + 1) % marks.length;
      return marks[selected].target;
    },
    get target() {
      return drill.target ?? marks[selected].target;
    },
    get hits() {
      return hits;
    },
  };
}
