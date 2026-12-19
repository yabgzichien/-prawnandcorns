import { PLACE_BY_ID, ROOM_BY_CODE } from "./data/campus.ts";

// Only standalone location requests. Leave time, dietary and travel constraints
// to the existing assistant instead of guessing from a cafeteria name.
export function diningLocation(prompt: string) {
  const q = prompt.trim().replace(/[?.!？！。]+$/u, "").trim().replace(/\s+/g, " ");
  const lunch = /^(?:where (?:can|should|could) (?:i|we) (?:have|get|eat|grab|go for) lunch|where to (?:eat|have lunch))(?: on campus| at xmum)?$/i.test(q)
    || /^(?:请问)?(?:我|我们)?(?:可以)?(?:去哪(?:里|儿)?|在哪(?:里|儿)?|哪(?:里|儿)(?:可以)?)吃午(?:餐|饭)$/u.test(q);
  const location = /^(?:where(?: is|'s|’s| can i find)|how (?:do|can) i get to|show me) (?:the )?(d6|ly3)(?: cafeteria| canteen)?(?: on campus| at xmum)?$/i.exec(q)
    ?? /^(?:请问)?(d6|ly3)\s*(?:食堂|餐厅)?(?:在哪(?:里|儿)?|怎么走)$/i.exec(q);
  if (!lunch && !location) return;
  const ly3 = location?.[1].toUpperCase() === "LY3";
  const room = ROOM_BY_CODE[ly3 ? "LY3" : "CANTEEN"];
  const place = PLACE_BY_ID[room.place];
  const zh = /[\u3400-\u9fff]/.test(q);
  const text = zh
    ? lunch ? "可以去 **D6 食堂** 吃午餐。点开全景，选择 Enter D6 就能看看里面的餐档。"
      : ly3 ? "**LY3 食堂** 在凌云宿舍区。可以先看看正面实景。" : "**D6 食堂** 在 D 区楼群中间，就是那栋弧形建筑。"
    : lunch ? "Try **D6 Cafeteria** in the D Buildings area. Open the preview and select **Enter D6** to see the food stalls."
      : ly3 ? "**LY3 Cafeteria** is in the Lingyun residence area. Preview the front of the building to recognize it."
      : "**D6 Cafeteria** is the curved building in the middle of the D Buildings area.";
  return { tool: "find_demo_room" as const, text, card: { kind: "room" as const, room, place } };
}
