// Run from the Godot development tree. Load the shipped worker class without its socket startup.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Vector3} from 'three';
export const root=new URL('../../../',import.meta.url);
const worker=new URL('tools/godot-flight.mjs',root);
const source=fs.readFileSync(worker,'utf8');
const boundary=source.indexOf('const [port,token]');
if(boundary<0)throw Error('Worker entry changed');
const library=source.slice(0,boundary).replace(/from '([^']+)'/g,(_,id)=>
  "from '"+(id.startsWith('.')?new URL(id,worker).href:import.meta.resolve(id))+"'");
export const {NativeFlight}=await import('data:text/javascript;base64,'+Buffer.from(library+'\nexport {NativeFlight};').toString('base64'));
export const vec=(...n)=>new Vector3(...n);
export const rad=Math.PI/180;
export const at=name=>fileURLToPath(new URL(name,import.meta.url));
export function write(name,data){fs.writeFileSync(at(name),JSON.stringify(data,null,2)+'\n');}
export const config={mode:'custom',map:'station',opponent:'ms',loadout:'close',preset:'panorama'};
export function place(f,point,velocity=vec()){
  f.position.copy(point); f.velocity.copy(velocity);
  f.bodyOrigin.copy(f.body.center).applyQuaternion(f.orientation).negate().add(point);
}
export function move(game,control={},mouse=[0,0],commands=[],dt=.05){
  return game.step({dt,control:{x:0,y:0,z:0,hold:false,align:false,brake:false,trigger:false,...control},mouse,commands,look:false,shot:false});
}
export function delta(current,wanted,rotation){
  const inv=rotation.clone().invert(),a=current.clone().applyQuaternion(inv),b=wanted.clone().applyQuaternion(inv);
  let yaw=Math.atan2(b.x,-b.z)-Math.atan2(a.x,-a.z);
  yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  return [yaw/.0024,(Math.asin(Math.max(-1,Math.min(1,a.y)))-Math.asin(Math.max(-1,Math.min(1,b.y))))/.0024];
}
