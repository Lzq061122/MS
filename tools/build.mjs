import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { embedPlayerModels } from './embed-blender.mjs';
import { embedOpponents } from './embed-opponents.mjs';

const root = new URL('../', import.meta.url);
await Promise.all([embedPlayerModels(), embedOpponents(), import('./import-cockpit-fittings.mjs')]);
const { exportModel } = await import('./export-model.mjs');
const source = file => readFile(new URL(file, root), 'utf8');
const [css, license, airframePreview] = await Promise.all([
  source('src/style.css'), source('node_modules/three/LICENSE'),
  readFile(new URL('src/gull-preview.webp', root), 'base64'),
]);

async function bundle(page, entry, filename) {
  const [shell, output] = await Promise.all([source(page), build({
    absWorkingDir: fileURLToPath(root), entryPoints: [entry], bundle: true, minify: true,
    format: 'iife', target: 'es2020', write: false, legalComments: 'inline', loader: { '.ogg': 'binary' },
  })]);
  const html = shell.replace('/* INLINE_STYLE */', () => css)
    .replace('/* INLINE_AIRFRAME */', () => 'data:image/webp;base64,' + airframePreview)
    .replace('/* INLINE_GAME */', () => output.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
    .replace('<!-- THIRD_PARTY -->', () => '<!-- Three.js license\n' + license + '-->');
  await writeFile(new URL(filename, root), html, 'utf8');
}
await Promise.all([
  bundle('src/shell.html','src/main.js','index.html'),
  bundle('src/modelRoom.html','src/modelRoom.js','机体展台.html'),
  bundle('src/enemyHangar.html','src/enemyHangar.js','敌机识别册.html'),
  exportModel(root),
]);
console.log('Built the offline cockpit, two model viewers, three GULL loadouts and seven opponents.');
