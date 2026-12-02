import { Matrix4, Triangle, Vector3 } from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { readBlenderMeshes } from './blenderMeshes.js';
import { toGullFlight } from './gullFrame.js';
import author from './generated/gullBlender.js';

let shellPlanes;

// The planes face outward. Dotting a point with a normalized plane gives 1 at the housing wall.
export function cabinPlanes() {
  if (shellPlanes) return shellPlanes;
  const core=readBlenderMeshes(author.gull).getObjectByName('胸部承力壳');
  const points=core.geometry.attributes.position,index=core.geometry.index;
  const triangle=new Triangle(), normal=new Vector3(), unique=new Map();
  for(let i=0;i<index.count;i+=3) {
    [triangle.a,triangle.b,triangle.c].forEach((point,j)=>{
      point.fromBufferAttribute(points,index.getX(i+j)).applyMatrix4(core.matrixWorld);
      point.copy(toGullFlight(point.toArray()));
    });
    triangle.getNormal(normal);
    const distance=normal.dot(triangle.a);
    if(Math.abs(distance)<1e-8)continue;
    normal.divideScalar(distance);
    unique.set(normal.toArray().map(n=>n.toFixed(6)).join(','),normal.toArray());
  }
  shellPlanes=Float64Array.from([...unique.values()].flat());
  return shellPlanes;
}

export function fitCabinPoint(p) {
  const planes=cabinPlanes();
  let wall=0;
  for(let i=0;i<planes.length;i+=3) {
    wall=Math.max(wall,p.x*planes[i]+p.y*planes[i+1]+p.z*planes[i+2]);
  }
  if(wall<=.90)return false;
  // Keep the existing driving volume; fold only the perimeter in on the same sight line.
  const extra=wall-.90;
  p.multiplyScalar((.90+.07*extra/(.07+extra))/wall);
  return true;
}

// Resample broad cockpit sheets before folding. Otherwise their corners alone move,
// and a long triangle can bridge across the controls even when each corner clears them.
export function fitCabinGeometry(geometry,local) {
  const p=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
  const pos=geometry.attributes.position, index=geometry.index;
  let changed=false, longFace=false;
  for(let i=0;i<pos.count && !changed;i++) changed=fitCabinPoint(p.fromBufferAttribute(pos,i).applyMatrix4(local));
  if(!changed)return geometry;
  for(let i=0;i<(index?.count??pos.count) && !longFace;i+=3) {
    [a,b,c].forEach((pt,j)=>pt.fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(local));
    longFace=Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a))>.22**2;
  }
  let result=geometry.clone().applyMatrix4(local);
  if(longFace)result=new TessellateModifier(.19,10).modify(result);
  const points=result.attributes.position;
  for(let i=0;i<points.count;i++){
    p.fromBufferAttribute(points,i);
    if(fitCabinPoint(p))points.setXYZ(i,p.x,p.y,p.z);
  }
  result.computeVertexNormals();
  result.applyMatrix4(local.clone().invert());
  result.computeBoundingBox();result.computeBoundingSphere();
  return result;
}

export function fitCabinLayer(layer) {
  layer.updateWorldMatrix(true,true);
  const origin=layer.matrixWorld.clone().invert(),local=new Matrix4();
  layer.traverse(mesh=>{
    if(mesh.isMesh)mesh.geometry=fitCabinGeometry(mesh.geometry,local.multiplyMatrices(origin,mesh.matrixWorld));
  });
}
