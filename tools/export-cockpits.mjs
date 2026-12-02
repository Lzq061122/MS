import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Run this file with Node and open its localhost URL once. Chromium paints the
// same Chinese instrument canvases as the game; no canvas shim or screenshot
// substitute is required. Only the three validated GLBs are written to assets.
async function exportInBrowser(THREE, GLTFExporter, GLTFLoader, Flight, createRange, createCockpit, Armament, createAirframe, labels) {
  const status = document.querySelector('pre');
  const scene = new THREE.Scene(), body = new THREE.Group();
  scene.add(body);
  const flight = new Flight();
  const range = createRange(new THREE.Scene()), target = range.target;
  const arms = new Armament(flight, range, createAirframe(new THREE.Group(), flight));
  arms.reset('close');
  const cockpit = createCockpit(scene, body);
  const model = body.getObjectByName('cockpitStructure');
  const glasses = ['navigation', 'actuator', 'limb', 'fire'].map(id => id + 'DisplayGlass');
  const controls = ['pilot', 'leftHand', 'rightHand', 'leftGrip', 'rightGrip', 'leftPedal', 'rightPedal',
    'leftIndexContact', 'instrumentHoldKey', 'leftTrigger', 'rightTrigger'];
  const ids = ['analog', 'linear', 'panorama'];
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };

  for (const preset of ids) {
    status.textContent += '\n正在导出 ' + preset;
    const relative = flight.velocity.clone().sub(target.velocity);
    const toTarget = target.position.clone().sub(flight.position);
    cockpit.setPreset(preset);
    cockpit.update(1, flight, {}, {
      preset, range: toTarget.length(), relativeSpeed: relative.length(),
      closing: relative.dot(toTarget.normalize()), speed: flight.velocity.length(),
      accel: flight.acceleration.length(), hits: 0, shotCount: 0, lastRange: null,
      armament: arms.state, weaponLabel: labels[arms.state.selected], targetName: target.name, attention: {}, panelPress: 0,
    });
    model.updateWorldMatrix(true, true);
    model.userData = { cockpitPreset: preset, unit: 'metre', pilotEye: [0, 0, 0], forward: [0, 0, -1] };
    if (preset === 'panorama') {
      const wall = model.getObjectByName('panoramicDisplayWall');
      // glTF defines front-facing and double-sided surfaces. Represent this
      // inside-facing display with inward winding in the static asset.
      const geometry = wall.geometry.clone();
      const index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        const previous = index[i + 1];
        index[i + 1] = index[i + 2];
        index[i + 2] = previous;
      }
      const normals = geometry.getAttribute('normal').array;
      for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
      wall.geometry = geometry;
      wall.material = wall.material.clone();
      wall.material.side = THREE.FrontSide;
    }
    const bytes = await new GLTFExporter().parseAsync(model, { binary: true, onlyVisible: true, trs: true });
    const view = new DataView(bytes);
    assert(view.getUint32(0, true) === 0x46546c67 && view.getUint32(4, true) === 2, 'GLB header');
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))));
    assert(json.images.length >= glasses.length, 'missing cockpit texture images');
    assert(json.images.every(image => image.bufferView !== undefined && !image.uri), 'external texture URI');
    assert(json.buffers.every(buffer => !buffer.uri), 'external geometry URI');

    const reply = await fetch('asset/' + preset, { method: 'POST', body: bytes });
    assert(reply.ok, 'asset upload ' + reply.status);
    // Read the saved bytes through the independent loader, including decoding
    // the embedded PNGs. Check the actual screen contents, not just filenames.
    const saved = await (await fetch('asset/' + preset, { cache: 'no-store' })).arrayBuffer();
    const imported = (await new GLTFLoader().parseAsync(saved, '')).scene;
    for (const name of controls) assert(imported.getObjectByName(name), 'missing control ' + name);
    imported.updateWorldMatrix(true, true);
    const eye = new THREE.Vector3();
    const intersect = (node, direction) => new THREE.Raycaster(eye, direction).intersectObject(node).length > 0;
    if (preset === 'analog') {
      for (const id of ['front', 'left', 'right']) {
        const pane = imported.getObjectByName('opticalGlass-' + id);
        assert(pane?.isMesh && intersect(pane, pane.getWorldPosition(new THREE.Vector3()).normalize()),
          'missing eye-facing optical glass: ' + id);
      }
    }
    if (preset === 'panorama') {
      const wall = imported.getObjectByName('panoramicDisplayWall');
      for (const direction of [[.1, .12, -1], [-1, .08, .16], [.03, .91, .2]]) {
        assert(wall?.isMesh && intersect(wall, new THREE.Vector3(...direction).normalize()),
          'panoramic wall cannot be selected from the pilot eye');
      }
    }
    for (const id of ids) {
      assert(Boolean(imported.getObjectByName('cockpit-' + id)) === (id === preset), 'wrong variant ' + id);
    }
    const screens = [];
    for (const name of glasses) {
      const src = model.getObjectByName(name).material.map.image;
      const img = imported.getObjectByName(name)?.material?.map?.image;
      assert(img && img.width === src.width && img.height === src.height, 'invalid screen ' + name);
      const canvas = document.createElement('canvas');
      canvas.width = src.width; canvas.height = src.height;
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      ctx.drawImage(img, 0, 0);
      const original = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
      const reloaded = ctx.getImageData(0, 0, src.width, src.height).data;
      let flat = true, directError = 0, flippedError = 0, sampled = 0;
      for (let y = 4; y < src.height; y += 7) for (let x = 3; x < src.width; x += 7) {
        const offset = 4 * (src.width * y + x);
        const inverted = 4 * (src.width * (src.height - 1 - y) + x);
        for (let c = 0; c < 3; c++) {
          if (Math.abs(reloaded[offset + c] - reloaded[c]) > 24) flat = false;
          directError += Math.abs(original[offset + c] - reloaded[offset + c]);
          flippedError += Math.abs(original[inverted + c] - reloaded[offset + c]);
          sampled++;
        }
      }
      // CanvasTexture is bottom-up in Three. GLTFExporter may bake that flip
      // into the PNG instead of the sampler; both representations are valid.
      const error = Math.min(directError, flippedError) / sampled;
      assert(!flat && error < 1, 'screen pixels differ: ' + name + ' (' + error + ')');
      screens.push(name + ' ' + src.width + '×' + src.height);
    }
    let draws = 0;
    imported.traverse(object => { if (object.isMesh) draws++; });
    results.push({ preset, bytes: saved.byteLength, meshNodes: draws, textures: json.images.length, screens });
    status.textContent += ' · 校验通过';
  }
  const done = await fetch('finish', { method: 'POST', body: JSON.stringify(results) });
  assert(done.ok, 'write assets');
  status.textContent += '\n完成。文件已保存至 assets/cockpits。';
}

