// Bake the independently authored rigid shell onto the indexed Godot rig. Flight packets keep
// addressing the same nodes as the simulation, including panes, handles, ports and breakaways.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

function unpack(input) {
  const bytes=Buffer.from(input), size=bytes.readUInt32LE(12);
  return {model:JSON.parse(bytes.toString('utf8',20,20+size)),data:bytes.subarray(28+size)};
}
function materialTextures(value,update){
  if(!value || typeof value!=='object')return;
  for(const [name,child] of Object.entries(value)){
    if(name.endsWith('Texture') && child && Number.isInteger(child.index)) child.index=update(child.index);
    else materialTextures(child,update);
  }
}
export function fitGullSkin(input,art,manifest) {
  const {model,data}=unpack(input),skin=unpack(art);
  const allViews=[],viewData=[];
  const arrays=['accessors','meshes','materials','textures','images','samplers'];
  const output=Object.fromEntries(arrays.map(k=>[k,[]]));
  function copier(source,binary) {
    const memo=new Map();
    function importId(kind,id) {
      const key=kind+':'+id;
      if(memo.has(key))return memo.get(key);
      const src=source[kind][id],item=structuredClone(src);
      const items=kind==='bufferViews'?allViews:output[kind];
      const index=items.push(item)-1;memo.set(key,index);
      if(kind==='bufferViews'){
        viewData.push(binary.subarray(src.byteOffset??0,(src.byteOffset??0)+src.byteLength));
      }else if(kind==='accessors'){
        if(item.bufferView!==undefined)item.bufferView=importId('bufferViews',item.bufferView);
        if(item.sparse)throw Error('Unsupported sparse Gull skin');
      }else if(kind==='meshes'){
        for(const prim of item.primitives){
          for(const key of Object.keys(prim.attributes))prim.attributes[key]=importId('accessors',prim.attributes[key]);
          if(prim.indices!==undefined)prim.indices=importId('accessors',prim.indices);
          if(prim.material!==undefined)prim.material=importId('materials',prim.material);
          if(prim.targets)throw Error('Expected rigid Gull component');
        }
      }else if(kind==='materials')materialTextures(item,i=>importId('textures',i));
      else if(kind==='textures'){
        if(item.source!==undefined)item.source=importId('images',item.source);
        if(item.sampler!==undefined)item.sampler=importId('samplers',item.sampler);
      }else if(kind==='images' && item.bufferView!==undefined)item.bufferView=importId('bufferViews',item.bufferView);
      return index;
    }
    return importId;
  }
  if(model.skins?.length || model.animations?.length)throw Error('Expected externally posed Gull');
  const old=copier(model,data),fresh=copier(skin.model,skin.data);
  const nodes=model.nodes, owner=new Map();
  for(const [i,n] of nodes.entries())if(n.name?.startsWith('gull_'))owner.set(manifest[n.name.slice(5)],i);
  // Remove the retired geometry only. The named nodes also identify old separating armour
  // faces. Those named faces receive their own new mesh and retain their damage response.
  const targets=new Map();
  for(const b of skin.model.nodes.filter(n=>n.mesh!==undefined)){
    const i=owner.get(b.name);
    if(i===undefined)throw Error('Unmapped authored plate: '+b.name);
    if(b.matrix||b.translation||b.rotation||b.scale)throw Error('Skin must be exported in rig-local coordinates: '+b.name);
    targets.set(i,b.mesh);
  }
  function clear(i){
    delete nodes[i].mesh;
    for(const child of nodes[i].children??[])clear(child);
  }
  for(const i of targets.keys())clear(i);
  for(const [i,node] of nodes.entries()){
    if(targets.has(i))node.mesh=fresh('meshes',targets.get(i));
    else if(node.mesh!==undefined)node.mesh=old('meshes',node.mesh);
  }
  for(const k of arrays){if(output[k].length)model[k]=output[k];else delete model[k];}
  model.bufferViews=allViews;
  const buffers=[];let total=0;
  for(let i=0;i<allViews.length;i++){
    const pad=(4-total%4)%4;
    if(pad){buffers.push(Buffer.alloc(pad));total+=pad;}
    allViews[i].buffer=0;allViews[i].byteOffset=total;
    buffers.push(viewData[i]);total+=viewData[i].length;
  }
  model.buffers=[{byteLength:total}];const padding=(4-total%4)%4;
  if(padding)buffers.push(Buffer.alloc(padding));
  for(const k of ['extensionsUsed','extensionsRequired']){
    const set=new Set([...(model[k]??[]),...(skin.model[k]??[])]);
    if(set.size)model[k]=[...set];
  }
  const json=Buffer.from(JSON.stringify(model)),align=Buffer.alloc(Math.ceil(json.length/4)*4,32);
  json.copy(align);const hdr=Buffer.alloc(20),bh=Buffer.alloc(8);
  hdr.write('glTF');hdr.writeUInt32LE(2,4);hdr.writeUInt32LE(28+align.length+total+padding,8);
  hdr.writeUInt32LE(align.length,12);hdr.write('JSON',16);bh.writeUInt32LE(total+padding);bh.write('BIN\0',4);
  return Buffer.concat([hdr,align,bh,...buffers]);
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const [original,skin,manifest,key,out]=process.argv.slice(2);
  await writeFile(out,fitGullSkin(await readFile(original),await readFile(skin),JSON.parse(await readFile(manifest))[key]));
}
