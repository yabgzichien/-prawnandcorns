import * as THREE from "three";

/** AR Quick Look ignores USDZ primvars:displayColor in many iOS versions.
 * Encode snapshot vertex colours as real PBR base-colour textures instead.
 * The glTF snapshot and original CampusScene are never mutated.
 */
export type QuickLookColorReport = {
  meshesConverted: number;
  paletteTextures: number;
  verticesConverted: number;
  mapTintApproximation: number;
  mixedColourFaces: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Three.js vertex colours are Linear-sRGB. Canvas RGB pixels are sRGB. */
function srgb8(value: number): number {
  const v = clamp01(value);
  const encoded = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(clamp01(encoded) * 255);
}

function keyFor(r: number, g: number, b: number) {
  return `${srgb8(r)},${srgb8(g)},${srgb8(b)}`;
}

export function bakeQuickLookVertexColors(scene: THREE.Group): QuickLookColorReport {
  const report: QuickLookColorReport = {
    meshesConverted: 0,
    paletteTextures: 0,
    verticesConverted: 0,
    mapTintApproximation: 0,
    mixedColourFaces: 0,
  };

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry;
    const attribute = geometry.getAttribute("color");
    if (!attribute || !(object.material instanceof THREE.MeshStandardMaterial)) return;

    // The static optimizer reuses a material across several mesh chunks.
    // A palette belongs to its own geometry: never overwrite another mesh's
    // material map or the original snapshot's material.
    const material = object.material.clone();
    object.material = material;
    const count = attribute.count;
    const palette = new Map<string, number>();
    const colors: [number, number, number][] = [];
    const indices: number[] = new Array(count);

    for (let i = 0; i < count; i++) {
      const key = keyFor(attribute.getX(i), attribute.getY(i), attribute.getZ(i));
      let id = palette.get(key);
      if (id === undefined) {
        id = colors.length;
        palette.set(key, id);
        colors.push(key.split(",").map(Number) as [number, number, number]);
      }
      indices[i] = id;
    }

    const geometryIndex = geometry.index;
    const faceVertexCount = geometryIndex?.count ?? count;
    for (let i = 0; i + 2 < faceVertexCount; i += 3) {
      const a = geometryIndex?.getX(i) ?? i;
      const b = geometryIndex?.getX(i + 1) ?? i + 1;
      const c = geometryIndex?.getX(i + 2) ?? i + 2;
      if (indices[a] !== indices[b] || indices[b] !== indices[c]) report.mixedColourFaces++;
    }

    if (material.map) {
      if (material.userData?.arBuildingRole === "main-wall-courtyard") {
        // GableBlock geo.walls uses vertexColors solely to darken the inner
        // courtyard while outer walls are (1,1,1). Averaging all vertices (~0.426)
        // would unevenly darken A1/A2/A4/A5 outer walls relative to towers/A3.
        // Keep base color at 1.0 so AR building compensation applies uniformly.
      } else {
        // A small number of existing textured parts also have vertex tints.
        // Preserve their authored UVs and albedo map instead of overwriting it.
        // Without a second UV texture blend in Quick Look we approximate the
        // colour multiplier using the average tint of the mesh.
        const average = new THREE.Color(0, 0, 0);
        for (let i = 0; i < count; i++) {
          average.r += attribute.getX(i);
          average.g += attribute.getY(i);
          average.b += attribute.getZ(i);
        }
        average.multiplyScalar(1 / count);
        material.color.multiply(average);
        report.mapTintApproximation++;
      }
    } else {
      // A horizontal strip avoids Y-flip ambiguity between Canvas and USDZ.
      // Repeating each colour across four pixels keeps the sample stable.
      const width = Math.max(4, colors.length * 4);
      if (width > 8192) throw new Error("Too many colour samples for USDZ palette");
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = 4;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas2D unavailable for USDZ colour baking");
      for (let i = 0; i < colors.length; i++) {
        const [r, g, b] = colors[i];
        context.fillStyle = `rgb(${r}, ${g}, ${b})`;
        context.fillRect(i * 4, 0, 4, 4);
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      material.map = texture;

      const uv = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) {
        uv[i * 2] = (indices[i] * 4 + 2) / width;
        uv[i * 2 + 1] = 0.5;
      }
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      report.paletteTextures++;
    }

    geometry.deleteAttribute("color");
    material.vertexColors = false;
    material.needsUpdate = true;
    report.meshesConverted++;
    report.verticesConverted += count;
  });

  return report;
}
