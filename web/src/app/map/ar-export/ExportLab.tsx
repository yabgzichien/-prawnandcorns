'use client';

import { Canvas } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { CampusGeometry } from '@/components/map3d/CampusScene';
import { captureCampusGeometry } from '@/lib/campus-ar-snapshot';
import { bakeQuickLookVertexColors } from '@/components/map/ar/quickLookColors';
import { bakeQuickLookGroundMask } from '@/components/map/ar/quickLookGroundMask';
import { compensateQuickLookBuildingColors } from '@/components/map/ar/quickLookBuildingColors';
import { bakeSceneLighting } from '@/components/map/ar/sceneLighting';
import { MODES } from '@/components/map3d/atmosphere';
import type { CampusArMode } from '@/lib/campus-ar';
import { prepareUSDZTextures } from '@/components/map/ar/usdzTextures';

export default function ExportLab() {
  const source = useRef<THREE.Group>(null);
  const [mode,setMode] = useState<CampusArMode>('day');
  const [lite,setLite] = useState(true);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('Ready to capture after the campus appears.');
  async function capture(format: 'glb'|'usdz') {
    if (!source.current || busy) return;
    setBusy(true); setStatus('Capturing original campus geometry');
    let snapshot: THREE.Group | undefined;
    try {
      await new Promise(resolve=>setTimeout(resolve,50));
      const result=captureCampusGeometry(source.current); snapshot=result.scene;
      let bytes: ArrayBuffer | Uint8Array;
      if(format==='glb') { bakeSceneLighting(snapshot,mode); bytes=await new GLTFExporter().parseAsync(snapshot,{binary:true,maxTextureSize:2048}) as ArrayBuffer; }
      else { bakeQuickLookVertexColors(snapshot); bakeQuickLookGroundMask(snapshot); compensateQuickLookBuildingColors(snapshot); bakeSceneLighting(snapshot,mode); prepareUSDZTextures(snapshot); bytes=await new USDZExporter().parseAsync(snapshot,{maxTextureSize:2048}); }
      const blob=new Blob([bytes as ArrayBuffer | Uint8Array<ArrayBuffer>],{type:format==='glb'?'model/gltf-binary':'model/vnd.usdz+zip'});
      const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`compass-campus-detail-${mode}.${format}`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),15000);
      setStatus(JSON.stringify({...result.stats,bytes:blob.size,lite,mode}));
    } catch(e) { setStatus(`Error: ${e instanceof Error?e.message:String(e)}`); }
    finally { snapshot?.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.dispose(); for(const m of Array.isArray(object.material)?object.material:[object.material]) m.dispose();}}); setBusy(false); }
  }
  return <main className="p-4" data-export-scene={mode}><h1>Campus AR export lab (local only)</h1><p>Static scene geometry. No student data or route pins.</p><label>Scene <select aria-label="Scene" value={mode} disabled={busy} onChange={e=>setMode(e.target.value as CampusArMode)}>{(['day','sunset','night'] as const).map(m=><option key={m} value={m}>{m}</option>)}</select></label><label><input type="checkbox" checked={lite} disabled={busy} onChange={e=>setLite(e.target.checked)}/> Reduce foliage and ground texture density</label><div className="flex gap-3"><button disabled={busy} onClick={()=>void capture('glb')}>Export GLB</button><button disabled={busy} onClick={()=>void capture('usdz')}>Export USDZ</button></div><p role="status">{status}</p><div style={{height:600}}><Canvas camera={{position:[120,135,120],fov:40}} frameloop="demand" onCreated={({camera})=>camera.lookAt(0,0,0)}><hemisphereLight args={[MODES[mode].hemiSky,MODES[mode].hemiGround,MODES[mode].hemiIntensity]}/><directionalLight position={MODES[mode].sunPos} intensity={MODES[mode].sunIntensity} color={MODES[mode].sun}/> <group ref={source}><CampusGeometry mode={mode} lite={lite} brightNight/></group></Canvas></div></main>;
}
