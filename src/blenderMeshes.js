import * as THREE from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

const templates = new Map();
const arrayTypes = { 5120:Int8Array, 5121:Uint8Array, 5122:Int16Array, 5123:Uint16Array, 5125:Uint32Array, 5126:Float32Array };
const widths = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4 };
const attributes = { POSITION:'position', NORMAL:'normal', TEXCOORD_0:'uv', COLOR_0:'color', TANGENT:'tangent' };

function materialFrom(def) {
  const pbr = def.pbrMetallicRoughness || {}, color = pbr.baseColorFactor || [1,1,1,1];
  const ext = def.extensions || {}, coat = ext.KHR_materials_clearcoat, glass = ext.KHR_materials_transmission;
  const specular = ext.KHR_materials_specular;
  const params = {
    name:def.name || '', color:new THREE.Color().fromArray(color), metalness:pbr.metallicFactor ?? 1,
    roughness:pbr.roughnessFactor ?? 1, side:def.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    emissive:new THREE.Color().fromArray(def.emissiveFactor || [0,0,0]),
    opacity:color[3], transparent:def.alphaMode === 'BLEND', alphaTest:def.alphaMode === 'MASK' ? (def.alphaCutoff ?? .5) : 0
  };
  if (!(coat || glass || specular || ext.KHR_materials_ior)) return new THREE.MeshStandardMaterial(params);
  return new THREE.MeshPhysicalMaterial({ ...params, clearcoat:coat?.clearcoatFactor ?? 0,
    clearcoatRoughness:coat?.clearcoatRoughnessFactor ?? 0, transmission:glass?.transmissionFactor ?? 0,
    ior:ext.KHR_materials_ior?.ior ?? 1.5, specularIntensity:specular?.specularFactor ?? 1,
    specularColor:new THREE.Color().fromArray(specular?.specularColorFactor || [1,1,1]) });
}

// Only the project's texture-free, rigid Blender mesh exports enter here.
// Screen textures, live controls and deformation remain owned by the game.
function parseRigidScene(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error('Expected GLB 2');
  const jsonLength = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  if (doc.textures?.length || doc.skins?.length) throw new Error('Expected rigid, untextured Blender components');
  const binary = bytes.byteOffset + 20 + jsonLength + 8;
  const buffers = doc.accessors.map(accessor => {
    const slice = doc.bufferViews[accessor.bufferView], Type = arrayTypes[accessor.componentType], width = widths[accessor.type];
    if (accessor.sparse || !Type || !width || slice.buffer !== 0) throw new Error('Unsupported Blender accessor');
    const offset = binary + (slice.byteOffset || 0) + (accessor.byteOffset || 0);
    const stride = slice.byteStride ? slice.byteStride / Type.BYTES_PER_ELEMENT : width;
    const data = new Type(bytes.buffer, offset, (accessor.count - 1) * stride + width);
    if (stride === width) return new THREE.BufferAttribute(data, width, !!accessor.normalized);
    const packed = new Type(accessor.count * width);
    for (let i = 0; i < accessor.count; i++) packed.set(data.subarray(i*stride, i*stride+width), i*width);
    return new THREE.BufferAttribute(packed, width, !!accessor.normalized);
  });
  const materials = doc.materials.map(materialFrom);
  const meshes = doc.meshes.map(mesh => mesh.primitives.map(p => {
    if (p.mode !== undefined && p.mode !== 4) throw new Error('Expected triangles');
    const g = new THREE.BufferGeometry();
    for (const [field, index] of Object.entries(p.attributes)) if (attributes[field]) g.setAttribute(attributes[field], buffers[index]);
    if (p.indices !== undefined) g.setIndex(buffers[p.indices]);
    const m = materials[p.material];
    if (g.attributes.color) m.vertexColors = true;
    return new THREE.Mesh(g, m);
  }));
  const nodes = doc.nodes.map(n => {
    const primitives = meshes[n.mesh], obj = primitives?.length === 1 ? primitives[0].clone() : new THREE.Group();
    if (primitives?.length > 1) for (const mesh of primitives) obj.add(mesh.clone());
    obj.name = n.name || '';
    if (n.extras) Object.assign(obj.userData, n.extras);
    if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(obj.position, obj.quaternion, obj.scale);
    else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    return obj;
  });
  doc.nodes.forEach((n,i) => { for (const child of n.children || []) nodes[i].add(nodes[child]); });
  const root = new THREE.Group();
  for (const id of doc.scenes[doc.scene ?? 0].nodes) root.add(nodes[id]);
  root.updateMatrixWorld(true);
  return root;
}

export function readBlenderMeshes(encodedGzipBase64) {
  if (!templates.has(encodedGzipBase64)) {
    const compressed = Uint8Array.from(atob(encodedGzipBase64), c => c.charCodeAt(0));
    templates.set(encodedGzipBase64, parseRigidScene(gunzipSync(compressed)));
  }
  return templates.get(encodedGzipBase64).clone(true);
}
