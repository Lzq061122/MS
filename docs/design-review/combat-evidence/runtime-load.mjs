// Observe file modules actually loaded when creating a native worker and resetting a Godot session.
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {relative} from 'node:path';
import fs from 'node:fs';
const root=fileURLToPath(new URL('../../../',import.meta.url)),seen=new Set();
registerHooks({load(url,context,next){
 if(url.startsWith('file:'))seen.add(relative(root,fileURLToPath(url)).replaceAll('\\','/'));
 return next(url,context);
}});
const {NativeFlight,config}=await import('./runtime.mjs');
const worker=new NativeFlight();
worker.reset(config);worker.advance({hold:true});
const modules=[...seen].filter(p=>p.startsWith('node_modules/')||p.startsWith('src/')||p.startsWith('tools/')).sort();
fs.writeFileSync(new URL('loaded-modules.json',import.meta.url),JSON.stringify(modules,null,2)+'\n');