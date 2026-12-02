import * as THREE from "three";

type TextureKey =
  | "map" | "emissiveMap" | "normalMap" | "roughnessMap" | "metalnessMap"
  | "aoMap" | "alphaMap" | "bumpMap" | "displacementMap";

const KEYS: TextureKey[] = [
  "map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap",
  "aoMap", "alphaMap", "bumpMap", "displacementMap",
];

function imageIsDrawable(image: unknown) {
  return (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement)
    || (typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement)
    || (typeof OffscreenCanvas !== "undefined" && image instanceof OffscreenCanvas)
    || (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap);
}

/** USDZExporter cannot use DataTexture's {data, width, height} as an image. */
export function dataImageToRgba(image: { data: ArrayLike<number>; width: number; height: number }, channels: number) {
  const { data, width, height } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width * height > 4096 * 4096) {
    throw new Error("Unsupported AR texture dimensions");
  }
  const count = width * height;
  if (![1, 2, 3, 4].includes(channels) || data.length < count * channels) {
    throw new Error("Unsupported AR texture channels");
  }
  const rgba = new Uint8ClampedArray(count * 4);
  const floating = data instanceof Float32Array || data instanceof Float64Array;
  for (let i = 0; i < count; i++) {
    const read = (channel: number) => {
      const value = Number(data[i * channels + Math.min(channel, channels - 1)]);
      return Math.max(0, Math.min(255, Math.round(floating ? value * 255 : value)));
    };
    if (channels === 1) {
      rgba[i * 4] = read(0);
      rgba[i * 4 + 1] = read(0);
      rgba[i * 4 + 2] = read(0);
      rgba[i * 4 + 3] = 255;
    } else {
      rgba[i * 4] = read(0);
      rgba[i * 4 + 1] = read(1);
      rgba[i * 4 + 2] = channels > 2 ? read(2) : read(0);
      rgba[i * 4 + 3] = channels === 4 ? read(3) : 255;
    }
  }
  return rgba;
}

export type USDZTextureReport = {
  convertedDataTextures: number;
  unsupportedTextures: number;
  normalMapsStandardised: number;
  affectedSlots: string[];
};

/**
 * Works on a detached snapshot only. Never touch the original CampusScene
 * materials. USDZ export must not crash because one texture is a DataTexture.
 */
export function prepareUSDZTextures(scene: THREE.Group): USDZTextureReport {
  const report: USDZTextureReport = { convertedDataTextures: 0, unsupportedTextures: 0, normalMapsStandardised: 0, affectedSlots: [] };
  const converted = new WeakMap<THREE.Texture, THREE.Texture | null>();
  const seenMaterials = new Set<THREE.Material>();

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial) || seenMaterials.has(material)) continue;
      seenMaterials.add(material);
      for (const key of KEYS) {
        const texture = material[key];
        if (!texture || imageIsDrawable(texture.image)) continue;
        let replacement = converted.get(texture);
        if (replacement === undefined) {
          const image = texture.image as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
          const supportedData = image?.data && image.width && image.height
            && texture.type === THREE.UnsignedByteType;
          if (supportedData) {
            try {
              const channels = texture.format === THREE.RGBAFormat ? 4
                : texture.format === THREE.RGBFormat ? 3
                  : texture.format === THREE.RGFormat ? 2
                    : texture.format === THREE.RedFormat ? 1 : 0;
              const rgba = dataImageToRgba({
                data: image!.data!, width: image!.width!, height: image!.height!,
              }, channels);
              const canvas = document.createElement("canvas");
              canvas.width = image!.width!;
              canvas.height = image!.height!;
              const context = canvas.getContext("2d");
              if (!context) throw new Error("Canvas 2D unavailable for AR texture");
              const pixels = context.createImageData(canvas.width, canvas.height);
              pixels.data.set(rgba);
              context.putImageData(pixels, 0, 0);
              const copy = new THREE.CanvasTexture(canvas);
              copy.flipY = texture.flipY;
              copy.colorSpace = texture.colorSpace;
              copy.wrapS = texture.wrapS;
              copy.wrapT = texture.wrapT;
              copy.repeat.copy(texture.repeat);
              copy.offset.copy(texture.offset);
              copy.rotation = texture.rotation;
              copy.center.copy(texture.center);
              copy.channel = texture.channel;
              copy.userData = { ...texture.userData };
              replacement = copy;
              report.convertedDataTextures++;
            } catch {
              replacement = null;
            }
          } else replacement = null;
          converted.set(texture, replacement);
        }
        material[key] = replacement;
        material.needsUpdate = true;
        report.affectedSlots.push(key);
        if (!replacement) report.unsupportedTextures++;
      }
      // Three's USDZExporter encodes normalScale as UVTexture scale=(2*s,2*s,2,1).
      // Apple's ARKit validation requires exactly (2,2,2,1). The original
      // preview material is never mutated, only this detached export copy.
      if (material.normalMap && material.normalScale.x !== 1) {
        material.normalScale.set(1, 1);
        report.normalMapsStandardised++;
      }
    }
  });
  return report;
}
