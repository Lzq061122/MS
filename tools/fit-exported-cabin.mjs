import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { fitCabinGeometry } from '../src/cabinEnvelope.js';

// Keep image data, panel materials and the live controls exactly as exported.
// Some reusable meshes have instances in different corners, so only adjust a private position stream.
export function fitExportedCabin(bytes) {
  const end=20+bytes.readUInt32LE(12), json=JSON.parse(bytes.subarray(20,end));
  const original=bytes.subarray(end+8), chunks=[original];
  let length=original.length;
  function append(attribute,name) {
    const {array,itemSize}=attribute;
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const padding=(4-length%4)%4;
    if(padding){chunks.push(Buffer.alloc(padding));length+=padding;}
    const bufferView=json.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target:34962})-1;
    chunks.push(data);length+=data.length;
    const item={bufferView,componentType:5126,count:attribute.count,type:'VEC'+itemSize};
    if(name==='POSITION'){
      item.min=[Infinity,Infinity,Infinity];item.max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<array.length;i++){
        item.min[i%3]=Math.min(item.min[i%3],array[i]);item.max[i%3]=Math.max(item.max[i%3],array[i]);
      }
    }
    return json.accessors.push(item)-1;
  }
  function access(id) {
    const a=json.accessors[id], b=json.bufferViews[a.bufferView], off=(a.byteOffset||0)+(b.byteOffset||0);
    if(b.byteStride)throw Error('Unexpected interleaved cockpit GLB stream');
    const T={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new T(original.buffer,original.byteOffset+off,a.count*({VEC3:3,VEC2:2,VEC4:4,SCALAR:1}[a.type]));
  }
  function walk(id,parent,outer=false) {
    const node=json.nodes[id];
    if(node.name?.startsWith('cockpit-') || (parent && /[\u3400-\u9fff]/.test(node.name??'')))outer=true;
    const transform=node.matrix?new Matrix4().fromArray(node.matrix):new Matrix4().compose(
      new Vector3().fromArray(node.translation??[0,0,0]),new Quaternion().fromArray(node.rotation??[0,0,0,1]),
      new Vector3().fromArray(node.scale??[1,1,1]));
    if(parent)transform.premultiply(parent);
    if(outer && node.mesh!==undefined) {
      const model=json.meshes[node.mesh];
      const fields={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',COLOR_0:'color'};
      const primitives=model.primitives.map(prim=>{
        const g=new BufferGeometry();
        for(const [name,index] of Object.entries(prim.attributes)){
          if(!fields[name])throw Error('Unknown cockpit attribute '+name);
          const meta=json.accessors[index],width=Number(meta.type.slice(3));
          const attr=new BufferAttribute(access(index),width,meta.normalized);
          g.setAttribute(fields[name],attr);
        }
        if(prim.indices!==undefined)g.setIndex(new BufferAttribute(access(prim.indices),1));
        const fitted=fitCabinGeometry(g,transform);
        if(fitted===g)return prim;
        const result={...prim, attributes:{}};
        if(!fitted.index)delete result.indices;
        for(const [name,key] of Object.entries(fields)){
          const attr=fitted.attributes[key];if(attr)result.attributes[name]=append(attr,name);
        }
        return result;
      });
      if(primitives.some((p,i)=>p!==model.primitives[i]))node.mesh=json.meshes.push({...model,primitives})-1;
    }
    for(const child of node.children??[])walk(child,transform,outer);
  }
  for(const id of json.scenes[json.scene??0].nodes)walk(id,null);
  json.buffers[0].byteLength=length;
  const j=Buffer.from(JSON.stringify(json)), padded=Buffer.alloc(Math.ceil(j.length/4)*4,0x20);
  j.copy(padded);
  const header=Buffer.from(bytes.subarray(0,20)), binary=Buffer.from(bytes.subarray(end,end+8));
  header.writeUInt32LE(padded.length,12);binary.writeUInt32LE(length,0);
  header.writeUInt32LE(28+padded.length+length,8);
  return Buffer.concat([header,padded,binary,...chunks]);
}
