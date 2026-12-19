import * as THREE from "three";

export type BuildingColorRole =
  | "main-wall"
  | "main-wall-courtyard"
  | "main-trim"
  | "main-stone"
  | "b1-solid";

export type BuildingColorCompensationConfig = {
  wallScale: [number, number, number];
  wallRoughnessMin: number;
  trimScale: [number, number, number];
  trimRoughnessMin: number;
  stoneScale: [number, number, number];
  stoneRoughnessMin: number;
  b1SolidScale: [number, number, number];
  b1SolidRoughnessMin: number;
};

/**
 * Apple AR Quick Look renders under real-world camera IBL + ACES-style tone
 * mapping without the web map's N8AO, shadow maps or NeutralToneMapping.
 * High-albedo warm beige walls (#e8dcc6, linear ~0.81) and cream trim (#f4efe4,
 * linear ~0.90) blow out toward pure white there.
 *
 * These linear multipliers apply ONLY to detached AR export materials tagged
 * with `userData.arBuildingRole` (main campus buildings A1-A5 and B1), leaving
 * red roofs, windows, lake, roads, grass and Funfair untouched.
 */
export const DEFAULT_BUILDING_COLOR_COMPENSATION: BuildingColorCompensationConfig = {
  wallScale: [0.68, 0.65, 0.58],
  wallRoughnessMin: 0.9,
  trimScale: [0.78, 0.76, 0.72],
  trimRoughnessMin: 0.88,
  stoneScale: [0.74, 0.71, 0.66],
  stoneRoughnessMin: 0.92,
  b1SolidScale: [0.84, 0.82, 0.78],
  b1SolidRoughnessMin: 0.88,
};

export type BuildingColorReport = {
  materialsCompensated: number;
  byRole: Record<BuildingColorRole, number>;
};

function compensationFor(
  role: unknown,
  config: BuildingColorCompensationConfig,
): { role: BuildingColorRole; scale: [number, number, number]; roughnessMin: number } | null {
  switch (role) {
    case "main-wall":
    case "main-wall-courtyard":
      return { role, scale: config.wallScale, roughnessMin: config.wallRoughnessMin };
    case "main-trim":
      return { role, scale: config.trimScale, roughnessMin: config.trimRoughnessMin };
    case "main-stone":
      return { role, scale: config.stoneScale, roughnessMin: config.stoneRoughnessMin };
    case "b1-solid":
      return { role, scale: config.b1SolidScale, roughnessMin: config.b1SolidRoughnessMin };
    default:
      return null;
  }
}

export function compensateQuickLookBuildingColors(
  scene: THREE.Group,
  config: BuildingColorCompensationConfig = DEFAULT_BUILDING_COLOR_COMPENSATION,
): BuildingColorReport {
  const report: BuildingColorReport = {
    materialsCompensated: 0,
    byRole: {
      "main-wall": 0,
      "main-wall-courtyard": 0,
      "main-trim": 0,
      "main-stone": 0,
      "b1-solid": 0,
    },
  };
  const seen = new Set<THREE.MeshStandardMaterial>();

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial) || seen.has(material)) continue;
      seen.add(material);

      const comp = compensationFor(material.userData?.arBuildingRole, config);
      if (!comp) continue;

      const [sr, sg, sb] = comp.scale;
      material.color.setRGB(material.color.r * sr, material.color.g * sg, material.color.b * sb);
      material.roughness = Math.max(material.roughness, comp.roughnessMin);
      material.needsUpdate = true;

      report.materialsCompensated++;
      report.byRole[comp.role]++;
    }
  });

  return report;
}
