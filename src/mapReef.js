import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const enamel = 0xa5b4b3, faded = 0x83959d, shell = 0x626f78, steel = 0x485257;
const dark = 0x272e33, recess = 0x1c252b, primer = 0x9e5641, oxide = 0xbe7453;
const safety = 0xe2aa5e, bright = 0xdacfad, glass = 0x34545b, radiator = 0x303e50;
const rad = Math.PI / 180;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vec(0, 1, 0);
const origin = vec(0, 0, 0);
const identity = new THREE.Quaternion();
const unit = vec(1, 1, 1);
const blockShape = new THREE.BoxGeometry(1, 1, 1);
const rodShape = new THREE.CylinderGeometry(1, 1, 1, 8);
const rotation = (a = 0, b = 0, c = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c));
const world = (x, y, z, a = 0, b = 0, c = 0) => new THREE.Matrix4().compose(vec(x, y, z), rotation(a, b, c), unit);

// Bake stationary parts by assembly. Each readable silhouette stays independently
// pickable, including the empty gaps between the actual deck plates and braces.
export function createReef() {
  const root = new THREE.Group();
  root.name = '断环暗礁';
  const alloy = new THREE.MeshStandardMaterial({name:"Reef hull enamel", vertexColors: true, roughness: .83, metalness: .19});
  const lamp = new THREE.MeshBasicMaterial({vertexColors: true});
  let batches;
  function begin() { batches = [[], []]; }
  function piece(geometry, mat, p = origin, s = unit, q = identity, luminous = false) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geo.deleteAttribute('uv');
    if (!geo.hasAttribute('normal')) geo.computeVertexNormals();
    geo.applyMatrix4(new THREE.Matrix4().compose(p, q, s));
    const count = geo.attributes.position.count;
    const color = new THREE.Color(mat);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    batches[Number(luminous)].push(geo);
  }
  function finish(name, transform) {
    for (const [i, parts] of batches.entries()) {
      if (!parts.length) continue;
      const geom = mergeGeometries(parts);
      // Project the mill panels in the local reference frame of each hull or bridge.
      // Ring plates follow their radial supports rather than a world-space grid.
      if(!i){
        const pos=geom.attributes.position,normal=geom.attributes.normal;
        const uv=new Float32Array(pos.count*2),ring=name.startsWith('殖民环段');
        for(let n=0;n<pos.count;n++){
          const x=pos.getX(n),y=pos.getY(n),z=pos.getZ(n);
          const nx=Math.abs(normal.getX(n)),ny=Math.abs(normal.getY(n)),nz=Math.abs(normal.getZ(n));
          uv[2*n]=ring?Math.atan2(y,x)*78:(nx>nz?z:x);
          uv[2*n+1]=ring?(nz>.65?Math.hypot(x,y):z):(ny>.65?(nx>nz?x:z):y);
        }
        geom.setAttribute('uv',new THREE.BufferAttribute(uv,2));
      }
      geom.applyMatrix4(transform);
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, i ? lamp : alloy);
      mesh.name = name + (i ? ' · 标志灯' : '');
      root.add(mesh);
      for (const part of parts) part.dispose();
    }
  }
  function box(col, x, y, z, w, h, d, q = identity, luminous = false) {
    piece(blockShape, col, vec(x, y, z), vec(w, h, d), q, luminous);
  }
  function rod(col, a, b, r) {
    const d = b.clone().sub(a);
    const len = d.length();
    piece(rodShape, col, a.clone().lerp(b, .5), vec(r, len, r), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
  }
  function line(col, a, b, width, depth = width) {
    const d = b.clone().sub(a);
    const len = d.length();
    piece(blockShape, col, a.clone().lerp(b, .5), vec(width, len, depth), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
  }
  function triGeometry(coords) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const polar = (r, a, z) => vec(r * Math.cos(a * rad), r * Math.sin(a * rad), z);
  function annulus(col, r0, r1, a0, a1, z0, z1) {
    const coords = [];
    const quad = (a,b,c,d) => { for (const v of [a,b,c,a,c,d]) coords.push(v.x,v.y,v.z); };
    const n = Math.max(1, Math.ceil((a1-a0)/4));
    for (let i=0;i<n;i++) {
      const a=a0+(a1-a0)*i/n, b=a0+(a1-a0)*(i+1)/n;
      const q=[polar(r0,a,z0),polar(r1,a,z0),polar(r1,b,z0),polar(r0,b,z0)];
      const f=q.map(v=>vec(v.x,v.y,z1));
      quad(...f); quad(q[3],q[2],q[1],q[0]);
      quad(q[1],q[2],f[2],f[1]); quad(q[3],q[0],f[0],f[3]);
      if (i===0) quad(q[0],q[1],f[1],f[0]);
      if (i===n-1) quad(q[2],q[3],f[3],f[2]);
    }
    const geometry = triGeometry(coords); piece(geometry, col); geometry.dispose();
  }

  // Three non-coplanar remnants of a pressure rim. The ragged ends separately
  // expose the decks, diagonal frames, water conduits and incomplete outer skin.
  function rimChunk(a0, bays, transform, remnant) {
    begin();
    const step=7.8;
    const a1=a0+bays*step;
    annulus(steel,70.4,73.3,a0-1,a1+1,-7.2,8);
    annulus(shell,74.0,75.1,a0-.8,a1+.6,-8.6,10.2);
    annulus(faded,82.2,83.4,a0+1,a1-1,-7.2,8.5);
    for (let i=0; i<bays; i++) {
      const a=a0+step*i, b=a+step, mid=(a+b)*.5;
      const torn = i===0 || i===bays-1;
      const coat = [enamel,faded,enamel,shell,enamel,oxide][i%6];
      annulus(torn?primer:coat,75.3,82.15,a+.24,b-.28,5.1,torn?7.4:8.65);
      annulus(i%4===0?safety:dark,72,73.2,a+.22,b-.4,8,8.38);
      if (!torn && (i+remnant)%5!==1) {
        annulus(coat,83.3,84.15,a+.35,b-.30,-6.65,6.43);
      }
      if (i%4===0 && !torn) annulus(oxide,80.4,81.25,a+.37,b-.28,8.65,8.8);
      for (const depth of [-7.9,6.6]) {
        line(primer,polar(74,a,depth),polar(82,b,depth),.56);
        line(steel,polar(74,b,depth),polar(82,a,depth),.53);
      }
      line(shell,polar(82.5,a,-8.3),polar(82.5,a,8.4),.69);
      line(dark,polar(74.5,a,-8.3),polar(74.5,a,9.0),.64);
      // Individual interior buildings face the abandoned central void.
      for (let j=0;j<2;j++) {
        const theta = a+1.8+j*3.7;
        const height=2.1+((i*3+j+remnant)%5)*1.1;
        const p=polar(70.3-height*.5,theta,-.5+3*j);
        const q=rotation(0,0,(theta-90)*rad);
        box((i+j)%4===0?primer:faded,p.x,p.y,p.z,3.1,height,4.1,q);
        const roof=polar(70.1-height,theta,p.z);
        box(dark,roof.x,roof.y,roof.z,3.34,.55,4.4,q);
      }
      if (i%3===1) {
        for(const delta of [-1.5,0,1.5]){
          const p=polar(77.3,mid+delta,8.74);
          box(dark,p.x,p.y,p.z,1.04,.84,.22,rotation(0,0,(mid-90)*rad));
        }
      }
      if (i%3===0) {
        const p=polar(71.6,mid,8.45);
        box(0xf2c38e,p.x,p.y,p.z,1.7,.46,.20,rotation(0,0,(mid-90)*rad),true);
      }
      const barrel = remnant===1 ? (i>0&&i<7)||(i>11&&i<17) : remnant===2&&i<4;
      if (barrel) {
        // Two strips of pressure shell still extend aft from the ring. Frames
        // continue past the torn sheet ends, revealing their original depth.
        const length=36+((i*3+remnant)%7)*7;
        for (const theta of [a+.3,b-.3]) {
          line(steel,polar(80.7,theta,-7),polar(80.7,theta,-length-12),.68);
          line(oxide,polar(76.6,theta,-7),polar(76.6,theta,-length-4),.42);
          for(let z=-12;z>-length;z-=13) {
            line(faded,polar(76.6,theta,z),polar(80.7,theta,z-9),.35);
          }
        }
        const exposed=(i+remnant)%4===0;
        for(let z=-9,row=0;z>-length;z-=12,row++) {
          annulus(steel,79.1,81.6,a,b,z-1.0,z-.3);
          if (!exposed && !(row>1&&i%3===0)) {
            const glazing=(i+remnant)%3===0;
            annulus(glazing?glass:row%3===0?faded:enamel,80.0,80.48,a+.68,b-.63,z-11.55,z-1.4);
            if(glazing){
              for(const theta of [mid-1.2,mid+1.2]) {
                line(shell,polar(80.5,theta,z-11.5),polar(80.5,theta,z-1.4),.25);
              }
            }
          } else {
            line(primer,polar(80.9,a,z),polar(80.9,b,z-12),.43);
          }
        }
      }
    }
    for (const [angle,sign] of [[a0,-1],[a1,1]]) {
      const far=angle+sign*5;
      for(const [r,z,extra] of [[72,-5,0],[77,5,-1],[82,-6,2],[75,-1,1.7],[80,8,0.4]]) {
        const tip=polar(r+extra,far+extra*sign,z+extra);
        rod(r%2===0?oxide:dark,polar(r,angle-sign*2,z),tip,.50);
      }
      for(const z of [-6,0,6]) line(primer,polar(72,angle,z),polar(82,angle,z),.6);
      const a=polar(73,angle,-4);
      const bent=polar(69,angle+sign*4,-5.5);
      rod(dark,a,bent,.26);rod(dark,bent,polar(68,angle+sign*6,1),.24);
    }
    finish('殖民环段 '+remnant,transform);
  }
  rimChunk(48,19,world(-24,7,-225,.17,.48,-.12),1);
  rimChunk(217,7,world(-28,1,-230,.22,.52,-.09),2);
  rimChunk(288,7,world(-17,11,-235,.09,.40,-.07),3);

  // Octagonal cross sections form a partially stripped habitation ferry.
  function ferryShell(col, sections) {
    const coords=[];
    const loops=sections.map(([z,w,h])=>[
      [-w*.64,-h],[-w,-h*.58],[-w,h*.48],[-w*.65,h],
      [w*.65,h],[w,h*.48],[w,-h*.58],[w*.64,-h],
    ].map(([x,y])=>[x,y,z]));
    for(let k=0;k<loops.length-1;k++)for(let i=0;i<8;i++){
      const j=(i+1)%8, a=loops[k], b=loops[k+1];
      coords.push(...a[i],...b[i],...b[j], ...a[i],...b[j],...a[j]);
    }
    for(const [i,reverse] of [[0,false],[loops.length-1,true]]){
      const loop=loops[i];
      for(let n=1;n<7;n++){
        const tri=reverse?[loop[0],loop[n+1],loop[n]]:[loop[0],loop[n],loop[n+1]];
        coords.push(...tri.flat());
      }
    }
    const g=triGeometry(coords);piece(g,col);g.dispose();
  }
  begin();
  ferryShell(faded,[[-27,2.4,1.65],[-18,5.6,3.0],[-8,7.05,4.1],[9,7.1,4.0],[17,6.7,3.7]]);
  box(dark,0,0,16.9,10.7,5.7,.75);
  for (const s of [-1,1]) {
    for(let i=0;i<4;i++) {
      box(i===2?primer:enamel,s*6.95,.63,-7.5+i*4.6,.48,1.9,4.32);
      box(glass,s*7.22,1.02,-7.7+i*4.6,.18,.55,3.14);
    }
    const supportA=vec(s*4.8,-1.4,9),supportB=vec(s*9,-5.1,14);
    line(steel,supportA,supportB,1.25);
    const base=vec(s*8.2,-4.75,15.0), end=vec(s*8.2,-4.75,s<0?22:19);
    rod(oxide,base,end,2.45);
    rod(dark,end,vec(end.x,end.y,end.z+.56),1.86);
    rod(steel,vec(end.x,end.y,end.z+.57),vec(end.x,end.y,end.z+.67),1.13);
  }
  box(primer,0,4.08,1,6.15,.49,10.4);
  box(shell,0,5.0,1.5,4.1,1.51,6.3);
  box(dark,0,5.7,2.1,4.75,.60,7.1);
  for(const x of [-3.8,3.8])for (const y of [-2,2]){
    rod(oxide,vec(x,y,16.8),vec(x*1.13,y*.95,22+(x+y)%2),.34);
  }
  finish('倾覆渡船 · 舷窗和双机尾',world(44,-.4,-85,.26,-.87,-.44));

  function bridge(name,transform,length,bays) {
    begin();
    for(const sx of [-1,1]) for(const sy of [-1,1]) {
      const x=sx*2.6,y=sy*2.1;
      line(sy>0?primer:steel,vec(x,y,-length/2),vec(x,y,length/2),.49,.55);
    }
    for(let i=0;i<=bays;i++) {
      const z=-length/2+i*length/bays;
      for(const s of [-1,1]) {
        line(faded,vec(s*2.6,-2.1,z),vec(s*2.6,2.1,z),.31);
        line(shell,vec(-2.6,s*2.1,z),vec(2.6,s*2.1,z),.36);
        if(i<bays) {
          const dir=i%2===0?1:-1;
          line(oxide,vec(s*2.6,dir*-2.1,z),vec(s*2.6,dir*2.1,z+length/bays),.28);
        }
      }
      if(i===bays) continue;
      if(i%3!==1)box(i%4?faded:primer,0,-1.81,z+length/(2*bays),4.85,.34,length/bays-.21);
      if(i%2===0)box(0xffc488,2.64,2.42,z,.48,.37,.71,identity,true);
    }
    for(let i=0;i<4;i++) {
      const x=-2.1+i*1.35;
      rod(i%2?steel:oxide,vec(x,-1.8,length/2-1.3),vec(x+(i%2)*.6,-2.4-i*.31,length/2+1.4+i*.49),.16);
    }
    finish(name,transform);
  }
  bridge('近侧双层检修断桥',world(-25.5,1.2,-39,-.34,-.27,-.43),27,5);
  bridge('左舷未对接的断桥',world(-34.8,9.7,-78,-.20,.33,-.56),33,6);
  bridge('翻转的远岸管廊',world(38,17,-158,.55,-.63,1.36),29,5);

  // A peeled-out curved panel has the same layers and tab spacing as the
  // parent rim. Hanging conduits make its underside readable when coasting.
  begin();
  for(let i=0;i<5;i++){
    const x=-6+i*2.8, y=.060*x*x, slope=rotation(0,0,Math.atan(.12*x));
    const length=[7,8.4,6.7,4.5,3.1][i];
    box(i===2?oxide:enamel,x,y,-length/2,2.85,.31,length,slope);
    box(primer,x,y-.29,-length/2,2.92,.28,length+.1,slope);
    line(dark,vec(x,y-.5,.2),vec(x,y-.5,-length-1.15),.24);
    if(i%2===0) {
      rod(steel,vec(x,y-.48,-length-1.15),vec(x+.4,y-.92,-length-2.1),.12);
    }
  }
  finish('脱落的气密壁层',world(-15.5,29,-104,-.58,-.54,-.30));

  function array(name,transform,panels) {
    begin();
    const len=panels*5.6;
    rod(primer,vec(0,0,-.4),vec(0,0,len+1),.37);
    for(let i=0;i<panels;i++) {
      for(const side of [-1,1]) {
        if(i===panels-1 && side>0)continue;
        const x=side*4.05, z=2.77+i*5.6;
        box(dark,x,0,z,7.6,.27,5.45);
        for(const offset of [-2.4,0,2.4])for(const j of [-1,1]) {
          box(radiator,x+offset,.17,z+j*1.24,2.26,.10,2.27);
        }
        box(faded,side*7.91,0,z,.24,.33,5.5);
        line(steel,vec(0,-.92,z-2.6),vec(side*7.84,0,z-1.8),.21);
      }
    }
    finish(name,transform);
  }
  array('脱落散热板',world(22,-15,-43,.72,.18,-.76),3);
  array('背向定位的日翼',world(47,22,49,-.64,-.57,.33),6);
  bridge('背后高架桁梁',world(-37,-10,47,.48,1.1,.48),28,5);
  return root;
}
