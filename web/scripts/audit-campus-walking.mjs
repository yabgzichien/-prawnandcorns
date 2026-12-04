// Run with node --experimental-strip-types scripts/audit-campus-walking.mjs.
// Read-only audit of the bundled demo map. No location or network access.
import { PLACES, footprintOf, placeCenter } from '../src/lib/data/campus.ts';
import { distance, project, resolveWalkStop, routeWalk } from '../src/lib/navigation/route.ts';

const origin = resolveWalkStop('A3');
if (!origin) throw new Error('Missing audit origin A3');
const source = { kind: 'waypoint', stop: origin.stop };
const rows = PLACES.map(place => {
  const dest = resolveWalkStop(place.id);
  if (!dest) return { id: place.id, coverage: 'unmapped', approachMetres: null, routeMetres: null };
  const polygon = footprintOf(place);
  const approachMetres = polygon
    ? Math.min(...polygon.map((a, i) => distance(dest.stop.point, project(dest.stop.point, a, polygon[(i + 1) % polygon.length]))))
    : distance(dest.stop.point, placeCenter(place));
  const walk = routeWalk(source, dest, 0);
  const preview = walk.ok ? null : routeWalk(source, dest, 0, true);
  return { id: place.id, coverage: walk.ok ? 'mapped-path' : preview?.ok ? 'road-preview' : 'disconnected',
    approachMetres: Math.round(approachMetres * 10) / 10,
    routeMetres: walk.ok ? Math.round(walk.route.metres) : preview?.ok ? Math.round(preview.route.metres) : null };
});
const counts = Object.fromEntries(['mapped-path', 'road-preview', 'disconnected', 'unmapped'].map(key => [key, rows.filter(row => row.coverage === key).length]));
console.log(JSON.stringify({ origin: 'A3 mapped outdoor stop', total: rows.length, counts, rows }, null, 2));
