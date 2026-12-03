import { Box3, Matrix4, Triangle, Vector3 } from 'three';

const RADIUS = 2.6;
const CLEARANCE = .0001;
const EPS = 1e-9;

function collectFaces(scenery) {
  const result = [];
  const instance = new Matrix4(), world = new Matrix4();
  for (const mesh of scenery) {
    if (!mesh.isMesh || !mesh.visible || mesh.userData.visualOnly) continue;
    const geometry = mesh.geometry, xyz = geometry.getAttribute('position'), index = geometry.index;
    const start = geometry.drawRange.start;
    const end = Math.min(index?.count ?? xyz.count, start + geometry.drawRange.count);
    for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      world.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(copy, instance);
        world.multiply(instance);
      }
      const points = new Array(xyz.count);
      for (let i = 0; i < xyz.count; i++) points[i] = new Vector3().fromBufferAttribute(xyz,i).applyMatrix4(world);
      for (let i = start; i + 2 < end; i += 3) {
        const a=points[index ? index.getX(i) : i], b=points[index ? index.getX(i+1) : i+1], c=points[index ? index.getX(i+2) : i+2];
        const face = new Triangle(a,b,c), normal = face.getNormal(new Vector3());
        if (normal.lengthSq() < .5) continue;
        const bounds = new Box3().expandByPoint(a).expandByPoint(b).expandByPoint(c);
        result.push({ face, normal, bounds });
      }
    }
  }
  return result;
}

function splitFaces(faces) {
  const bounds = new Box3();
  for (const f of faces) bounds.union(f.bounds);
  if (faces.length <= 14) return { bounds, faces };
  const size = bounds.getSize(new Vector3());
  let axis = size.y > size.x ? 'y' : 'x';
  if (size.z > size[axis]) axis = 'z';
  faces.sort((a,b) => a.bounds.min[axis] + a.bounds.max[axis] - b.bounds.min[axis] - b.bounds.max[axis]);
  const mid = Math.floor(faces.length / 2);
  return { bounds, left:splitFaces(faces.slice(0,mid)), right:splitFaces(faces.slice(mid)) };
}

// The two-sided sweep includes the triangle's flat face, three rounded edges and
// three rounded corners. A ray cast by the body centre misses the latter six.
export function createMapContact(scenery) {
  const tree = splitFaces(collectFaces(scenery));
  const position=new Vector3(), motion=new Vector3(), end=new Vector3(), impactNormal=new Vector3();
  const difference=new Vector3(), contact=new Vector3(), edge=new Vector3(), normal=new Vector3();
  const perpendicularStart=new Vector3(), perpendicularMotion=new Vector3();
  const queryBox=new Box3();
  let first, penetration;

  function accept(t,n,depth=0) {
    if (t < -EPS || t > 1+EPS || t > first+EPS) return;
    if (Math.abs(t-first) <= EPS && depth <= penetration) return;
    first=Math.max(0,Math.min(1,t));
    penetration=depth;
    impactNormal.copy(n);
  }

  function entryTime(offset,delta) {
    const a=delta.lengthSq(), b=offset.dot(delta), c=offset.lengthSq()-RADIUS*RADIUS;
    if (a<EPS || b>=0) return Infinity;
    const discriminant=b*b-a*c;
    if (discriminant<=0) return Infinity;
    return c/(-b+Math.sqrt(discriminant));
  }

  function edgeContact(a,b) {
    difference.subVectors(position,a);
    const cornerTime=entryTime(difference,motion);
    if (cornerTime>=-EPS && cornerTime<=Math.min(1,first)) {
      normal.copy(difference).addScaledVector(motion,cornerTime).normalize();
      accept(cornerTime,normal);
    }
    edge.subVectors(b,a);
    const length=edge.length();edge.multiplyScalar(1/length);
    const alongStart=difference.dot(edge), alongMotion=motion.dot(edge);
    perpendicularStart.copy(difference).addScaledVector(edge,-alongStart);
    perpendicularMotion.copy(motion).addScaledVector(edge,-alongMotion);
    const t=entryTime(perpendicularStart,perpendicularMotion);
    if (t < -EPS || t>Math.min(1,first)) return;
    const along=alongStart+t*alongMotion;
    if (along<0 || along>length) return;
    normal.copy(perpendicularStart).addScaledVector(perpendicularMotion,t).normalize();
    accept(t,normal);
  }

  function examine({face,normal: planeNormal}) {
    face.closestPointToPoint(position,contact);
    difference.subVectors(position,contact);
    const distance=difference.length();
    if (distance < RADIUS-1e-7) {
      if (distance>EPS) normal.copy(difference).multiplyScalar(1/distance);
      else normal.copy(planeNormal).multiplyScalar(motion.dot(planeNormal)>0?-1:1);
      accept(0,normal,RADIUS-distance);
      return;
    }
    const speed=motion.dot(planeNormal);
    const separation=planeNormal.dot(difference.subVectors(position,face.a));
    if (Math.abs(speed)>EPS) {
      const side=speed<0?1:-1;
      const t=(side*RADIUS-separation)/speed;
      if (t>=-EPS && t<=Math.min(1,first)) {
        contact.copy(position).addScaledVector(motion,t).addScaledVector(planeNormal,-side*RADIUS);
        if (face.containsPoint(contact)) accept(t,normal.copy(planeNormal).multiplyScalar(side));
      }
    }
    edgeContact(face.a,face.b);
    edgeContact(face.b,face.c);
    edgeContact(face.c,face.a);
  }

  function visit(node) {
    if (!queryBox.intersectsBox(node.bounds)) return;
    if (node.faces) {
      for (const f of node.faces) if (queryBox.intersectsBox(f.bounds)) examine(f);
      return;
    }
    visit(node.left);
    visit(node.right);
  }

  return function resolve(previousWorldPosition,flight,centre=flight.position) {
    position.copy(previousWorldPosition);
    motion.subVectors(centre,position);
    let touched=false;
    for (let pass=0;pass<6;pass++) {
      end.copy(position).add(motion);
      queryBox.makeEmpty().expandByPoint(position).expandByPoint(end).expandByScalar(RADIUS+CLEARANCE);
      first=Infinity;penetration=0;
      visit(tree);
      if (!Number.isFinite(first)) {
        position.copy(end);
        break;
      }
      touched=true;
      position.addScaledVector(motion,first).addScaledVector(impactNormal,penetration+CLEARANCE);
      motion.multiplyScalar(1-first);
      motion.addScaledVector(impactNormal,-Math.min(0,motion.dot(impactNormal)));
      flight.velocity.addScaledVector(impactNormal,-Math.min(0,flight.velocity.dot(impactNormal)));
    }
    if (touched) {
      difference.subVectors(position,centre);
      if (flight.bodyOrigin && flight.bodyOrigin!==flight.position)
        flight.bodyOrigin.add(difference);
      flight.position.add(difference);
    }
    return touched;
  };
}
