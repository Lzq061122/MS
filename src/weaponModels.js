import { Group } from 'three';
import { readBlenderMeshes } from './blenderMeshes.js';
import models from './generated/weaponBlender.js';
import serviceSkins from './generated/gullWeaponSkin.js';
import { FUNNEL_EMITTER, RACK_MOUNT } from './armamentLayout.js';
import { GULL_SCALE } from './gullFrame.js';

export const muzzlePoints = {
  rifle:[0,.10,-3.07], saber:[0,.08,-.79], hammer:[0,.07,-.95], bazooka:[0,.14,-3.55]
};

// The authored equipment faces +Z. Seat the rigid shell at the simulated exit.
function fit(parent, asset, source, target, size, keep = () => true) {
  const art = readBlenderMeshes(serviceSkins[asset] ?? models[asset]);
  art.name = 'Blender-' + asset;
  for (const part of [...art.children]) if (!keep(part.name)) part.removeFromParent();
  art.rotation.y = Math.PI;
  art.scale.setScalar(size);
  art.position.set(target[0] + size*source[0], target[1] - size*source[1], target[2] + size*source[2]);
  parent.add(art);
  return art;
}

export function mountRangefinder(receiver) {
  receiver.clear();
  fit(receiver, 'rangefinder', [0,.11,1.35], [0,0,-1.38*GULL_SCALE], .82*GULL_SCALE, name => !/握柄|左手支撑/.test(name));
}

export function mountWeapon(module, id) {
  const heads = /可换防撞触头|多面碰撞头|头部交换接口|校验色块/;
  if (id === 'hammer') {
    fit(module, id, [0,.04,.68], muzzlePoints.hammer, .72, name => !heads.test(name) && !/^回收索|^回收柄/.test(name));
    const head = new Group();
    head.name = 'hammerHead';
    module.add(head);
    const headArt=fit(head, id, [0,-.04,2.01], [0,0,0], .8, name => heads.test(name));
    const finishes=new Map();
    for(const piece of headArt.children) {
      if(!piece.name.includes('根套') && !piece.name.startsWith('校验色块')) continue;
      piece.traverse(mesh=>{
        if(!mesh.isMesh) return;
        const source=mesh.material;
        if(!finishes.has(source)) {
          const paint=source.clone();
          const collar=piece.name.includes('根套');
          const markerColor=source.name==='orange' ? 0xf7ad51 : 0xf1e1bd;
          paint.color.setHex(collar ? 0xb9b3a4 : markerColor);
          paint.metalness=collar ? .55 : .18;
          paint.roughness=.46;
          paint.emissive.copy(paint.color).multiplyScalar(collar ? .08 : .19);
          finishes.set(source,paint);
        }
        mesh.material=finishes.get(source);
      });
    }
    return head;
  }
  const datums = { rifle:[0,.023,2.40265], bazooka:[0,.063,3.52362], saber:[0,.12,.48783] };
  const scales = { rifle:.90, bazooka:.78, saber:.80 };
  const art=fit(module,id,datums[id],muzzlePoints[id],scales[id],name=>!/^(独立右手握把|装机参考 )/.test(name));
  if(id==='bazooka'){
    // Upper hinge follows the actual refill cycle. The rear load cell and outlet stay seated.
    for(const sign of [-1,1]){
      const side=sign<0?'L':'R', pivot=new Group();
      pivot.name='cassetteHinge'+side;
      pivot.position.set(-sign*.295/.78,(.445-art.position.y)/.78,(.83+art.position.z)/.78);
      art.add(pivot);
      for(const name of ['Hinged service door','Cartridge access inset','Cartridge service plate','Cartridge door latch']){
        const leaf=art.getObjectByName(name+' '+side);
        leaf.position.sub(pivot.position);
        pivot.add(leaf);
      }
    }
  }
}

export function mountRack(group, id) {
  const art = readBlenderMeshes(models[id]);
  art.name = 'Blender-' + id;
  art.scale.setScalar(GULL_SCALE);
  art.position.fromArray(RACK_MOUNT);
  group.add(art);
}

export function mountRelay(group, index) {
  const art = fit(group, 'funnel', [0,.13,.67045], FUNNEL_EMITTER, .68*GULL_SCALE);
  const wings = [-1,1].map(side => {
    const pivot = new Group();
    pivot.name = 'relay' + (index + 1) + (side < 0 ? 'PortWing' : 'StarboardWing');
    // Pivot in the asset's own axes. Each folding wing turns with its fins.
    pivot.position.set(side*.21,.14,-.05);
    const pieces = art.children.filter(p => /翼片与内侧|可拆散热/.test(p.name) && Math.sign(p.position.x) === side);
    art.add(pivot);
    for (const piece of pieces) {
      pivot.add(piece);
      piece.position.sub(pivot.position);
    }
    return pivot;
  });
  return wings;
}
