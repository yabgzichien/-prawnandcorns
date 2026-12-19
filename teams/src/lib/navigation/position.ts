import type { EN } from "../data/campus-geo.ts";

/** The existing campus map's Track & Field GPS origin, in WGS84. */
export const GPS_ORIGIN = { lat: 2.8303729712091497, lng: 101.7068105515868 };

export function gpsToCampus(lat: number, lng: number): EN {
  return [(lng - GPS_ORIGIN.lng) * 111320 * Math.cos(GPS_ORIGIN.lat * Math.PI / 180), (lat - GPS_ORIGIN.lat) * 110574];
}
