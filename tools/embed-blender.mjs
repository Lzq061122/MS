import { gzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Color } from 'three';
import { GULL_SCALE } from '../src/gullFrame.js';

const root = fileURLToPath(new URL('../', import.meta.url));

// Base paint from the Blender materials. Their procedural Noise/Mix shader
// does not export a glTF color, which otherwise displays the metal as white.
const paint = {
  bone:0xc8baa5, gray:0x9e9689, blue:0x333a4e, blue_hi:0x48536a, dark:0x25272d,
  steel:0x64615a, iron:0x42434a, orange:0xb66b27, oxide:0x943f3b, wine:0x512c30,
  verm:0xb76453, canvas:0xb9ac92, slate:0x303742, gun:0x363a3d, 'gun facet':0x545a5d
};
const coatRoughness = { bone:.46, gray:.42, blue:.43, blue_hi:.40 };

function exportPaint(bytes, scale = 1) {
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, end));
  let changed = false;
  for (const material of doc.materials) {
    const pbr = material.pbrMetallicRoughness, name = material.name?.replace(/\.\d{3}$/, '');
    if (!pbr || pbr.baseColorFactor || !Object.hasOwn(paint, name)) continue;
    pbr.baseColorFactor = [...new Color(paint[name]).toArray(), 1];
    if (Object.hasOwn(coatRoughness, name)) pbr.roughnessFactor ??= coatRoughness[name];
    changed = true;
  }
  if (scale !== 1) {
    for(const scene of doc.scenes){
      const root=doc.nodes.length;
      doc.nodes.push({name:'砾鸥 · 装机尺寸',scale:[scale,scale,scale],children:scene.nodes});
      scene.nodes=[root];
    }
    changed=true;
  }
  if (!changed) return bytes;
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
  json.copy(padded);
  const output = Buffer.concat([bytes.subarray(0,20), padded, bytes.subarray(end)]);
  output.writeUInt32LE(output.length, 8);
  output.writeUInt32LE(padded.length, 12);
  return output;
}

// The portable game also runs from file URLs. Embed the authoring exports
// at build time so initialisation and local play need no server or fetch.
export async function writeEmbeddedModels(outputPath, files, standalone = {}) {
  const encoded = {};
  for (const [key, file] of Object.entries(files)) {
    const bytes = exportPaint(await readFile(resolve(root, file)));
    if (standalone[key]) {
      const {path,scale}=standalone[key];
      await writeFile(resolve(root,path),exportPaint(bytes,scale));
    }
    encoded[key] = gzipSync(bytes, { level: 6 }).toString('base64');
  }
  const path = resolve(root, outputPath);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, '// Generated from the Blender GLB exports.\nexport default ' + JSON.stringify(encoded) + ';\n');
}

export async function embedPlayerModels() {
  const folder = 'assets/Blender资产/武装与挂架/';
  const names = { rifle:'光束步枪', bazooka:'重型火箭筒', saber:'光束军刀', hammer:'系索流星锤',
    funnel:'折翼浮游炮', closeRack:'近接挂架', remoteRack:'远端接驳架', rangefinder:'训练测距器' };
  await writeEmbeddedModels('src/generated/weaponBlender.js',
    Object.fromEntries(Object.entries(names).map(([key, name]) => [key, folder + name + '.glb'])));
  await writeEmbeddedModels('src/generated/gullBlender.js', { gull:'assets/砾鸥-Blender/砾鸥.glb' },
    { gull:{path:'assets/砾鸥-美术原型.glb',scale:GULL_SCALE} });
}
