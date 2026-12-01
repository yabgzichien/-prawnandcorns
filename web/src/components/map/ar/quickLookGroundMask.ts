import * as THREE from 'three';

/** Bake the transformed basin mask into albedo alpha, preserving the ramp's own cutout. */
export function bakeQuickLookGroundMask(scene: THREE.Group) {
  let masksBaked = 0;
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
    const material = object.material;
    if (!(material.alphaMap instanceof THREE.DataTexture) || !(material.map instanceof THREE.CanvasTexture)) return;
    const mask = material.alphaMap.clone();
    mask.updateMatrix();
    const image = mask.image as {data: ArrayLike<number>; width: number; height: number};
    const source = material.map.image as HTMLCanvasElement;
    const scale = Math.min(1, 2048 / Math.max(source.width, source.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(source.width * scale); canvas.height = Math.round(source.height * scale);
    const ctx = canvas.getContext('2d', {willReadFrequently:true})!;
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
    const uv = new THREE.Vector2();
    const channels = mask.format === THREE.RGBAFormat ? 4 : mask.format === THREE.RGBFormat ? 3 : mask.format === THREE.RGFormat ? 2 : 1;
    for(let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
      uv.set((x+0.5)/canvas.width,1-(y+0.5)/canvas.height);
      mask.transformUv(uv);
      const mx=Math.max(0,Math.min(image.width-1,Math.floor(uv.x*image.width)));
      const my=Math.max(0,Math.min(image.height-1,Math.floor(uv.y*image.height)));
      const value=image.data[(my*image.width+mx)*channels];
      const alpha=(y*canvas.width+x)*4+3;
      pixels.data[alpha]=value>=128 && pixels.data[alpha]>=128 ? 255 : 0;
    }
    ctx.putImageData(pixels,0,0);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = material.map.colorSpace;
    map.flipY = material.map.flipY;
    const replacement = material.clone(); replacement.map=map; replacement.alphaMap=null; replacement.alphaTest=0.5; replacement.transparent=false;
    object.material=replacement; mask.dispose(); masksBaked++;
  });
  return {masksBaked};
}
