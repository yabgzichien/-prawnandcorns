import { CAMPUS_BOUNDARY, GEO, type EN } from "../data/campus-geo.ts";
import { PLACE_BY_ID, ROOM_BY_CODE, searchCampus } from "../data/campus.ts";
import { isLakeBridgeSegment, LAKE_FOOTBRIDGE } from "../campus-trip.ts";

export type { EN };
export type Fix = { point: EN; accuracy: number; at: number; kind: "device" | "simulated"; course?: number };
export { gpsToCampus } from "./position.ts";
export const MAX_FIX_AGE = 25_000;

export function distance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function contains(point: readonly number[], polygon: readonly (readonly number[])[]): boolean {
  let inside = false;
  const [x, y] = point;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i];
    const [c, d] = polygon[j];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}
export function fixIssue(fix: Fix, now: number): "stale" | "inaccurate" | "outside" | null {
  if (!Number.isFinite(fix.at) || now - fix.at > MAX_FIX_AGE || fix.at > now + 10_000) return "stale";
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > 35 || fix.point.some((x) => !Number.isFinite(x))) return "inaccurate";
  if (!contains(fix.point, CAMPUS_BOUNDARY)) return "outside";
  return null;
}

// A coarse campus position is useful on the map, but never authorizes routing or AR.
export function mapLocationFix(fix: Fix, now: number): Fix | null {
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > 150) return null;
  return fixIssue({ ...fix, accuracy: Math.min(fix.accuracy, 35) }, now) === null ? fix : null;
}

// Test every interval between polygon crossings. Touching a boundary is allowed; crossing its interior is not.
function crosses(a: EN, b: EN, polygon: readonly (readonly number[])[]): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const cuts = [0, 1];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const determinant = dx * ey - dy * ex;
    if (Math.abs(determinant) < 1e-9) continue;
    const x = p[0] - a[0], y = p[1] - a[1];
    const t = (x * ey - y * ex) / determinant;
    const u = (x * dy - y * dx) / determinant;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
  }
  cuts.sort((x, y) => x - y);
  return cuts.slice(1).some((t, i) => {
    const middle = (t + cuts[i]) / 2;
    return contains([a[0] + dx * middle, a[1] + dy * middle], polygon);
  });
}

type Edge = { a: string; b: string; metres: number; road: boolean };
const key = (p: EN) => p.join(",");
type Graph = { points: Map<string, EN>; edges: Edge[]; adjacency: Map<string, Array<{ to: string; metres: number; road: boolean }>> };
const emptyGraph = (): Graph => ({ points: new Map(), edges: [], adjacency: new Map() });
const pedestrianGraph = emptyGraph();
const roadGraph = emptyGraph();
const solid = GEO.buildings.map((b) => b.ring);

export function isOutdoorPosition(point: EN): boolean {
  if (solid.some((polygon) => contains(point, polygon))) return false;
  return bridgeProgress(point, 5) !== null || !GEO.water.some((polygon) => contains(point, polygon));
}

function connect(graph: Graph, a: EN, b: EN, road = false) {
  const { points, edges, adjacency } = graph;
  if (solid.some((polygon) => crosses(a, b, polygon))) return;
  if (!isLakeBridgeSegment(a, b) && GEO.water.some((polygon) => crosses(a, b, polygon))) return;
  const idA = key(a), idB = key(b);
  if (idA === idB) return;
  const metres = distance(a, b);
  points.set(idA, a);
  points.set(idB, b);
  adjacency.set(idA, [...(adjacency.get(idA) ?? []), { to: idB, metres, road }]);
  adjacency.set(idB, [...(adjacency.get(idB) ?? []), { to: idA, metres, road }]);
  edges.push({ a: idA, b: idB, metres, road });
}
// The source is rounded to 0.1 m. Only join an existing vertex lying on a segment
// within rounding error; never infer junctions from arbitrary crossing lines.
const JUNCTION_EPSILON = 0.12;
function populate(graph: Graph, includeRoads: boolean) {
  const lines = [
    ...GEO.paths.map(line => ({ line, road: false })),
    ...(includeRoads ? GEO.roads.map(line => ({ line, road: true })) : []),
  ];
  const vertices = [...new Map(lines.flatMap(({line}) => line.map(p => [key([p[0], p[1]]), [p[0], p[1]] as EN] as const))).values()];
  for (const { line, road } of lines) for (let i = 1; i < line.length; i++) {
    const a: EN = [line[i - 1][0], line[i - 1][1]];
    const b: EN = [line[i][0], line[i][1]];
    if (distance(a, b) < 0.01) continue;
    if (isLakeBridgeSegment(a, b)) { connect(graph, a, b, road); continue; }
    const junctions = vertices.filter(p => distance(a, p) > 0.25 && distance(b, p) > 0.25 && distance(p, project(p, a, b)) <= JUNCTION_EPSILON && distance(a, project(p, a, b)) > 0.25 && distance(b, project(p, a, b)) > 0.25);
    const ordered = [a, ...junctions.sort((p, q) => distance(a, p) - distance(a, q)), b];
    for (let j = 1; j < ordered.length; j++) connect(graph, ordered[j - 1], ordered[j], road);
  }
}
populate(pedestrianGraph, false);
// Existing roads remain a clearly labelled map preview, not confirmed pedestrian access.
populate(roadGraph, true);

