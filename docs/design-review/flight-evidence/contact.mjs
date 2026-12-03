import {readFileSync,writeFileSync} from 'node:fs';
import {BoxGeometry,Mesh,Vector3} from 'three';
import {createMapContact} from '../../../src/mapContact.js';
import {createYard} from '../../../src/mapYard.js';
const path=name=>new URL(name,import.meta.url);
const ext=JSON.parse(readFileSync(path('mesh-extents.json'),'utf8')), rows=[];
function box(x,y,z,w,h,d){const m=new Mesh(new BoxGeometry(w,h,d));m.position.set(x,y,z);m.updateMatrixWorld();return m;}
const v=(x,y,z)=>new Vector3(x,y,z);
const gate=[box(-5,0,0,4,40,40),box(5,0,0,4,40,40)];
function trial(label,meshes,start,end,speed,geom=''){
 const resolver=createMapContact(meshes),velocity=end.clone().sub(start).normalize().multiplyScalar(speed);
 const f={position:end.clone().add(v(0,-2.07,0)),bodyOrigin:end.clone(),velocity};
 const hit=resolver(start,f,f.bodyOrigin);
 rows.push({label,hit,from:start.toArray(),wanted:end.toArray(),finalChest:f.bodyOrigin.toArray(),residualSpeed:f.velocity.length(),geometry:geom});
}
const span=(pose,part,axis,world=false)=>[ext[pose].parts[part][world?2:0][axis],ext[pose].parts[part][world?3:1][axis]];
const extent=(pose,axis,world=false)=>[Math.min(...Object.keys(ext[pose].parts).map(k=>span(pose,k,axis,world)[0])),Math.max(...Object.keys(ext[pose].parts).map(k=>span(pose,k,axis,world)[1]))];
function pass(label,shape,ax,world=false){trial(label,gate,v(0,0,40),v(0,0,0),20,extent(shape,ax,world));}
pass('6m gate frontal','front',0);
pass('6m gate yaw 90 degrees (local z becomes lateral)','front',2);
pass('6m gate moving roll pose','rolling-drift',0,true);
pass('6m gate extended saber pose','swing',0,true);
trial('right shoulder at column',[box(5,0,0,4,32,24)],v(-8,0,0),v(0,0,0),8,span('front','shoulder',0));
trial('raised left shield at column',[box(-5,0,0,4,32,24)],v(8,0,0),v(0,0,0),8,span('guard','shield',0));
trial('backpack at wall',[box(0,0,5,40,40,4)],v(0,0,-8),v(0,0,0),8,span('front','backpack',2));
trial('carried launcher at wall',[box(0,0,-5,40,40,4)],v(0,0,8),v(0,0,0),8,span('launcher','bazooka',2));
trial('80 m/s thin wall',[box(0,0,0,40,40,.2)],v(0,0,8),v(0,0,-8),80);
const yard=createYard();yard.updateMatrixWorld(true);const meshes=[];yard.traverse(n=>{if(n.isMesh)meshes.push(n);});
trial('yard first gantry clear central lane',meshes,v(0,0,-40),v(0,0,-72),40);
trial('yard first gantry direct strike',meshes,v(42,0,-40),v(42,0,-72),80);
writeFileSync(path('contacts.json'),JSON.stringify(rows,null,2)+'\n');
