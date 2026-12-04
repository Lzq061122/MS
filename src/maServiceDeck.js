import {Mesh,MeshStandardMaterial,Shape,ExtrudeGeometry,BoxGeometry} from 'three';

// Paired heat-exchanger skirts follow the existing low hull and leave the moving pincers clear.
export function installMaDeck(root){
  const plate=new MeshStandardMaterial({name:'Bastion ablative iron',color:0x536566,roughness:.56,metalness:.53});
  const rib=new MeshStandardMaterial({name:'Blacked heat exchanger',color:0x273335,roughness:.56,metalness:.78});
  for(const s of [-1,1]){
    const outline=new Shape();
    const stations=[[3.2,-4.8],[5.4,-4.2],[6.2,-2.6],[6.0,2.5],[4.9,4.0],[3.2,3.3]];
    stations.forEach(([x,z],i)=>i?outline.lineTo(s*x,-z):outline.moveTo(s*x,-z));outline.closePath();
    const cover=new Mesh(new ExtrudeGeometry(outline,{depth:.35,bevelEnabled:true,bevelThickness:.14,bevelSize:.14,bevelSegments:2}),plate);
    cover.name='Heat exchanger cover '+s;cover.rotation.x=-Math.PI/2;cover.position.y=1.35;root.add(cover);
    for(let k=0;k<5;k++){
      const fin=new Mesh(new BoxGeometry(1.18,.19,.16),rib);fin.name='Radiator vane '+s+' '+k;
      fin.position.set(s*4.85,1.90,-2.1+k*.65);fin.rotation.z=s*.07;root.add(fin);
    }
  }
}