export type Waypoint = { id: string; label: string; point: EN; building?: string; roadOnly?: boolean };
// These stops are vertices on the existing mapped path. The uncovered approach to a door is outside the graph.
const mappedStops: Waypoint[] = [
  { id: "bridge-north", label: "Lake footbridge, north end", point: LAKE_FOOTBRIDGE[0] },
  { id: "bridge-south", label: "Lake footbridge, south end", point: LAKE_FOOTBRIDGE[1] },
  { id: "a1-path", label: "Mapped path near Block A1", point: [-518, 81.9], building: "A1" },
  { id: "a2-path", label: "Mapped path near Block A2", point: [-450.7, 112.9], building: "A2" },
  { id: "a3-path", label: "Mapped path near Block A3 / Library", point: [-385.7, 138.5], building: "A3" },
  { id: "a4-path", label: "Mapped path near Block A4", point: [-227.2, 170.7], building: "A4" },
  { id: "a5-path", label: "Mapped path near Block A5", point: [-183.4, 162.1], building: "A5" },
  { id: "d6-path", label: "Mapped path near D6 Cafeteria", point: [-42.5, 362.8], building: "CANTEEN" },
  { id: "ly3-path", label: "Mapped path near LY3 Cafeteria", point: [-398.1, 367.6], building: "LY3" },
  { id: "lakefront-path", label: "Mapped path near Lakefront Café", point: [-435.6, 263.5], building: "CAFE" },
  // Existing outdoor vertices only. These are approximate approaches, not surveyed doors.
  { id: "b1-path", label: "Mapped path near B1 Hall", point: [-71.7, 191.2], building: "B1" },
  { id: "d1-path", label: "Mapped path near Residence D1", point: [50.1, 340.7], building: "D1" },
  { id: "d2-path", label: "Mapped path near Residence D2", point: [-24.1, 363.4], building: "D2" },
  { id: "d3-path", label: "Mapped path near Residence D3", point: [-104.6, 297.7], building: "D3" },
  { id: "d4-path", label: "Mapped path near Residence D4", point: [-198.5, 361.9], building: "D4" },
  { id: "d5-path", label: "Mapped path near Residence D5", point: [-113.8, 417.2], building: "D5" },
  { id: "ly1-path", label: "Mapped path near Residence LY1", point: [-522.8, 338.7], building: "LY1" },
  { id: "ly2-path", label: "Mapped path near Residence LY2", point: [-423.7, 344.2], building: "LY2" },
  { id: "ly4-path", label: "Mapped path near Residence LY4", point: [-308.9, 352.6], building: "LY4" },
  { id: "ly5-path", label: "Mapped path near Residence LY5", point: [-263.5, 370.3], building: "LY5" },
  // Road-only approaches are never eligible for pedestrian routing or arrival.
  { id: "ly6-road", label: "Road preview near Residence LY6", point: [-500.8, 456], building: "LY6", roadOnly: true },
  { id: "ly7-road", label: "Road preview near Residence LY7", point: [-425.8, 458.1], building: "LY7", roadOnly: true },
  { id: "ly8-road", label: "Road preview near Residence LY8", point: [-278, 456.8], building: "LY8", roadOnly: true },
  { id: "ly9-road", label: "Road preview near Residence LY9", point: [-187.4, 459], building: "LY9", roadOnly: true },
  { id: "statue-road", label: "Road preview near Tan Kah Kee Statue", point: [-317.3, -80.4], building: "STATUE", roadOnly: true },
  { id: "gate-road", label: "Road preview near East Gate & Guard House", point: [86.7, 272.8], building: "GATE", roadOnly: true },
];
export const WALK_STOPS = mappedStops.filter((entry) => isOutdoorPosition(entry.point) && (entry.roadOnly ? roadGraph : pedestrianGraph).points.has(key(entry.point)));

