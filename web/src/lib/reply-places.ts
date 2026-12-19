import { PLACES, ROOMS, PLACE_BY_ID, ROOM_BY_CODE } from "./data/campus.ts";
import { WALK_STOPS } from "./navigation/route.ts";
import type { AgentCard } from "./agent.ts";
import type { PersistedAgentMessage } from "./chat-history/types.ts";

// These named scenes have photos but no distinct map destination.
// Scene numbers refer to the same 39-image export as import-local-tour.mjs.
export const photoOnly = new Map<number, string[]>([
  [7, ["A Buildings", "A区航拍"]], [16, ["Campus centre", "Campus center", "校园中心"]],
  [33, ["LY Buildings", "Lingyun residences", "凌云宿舍区"]],
  [34, ["D Buildings", "D区宿舍楼"]],
  [36, ["Music Island", "Musical Island", "音乐岛", "音樂島"]],
  [37, ["Furong Lake", "Fu Rong Lake", "芙蓉湖"]],
  [38, ["Furong Bridge", "Fu Rong Bridge", "芙蓉桥", "芙蓉橋"]],
  [9, ["A3 Innovation Space", "Innovation Space 1F"]],
  [10, ["Printing Service Area", "A3 Printing", "图书馆打印区"]],
  [11, ["Instruction Room", "A3 Instruction Room"]],
  [12, ["Learning Commons", "A3 Commons"]],
  [13, ["Group Discussion Room", "A3 Discussion Room"]],
  [14, ["Digital Resource Area"]], [15, ["A3-103", "A3 IT Office"]],
  [17, ["LY3 Unmanned Mart"]], [20, ["B1 Study Lounge"]], [21, ["B1 Activity Venue"]],
  [22, ["B1 Mini Mart"]], [23, ["B1 Table Tennis Room"]], [24, ["B1 Yoga Room"]],
  [25, ["B1 Swimming Pool"]], [26, ["B1 Gym Weights"]], [27, ["B1 Gym Cardio"]],
  [28, ["B1 Indoor Court"]], [29, ["B1 Counselling Centre"]],
  [30, ["B1 Smart Lecture Hall"]], [31, ["B1 Smart Lecture Room 1"]], [32, ["B1 Smart Lecture Room 2"]],
]);

const aliases = new Map<string,string>();
function add(code:string, ...names:string[]) {
  for (const name of names) aliases.set(normalize(name),code);
}
function normalize(text:string) {
  return text.normalize("NFKC").replace(/[\u2010-\u2015]/g,"-").replace(/[ \t]+/g," ").toLowerCase();
}
for (const place of PLACES) {
  add(place.id,place.name);
  if (/\d/.test(place.id)) add(place.id,place.id);
}
for (const room of ROOMS) {
  if (/^(Lecture Hall|Classroom|Computing Lab|Electronics Lab|Process Control Lab|Simulation Integrated Process Plant)/.test(room.name)) add(room.code,room.name);
  if (/\d|^SIPP$/.test(room.code)) add(room.code,room.code);
  if (/^[A-Z]\d-\d+$/.test(room.code)) add(room.code,room.code.replace("-", " "));
}
add("CANTEEN","D6","Main Canteen","D6 cafeteria","D6 canteen","Canteen D6","Cafeteria D6","D6 食堂","D6食堂","D6餐厅");
add("LY3","LY3 canteen","Lingyun cafeteria","LY3 食堂","LY3食堂","凌云食堂");
add("B1","B1 cafeteria","B1 食堂","B1食堂");
add("B1-HALL","B1 Hall","B1 multi-purpose hall");
add("TRACK","Track and Field","Running track","田径场","田徑場");
add("GATE","East Gate","Guard House","东门");
add("CAFE","Lakefront Cafe","湖畔咖啡厅");
add("STATUE","陈嘉庚铜像");
add("A3-LIB","A3 图书馆","A3 图書館","图书馆","圖書館","the library","campus library","A3 library","XMUM library","Library entrance","A3图书馆","图书馆入口");
for (const [id,names] of photoOnly) add("scene-"+id,...names);
// The location tool may receive a translated name instead of a directory code.
export function directoryAlias(query:string) {
  const name = normalize(query.trim());
  return name === "library" ? "A3-LIB" : aliases.get(name);
}
const escape = (s:string) => s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const names = [...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join("|");
// Match the whole identifier before considering a parent, including unknown room suffixes.
const pattern = new RegExp("(?<![a-z0-9_])(?:" + names + ")(?![a-z0-9_]| *- *[a-z0-9]| +[0-9]{3}\\b)", "gu");
const walkable = new Set(WALK_STOPS.filter(s=>!s.roadOnly).map(s=>s.building));
export const hasWalkingStop = (place:string) => walkable.has(place);
type Destination = Extract<AgentCard,{kind:"destination"}>;
export type ReplyPlace = Destination | { kind:"photo"; scene:number; label:string };

export function replyPlaces(message: Pick<PersistedAgentMessage,"text"|"segments"|"cards"|"done"|"status">): ReplyPlace[] {
  if (!message.done || message.status === "stopped" || message.status === "error") return [];
  const text = message.segments?.length ? message.segments.map(s=>s.text).join("\n") : message.text;
  const visible = normalize(text.replace(/\]\([^)]*\)/g,"]").replace(/https?:\/\/\S+/gi," ").replace(/\*\*|`/g,""));
  const seen = new Set<string>();
  const parents = new Set<string>();
  for (const card of message.cards) {
    if (card.kind === "class") seen.add(card.session.room);
    if (card.kind === "destination" || card.kind === "room") {
      seen.add(card.room?.code ?? card.place.id);
      parents.add(card.place.id);
    }
    if (card.kind === "schedule") for (const c of card.items) if (c.status === "cancelled") seen.add(c.room);
  }
  const codes = new Set<string>();
  // The UI replaces smart-gap prose with the calculated activity cards.
  for (const card of message.cards) {
    if (card.kind !== "smart-gap") continue;
    for (const option of card.result.options) {
      const code = option.place;
      if (Object.hasOwn(ROOM_BY_CODE, code) || Object.hasOwn(PLACE_BY_ID, code)) codes.add(code);
    }
  }
  for (const match of visible.matchAll(pattern)) {
    const code = aliases.get(match[0])!;
    // Paper sizes and language levels share building identifiers.
    if (/^(A[1-5]|B1)$/.test(code) && /^(?: paper| size| sheet| proficiency| language level|纸|紙)/.test(visible.slice(match.index + match[0].length))) continue;
    codes.add(code);
  }
  for (const code of [...seen,...codes]) {
    const room = ROOM_BY_CODE[code];
    if (room && room.place !== code) parents.add(room.place);
  }
  // A named food venue already identifies its surrounding zone.
  if (seen.has("CANTEEN") || codes.has("CANTEEN")) codes.delete("scene-34");
  if (seen.has("LY3") || codes.has("LY3")) codes.delete("scene-33");
  if (parents.has("A3") && [...seen,...codes].some(c=>c !== "A3-LIB" && ROOM_BY_CODE[c]?.place === "A3")) codes.delete("A3-LIB");
  const results: ReplyPlace[] = [];
  for (const code of codes) {
    if (seen.has(code) || parents.has(code)) continue;
    if (code.startsWith("scene-")) {
      const scene = Number(code.slice(6));
      results.push({kind:"photo",scene,label:photoOnly.get(scene)![0]});
      continue;
    }
    const room = ROOM_BY_CODE[code];
    const place = PLACE_BY_ID[room?.place ?? code];
    if (place) results.push({kind:"destination",place,room,walk:hasWalkingStop(place.id)});
  }
  return results;
}
