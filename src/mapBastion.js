import * as THREE from 'three';

const TAU = Math.PI * 2;
const gate = { x: 15, y: 5, z: -177, w: 38, h: 23 };

// The excavated mouth is an actual hole. The front rock face starts at its rim.
function basaltBody() {
  const count = 64, rings = [], pos = [], colors = [], uv = [];
  const temp = new THREE.Color();
  const patina = [0x67645e,0x575b5d,0x6e716b,0x827e70,0x545a5f,0x64666a,0x6f675b];
  for (const t of [0,.045,.115,.205,.315,.47,.64,.82,1]) {
    const ring = [];
    for (let i=0;i<count;i++) {
      const a = i * TAU/count, c = Math.cos(a), s = Math.sin(a);
      const clip = Math.min(gate.w / Math.max(.0001,Math.abs(c)), gate.h / Math.max(.0001,Math.abs(s)),
        (gate.w+gate.h-4) / (Math.abs(c)+Math.abs(s)));
      const split = .90 + .13*Math.cos(3*a-.6) + .08*Math.sin(7*a+.7) + .035*Math.cos(17*a);
      const cut = Math.max(0, 1-Math.abs(a-2.12)/.48);
      const outerX = 23+152*split*c-17*cut;
      const outerY = 1+79*split*s+24*cut+8*Math.cos(3*a+.8);
      const wobble = (Math.sin(a*11+t*8)*2.1 + Math.cos(a*17-t*4)*1.7)*Math.sin(Math.PI*t);
      const x = THREE.MathUtils.lerp(gate.x+clip*c,outerX,t)+wobble*c;
      const y = THREE.MathUtils.lerp(gate.y+clip*s,outerY,t)+wobble*s;
      const ridges = (4*Math.sin(14*t+a*5)+2.5*Math.cos(a*13-t*10))*Math.sin(Math.PI*t);
      const z = gate.z - 35*t*t + (30+17*Math.cos(4*a-.5))*Math.sin(Math.PI*t) + ridges;
      ring.push(new THREE.Vector3(x,y,z));
    }
    rings.push(ring);
  }
  const rim = rings[rings.length-1];
  for(const [scale,depth,skew] of [[1.04,-248,-3],[.87,-306,6],[.50,-347,13]]) {
    rings.push(rim.map((p,i) => new THREE.Vector3(
      25+(p.x-25)*scale+skew, (p.y-4)*scale+4+skew*.3, depth+9*Math.sin(i*.49))));
  }
  function tri(a,b,c,band,i) {
    const midY=(a.y+b.y+c.y)/3, midX=(a.x+b.x+c.x)/3;
    const stratum=Math.sin(midY*.17+midX*.063+.8*Math.sin(midX*.06));
    const palette=band===0?4:stratum>.79?3:stratum<-.65?1:(i%3===0?5:2);
    temp.setHex(patina[palette]).multiplyScalar(.87+.15*(.5+.5*Math.sin(i*73.51+band*37.89)));
    for (const p of [a,b,c]) {
      pos.push(p.x,p.y,p.z); colors.push(temp.r,temp.g,temp.b);
      uv.push((p.x*.76+p.z*.41)/27,(p.y+.13*p.x-.16*p.z)/27);
    }
  }
  for (let k=0;k<rings.length-1;k++) for(let i=0;i<count;i++) {
    const next=(i+1)%count, a=rings[k][i],b=rings[k+1][i],c=rings[k+1][next],d=rings[k][next];
    if((i+k)%2){tri(a,b,d,k,i);tri(b,c,d,k,i+3);}
    else{tri(a,b,c,k,i);tri(a,c,d,k,i+4);}
  }
  const back=rings[rings.length-1],cap=new THREE.Vector3(35,14,-368);
  for(let i=0;i<count;i++) tri(back[(i+1)%count],back[i],cap,12,i);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals(); geometry.computeBoundingSphere();

  const n=128, pixels=new Uint8Array(n*n*4);
  let seed=40211;
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const a=TAU*i/n,b=TAU*j/n;
    const lamina=Math.cos(6*b+2.2*Math.sin(a)+.47*Math.sin(a*3-b*2));
    const edge=Math.pow(Math.max(0,lamina),11);
    const v=Math.round(218+12*Math.cos(a*3-b*2)+14*(seed/4294967296-.5)-44*edge);
    const index=4*(j*n+i); pixels.set([v,v,v,255],index);
  }
  const grains=new THREE.DataTexture(pixels,n,n);
  grains.wrapS=grains.wrapT=THREE.RepeatWrapping; grains.magFilter=THREE.LinearFilter;
  grains.generateMipmaps=true;grains.minFilter=THREE.LinearMipmapLinearFilter;grains.needsUpdate=true;
  const rock=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true, map:grains, roughness:.98, metalness:.04
  }));
  rock.name='Basalt massif with excavated mouth';
  return rock;
}

