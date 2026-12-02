import { readFile, writeFile } from 'node:fs/promises';
import { fitExportedCabin } from './fit-exported-cabin.mjs';
import { gzipSync } from 'node:zlib';
import { Group, Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const root = new URL('../', import.meta.url);
const presets = { analog: '三面监视舱', linear: '环轨悬座舱', panorama: '全景诊断舱' };
const mounts = ['cockpitStructure', 'actuatorDisplay', 'equipmentDisplay', 'limbDisplay', 'navigationDisplay'];
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

function replaceJson(source, json) {
  const previousLength = source.readUInt32LE(12);
  const utf8 = Buffer.from(JSON.stringify(json));
  const length = Math.ceil(utf8.length / 4) * 4;
  const header = Buffer.from(source.subarray(0, 20));
  const bytes = Buffer.alloc(length, 0x20);
  utf8.copy(bytes);
  header.writeUInt32LE(source.length - previousLength + length, 8);
  header.writeUInt32LE(length, 12);
  return Buffer.concat([header, bytes, source.subarray(20 + previousLength)]);
}

function collectFittings(json) {
  // Each authored fitting is parented in the editor to an instrument or the
  // pressure shell. Keep panel coordinates local to the live moving display.
  const groups = new Map();
  for (const parent of json.nodes) {
    const mount = parent.name?.replace(/\.\d{3}$/, '');
    if (!mounts.includes(mount)) continue;
    const parts = parent.children.filter(id => /[\u3400-\u9fff]/u.test(json.nodes[id].name || ''));
    if (parts.length) groups.set(mount, parts);
  }
  if (groups.size !== mounts.length) throw Error('Incomplete cabinet and display mounts');
  return groups;
}

// The lower visor and two inboard support arms cross *neighbouring* CRTs
// from the seated eye. Move the complete visor with both locating feet.
function fitPanels(preset, groups, json) {
  for (const [mount, parts] of groups) for (const id of parts) {
    const part = json.nodes[id];
    const t = part.translation;
    if (mount === 'equipmentDisplay' && part.name.includes('遮光檐')) {
      if (preset === 'analog') { t[1] -= .008; t[2] -= .052; }
      if (preset === 'linear') { t[1] += .010; t[2] -= .026; }
    }
    if (part.name.includes('遮光檐') &&
      ((preset === 'linear' && mount === 'navigationDisplay') ||
       (preset === 'panorama' && mount === 'actuatorDisplay'))) {
      // Recess the hood above the left hand's reach to the instrument hold key.
      t[2] -= preset === 'panorama' ? .063 : .045;
    }
    if (!part.name.startsWith('分体仪表侧托架')) continue;
    if (preset === 'linear' && mount === 'navigationDisplay' && t[0] < 0) {
      t[0] += .014;
      t[2] -= .045;
    }
    if (preset === 'panorama') {
      const inboard = (mount === 'actuatorDisplay' && t[0] > 0) ||
        (mount === 'limbDisplay' && t[0] < 0);
      if (inboard) { t[0] -= Math.sign(t[0]) * .031; t[2] -= .010; }
    }
  }
}

const encoded = {};
for (const [preset, filename] of Object.entries(presets)) {
  const source = await readFile(new URL('assets/Blender资产/驾驶舱/' + filename + '.glb', root));
  const json = JSON.parse(source.subarray(20, 20 + source.readUInt32LE(12)).toString());
  const groups = collectFittings(json);
  fitPanels(preset, groups, json);
  // Blender uses .001 and .002 for shared control names in its multi-scene
  // work file. Preserve the runtime names when exporting the individual kit.
  const names = new Set(json.nodes.map(node => node.name));
  for (const node of json.nodes) {
    const name = node.name;
    if (!/^[A-Za-z][\w-]*\.\d{3}$/.test(name)) continue;
    const base = name.replace(/\.\d{3}$/, '');
    if (!names.has(base)) { node.name = base; names.add(base); }
  }
  if (preset === 'panorama') {
    const at = name => json.nodes.find(n => n.name === name).translation;
    at('navigationDisplay')[2] += .089;
    at('actuatorDisplay')[0] -= .04;
    at('limbDisplay')[0] += .04;
  }
  const kit = replaceJson(source, json);
  await writeFile(new URL('assets/cockpits/' + preset + '.glb', root), fitExportedCabin(kit));

  const loader = new GLTFLoader().register(parser => ({
    name: 'cockpitFittings',
    beforeRoot() {
      const doc = parser.json;
      doc.scene = 0;
      doc.scenes = [{nodes: []}];
      for (const [mount, children] of groups) {
        const index = doc.nodes.push({name: mount, children}) - 1;
        doc.scenes[0].nodes.push(index);
      }
    },
  }));
  const {scene} = await loader.parseAsync(kit.buffer.slice(kit.byteOffset, kit.byteOffset + kit.byteLength), '');
  const assembly = new Group();
  for (const mount of scene.children) {
    const target = new Group();
    target.name = mount.name;
    assembly.add(target);
    const byMaterial = new Map();
    for (const part of mount.children) {
      const shape = part.geometry.clone().applyMatrix4(part.matrix);
      const group = byMaterial.get(part.material) ?? {names: [], shapes: []};
      group.names.push(part.userData.name ?? part.name);
      group.shapes.push(shape);
      byMaterial.set(part.material, group);
    }
    for (const [material, group] of byMaterial) {
      const mesh = new Mesh(mergeGeometries(group.shapes), material);
      mesh.name = group.names[0];
      mesh.userData.sourceParts = group.names;
      target.add(mesh);
    }
  }
  const bytes = await new GLTFExporter().parseAsync(assembly, {binary:true});
  encoded[preset] = gzipSync(Buffer.from(bytes), {level:9}).toString('base64');
  console.log(preset, [...groups.values()].flat().length + ' fittings');
}
await writeFile(new URL('src/cockpitFittings.json', root), JSON.stringify(encoded) + '\n');