export type WalkDestination = { label: string; code: string; stop: Waypoint; room?: string; floor?: string };

/** Separate a spoken starting landmark from a later destination. */
export function walkingEndpoints(prompt: string) {
  const match = prompt.match(/\b(?:from|near|beside|outside|at)\s+(?:the\s+)?(library|canteen|cafeteria|(?:block\s+)?(?:[a-d]|ly)\d(?:-[a-z0-9]+)?)\b[^?]{0,70}?\bto\s+(?:the\s+)?(?:block\s+)?((?:[a-d]|ly)\d(?:-[a-z0-9]+)?|library|canteen|cafeteria)\b/i);
  if (!match || !isDirectionsRequest(prompt)) return null;
  const origin = resolveWalkStop(match[1].replace(/^block\s+/i, ""));
  return origin ? { from: origin.code, to: match[2].toUpperCase() } : null;
}

export function isDirectionsRequest(prompt: string): boolean {
  return /\b(directions?|how (do|can|to) (i )?get|navigate|guide me|take me|walk(ing)? (to|from|route|path)|way to|route to|path to)\b/i.test(prompt);
}

export function resolveWalkStop(raw: string): WalkDestination | null {
  const query = raw.trim().toUpperCase();
  if (!query || query.length > 60) return null;
  const direct = WALK_STOPS.find((stop) => stop.id.toUpperCase() === query || stop.label.toUpperCase() === query);
  if (direct) return { label: direct.label, code: direct.id, stop: direct };
  const hits = searchCampus(query, 25);
  const exactHit = hits.find((hit) => (hit.type === "room" ? hit.room.name : hit.place.name).toUpperCase() === query);
  const room = Object.hasOwn(ROOM_BY_CODE, query) ? ROOM_BY_CODE[query] : exactHit?.type === "room" ? exactHit.room : undefined;
  const fallbackHit = hits.find((hit) => WALK_STOPS.some((point) => point.building === hit.place.id));
  const id = query === "D6" ? "CANTEEN" : query === "LIBRARY" ? "A3" : room?.place ?? exactHit?.place.id ?? (WALK_STOPS.some((point) => point.building === query) ? query : fallbackHit?.place.id ?? query);
  const stop = WALK_STOPS.find((point) => point.building === id);
  if (!stop) return null;
  return { label: room ? `${room.code}, ${room.name}` : PLACE_BY_ID[id].name, code: room?.code ?? id, stop, room: room?.code, floor: room?.floor };
}

const spokenDigits = new Map([
  ["TREE", "3"] as const,
  ..."ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE".split(" ").flatMap((word, index) =>
    [word, "一二三四五六七八九"[index]].map(token => [token, String(index + 1)] as const)),
]);

function spokenBuildingCode(name: string): string | undefined {
  const text = name.replace(/[.\s-]+/g, "");
  const match = /^(AY|A|BEE|B|DEE|D|VEE|V|(?:L|EL|ELL)(?:Y|WHY))([1-9一二三四五六七八九]|[A-Z]+?)(CAFETERIA|CANTEEN|食堂)?$/.exec(text);
  if (!match) return;
  const [, letters, number, dining] = match;
  const digit = spokenDigits.get(number) ?? (/^[1-9]$/.test(number) ? number : undefined);
  if (!digit) return;
  let code = (/^[EL]/.test(letters) ? "LY" : letters[0]) + digit;
  // Only these two V substitutions were reported for campus directions.
  if (code === "V6") code = "D6";
  if (code === "V1") code = "B1";
  if (dining && code !== "D6" && code !== "LY3") return;
  return code;
}