export function createBastion() {
  const root=new THREE.Group();root.name='玄武岩锚地';
  const rock=basaltBody();root.add(rock);
  const palettes={
    iron:0x3f474a, frame:0x626a6b, panel:0xa3a99c, ivory:0xdcd6ae,
    cave:0x363b40, shutter:0x52585b, amber:0xc8883f, oxide:0x985e48, black:0x262b2d,
    mineral:0x666b69, warmStone:0x787367
  };
  const mats={};
  for(const [key,color] of Object.entries(palettes))mats[key]=new THREE.MeshStandardMaterial({
    color,roughness:key==='mineral'||key==='warmStone'?.97:.77,metalness:.16,flatShading:true
  });
  for(const [key,color] of Object.entries({guide:0xffbc61, ice:0xacf1e7, pane:0xdde1c4, red:0xf17455}))
    mats[key]=new THREE.MeshBasicMaterial({color});
  const box=new THREE.BoxGeometry(1,1,1), hex=new THREE.CylinderGeometry(1,1,1,6), round=new THREE.CylinderGeometry(1,1,1,12);
  const batches=new Map(), pos=new THREE.Vector3(), scale=new THREE.Vector3(), q=new THREE.Quaternion();
  const up=new THREE.Vector3(0,1,0),delta=new THREE.Vector3();
  function put(g,key,x,y,z,w,h,d,rotation) {
    const id=key+g.uuid;
    if(!batches.has(id))batches.set(id,{g,key,matrices:[]});
    const matrix=new THREE.Matrix4().compose(pos.set(x,y,z),rotation||q.identity(),scale.set(w,h,d));
    batches.get(id).matrices.push(matrix);
  }
  function block(k,x,y,z,w,h,d){put(box,k,x,y,z,w,h,d);}
  function beam(k,a,b,r,section=round){
    delta.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const len=delta.length();q.setFromUnitVectors(up,delta.normalize());
    put(section,k,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,q);
  }
  function frame(z,w,h,thickness,key) {
    const x=gate.x,y=gate.y,cut=4;
    const rim=[[-w,-h+cut],[-w+cut,-h],[w-cut,-h],[w,-h+cut],
      [w,h-cut],[w-cut,h],[-w+cut,h],[-w,h-cut]];
    for(let i=0;i<rim.length;i++){
      const a=rim[i],b=rim[(i+1)%rim.length];
      beam(key,[x+a[0],y+a[1],z],[x+b[0],y+b[1],z],thickness,box);
    }
  }
  const x=gate.x,y=gate.y;
  // Floors and liners reach the shutter. The approach can be flown and ranged
  // at several successive depths through a single chamfered mouth.
  block('cave',x,y-24.5,-223,80,3,96);
  block('cave',x,y+24.5,-223,80,3,96);
  for(const side of [-1,1])block('iron',x+side*39.5,y,-223,3,49,96);
  block('shutter',x,y,-270.5,80,50,4);
  for(let i=0;i<14;i++) {
    const px=x-35+i*5.4;
    block('cave',px,y,-268.35,.4,43,.28);
    block('panel',px,y+16,-268.0,3.8,1,.37);
  }
  for(const side of [-1,1]){
    const leafX=x+side*17;
    block('shutter',leafX,y-1,-267.9,31.6,33,1.2);
    for(const band of [-1,1]) {
      beam('frame',[x+side*2,y+band*6,-266.95],[x+side*18,y+band*14,-266.95],.95,box);
      beam('frame',[x+side*18,y+band*14,-266.95],[x+side*30,y+band*14,-266.95],.95,box);
      block('black',leafX+side*6.5,y+band*8.8,-267.12,10.3,3.8,.55);
      for(let i=0;i<7;i++)block('frame',leafX+side*6.5+(i-3)*1.42,y+band*8.8,-266.73,.48,3.45,.32);
    }
    for(let i=0;i<4;i++){
      block('iron',x+side*32,y-12+i*7,-266.9,4.4,3.2,2.7);
      block('amber',x+side*32,y-11.6+i*7,-265.44,2.3,.52,.4);
    }
  }
  block('black',x,y-2,-268.1,1,41,.46);
  for(const side of [-1,1])block('guide',x+side*1.25,y,-267.75,.34,10,.35);
  for(let i=0;i<6;i++){
    const z=gate.z-17*i;
    frame(z,gate.w,gate.h,i===0?2.25:1.0,i===0?'panel':'frame');
    for(const side of [-1,1]){
      block('amber',x+side*37.8,y+6,z,1.25,6.1,2.4);
      block('guide',x+side*36.95,y+7.8,z+.44,.40,2.0,1.1);
      block('ice',x+side*27,y-22.5,z,3.0,.45,2.4);
    }
    block('pane',x,y+22.3,z,8.2,.65,2.1);
  }
  // A projecting quay and two working-scale passages at the mouth.
  block('frame',x,-19.8,-163,77,2.9,29);
  block('panel',x,-18.05,-163,75,.6,29);
  for(const side of [-1,1]){
    for(let i=0;i<8;i++) block(i%2?'black':'amber',x+side*(21.5+2*i),-18.85,-148,1.96,1.35,.5);
    for(let i=0;i<7;i++) block('ivory',x+side*28,-17.67,-153-15*i,.56,.18,6);
  }
  for(let i=0;i<10;i++) {
    const xx=x-32+i*7;
    block(i%3?'iron':'oxide',xx,y+26.5,-166.0,6.7,4.3,16);
    block('pane',xx,y+26.8,-157.86,3.6,.83,.22);
  }
  // Two large, physically raised digits distinguish the portal from its tender.
  const segments=[
    [[-1,1],[1,1]],[[1,1],[1,0]],[[1,0],[1,-1]],[[-1,-1],[1,-1]],[[-1,0],[-1,-1]],[[-1,1],[-1,0]]
  ];
  function berth07(cx,cy,cz,s){
    block('black',cx,cy,cz,9.8*s,5.5*s,1.1*s);
    for(const [offset,active] of [[-2.1,[0,1,2,3,4,5]],[1.6,[0,1,2]]]) {
      for(const i of active) {
        const [a,b]=segments[i];
        beam('ivory',[cx+(offset+a[0])*s,cy+a[1]*1.9*s,cz+.62*s],
          [cx+(offset+b[0])*s,cy+b[1]*1.9*s,cz+.62*s],.35*s,box);
      }
    }
  }
  berth07(x-13,gate.y+26.5,-157.5,1.35);

  // Split basalt columns follow the mass. Each one's cut end sits on the
  // sampled rock face, rather than hovering in front of the asteroid.
  rock.updateMatrixWorld(true);
  const surfaceRay=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
  function surface(px,py) {
    surfaceRay.ray.origin.set(px,py,0);
    return surfaceRay.intersectObject(rock,false)[0]?.point.z;
  }
  for(const [startX,startY,count,rise] of [[-95,-9,9,1.5],[-72,36,9,1.1],[62,-45,11,.7],[85,20,8,-1.5]]){
    for(let i=0;i<count;i++){
      const px=startX+i*2.4,py=startY+rise*i,pz=surface(px,py);
      if(pz===undefined)continue;
      const height=4.5+4.2*(.5+.5*Math.sin(.79*i));
      beam(i%3===0?'warmStone':'mineral',[px-.5,py-height*.58,pz-.6],
        [px+1.2,py+height*.42,pz+2.0],1.72,hex);
    }
  }
  // A diagonal service conduit ties the cliff elevators to the portal.
  const pipe=[];
  for(const [px,py] of [[-92,13],[-71,15],[-58,21],[-50,21],[-41,25],[-30,24],[-22,27]]){
    const pz=surface(px,py);if(pz!==undefined)pipe.push([px,py,pz+2.4]);
  }
  for(let i=1;i<pipe.length;i++){
    beam('oxide',pipe[i-1],pipe[i],1.12);const [px,py,pz]=pipe[i];block('iron',px,py-1.22,pz,2.9,2.0,4.2);
  }

  function tower(px,bottom,pz,h,cap) {
    const spread=2.0;
    block('panel',px,bottom,pz,6.3,1.8,6.3);
    for(const side of [-1,1])for(const end of [-1,1]) {
      const xx=px+side*spread,zz=pz+end*spread;
      beam('frame',[xx,bottom+.7,zz],[px+side*1.4,bottom+h, pz+end*1.4],.28);
    }
    for(let i=0;i<4;i++){
      const a=bottom+h*i/4,b=a+h/4,w=spread-.15*i;
      block('amber',px,a+.6,pz,2*w+.6,.48,2*w+.6);
      for(const s of [-1,1]) {
        beam('iron',[px-w,a+.6,pz+s*w],[px+w-.15,b,pz+s*(w-.15)],.19);
        beam('iron',[px+s*w,a+.6,pz+w],[px+s*(w-.15),b,pz-w+.15],.19);
      }
    }
    block('iron',px,bottom+h,pz,4.3,1.1,4.3);
    block('ivory',px,bottom+h+1.2,pz,2.2,1.5,2.2);
    block(cap,px,bottom+h+2.55,pz,1.1,1.25,1.1);
  }
  // Foreground left: a lattice mooring dolphin with an overhanging winch.
  tower(-23,-9,-38,18,'ice');
  block('frame',-31,-9.8,-38,18.1,2.9,8.8);
  block('panel',-30.6,-7.85,-38,18.9,1.15,9.3);
  block('amber',-23,.3,-37.5,5.4,2.5,5);
  berth07(-23,.6,-34.64,.44);
  for(const py of [3.7,5.55])block('ice',-21,py,-36.0,.52,.74,.49);
  const dock=[[-65,-20,28],[-32,-13,-36],[-48,-15,-83],[-46,-14,-131]];
  for(let i=1;i<dock.length;i++){
    for(const offset of [-2.4,2.4]){
      const a=dock[i-1],b=dock[i];
      beam('frame',[a[0]+offset,a[1],a[2]],[b[0]+offset,b[1],b[2]],.64);
      beam('frame',[a[0]+offset,a[1]-3.6,a[2]],[b[0]+offset,b[1]-3.6,b[2]],.37);
      const n=10;
      for(let j=0;j<n;j++){
        const t=j/n,u=(j+1)/n;
        beam('amber', [THREE.MathUtils.lerp(a[0],b[0],t)+offset,THREE.MathUtils.lerp(a[1],b[1],t)-(j%2)*3.6,THREE.MathUtils.lerp(a[2],b[2],t)],
          [THREE.MathUtils.lerp(a[0],b[0],u)+offset,THREE.MathUtils.lerp(a[1],b[1],u)-((j+1)%2)*3.6,THREE.MathUtils.lerp(a[2],b[2],u)],.23);
      }
    }
  }
  tower(-46,-15,-131,14,'ice');
  // Starboard loading gallery is lower and uses one amber marker per station.
  for(const [px,py,pz,w,d] of [[40,-9,-76,21,32],[53,-9,-113,17,52],[63,-9,-146,13,21]]){
    block('iron',px,py-2,pz,w,3.8,d);
    block('panel',px,py+.28,pz,w+.8,.75,d+.24);
    for(let j=0;j<4;j++)block('amber',px-w*.48,py+.79,pz+(j-1.5)*d/4,.65,.28,d*.13);
  }
  tower(45,-8,-79,12,'guide');
  block('oxide',40.7,-4,-75,9.4,6.4,8.3);
  for(let j=0;j<5;j++)block('pane',37.3+j*1.6,-3.4,-70.78,1.22,1.6,.23);
  for(let j=0;j<4;j++){
    const px=53+(j%2)*5.7,pz=-102-Math.floor(j/2)*10;
    block(j%2?'amber':'oxide',px,-6.7,pz,4.8,3.8,8.6);
    for(let i=0;i<4;i++)block('frame',px,-4.62,pz-3+i*2,4.98,.33,.33);
  }
  // The dorsal relay breaks the skyline. Its reflector faces the channel.
  const relayX=-45, relayY=65, pz=surface(relayX,relayY)??-211;
  put(hex,'iron',relayX,relayY+2,pz-1,8.2,18,7.4);
  put(hex,'frame',relayX,relayY+9,pz-1,8.7,3,8.0);
  for(const s of [-1,1]){
    beam('frame',[relayX+s*2.8,relayY+9,pz+3],[relayX+s*8.5,relayY-5,pz-4],.66);
    block('amber',relayX+s*3.0,relayY+7.6,pz+5.15,2.0,.7,1.4);
  }
  tower(relayX,relayY+11,pz,16,'red');
  const hub=[relayX,relayY+27,pz+3];
  for(let i=0;i<12;i++){
    const a=i*TAU/12,b=(i+1)*TAU/12;
    const pa=[hub[0]+Math.cos(a)*12,hub[1]+Math.sin(a)*6,hub[2]+4+Math.sin(a)*5];
    const pb=[hub[0]+Math.cos(b)*12,hub[1]+Math.sin(b)*6,hub[2]+4+Math.sin(b)*5];
    beam('panel',pa,pb,.45);beam('frame',hub,pa,.26);
  }
  beam('amber',hub,[hub[0],hub[1]+2,hub[2]+10],.48);

  for (const {g,key,matrices} of batches.values()) {
    const mesh=new THREE.InstancedMesh(g,mats[key],matrices.length);
    mesh.name='Basalt anchorage · '+key;
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.computeBoundingSphere();
    root.add(mesh);
  }
  return root;
}
