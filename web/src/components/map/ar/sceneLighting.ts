import * as THREE from 'three';
import { sportsEmission } from '@/components/map3d/sportsLighting';
import type { CampusArMode } from '@/lib/campus-ar';

/** Native viewers use camera lighting; approximate the web scene with detached PBR colors. */
export function bakeSceneLighting(scene: THREE.Group, mode: CampusArMode) {
  const seen=new Set<THREE.Material>();
  const groundMaps=new Map<THREE.Texture,THREE.Texture>();
  const tint=new THREE.Color(mode==='night'?'#8797bc':'#ffe3ca');
  scene.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    for(const mat of Array.isArray(object.material)?object.material:[object.material]){
      if(!(mat instanceof THREE.MeshStandardMaterial)||seen.has(mat))continue;
      seen.add(mat);
      if(mode!=='day')mat.color.multiply(tint).multiplyScalar(mode==='night'?0.32:0.95);
      // A day window map must not emit white; keep night windows and lamps.
      if(mat.emissiveIntensity===0){mat.emissive.set(0);mat.emissiveMap=null;}
      if(mode==='night' && mat.userData.arBuildingRole==='campus-ground' && mat.map?.image instanceof HTMLCanvasElement) {
        let emission=groundMaps.get(mat.map);if(!emission){emission=sportsEmission(mat.map);groundMaps.set(mat.map,emission);}
        mat.emissiveMap=emission;mat.emissive.set(0xffffff);mat.emissiveIntensity=1.7;
      }
      if(mode==='night' && mat.userData.arBuildingRole==='residence-window' && mat.emissiveMap) {
        mat.emissive.set(0xffffff);mat.emissiveIntensity=4.5;
      }
      if(mode==='night' && mat.normalMap && mat.opacity<1) {mat.normalMap=null;mat.roughness=0.6;mat.metalness=0;}
      mat.needsUpdate=true;
    }
  });
}