/** Model-supplied places must identify a mapped stop, not just the first fuzzy search hit. */
export function resolveSpokenStop(value: unknown): WalkDestination | null {
  if (typeof value !== "string" || value.length > 60) return null;
  const name = value.trim().replace(/^(?:the\s+)?(?:block\s+)?/i, "").toUpperCase();
  if (!name) return null;
  const compact = spokenBuildingCode(name) ?? name.replace(/\s+/g, "");
  const code = WALK_STOPS.find(stop => stop.building === compact || stop.id.toUpperCase() === compact);
  if (code || Object.hasOwn(ROOM_BY_CODE, compact) || compact === "D6" || compact === "LIBRARY") {
    return resolveWalkStop(compact);
  }
  const matches = searchCampus(name, 50).filter(hit =>
    (hit.type === "room" ? hit.room.name : hit.place.name).toUpperCase() === name);
  if (!matches.length) {
    const stops = WALK_STOPS.filter(stop => stop.label.toUpperCase().endsWith(" " + name));
    return stops.length === 1 ? resolveWalkStop(stops[0].building ?? stops[0].id) : null;
  }
  if (new Set(matches.map(hit => hit.place.id)).size !== 1) return null;
  const room = matches.find(hit => hit.type === "room");
  return resolveWalkStop(room?.type === "room" ? room.room.code : matches[0].place.id);
}

export function project(point: EN, a: EN, b: EN): EN {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return [a[0] + t * dx, a[1] + t * dy];
}

export function bridgeProgress(point: EN, tolerance = 0.05): number | null {
  const projected = project(point, ...LAKE_FOOTBRIDGE);
  if (distance(point, projected) > tolerance) return null;
  return distance(LAKE_FOOTBRIDGE[0], projected) / distance(...LAKE_FOOTBRIDGE);
}

export type MapWalk = { route: WalkRoute | null; fix: Fix | null; remainingPath?: EN[] };

// Only the 2D preview connects building centers to the measured outdoor path.
export type WalkRoute = { preview?: { points: EN[]; origin?: string }; points: EN[]; metres: number; usesBridge: boolean; roadPreview?: boolean; approximateStart?: string };
type Source = { kind: "waypoint"; stop: Waypoint } | { kind: "position"; fix: Fix };
export type WalkResult = { ok: true; route: WalkRoute } | { ok: false; reason: "missing_path" | "fix" | "off_path" | "disconnected" };

export function routeWalk(source: Source, destination: WalkDestination, now = Date.now(), allowRoadPreview = false): WalkResult {
  if (!allowRoadPreview && (destination.stop.roadOnly || (source.kind === "waypoint" && source.stop.roadOnly))) return { ok: false, reason: "missing_path" };
  const { points, edges, adjacency } = allowRoadPreview ? roadGraph : pedestrianGraph;
  const end = key(destination.stop.point);
  if (!points.has(end)) return { ok: false, reason: "missing_path" };
  const best = new Map<string, number>();
  const previous = new Map<string, string>();
  const startProjections = new Map<string, EN>();
  if (source.kind === "waypoint") {
    const id = key(source.stop.point);
    if (!points.has(id)) return { ok: false, reason: "missing_path" };
    best.set(id, 0);
  } else {
    if (fixIssue(source.fix, now)) return { ok: false, reason: "fix" };
    const start = source.fix.point;
    if (!isOutdoorPosition(start)) return { ok: false, reason: "off_path" };
    const onBridge = bridgeProgress(start, 5) !== null;
    const candidates: Array<{ edge: Edge; point: EN; gap: number }> = [];
    for (const edge of edges) {
      const a = points.get(edge.a)!, b = points.get(edge.b)!;
      const candidate = project(start, a, b);
      const gap = distance(start, candidate);
      if (gap > 18 || solid.some((polygon) => crosses(start, candidate, polygon))) continue;
      if (!(onBridge && bridgeProgress(candidate) !== null) && GEO.water.some((polygon) => crosses(start, candidate, polygon))) continue;
      candidates.push({ edge, point: candidate, gap });
    }
    if (!candidates.length) return { ok: false, reason: "off_path" };
    const nearest = Math.min(...candidates.map(c => c.gap));
    // Compare plausible GPS matches, with a penalty for larger offsets. Do not jump to a distant shortcut.
    for (const { edge, point, gap } of candidates) {
      if (gap > nearest + Math.min(5, source.fix.accuracy / 2)) continue;
      for (const id of [edge.a, edge.b]) {
        const cost = distance(point, points.get(id)!) + gap * 2;
        if (cost >= (best.get(id) ?? Infinity)) continue;
        best.set(id, cost);
        startProjections.set(id, point);
      }
    }
  }
  const unsettled = new Set(best.keys());
  const settled = new Set<string>();
  while (unsettled.size) {
    let next: string | undefined;
    for (const id of unsettled) if (!next || best.get(id)! < best.get(next)!) next = id;
    if (!next) break;
    if (next === end) {
      const route = [points.get(end)!];
      let root = end;
      for (let cursor = previous.get(end); cursor; cursor = previous.get(cursor)) { route.unshift(points.get(cursor)!); root = cursor; }
      const snapped = startProjections.get(root);
      if (snapped && distance(route[0], snapped) > 0.01) route.unshift(snapped);
      const metres = route.slice(1).reduce((sum, p, i) => sum + distance(route[i], p), 0);
      return { ok: true, route: { points: route, metres, usesBridge: route.some((p, i) => i > 0 && bridgeProgress(route[i - 1]) !== null && bridgeProgress(p) !== null), ...(allowRoadPreview ? { roadPreview: true } : {}) } };
    }
    unsettled.delete(next);
    settled.add(next);
    for (const adjacent of adjacency.get(next) ?? []) {
      if (settled.has(adjacent.to)) continue;
      const cost = best.get(next)! + adjacent.metres;
      if (cost < (best.get(adjacent.to) ?? Infinity)) {
        best.set(adjacent.to, cost);
        previous.set(adjacent.to, next);
        unsettled.add(adjacent.to);
      }
    }
  }
  return { ok: false, reason: "disconnected" };
}

