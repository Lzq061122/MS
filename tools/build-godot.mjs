import { copyFile, glob, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const assets = new URL('../godot/generated/', import.meta.url);
const modelStamp = new URL('.models-ready',assets);
const importStamp = new URL('../godot/.godot/gull-models-imported',import.meta.url);
const prepare = process.argv.includes('--prepare');

async function timestamp(url) {
  try { return (await stat(url)).mtimeMs; }
  catch (error) { if (error.code === 'ENOENT') return 0; throw error; }
}

async function needsBuild() {
  const built = await timestamp(modelStamp);
  if (!built || !await timestamp(new URL('nodes.json',assets))) return true;
  for await (const file of glob(['src/**/*.js','src/**/*.json','assets/forge/**/*','assets/fleet/*','assets/gull-refit/Gull-A.glb','tools/fit-gull-skin.mjs','assets/gull-weapons/*.png','tools/forge-textures.mjs','assets/audio/*.ogg','tools/*godot*.mjs','package-lock.json'],{cwd:root})) {
    if (await timestamp(new URL(file.replaceAll('\\','/'),root)) > built) return true;
  }
  return false;
}

if (!prepare || await needsBuild()) {
  const { buildGodotAssets } = await import('./godot-models.mjs');
  await buildGodotAssets(assets);
  const audio = new URL('../assets/audio/', import.meta.url);
  const output = new URL('audio/', assets);
  await mkdir(output, {recursive:true});
  for (const file of await readdir(audio)) if (file.endsWith('.ogg')) {
    await copyFile(new URL(file,audio),new URL(file,output));
  }
  await writeFile(modelStamp,'');
  console.log('Godot cockpit, range, opponent, airframe and audio assets built.');
}
if (prepare && (!await timestamp(new URL('imported/',importStamp)) ||
    await timestamp(importStamp) < await timestamp(modelStamp))) {
  const engine = spawnSync(process.env.GULL_GODOT || 'godot',
    ['--headless','--path',fileURLToPath(new URL('godot/',root)),'--editor','--import'],{stdio:'inherit'});
  if (engine.error) throw engine.error;
  if (engine.status !== 0) process.exit(engine.status ?? 1);
  await writeFile(importStamp,'');
}
