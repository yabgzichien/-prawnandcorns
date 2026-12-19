import { PLACE_BY_ID, ROOM_BY_CODE } from "./data/campus.ts";
import { diningLocation } from "./dining-location.ts";
import { hasWalkingStop } from "./reply-places.ts";

// A full match prevents a named room or an explicit origin from being
// silently replaced with directions to a different destination.
export function placeLocation(prompt: string) {
  const q = prompt.trim().replace(/[?.!？！。]+$/u, "").trim().replace(/\s+/g, " ");
  const name = /^(?:please )?(?:how (?:to|(?:do|can) (?:i|we)) (?:go|get|walk) to|where(?: is|'s|’s| can i find)|show me|navigate(?: me)? to|directions? to|take me to) (?:the )?(?:block )?(.+?)(?: on campus| at xmum)?$/i.exec(q)?.[1]
    ?? /^(?:请问)?(?:怎么去|如何去|带我去|导航到)\s*(.+)$/u.exec(q)?.[1]
    ?? /^(?:请问)?(.+?)\s*(?:怎么走|怎么去|在哪(?:里|儿)?)$/u.exec(q)?.[1];
  if (!name) return diningLocation(prompt);
  const id = name.trim().toUpperCase().replace(/^(A[1-5]|B1|D6|LY3)\s*(?:BLOCK|楼)$/, "$1");
  if (/^(?:D6|LY3)(?: (?:CAFETERIA|CANTEEN)|食堂|餐厅)?$/.test(id)) {
    return diningLocation(prompt) ?? diningLocation(/[\u3400-\u9fff]/.test(q) ? id.split(/食|餐/)[0] + "怎么走" : "Where is " + id);
  }
  const code = /^(?:A3 LIBRARY|LIBRARY|A3图书馆|图书馆)$/.test(id) ? "A3-LIB"
    : /^(?:TRACK AND FIELD|TRACK & FIELD|田径场)$/.test(id) ? "TRACK" : id;
  const room = Object.hasOwn(ROOM_BY_CODE, code) ? ROOM_BY_CODE[code] : undefined;
  const key = room?.place ?? code;
  if (!Object.hasOwn(PLACE_BY_ID, key)) return;
  const place = PLACE_BY_ID[key];
  const zh = /[\u3400-\u9fff]/.test(q);
  const walk = hasWalkingStop(key);
  const text = room
    ? zh ? `**${room.code}** 位于 ${place.name}（${room.floor}）。` : `**${room.code}** is in ${place.name}, ${room.floor}.`
    : zh ? `点 **${walk ? "Navigate" : "Show on map"}** ${walk ? "查看步行路线" : "在地图上查看位置"}，目的地是 **${place.name}**。`
      : walk ? `Select **Navigate** for walking directions to **${place.name}** from your location.`
        : `Select **Show on map** to locate **${place.name}**.`;
  return { tool: "find_demo_room" as const, text, card: {kind:"destination" as const, place, room, walk} };
}