/** Map-only route preview when indoors, slightly off-path, or on coarse campus GPS. Never authorizes AR or live turn-by-turn. */
export function approximateRouteWalk(fix: Fix, destination: WalkDestination, now = Date.now()): WalkResult {
  if (!mapLocationFix(fix, now)) return { ok: false, reason: "fix" };
  const clamped: Fix = { ...fix, accuracy: Math.min(fix.accuracy, 35) };
  if (isOutdoorPosition(fix.point)) {
    const ped = routeWalk({ kind: "position", fix: clamped }, destination, now);
    if (ped.ok) return ped;
    const road = routeWalk({ kind: "position", fix: clamped }, destination, now, true);
    if (road.ok) return road;
  }
  const nearby = WALK_STOPS
    .map((stop) => ({ stop, gap: distance(fix.point, stop.point) }))
    .filter(({ gap }) => gap <= 140)
    .sort((a, b) => a.gap - b.gap);
  if (!nearby.length) return { ok: false, reason: "off_path" };
  const pedLimit = Math.min(140, nearby[0].gap + 45);
  for (const { stop, gap } of nearby) {
    if (stop.roadOnly || gap > pedLimit) continue;
    const ped = routeWalk({ kind: "waypoint", stop }, destination, now, false);
    if (ped.ok) return { ok: true, route: { ...ped.route, approximateStart: stop.label } };
  }
  for (const { stop } of nearby) {
    const road = routeWalk({ kind: "waypoint", stop }, destination, now, true);
    if (road.ok) return { ok: true, route: { ...road.route, approximateStart: stop.label } };
  }
  return { ok: false, reason: "disconnected" };
}

