import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Capture only the detached, static geometry; never modify the map or its textures.
export function captureCampusGeometry(source: THREE.Object3D, maxTriangles = 2_000_000) {
  const scene = new THREE.Group();
  const stats = { meshes: 0, instances: 0, triangles: 0, skipped: 0, outputMeshes: 0 };
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const batches = new Map<string, { parts: THREE.BufferGeometry[]; material: THREE.MeshStandardMaterial; vertices: number }>();
  const flush = (batch: typeof batches extends Map<string, infer T> ? T : never) => {
    if (!batch.parts.length) return;
    const merged = batch.parts.length === 1 ? batch.parts[0] : mergeGeometries(batch.parts, false);
    if (!merged) throw new Error('Cannot combine campus geometry');
    const compact = mergeVertices(merged, 1e-5);
    scene.add(new THREE.Mesh(compact, batch.material));
    if (!batch.parts.includes(merged)) merged.dispose();
    batch.parts.forEach(p => p.dispose()); batch.parts = []; batch.vertices = 0;
    stats.outputMeshes++;
  };
  source.updateWorldMatrix(true, true);
  try {
    source.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh) || object instanceof THREE.SkinnedMesh || object.userData.arSkipGlow) return;
      const geometry = object.geometry;
      const pos = geometry.getAttribute('position');
      if (!pos) return;
      const input = Array.isArray(object.material) ? object.material : [object.material];
      if (input.every(m => !m.visible || m.opacity < 0.01 || !(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshLambertMaterial))) { stats.skipped++; return; }
      const count = object instanceof THREE.InstancedMesh ? object.count : 1;
      const triangles = Math.floor((geometry.index?.count ?? pos.count) / 3) * count;
      if (stats.triangles + triangles > maxTriangles) throw new Error(`Campus AR exceeds triangle budget (${maxTriangles})`);
      stats.triangles += triangles; stats.instances += count; stats.meshes++;
      const local = new THREE.Matrix4(), transform = new THREE.Matrix4(), tint = new THREE.Color();
      for (let i=0;i<count;i++) {
        transform.copy(object.matrixWorld); tint.set(0xffffff);
        if (object instanceof THREE.InstancedMesh) { object.getMatrixAt(i,local); transform.multiply(local); if(object.instanceColor) object.getColorAt(i,tint); }
        const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
        g.applyMatrix4(transform);
        const positions = g.getAttribute('position');
        for (const key of Object.keys(g.attributes)) if (!['position','normal','uv','color'].includes(key) || g.getAttribute(key).count !== positions.count) g.deleteAttribute(key);
        if(!g.getAttribute('normal')) g.computeVertexNormals();
        const originalColors = g.getAttribute('color');
        if (originalColors || (object instanceof THREE.InstancedMesh && object.instanceColor)) {
          const color = new Float32Array(positions.count * 3);
          for(let v=0;v<positions.count;v++) { color[v*3]=(originalColors?.getX(v)??1)*tint.r; color[v*3+1]=(originalColors?.getY(v)??1)*tint.g; color[v*3+2]=(originalColors?.getZ(v)??1)*tint.b; }
          g.setAttribute('color',new THREE.BufferAttribute(color,3));
        }
        const output = input.map(m => {
          const role = object.userData.arBuildingRole;
          const key = `${m.uuid}:${!!g.getAttribute('color')}:${role ?? ""}`;
          const existing = materials.get(key); if(existing) return existing;
          const mat = m instanceof THREE.MeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial({color:m.color,map:m.map,opacity:m.opacity,transparent:m.transparent,side:m.side,alphaTest:m.alphaTest,roughness:0.9});
          mat.vertexColors=!!g.getAttribute('color'); mat.envMap=null;
          mat.userData.arBuildingRole=role;
          materials.set(key,mat); return mat;
        });
        if (output.length !== 1) {
          // Export visible face groups separately (e.g. the slab's deliberately hidden top).
          for (const group of g.groups) {
            const idx=group.materialIndex ?? 0;
            if (!input[idx]?.visible || input[idx].opacity < 0.01) continue;
            const part=new THREE.BufferGeometry();
            for(const name of Object.keys(g.attributes)) {
              const a=g.getAttribute(name); const values=new Float32Array(group.count*a.itemSize);
              for(let v=0;v<group.count;v++) for(let c=0;c<a.itemSize;c++) values[v*a.itemSize+c]=a.getComponent(group.start+v,c);
              part.setAttribute(name,new THREE.BufferAttribute(values,a.itemSize));
            }
            scene.add(new THREE.Mesh(part,output[idx])); stats.outputMeshes++;
          }
          g.dispose(); continue;
        }
        g.clearGroups();
        const key = `${output[0].uuid}:${Object.keys(g.attributes).sort().map(k=>`${k}:${g.getAttribute(k).itemSize}`).join(',')}`;
        let batch=batches.get(key); if(!batch) { batch={parts:[],material:output[0],vertices:0}; batches.set(key,batch); }
        if(batch.vertices+positions.count>90_000) flush(batch);
        batch.parts.push(g); batch.vertices+=positions.count;
      }
    });
    for (const batch of batches.values()) flush(batch);
    const bounds = new THREE.Box3().setFromObject(scene);
    const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    const scale = 0.78 / Math.max(size.x,size.z);
    if (!Number.isFinite(scale) || scale<=0) throw new Error('Invalid campus snapshot bounds');
    scene.scale.setScalar(scale); scene.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale); scene.updateMatrixWorld(true);
    return {scene,stats};
  } catch (error) {
    for (const batch of batches.values()) batch.parts.forEach(g=>g.dispose());
    scene.traverse(o=>{if(o instanceof THREE.Mesh) o.geometry.dispose();});
    for (const mat of materials.values()) mat.dispose();
    throw error;
  }
}
