import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const yAxis=new THREE.Vector3(0,1,0), zAxis=new THREE.Vector3(0,0,1);
const cube=new THREE.BoxGeometry(1,1,1);
const finishes={
  oxide:0xa64a39, scarlet:0xdd6751, darkRed:0x663e3a, ivory:0xd8cdac,
  bone:0xb5a58b, frame:0x383d43, grey:0x697176, rim:0xa1a49b,
  rubber:0x24282e, ochre:0xd88b47, glass:0x715c4a,
};
const enamel=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.34,roughness:.57});
enamel.name='Enamel and graphite';
const hot=new THREE.MeshBasicMaterial({color:0xffedb6});
const optics=new THREE.MeshBasicMaterial({color:0xffb051});
const plumePaint=new THREE.MeshBasicMaterial({color:0xffb779,transparent:true,opacity:.72,depthWrite:false});
const colorOf=Object.fromEntries(Object.entries(finishes).map(([key,hex])=>[key,new THREE.Color(hex)]));

export function part(parent,name,x=0,y=0,z=0){
  const n=new THREE.Group();n.name=name;n.position.set(x,y,z);parent.add(n);return n;
}
function sectionGeometry(rings){
  const vertices=[];
  function tri(a,b,c){vertices.push(...a,...b,...c);}
  for(let j=0;j<rings.length-1;j++){
    const a=rings[j],b=rings[j+1];
    for(let i=0;i<a.length;i++){const n=(i+1)%a.length;tri(a[i],a[n],b[i]);tri(a[n],b[n],b[i]);}
  }
  const front=rings[0],back=rings.at(-1);
  for(let i=1;i<front.length-1;i++){tri(front[0],front[i+1],front[i]);tri(back[0],back[i],back[i+1]);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return g;
}
// Each station gives longitudinal position, half width, half height, and centre offsets.
const octagon=[[-.65,-1],[.65,-1],[1,-.58],[1,.48],[.58,1],[-.58,1],[-1,.48],[-1,-.58]];
const round=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
function hullGeometry(stations,profile){
  return sectionGeometry(stations.map(([z,w,h,x=0,y=0])=>profile.map(([a,b])=>[x+a*w,y+b*h,z])));
}
const casting=hullGeometry([[-.5,.34,.34],[-.37,.5,.5],[.36,.5,.49],[.5,.39,.39]],octagon);

export function kit(root){
  const chunks=new Map(),plumes=[];
  const coat=enamel.clone();
  const status=optics.clone();status.name='Identification optics';
  function solid(node,g,material,x=0,y=0,z=0,w=1,h=1,d=1){
    const mat=material==='lamp'?status:material==='hot'?hot:coat;
    const mesh=new THREE.Mesh(g,mat);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);node.add(mesh);
    if(!chunks.has(node))chunks.set(node,[]);
    chunks.get(node).push({mesh,color:colorOf[material]});return mesh;
  }
  function box(p,x,y,z,w,h,d,m){return solid(p,cube,m,x,y,z,w,h,d);}
  function bevel(p,x,y,z,w,h,d,m){return solid(p,casting,m,x,y,z,w,h,d);}
  function hull(p,stations,m,rounded=false){return solid(p,hullGeometry(stations,rounded?round:octagon),m);}
  function facet(p,outline,thickness,edge,m,x=0,y=0,z=0){
    const shape=new THREE.Shape();
    outline.forEach(([a,b],i)=>i?shape.lineTo(a,b):shape.moveTo(a,b));shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelThickness:edge,bevelSize:edge,bevelSegments:1,bevelEnabled:edge>0,steps:1});
    return solid(p,g,m,x,y,z);
  }
  // Dorsal plate defined in plan view. Its thickness extends downward into its mount.
  function deck(p,outline,y,t,edge,m){
    const obj=facet(p,outline,t,edge,m,0,y,0);obj.rotation.x=Math.PI/2;return obj;
  }
  function tube(p,a,b,r,m,secondRadius=r,facets=12){
    const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),line=to.clone().sub(from);
    const mid=from.lerp(to,.5);
    const obj=solid(p,new THREE.CylinderGeometry(secondRadius,r,line.length(),facets),m,mid.x,mid.y,mid.z);
    obj.quaternion.setFromUnitVectors(yAxis,line.normalize());return obj;
  }
  // The visible throat has a recessed bottom and an open annular lip.
  function socket(p,x,y,z,r,dir,emitter=false){
    const n=part(p,'socket',x,y,z);
    n.quaternion.setFromUnitVectors(zAxis,new THREE.Vector3(...dir).normalize());
    hull(n,[[-r*.74,r*.56,r*.56],[-r*.46,r*.79,r*.79],[-r*.04,r*.98,r*.98]],'frame',true);
    const ring=new THREE.TorusGeometry(r*.91,r*.105,6,16);
    solid(n,ring,'rim');solid(n,new THREE.CircleGeometry(r*.83,16),'rubber',0,0,-r*.024);
    solid(n,new THREE.TorusGeometry(r*.53,r*.066,5,16),'ochre',0,0,-r*.008);
    if(emitter)solid(n,new THREE.CircleGeometry(r*.47,16),'lamp',0,0,.009);
    return n;
  }
  function engine(p,x,y,z,r,dir,channel,bank){
    const n=socket(p,x,y,z,r,dir);
    const trail=new THREE.Mesh(new THREE.ConeGeometry(r*.64,r*2.7,10),plumePaint);
    trail.geometry.rotateX(Math.PI/2);trail.geometry.translate(0,0,r*1.35);
    trail.name='Exhaust';trail.userData.visualOnly=true;trail.visible=false;
    n.add(trail); plumes.push({trail,channel,bank,nozzle:n});
    return n;
  }
  function lens(p,x,y,z,w,h){
    bevel(p,x,y,z+.06,w*1.19,h*1.63,.32,'frame');
    bevel(p,x,y,z-.11,w,h,.13,'glass');
    box(p,x,y,z-.181,w*.86,h*.54,.035,'lamp');
  }
  function vents(p,x,y,z,w,h,n=4){
    bevel(p,x,y,z,w,h,.18,'rubber');
    for(let i=0;i<n;i++)box(p,x-w*.38+w*.76*i/(n-1),y,z-.11,w*.065,h*.75,.085,'grey').rotation.z=-.18;
  }
  function mark(p,x,y,z,size){
    for(let i=0;i<2;i++)box(p,x+i*size*.30,y,z,size*.13,size,.038,'ivory').rotation.z=-.35;
  }
  function compile(){
    // One colored geometry per moving assembly keeps exterior scope views inexpensive.
    for(const [owner,children] of chunks){
      const buckets=new Map();
      for(const {mesh,color} of children){
        mesh.updateMatrix();const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
        g.clearGroups();g.deleteAttribute('uv');g.applyMatrix4(mesh.matrix);
        if(color){
          const colors=new Float32Array(g.attributes.position.count*3);
          for(let j=0;j<colors.length;j+=3){colors[j]=color.r;colors[j+1]=color.g;colors[j+2]=color.b;}
          g.setAttribute('color',new THREE.BufferAttribute(colors,3));
        }
        if(!buckets.has(mesh.material))buckets.set(mesh.material,[]);
        buckets.get(mesh.material).push(g);mesh.removeFromParent();
      }
      for(const [mat,items] of buckets){
        const geometry=mergeGeometries(items,false);
        geometry.computeBoundingSphere();
        const mesh=new THREE.Mesh(geometry,mat);
        mesh.name=(owner.name||'Frame')+(mat===status?' optics':' hull');
        owner.add(mesh);
        items.forEach(g=>g.dispose());
      }
    }
    chunks.clear();
    root.updateWorldMatrix(true,true);
    const inverse=root.matrixWorld.clone().invert();
    for(const port of plumes){
      const local=inverse.clone().multiply(port.nozzle.matrixWorld);
      const outlet=new THREE.Vector3().setFromMatrixPosition(local);
      const thrustDirection=new THREE.Vector3(0,0,-1).transformDirection(local);
      port.torqueDirection=outlet.cross(thrustDirection).normalize();
    }
  }
  function signal(m,flash){
    const aiming=Math.max(0,Math.min(1,m.aiming||0));
    status.color.setHex(flash>0?0xfff3d5:0xffae4b);
    status.color.multiplyScalar(1+aiming*.8);
    coat.emissive.setHex(flash>0?0xdc9b68:0x000000);
    for(const {trail,channel,bank,torqueDirection} of plumes){
      let power=0;
      if(bank && m.flight)power=m.flight.nozzles.find(p=>p.id===bank)?.level||0;
      else if(channel==='front')power=m.forwardThrust ?? m.thrust ?? 0;
      else if(channel==='reverse')power=m.reverseThrust||0;
      else if(channel==='left')power=Math.max(0,m.lateralThrust||0);
      else if(channel==='right')power=Math.max(0,-(m.lateralThrust||0));
      else if(channel==='up')power=Math.max(0,-(m.verticalThrust||0));
      else if(channel==='down')power=Math.max(0,m.verticalThrust||0);
      if(!m.flight && m.rotationalThrust)
        power=Math.max(power,.53*m.rotationalThrust.dot(torqueDirection));
      trail.visible=power>.015;const s=Math.sqrt(Math.min(1,Math.max(0,power)));
      trail.scale.set(.57+s*.43,.57+s*.43,s);
    }
  }
  return {box,bevel,hull,facet,deck,tube,socket,engine,lens,vents,mark,compile,signal};
}
