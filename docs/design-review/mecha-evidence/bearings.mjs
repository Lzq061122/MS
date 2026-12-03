// Determine the direction perpendicular to each pair of circular end caps on the authored pin mesh.
import {Group,Vector3} from 'three';
import {writeFileSync} from 'node:fs';
import {Flight} from '../../../src/flight.js';
import {createAirframe} from '../../../src/airframe.js';
const f=new Flight(); f.mountEquipment('close','rifle',[]);
const hull=createAirframe(new Group(),f,{editable:true});
hull.setArmament({held:'rifle',loadout:'close'});hull.update(f);hull.root.updateMatrixWorld(true);
const result=[];
for(const [prefix,code,arm] of [['Left','L','left'],['Right','R','right']]){
  for(const [meshName,nodeName] of [[prefix+' elbow through-pin',arm+'ArmElbow'],[code+' 膝轴套',arm+'LegKnee']]){
    const mesh=hull.root.getObjectByName(meshName),node=hull.root.getObjectByName(nodeName),geometry=mesh.geometry;
    const attr=geometry.attributes.position, ix=geometry.index;
    const groups=[], vertices=new Set();
    const expected=new Vector3(1,0,0).transformDirection(node.matrixWorld);
    for(let i=0;i<(ix?.count??attr.count);i+=3){
      const pts=[0,1,2].map(j=>mesh.localToWorld(new Vector3().fromBufferAttribute(attr,ix?ix.getX(i+j):i+j)));
      const n=pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0]));
      const area=n.length()*.5;if(area<1e-9)continue;
      n.normalize();let group=groups.find(g=>Math.abs(g.n.dot(n))>.99995);
      if(!group){group={n,area:0,faces:0,planes:[]};groups.push(group);}
      group.area+=area;group.faces++;const d=group.n.dot(pts[0]); if(!group.planes.some(p=>Math.abs(p-d)<.0003))group.planes.push(d);
      for(const p of pts)vertices.add(p.toArray().map(v=>v.toFixed(6)).join(','));
    }
    groups.sort((a,b)=>b.area-a.area);
    const describe=g=>({normal:g.n.toArray(),area_m2:g.area,faces:g.faces,plane_count:g.planes.length,axis_error_deg:Math.acos(Math.min(1,Math.abs(expected.dot(g.n))))*180/Math.PI});
    const caps=groups[0];
    const probes=caps.planes.map(d=>[...vertices].map(s=>s.split(',').map(Number)).filter(p=>Math.abs(new Vector3(...p).dot(caps.n)-d)<.0001));
    result.push({probes,mesh:meshName,node:nodeName,expected:expected.toArray(),vertices:vertices.size,pair:describe(caps),alternatives:groups.slice(1,4).map(describe)});
  }
}
writeFileSync(new URL('bearings.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
for(const r of result)console.log(r.mesh,r.pair);
