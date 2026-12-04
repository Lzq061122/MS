import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const paint=(name,color,metalness,roughness)=>new T.MeshStandardMaterial({name,color,metalness,roughness});
const mat={
  enamel:paint('Reef | service enamel',0x718794,.32,.57),
  shadow:paint('Reef | gasket',0x263039,.39,.69),
  alloy:paint('Reef | machined alloy',0x909fa4,.67,.41),
  red:paint('Reef | oxide primer',0x94503c,.28,.63),
  mark:paint('Reef | access yellow',0xe7af5e,.15,.59),
  ivory:paint('Reef | warm white',0xd2d3bd,.14,.58),
  lamp:new T.MeshStandardMaterial({name:'Reef | powered guide',color:0xc6d8cd,emissive:0x83a99c,emissiveIntensity:.78})
};
const cube=new T.BoxGeometry(),up=new T.Vector3(0,1,0);
function group(parent,x,y,z,rx=0,ry=0,rz=0){
  const n=new T.Group();n.position.set(x,y,z);n.rotation.set(rx,ry,rz);parent.add(n);return n;
}
function part(p,geo,m,x,y,z){
  const n=new T.Mesh(geo,mat[m]);n.position.set(x,y,z);p.add(n);return n;
}
function bar(p,m,x,y,z,w,h,d){const n=part(p,cube,m,x,y,z);n.scale.set(w,h,d);return n;}
function rail(p,m,a,b,r){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),along=end.clone().sub(start);
  const mid=start.lerp(end,.5);
  const n=part(p,new T.CylinderGeometry(r,r,along.length(),10),m,mid.x,mid.y,mid.z);
  n.quaternion.setFromUnitVectors(up,along.normalize());
}
function stamping(p,m,x,y,z,w,h,thickness){
  const c=.15*Math.min(w,h);
  const shape=new T.Shape();
  [[-w/2+c,-h/2],[w/2-c,-h/2],[w/2,-h/2+c],[w/2,h/2-c],[w/2-c,h/2],[-w/2+c,h/2],[-w/2,h/2-c],[-w/2,-h/2+c]].forEach(([a,b],i)=>i?shape.lineTo(a,b):shape.moveTo(a,b));shape.closePath();
  return part(p,new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelThickness:.022,bevelSize:.025,bevelSegments:1}),m,x,y,z);
}
// An original cut stencil shared by the transfer lock and its approach marker.
const strokes={
  R:[[0,0],[0,1],[.62,1],[.79,.86],[.79,.61],[.64,.49],[0,.49],null,[.36,.49],[.82,0]],
  '0':[[.12,.02],[.67,.02],[.79,.15],[.79,.87],[.67,.99],[.12,.99],[0,.86],[0,.15],[.12,.02]],
  '7':[[0,.99],[.79,.99],[.31,0]],
  '4':[[.61,.99],[0,.35],[.80,.35],null,[.63,.99],[.63,0]]
};
function serial(p,text,x,y,z,size){
  let offset=x;
  for(const ch of text){
    let prev=null;
    for(const v of strokes[ch]){
      if(prev&&v)rail(p,'ivory',[offset+prev[0]*size,y+prev[1]*size,z],[offset+v[0]*size,y+v[1]*size,z],size*.05);
      prev=v;
    }
    offset+=size*.99;
  }
}
function lock(p){
  stamping(p,'shadow',0,.04,0,4.92,3.57,.12);
  stamping(p,'alloy',0,.04,.11,4.62,3.31,.10);
  stamping(p,'enamel',0,.04,.22,4.31,3.02,.1);
  const rim=part(p,new T.TorusGeometry(1.02,.14,8,48),'shadow',-.78,.03,.39);
  rim.scale.y=1.06;
  part(p,new T.CylinderGeometry(.91,.94,.09,36).rotateX(Math.PI/2),'alloy',-.78,.03,.40);
  part(p,new T.CylinderGeometry(.78,.78,.08,36).rotateX(Math.PI/2),'enamel',-.78,.03,.48);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    bar(p,'mark',-.78+1.16*Math.cos(a),.03+1.16*Math.sin(a),.53,.28,.12,.14).rotation.z=a;
  }
  serial(p,'07',.51,.21,.40,.73);
  for(let i=0;i<5;i++)bar(p,i===0?'lamp':'shadow',.99,-.31-i*.13,.39,1.03,.065,.12);
  for(const s of [-1,1])rail(p,'alloy',[s*2.08,-1.17,.46],[s*2.08,.63,.46],.075);
}
function deck(p,length,bays){
  for(let i=0;i<=bays;i++){
    const z=-length/2+i*length/bays;
    for(const s of [-1,1]){
      bar(p,'alloy',s*2.61,2.10,z,.59,.65,.45);
      bar(p,'shadow',s*2.61,-2.08,z,.61,.61,.54);
      if(i%2===0){
        bar(p,'shadow',s*2.6,2.44,z,.47,.15,.78);
        bar(p,'lamp',s*2.60,2.55,z,.28,.07,.53);
      }
    }
    if(i===bays||i%3===1)continue;
    for(const s of [-1,1]){
      bar(p,'mark',s*2.10,-1.629,z+length/bays*.50,.10,.025,length/bays-.58);
      for(let j=0;j<4;j++)
        bar(p,'shadow',s*1.60,-1.628,z+.66+j*.87,.51,.025,.11);
    }
    bar(p,'enamel',0,-1.638,z+length/bays*.50,1.82,.05,length/bays-.71);
    for(let j=0;j<5;j++)bar(p,'alloy',0,-1.596,z+.64+j*.76,1.25,.035,.055);
  }
  for(const s of [-1,1]){
    const end=group(p,s*2.66,.04,-length*.18,0,s*Math.PI/2,0);
    // On the outer face of a post; the open gun lanes remain visible between posts.
    stamping(end,'red',0,.0,0,.62,3.72,.065);
    for(let j=0;j<3;j++)bar(end,'mark',0,-1.32+j*.31,.10,.45,.12,.035);
  }
}
export function dressReefForExport(site){
  // All overlays are rendered on the existing hull, floor and beam surfaces.
  // The simulation retains its original material surfaces for flight and sight tests.
  const extras=new T.Group();site.add(extras);
  deck(group(extras,-25.5,1.2,-39,-.34,-.27,-.43),27,5);
  deck(group(extras,-34.8,9.7,-78,-.20,.33,-.56),33,6);
  const ferry=group(extras,44,-.4,-85,.26,-.87,-.44);
  for(const s of [-1,1]){
    const side=group(ferry,s*7.09,-.40,3.5,0,s*Math.PI/2,0);
    lock(side);
    // Flanged longerons tie the lock to the frame at the deck and sill lines.
    for(const y of [-1.58,1.78]){
      bar(side,'shadow',-.85,y,.10,10.72,.25,.12);
      bar(side,'alloy',-.85,y+.04,.18,10.69,.075,.12);
    }
    for(const off of [-5.65,3.05]){
      stamping(side,'enamel',off,-.13,.14,2.28,2.35,.11);
      stamping(side,'shadow',off,.14,.29,1.69,1.23,.045);
      for(let l=0;l<6;l++)
        bar(side,'alloy',off,-.30+l*.17,.40,1.45,.055,.14).rotation.x=-.22;
      bar(side,'mark',off,-.94,.30,.69,.08,.04);
    }
    for(const off of [-3.40,1.9,4.7])
      for(let k=0;k<4;k++)bar(side,'mark',off+.13*k,1.39,.16,.055,.31,.06).rotation.z=-.43;

    const flank=group(ferry,s*7.10,0,-6.42,0,s*Math.PI/2,0);
    stamping(flank,'shadow',0,.03,0,5.39,2.17,.075);
    serial(flank,'R07',-2.12,-.65,.13,1.46);
    for(let k=0;k<3;k++)bar(flank,'mark',2.08,-.57+k*.43,.13,.47,.17,.06);
  }
  const rear=group(ferry,0,.04,17.32);lock(rear);
  for(const s of [-1,1]){
    const end=s<0?22:19;
    const tube=group(ferry,s*8.2,-4.75,end);
    for(const [r,z,depth,m] of [[2.46,-.55,.31,'shadow'],[2.48,-.34,.10,'alloy'],[2.46,-1.70,.18,'alloy'],[1.90,.33,.24,'shadow'],[1.90,.55,.14,'alloy']]){
      part(tube,new T.CylinderGeometry(r,r,depth,32).rotateX(Math.PI/2),m,0,0,z);
    }
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6,x=1.61*Math.cos(a),y=1.61*Math.sin(a);
      rail(tube,'shadow',[x*.53,y*.53,.71],[x,y,.68],.065);
      if(j%3===0)bar(tube,'mark',2.35*Math.cos(a),2.35*Math.sin(a),-.61,.27,.15,.87).rotation.z=a;
    }
  }

  for(let i=0;i<6;i++){
    const z=-8.3+i*3.55;
    for(const s of [-1,1]){
      stamping(group(ferry,s*4.85,3.27,z,-Math.PI/2,0,0),'enamel',0,0,0,2.06,2.99,.09);
      rail(ferry,'alloy',[s*4.45,3.59,z-1.21],[s*4.45,3.59,z+1.18],.09);
    }
  }
  // Repair rings designate pressure compartments on the exterior skin.
  for(const [z,w,h] of [[-8,7.08,4.11],[-1,7.10,4.10],[9,7.07,4.01],[15.9,6.76,3.74]]){
    const belt=[[-.64*w,-h],[-w,-.58*h],[-w,.48*h],[-.65*w,h],[.65*w,h],[w,.48*h],[w,-.58*h],[.64*w,-h]];
    for(let j=0;j<belt.length;j++){
      const a=belt[j],b=belt[(j+1)%belt.length];
      rail(ferry,'shadow',[a[0],a[1],z],[b[0],b[1],z],.15);
      rail(ferry,'alloy',[a[0],a[1],z+.07],[b[0],b[1],z+.07],.090);
    }
  }
  extras.updateWorldMatrix(true,true);
  const batches=new Map();
  extras.traverse(obj=>{
    if(!obj.isMesh)return;
    const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
    g.deleteAttribute('uv');g.applyMatrix4(obj.matrixWorld);
    if(!batches.has(obj.material))batches.set(obj.material,[]);
    batches.get(obj.material).push(g);
  });
  extras.removeFromParent();
  for(const [material,parts] of batches){
    const m=new T.Mesh(mergeGeometries(parts),material);m.name=material.name;site.add(m);
    for(const part of parts)part.dispose();
  }
}
