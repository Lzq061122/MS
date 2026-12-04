import {readFile} from 'node:fs/promises';

// The Node flight worker needs triangle surfaces only. Attach the author's PBR
// images to the same exported geometry for Godot without requiring a browser canvas.
export async function embedForgeMaterials(glb){
  const bytes=Buffer.from(glb),jsonLength=bytes.readUInt32LE(12);
  const model=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
  const assets=new Set((model.materials??[]).map(m=>/^forge-(atlas|aether)-\d+$/.exec(m.name)?.[1]).filter(Boolean));
  if(!assets.size)return bytes;
  const binaryStart=28+jsonLength,parts=[bytes.subarray(binaryStart)];
  let size=parts[0].length;
  const align=()=>{const pad=(4-size%4)%4;if(pad){parts.push(Buffer.alloc(pad));size+=pad;}};
  model.images??=[];model.textures??=[];
  for(const asset of assets){
    const folder=new URL('../assets/forge/'+asset+'/',import.meta.url);
    const recipe=JSON.parse(await readFile(new URL('materials.json',folder),'utf8'));
    const index=model.textures.length;
    for(const texture of recipe.textures){
      const img=recipe.images[texture.source],data=await readFile(new URL(img.name,folder));
      align();const view=model.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length})-1;
      parts.push(data);size+=data.length;
      const source=model.images.push({name:img.name,mimeType:img.mime,bufferView:view})-1;
      model.textures.push({source});
    }
    for(const [i,raw] of recipe.materials.entries()){
      const target=model.materials.find(x=>x.name==='forge-'+asset+'-'+i);
      if(!target)continue;
      const mat=structuredClone(raw),pbr=mat.pbrMetallicRoughness;
      for(const binding of [pbr.baseColorTexture,pbr.metallicRoughnessTexture,mat.normalTexture,mat.occlusionTexture,mat.emissiveTexture]){
        if(binding)binding.index+=index;
      }
      // Keep the navigation and reactor lamps within the cockpit's exposure range.
      delete mat.extensions; mat.name=target.name;
      Object.assign(target,mat);
    }
  }
  align();model.buffers[0].byteLength=size;
  const raw=Buffer.from(JSON.stringify(model)),j=Buffer.alloc(Math.ceil(raw.length/4)*4,32);raw.copy(j);
  const header=Buffer.alloc(20),bin=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+j.length+size,8);header.writeUInt32LE(j.length,12);header.write('JSON',16);
  bin.writeUInt32LE(size,0);bin.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,j,bin,...parts]);
}