export const bearing = (a: EN, b: EN) => (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360;

/** Course over ground, not device compass heading. Never guess while stationary. */
export function walkingCourse(fix: Fix, previous: Fix | null, heading: number | null, speed: number | null): number | undefined {
  if (fix.accuracy > 20 || fix.accuracy <= 0) return undefined;
  if (heading !== null && Number.isFinite(heading) && heading >= 0 && heading < 360 && speed !== null && speed >= 0.5 && speed <= 3.5) return heading;
  if (speed !== null && (!Number.isFinite(speed) || speed < 0.5 || speed > 3.5)) return undefined;
  if (!previous || previous.accuracy > 20 || previous.accuracy <= 0) return undefined;
  const seconds = (fix.at - previous.at) / 1000;
  const moved = distance(fix.point, previous.point);
  if (seconds < 2 || seconds > 20 || moved < Math.max(8, Math.hypot(fix.accuracy, previous.accuracy)) || moved / seconds < 0.5 || moved / seconds > 3.5) return undefined;
  return bearing(previous.point, fix.point);
}

/** Shared geometry matching for walking and AR. Distances are measured along the route. */
export function matchRoute(route: WalkRoute, point: EN) {
  let nearest: { index: number; gap: number; toEnd: number } | undefined;
  for (let i = 0; i < route.points.length - 1; i++) {
    const [a, b] = [route.points[i], route.points[i + 1]];
    if (distance(a, b) < 0.05) continue;
    const snapped = project(point, a, b);
    const gap = distance(point, snapped);
    if (!nearest || gap < nearest.gap - 0.01) nearest = { index: i, gap, toEnd: distance(snapped, b) };
  }
  return nearest;
}

export function isOffWalkingRoute(route: WalkRoute, fix: Fix): boolean {
  if (!isOutdoorPosition(fix.point)) return true;
  const match = matchRoute(route, fix.point);
  return !!match && match.gap > Math.max(7, Math.min(18, fix.accuracy));
}

/** Do not visually mark progress on an unverified road, approximate start, stale fix or off-route reading. */
export function remainingWalkingPath(route: WalkRoute | null, fix: Fix | null, now: number): EN[] | undefined {
  if (!route || route.roadPreview || route.approximateStart || !fix || fixIssue(fix, now) || !isOutdoorPosition(fix.point)) return undefined;
  const match = matchRoute(route, fix.point);
  if (!match || match.gap > Math.max(7, Math.min(18, fix.accuracy))) return undefined;
  const a = route.points[match.index], b = route.points[match.index + 1];
  return [project(fix.point, a, b), ...route.points.slice(match.index + 1)];
}

export function walkingProgress(route: WalkRoute | null, fix: Fix | null, now: number) {
  if (!route || route.roadPreview || route.approximateStart || !fix || fixIssue(fix, now) || !isOutdoorPosition(fix.point)) return null;
  const match = matchRoute(route, fix.point);
  if (!match || match.gap > Math.max(7, Math.min(18, fix.accuracy))) return null;
  let index = match.index;
  let nextDistance = match.toEnd;
  const remaining = match.toEnd + route.points.slice(index + 2).reduce((sum, p, i) => sum + distance(route.points[index + 1 + i], p), 0);
  if (nextDistance < 2.5 && index < route.points.length - 2) {
    index++;
    nextDistance = distance(route.points[index], route.points[index + 1]);
  }
  let instruction = "Continue to the outdoor stop";
  let maneuverIndex = route.points.length - 1;
  if (bridgeProgress(route.points[index]) !== null && bridgeProgress(route.points[index + 1]) !== null) {
    instruction = "Cross the lake footbridge";
    maneuverIndex = index + 1;
  } else {
    for (let i = index + 1; i < route.points.length - 1; i++) {
      const a = route.points[i - 1], b = route.points[i], c = route.points[i + 1];
      const turn = (bearing(b, c) - bearing(a, b) + 540) % 360 - 180;
      if (bridgeProgress(b) !== null && bridgeProgress(c) !== null) { instruction = "Approach the lake footbridge"; maneuverIndex = i; break; }
      if (Math.abs(turn) >= 35) { instruction = Math.abs(turn) >= 150 ? "Turn around" : turn > 0 ? "Turn right" : "Turn left"; maneuverIndex = i; break; }
      nextDistance += distance(b, c);
    }
  }
  return { remaining: Math.max(0, Math.round(remaining)), nextDistance: Math.max(0, Math.round(Math.min(remaining, nextDistance))), instruction, maneuverIndex };
}

const compass = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export function walkingLegs(route: WalkRoute) {
  const steps: { text: string; metres: number }[] = [];
  let lastBearing = NaN;
  let lastWasBridge = false;
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1], b = route.points[i];
    const direction = bearing(a, b);
    const turn = (direction - lastBearing + 540) % 360 - 180;
    const onBridge = bridgeProgress(a) !== null && bridgeProgress(b) !== null;
    const text = onBridge ? "Cross the lake footbridge"
      : !steps.length ? "Head " + compass[Math.round(direction / 45) % 8]
      : Math.abs(turn) >= 35 ? (turn > 0 ? "Bear right" : "Bear left")
      : lastWasBridge ? "Continue" : steps.at(-1)!.text;
    const last = steps.at(-1);
    if (last?.text === text) last.metres += distance(a, b);
    else steps.push({ text, metres: distance(a, b) });
    lastBearing = direction;
    lastWasBridge = onBridge;
  }
  return steps.map(step => ({ ...step, text: `${step.text} for ${Math.max(1, Math.round(step.metres))} m.` }));
}

export function walkingSteps(route: WalkRoute): string[] {
  return walkingLegs(route).map(step => step.text);
}
