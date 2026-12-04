import {readFile} from 'node:fs/promises';

// The simulation needs the panel surfaces. Embed paint and PBR maps into the
// very same geometry at export time, without loading an image decoder in flight.
export async function embedForgeMaterials(input){
  const bytes=Buffer.from(input),length=bytes.readUInt32LE(12);
  const model=JSON.parse(bytes.toString('utf8',20,20+length));
  const materials=model.materials??[];
  const actors=new Set(materials.map(m=>/^forge-(atlas|aether)-\d+$/.exec(m.name)?.[1]).filter(Boolean));
  const liveries=materials.filter(m=>m.name?.startsWith('fleet-stencil-'));
  const weapons=materials.filter(m=>m.name?.startsWith('gull-weapon-'));
  if(!actors.size&&!liveries.length&&!weapons.length)return bytes;
  const parts=[bytes.subarray(28+length)];
  let size=parts[0].length;
  model.images??=[];model.textures??=[];
  function align(){
    const pad=(4-size%4)%4;
    if(pad){parts.push(Buffer.alloc(pad));size+=pad;}
  }
  const imageIds=new Map();
  async function texture(file,mimeType){
    const key=file.href;
    if(imageIds.has(key))return imageIds.get(key);
    const data=await readFile(file);
    align();
    const view=model.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length})-1;
    parts.push(data);size+=data.length;
    const source=model.images.push({name:decodeURIComponent(file.pathname.split('/').at(-1)),mimeType,bufferView:view})-1;
    const index=model.textures.push({source})-1;
    imageIds.set(key,index);
    return index;
  }
  for(const actor of actors){
    const folder=new URL('../assets/forge/'+actor+'/',import.meta.url);
    const recipe=JSON.parse(await readFile(new URL('materials.json',folder),'utf8'));
    const lookup=[];
    for(const binding of recipe.textures){
      const image=recipe.images[binding.source];
      lookup.push(await texture(new URL(image.name.includes('BaseColor')?'fleet-albedo.jpg':image.name,folder),image.mime));
    }
    for(const [i,raw] of recipe.materials.entries()){
      const target=materials.find(m=>m.name==='forge-'+actor+'-'+i);
      if(!target)continue;
      const mat=structuredClone(raw),pbr=mat.pbrMetallicRoughness;
      for(const binding of [pbr.baseColorTexture,pbr.metallicRoughnessTexture,mat.normalTexture,mat.occlusionTexture,mat.emissiveTexture]){
        if(binding)binding.index=lookup[binding.index];
      }
      delete mat.extensions;mat.name=target.name;
      if(mat.emissiveTexture)mat.emissiveFactor=[.015,.021,.020];
      if(actor==='atlas'&&i===3){mat.emissiveFactor=[.032,.026,.012];pbr.baseColorFactor=[.13,.14,.12,1];}
      if(pbr.baseColorTexture){pbr.metallicFactor=actor==='aether'?.30:.42;pbr.roughnessFactor=.92;}
      Object.assign(target,mat);
    }
  }
  if(weapons.length){
    const folder=new URL('../assets/gull-weapons/',import.meta.url);
    const [color,orm,normal]=await Promise.all(['color','orm','normal'].map(name=>texture(new URL(name+'.png',folder),'image/png')));
    for(const mat of weapons){
      mat.pbrMetallicRoughness={baseColorFactor:[1,1,1,1],baseColorTexture:{index:color},
        metallicRoughnessTexture:{index:orm},metallicFactor:1,roughnessFactor:1};
      mat.normalTexture={index:normal,scale:.6};
      mat.occlusionTexture={index:orm};
    }
  }
  for(const mat of liveries){
    const key=mat.name.slice('fleet-stencil-'.length);
    const index=await texture(new URL('../assets/fleet/'+key+'.jpg',import.meta.url),'image/jpeg');
    mat.pbrMetallicRoughness.baseColorTexture={index};
    mat.pbrMetallicRoughness.baseColorFactor=[1,1,1,1];
  }
  align();model.buffers[0].byteLength=size;
  const data=Buffer.from(JSON.stringify(model)),json=Buffer.alloc(Math.ceil(data.length/4)*4,32);
  data.copy(json);
  const header=Buffer.alloc(20),binary=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+json.length+size,8);header.writeUInt32LE(json.length,12);header.write('JSON',16);
  binary.writeUInt32LE(size,0);binary.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,json,binary,...parts]);
}
