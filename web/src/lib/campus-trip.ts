import { PLACE_BY_ID, ROOM_BY_CODE, placeCenter, type Place } from "./data/campus.ts";
import { GEO, type EN } from "./data/campus-geo.ts";
import { FOOTBRIDGE_M } from "../components/map3d/campusData.ts";

export const LAKE_FOOTBRIDGE = FOOTBRIDGE_M;
export function isLakeBridgeSegment(a: readonly number[], b: readonly number[]): boolean {
  const eq = (p: readonly number[], q: readonly number[]) => p[0] === q[0] && p[1] === q[1];
  return (eq(a, LAKE_FOOTBRIDGE[0]) && eq(b, LAKE_FOOTBRIDGE[1])) || (eq(a, LAKE_FOOTBRIDGE[1]) && eq(b, LAKE_FOOTBRIDGE[0]));
}
/** The bridge is an existing mapped footpath, not a newly inferred shortcut. */
export function lakeBridgeIsMapped(): boolean {
  return GEO.paths.some(line => line.some((p,i) => i > 0 && isLakeBridgeSegment(line[i-1],p)));
}

export type TripStop = { code: string; place: Place; at: EN };
export type CampusTrip = { stops: [TripStop, TripStop, TripStop]; outbound: number; onward: number };
function stop(code: string | null): TripStop | null {
  if (!code || code.length > 32) return null;
  const key = code.trim().toUpperCase();
  const id = key === "D6" ? "CANTEEN" : key === "LIBRARY" ? "A3" : ROOM_BY_CODE[key]?.place ?? key;
  if (!Object.hasOwn(PLACE_BY_ID, id)) return null;
  const place = PLACE_BY_ID[id];
  return { code: key, place, at: placeCenter(place) };
}
export function campusTrip(from: string | null, via: string | null, to: string | null, outbound: string | null, onward: string | null): CampusTrip | null {
  const a = stop(from), b = stop(via), c = stop(to);
  const valid = (n: string | null) => n !== null && /^\d{1,3}$/.test(n) && Number(n) > 0 && Number(n) <= 180;
  if (!a || !b || !c || !valid(outbound) || !valid(onward)) return null;
  return { stops: [a, b, c], outbound: Number(outbound), onward: Number(onward) };
}
export function tripExtent(trip: CampusTrip): { center: EN; radius: number } {
  const xs = trip.stops.map(s => s.at[0]), ys = trip.stops.map(s => s.at[1]);
  const center: EN = [(Math.min(...xs) + Math.max(...xs))/2, (Math.min(...ys) + Math.max(...ys))/2];
  return { center, radius: Math.max(35, ...trip.stops.map(s => Math.hypot(s.at[0]-center[0], s.at[1]-center[1]))) };
}
