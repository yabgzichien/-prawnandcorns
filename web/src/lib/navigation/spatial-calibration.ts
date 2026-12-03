export type SpatialPoint = { x: number; y: number; z: number };

export type SpatialCalibration = {
  origin: SpatialPoint;
  direction: SpatialPoint;
  length: number;
};

/** Two observed points in the same local XR reference space. Not geographic localization. */
export function calibrateSpatialLine(start: SpatialPoint, end: SpatialPoint): SpatialCalibration | null {
  if (![start.x, start.y, start.z, end.x, end.y, end.z].every(Number.isFinite)) return null;
  const dx = end.x - start.x, dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  if (length < 1 || length > 5 || Math.abs(end.y - start.y) > 0.15) return null;
  return { origin: { ...start }, direction: { x: dx / length, y: 0, z: dz / length }, length };
}

export function spatialMarkers(calibration: SpatialCalibration): SpatialPoint[] {
  // Do not extend beyond the observed second point.
  const count = Math.max(1, Math.floor(calibration.length / 0.6));
  return Array.from({ length: count }, (_, i) => {
    const along = (i + 0.5) * calibration.length / count;
    const { origin, direction } = calibration;
    return { x: origin.x + direction.x * along, y: origin.y + 0.025, z: origin.z + direction.z * along };
  });
}

export function isHorizontalSurface(matrix: ArrayLike<number>): boolean {
  return Number.isFinite(matrix[5]) && matrix[5] >= 0.93;
}