const root = new URL('../', import.meta.url);
const directory = new URL('assets/cockpits/', root);
const token = randomUUID();
const modules = [
  "import * as THREE from 'three';",
  "import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';",
  "import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';",
  "import {Flight} from './src/flight.js';",
  "import {createRange} from './src/range.js';",
  "import {createCockpit} from './src/cockpit.js';",
  "import {Armament,WEAPON_LABELS} from './src/armament.js';",
  "import {createAirframe} from './src/airframe.js';",
];
const main = '(' + exportInBrowser.toString() + ')(THREE,GLTFExporter,GLTFLoader,Flight,createRange,createCockpit,Armament,createAirframe,WEAPON_LABELS)';
const bundle = await build({
  stdin: {contents: modules.join('\n') + '\n' + main +
    ".catch(e=>{document.querySelector('pre').textContent+='\\n'+e;fetch('failure',{method:'POST',body:String(e)});});",
    resolveDir: fileURLToPath(root)},
  bundle: true, write: false, minify: true, format: 'iife',
});
const pending = new Map();
const ids = ['analog', 'linear', 'panorama'];
function finish(res, status, message) {
  res.setHeader('Connection', 'close');
  res.writeHead(status).end(message, () => {
    server.close();
    // Chromium may have an unused speculative socket on the same origin.
    server.closeAllConnections();
  });
}
const server = createServer(async (req, res) => {
  const path = req.url;
  if (!path.startsWith('/' + token + '/')) { res.writeHead(404).end(); return; }
  const route = path.slice(token.length + 2);
  try {
    if (req.method === 'GET' && route === '') {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(
        '<!doctype html><meta charset="utf-8"><title>驾驶舱 GLB 导出</title><pre>正在构建舱内模型…</pre><script src="export.js"></script>');
    } else if (req.method === 'GET' && route === 'export.js') {
      res.writeHead(200, {'Content-Type':'text/javascript'}).end(bundle.outputFiles[0].contents);
    } else if (route.startsWith('asset/') && ids.includes(route.slice(6))) {
      const id = route.slice(6);
      if (req.method === 'GET' && pending.has(id)) {
        res.writeHead(200, {'Content-Type':'model/gltf-binary'}).end(pending.get(id));
      } else if (req.method === 'POST') {
        const parts = [];
        for await (const chunk of req) parts.push(chunk);
        const data = Buffer.concat(parts);
        if (data.toString('ascii',0,4) !== 'glTF' || data.readUInt32LE(8) !== data.length) throw Error('invalid GLB');
        pending.set(id, data);
        res.writeHead(204).end();
      } else res.writeHead(404).end();
    } else if (req.method === 'POST' && route === 'finish' && ids.every(id => pending.has(id))) {
      const parts = []; for await (const chunk of req) parts.push(chunk);
      const results = JSON.parse(Buffer.concat(parts).toString());
      await mkdir(directory, {recursive:true});
      for (const id of ids) {
        const temporary = new URL(id + '.' + token + '.tmp', directory);
        await writeFile(temporary, pending.get(id));
        await rename(temporary, new URL(id + '.glb',directory));
      }
      console.log(JSON.stringify(results,null,2));
      finish(res, 204);
    } else if (req.method === 'POST' && route === 'failure') {
      const parts=[]; for await (const chunk of req) parts.push(chunk);
      console.error(Buffer.concat(parts).toString());
      process.exitCode = 1;
      finish(res, 204);
    } else res.writeHead(404).end();
  } catch (error) {
    console.error(error); process.exitCode = 1;
    finish(res, 500, String(error));
  }
});
server.listen(0,'127.0.0.1',()=>console.log('Open once to export the cockpit GLBs:\nhttp://127.0.0.1:' + server.address().port + '/' + token + '/'));
