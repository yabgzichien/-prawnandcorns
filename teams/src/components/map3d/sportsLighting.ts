import * as THREE from 'three';
import { EXTENT, SPORTS, TRACK, TRACK_LIGHTS_M, trackToWorld } from './geo';

// The native viewer does not reliably illuminate surrounding geometry with point lights.
// Bake a broad, color-preserving floodlight footprint into the campus ground's emission texture.
export function sportsEmission(map: THREE.Texture) {
  const source = map.image as HTMLCanvasElement;
  const canvas = document.createElement('canvas');
  const scale=Math.min(1,1440/Math.max(source.width,source.height));
  canvas.width=Math.round(source.width*scale); canvas.height=Math.round(source.height*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const [cx,cz]=trackToWorld(0,0);
  const poles=TRACK_LIGHTS_M.map(([x,y])=>trackToWorld(x,y));
  const radX=TRACK.length*0.58,radZ=TRACK.width*0.8;
  const courts=SPORTS.map(b=>({x:(b.x[0]+b.x[1])/2,z:(b.z[0]+b.z[1])/2,rx:Math.abs(b.x[1]-b.x[0])/2+0.8,rz:Math.abs(b.z[1]-b.z[0])/2+0.8}));
  for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
    const wx=(x+0.5)/canvas.width*2*EXTENT.x-EXTENT.x;
    const wz=(y+0.5)/canvas.height*2*EXTENT.z-EXTENT.z;
    const q=((wx-cx)/radX)**2+((wz-cz)/radZ)**2;
    let light=0.95*Math.exp(-2*q);
    for(const [px,pz] of poles)light+=0.28*Math.exp(-((wx-px)**2+(wz-pz)**2)/18);
    for(const court of courts) {
      const q=((wx-court.x)/court.rx)**2+((wz-court.z)/court.rz)**2;
      light=Math.max(light,0.94*Math.exp(-0.38*q*q));
    }
    const f=Math.min(0.95,light)*pixels.data[(y*canvas.width+x)*4+3]/255;
    const i=(y*canvas.width+x)*4;
    pixels.data[i]=Math.round(pixels.data[i]*f);
    pixels.data[i+1]=Math.round(pixels.data[i+1]*f*0.96);
    pixels.data[i+2]=Math.round(pixels.data[i+2]*f*0.85);
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=map.flipY;
  return tex;
}
