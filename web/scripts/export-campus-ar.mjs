// Static tabletop model derived from Compass map geometry, not a live route or interior view.
// Data copyright OpenStreetMap contributors (ODbL); see map3d/campusData.ts and dorms.ts.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import ts from 'typescript';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
const cache = new Map();
function load(path) {
  const file = path.endsWith('.ts') ? path : `${path}.ts`;
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = { exports: {} }; cache.set(file, loaded);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  new Function('require', 'module', 'exports', outputText)(name => {
    if (!name.startsWith('.')) throw new Error(`Unexpected dependency: ${name}`);
    return load(resolve(dirname(file), name));
  }, loaded, loaded.exports);
  return loaded.exports;
}
const geo = load(resolve(web, 'src/components/map3d/geo.ts'));
const { DORMS_M } = load(resolve(web, 'src/components/map3d/dorms.ts'));
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(result => { this.result = `data:${blob.type};base64,${Buffer.from(result).toString('base64')}`; this.onloadend?.(); }); }
};
const scene = new THREE.Scene();
const root = new THREE.Group(); scene.add(root);
const buckets = new Map();
function add(geometry, color, x=0, y=0, z=0, angle=0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.rotateY(angle); g.translate(x,y,z);
  if (!buckets.has(color)) buckets.set(color, []);
  buckets.get(color).push(g);
}
function box(x,y,z,w,h,d,color,angle=0) { add(new THREE.BoxGeometry(w,h,d),color,x,y,z,angle); }
function footprint(points, y, h, color) {
  const shape = new THREE.Shape(points.map(([x,z]) => new THREE.Vector2(x,-z)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}); g.rotateX(-Math.PI/2);
  add(g,color,0,y,0);
}
function path(points, width, height, color) {
  for(let i=1;i<points.length;i++) {
    const [x,z]=points[i-1], [a,b]=points[i], dx=a-x,dz=b-z;
    const length=Math.hypot(dx,dz); if(length<0.001) continue;
    box((x+a)/2,height,(z+b)/2,length,0.04,width,color,-Math.atan2(dz,dx));
  }
}
const { EXTENT, GROUND, toWorld, PARK, LAKE, DORM_LAND, FOOTPATHS, BLOCKS, B1_PLACE, DOME_PLACE, TRACK, SPORTS, BRIDGE, fromReal, UNITS_PER_M }=geo;
const dorms=Object.entries(DORMS_M).map(([name,dorm])=>[name,dorm.outline.map(p=>fromReal(...p))]);
const corners=[[-EXTENT.x,-EXTENT.z],[EXTENT.x,EXTENT.z],...dorms.flatMap(([,p])=>p),...DORM_LAND];
const minX=Math.min(...corners.map(p=>p[0]))-1, maxX=Math.max(...corners.map(p=>p[0]))+1;
const minZ=Math.min(...corners.map(p=>p[1]))-1, maxZ=Math.max(...corners.map(p=>p[1]))+1;
const cx=(minX+maxX)/2, cz=(minZ+maxZ)/2;
box(cx,-0.4,cz,maxX-minX,0.8,maxZ-minZ,'#496640');
footprint(GROUND.base.map(toWorld),0,0.04,'#a1af78');
footprint(DORM_LAND,0.04,0.04,'#91a87b');
footprint(PARK,0.05,0.04,'#83a06f');
footprint(LAKE,0.1,0.04,'#418eaa');
FOOTPATHS.forEach(p=>path(p,0.4,0.16,'#d79b77'));
path(BRIDGE,0.75,0.28,'#ead7b7');
for(const block of BLOCKS) {
  const [x,z]=block.pos, h=block.name==='A3'?5:3;
  box(x,h/2+0.12,z,block.hx*1.85,h,block.hz*1.85,'#e6d4b8',block.rotY);
  box(x,h+0.24,z,block.hx*2,0.24,block.hz*2,'#aa5147',block.rotY);
}
const [bx,bz]=B1_PLACE.pos;
box(bx,1.55,bz,B1_PLACE.hx*2,3,B1_PLACE.hz*2,'#c8c2b6',B1_PLACE.rotY);
const [dx,dz]=DOME_PLACE.pos;
add(new THREE.SphereGeometry(2,24,12,0,Math.PI*2,0,Math.PI/2),'#a7c3d2',dx,0.25,dz);
for(const [name,outline] of dorms) {
  const h=(name==='Canteen D6'?10:name==='LY3'?10:name.startsWith('LY')?55:22)*UNITS_PER_M;
  footprint(outline,0.09,h,'#ede3cf'); footprint(outline,h+0.09,0.18,name==='Canteen D6'?'#e9e9e6':'#b26555');
}
const [tx,tz]=toWorld(TRACK.center);
const track=new THREE.CircleGeometry(1,64); track.rotateX(-Math.PI/2); track.scale(TRACK.length/2,1,TRACK.width/2); add(track,'#b94f48',tx,0.2,tz);
box(tx,0.21,tz,TRACK.length*0.62,0.025,TRACK.width*0.64,'#648f58');
for(const sport of SPORTS) box((sport.x[0]+sport.x[1])/2,0.18,(sport.z[0]+sport.z[1])/2,Math.abs(sport.x[1]-sport.x[0]),0.06,Math.abs(sport.z[1]-sport.z[0]),'#688598');
for(const [color,parts] of buckets) {
  const geometry=mergeGeometries(parts,false); if(!geometry) throw new Error(`Geometry merge failed: ${color}`);
  root.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:0.9}))); parts.forEach(p=>p.dispose());
}
const scale=0.78/Math.max(maxX-minX,maxZ-minZ);
root.scale.setScalar(scale); root.position.set(-cx*scale,0.8*scale,-cz*scale); scene.updateMatrixWorld(true);
const bounds=new THREE.Box3().setFromObject(root);
if (![...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite)) throw new Error('Invalid campus bounds');
const output=resolve(web,'public/ar'); mkdirSync(output,{recursive:true});
const glb=await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true});
const usdz=await new USDZExporter().parseAsync(scene);
writeFileSync(resolve(output,'compass-campus.glb'),Buffer.from(glb)); writeFileSync(resolve(output,'compass-campus.usdz'),Buffer.from(usdz));
console.log({glb:glb.byteLength,usdz:usdz.byteLength,dimensions:bounds.getSize(new THREE.Vector3()).toArray(),meshes:root.children.length});
