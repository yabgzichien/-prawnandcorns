/** Frame a selected area from its actual extent, with room for orientation. */
export function inspectionDistance(shape: readonly (readonly number[])[]): number {
  if (!shape.length) return 12;
  const xs = shape.map(p => p[0]), zs = shape.map(p => p[1]);
  const span = Math.max(Math.max(...xs)-Math.min(...xs), Math.max(...zs)-Math.min(...zs));
  return Number.isFinite(span) ? Math.max(4.5, Math.min(90, span * 2.7)) : 12;
}
