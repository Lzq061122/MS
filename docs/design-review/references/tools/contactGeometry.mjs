import { Box3, Matrix4, Ray, Triangle, Vector3 } from 'three';

const directions=[[.982,.095,.162],[-.192,.936,.284],[.158,-.210,.965],[-.982,-.095,-.162]]
  .map(x=>new Vector3(...x).normalize());
const geometryCache=new WeakMap();

function treeFor(faces) {
  const bounds=new Box3();
  for(const f of faces)bounds.union(f.bounds);
  if(faces.length<=12)return {bounds,faces};
  const size=bounds.getSize(new Vector3());
  const axis=size.x>=size.y && size.x>=size.z?'x':size.y>=size.z?'y':'z';
  faces.sort((a,b)=>a.center[axis]-b.center[axis]);
  const mid=faces.length>>1;
  return {bounds,left:treeFor(faces.slice(0,mid)),right:treeFor(faces.slice(mid))};
}

function localSurface(geometry) {
  if(geometryCache.has(geometry))return geometryCache.get(geometry);
  const points=new Map(), faces=[];
  const attr=geometry.attributes.position,index=geometry.index;
  for(let i=0;i<(index?.count??attr.count);i+=3) {
    const tri=new Triangle();
    [tri.a,tri.b,tri.c].forEach((p,k)=>p.fromBufferAttribute(attr,index?index.getX(i+k):i+k));
    const center=tri.getMidpoint(new Vector3());
    faces.push({tri,center,bounds:new Box3().setFromPoints([tri.a,tri.b,tri.c])});
    for(const p of [tri.a,tri.b,tri.c,center])points.set(p.x+','+p.y+','+p.z,p);
  }
  const tree=treeFor(faces);
  const surface={tree,points:[...points.values()]};
  geometryCache.set(geometry,surface);
  return surface;
}

const posed=new WeakMap();
function worldSurface(mesh) {
  const prev=posed.get(mesh);
  if(prev && prev.world.equals(mesh.matrixWorld))return prev;
  const local=localSurface(mesh.geometry);
  const world=mesh.matrixWorld.clone(),inverse=world.clone().invert(),e=inverse.elements;
  // The reciprocal Frobenius norm bounds the smallest world scale from below,
  // including nonuniform scale and shear, so nearest-face pruning is conservative.
  const minScale=1/Math.hypot(e[0],e[1],e[2],e[4],e[5],e[6],e[8],e[9],e[10]);
  const result={local,world,inverse,minScale,name:mesh.name||mesh.parent.name,
    bounds:local.tree.bounds.clone().applyMatrix4(world)};
  posed.set(mesh,result);
  return result;
}

const ray=new Ray(),hit=new Vector3(),dir=new Vector3();
function intersections(tree,depths,world) {
  if(!ray.intersectsBox(tree.bounds))return;
  if(tree.faces) {
    for(const {tri} of tree.faces){
      if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))continue;
      const t=ray.origin.distanceTo(hit)*world;
      if(t>1e-7 && !depths.some(d=>Math.abs(d-t)<1e-6))depths.push(t);
    }
  } else {
    intersections(tree.left,depths,world);
    intersections(tree.right,depths,world);
  }
}
function inside(p,surface) {
  return directions.every(vector=>{
    // Keep the same four world rays and metre-based parity tolerance at every pose.
    dir.copy(vector).transformDirection(surface.inverse);ray.set(p,dir);
    const u=surface.world.elements;
    const meters=Math.hypot(u[0]*dir.x+u[4]*dir.y+u[8]*dir.z,
      u[1]*dir.x+u[5]*dir.y+u[9]*dir.z,u[2]*dir.x+u[6]*dir.y+u[10]*dir.z);
    const depths=[];
    intersections(surface.local.tree,depths,meters);
    return depths.length%2===1;
  });
}

const near=new Vector3(),globalFace=new Triangle();
function faceDistance(tree,localPoint,point,surface,limit) {
  if(tree.bounds.distanceToPoint(localPoint)*surface.minScale>=limit)return limit;
  if(tree.faces) {
    for(const {tri} of tree.faces){
      globalFace.copy(tri);
      for(const corner of [globalFace.a,globalFace.b,globalFace.c]) corner.applyMatrix4(surface.world);
      const dist=globalFace.closestPointToPoint(point,near).distanceTo(point);
      if(dist<limit)limit=dist;
    }
    return limit;
  }
  const first=tree.left.bounds.distanceToPoint(localPoint)<=tree.right.bounds.distanceToPoint(localPoint)?tree.left:tree.right;
  limit=faceDistance(first,localPoint,point,surface,limit);
  return faceDistance(first===tree.left?tree.right:tree.left,localPoint,point,surface,limit);
}

const transform=new Matrix4(),point=new Vector3(),worldPoint=new Vector3();
function compare(source,target,prior) {
  transform.multiplyMatrices(target.inverse,source.world);
  for(const sample of source.local.points) {
    point.copy(sample).applyMatrix4(transform);
    if(!target.local.tree.bounds.containsPoint(point) || !inside(point,target))continue;
    worldPoint.copy(sample).applyMatrix4(source.world);
    const d=faceDistance(target.local.tree,point,worldPoint,target,Infinity);
    if(d>prior.depth)prior={depth:d,source:source.name,target:target.name};
  }
  return prior;
}

export function worstContact(hand,hardware,prior) {
  const a=hand.map(worldSurface),b=hardware.map(worldSurface);
  for(const x of a)for(const y of b){
    if(!x.bounds.intersectsBox(y.bounds))continue;
    prior=compare(x,y,prior);
    prior=compare(y,x,prior);
  }
  return prior;
}
