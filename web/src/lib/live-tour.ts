import { LIBRARY_ROOM_BY_ID } from "./library/rooms.ts";
// Verified scene indices in the local 39-photo export. Never infer a room from its building.
export const liveTourScenes = new Map<string, [number, string]>([
  ["tour_d6_front", [0, "D6 Cafeteria front"]],
  ["tour_d6_ground", [1, "D6 Cafeteria ground floor"]],
  ["tour_d6_first", [2, "D6 Cafeteria first floor"]],
  ["tour_d6_second", [3, "D6 Cafeteria second floor"]],
  ["tour_ly3_front", [4, "LY3 front"]],
  ["tour_ly3_cafeteria", [5, "LY3 Cafeteria 1F"]],
  ["tour_b1_cafeteria", [6, "B1 Cafeteria ground floor"]],
  ["tour_a_buildings", [7, "A Buildings aerial view"]],
  ["tour_a3_inside", [12, "A3 Library, Learning Commons"]],
  ["tour_a3_entrance", [8, "A3 Library entrance"]],
  ["tour_a3_innovation", [9, "A3 Innovation Space"]],
  ["tour_a3_printing", [10, "A3 Printing Service Area"]],
  ["tour_a3_instruction", [11, "A3 Instruction Room"]],
  ["tour_a3_discussion", [13, "A3 Group Discussion Room"]],
  ["tour_a3_digital", [14, "A3 Digital Resource Area"]],
  ["tour_a3_it", [15, "A3 IT Office, A3-103"]],
  ["tour_campus_centre", [16, "Campus centre aerial view"]],
  ["tour_ly3_mart", [17, "LY3 Unmanned Mart GF"]],
  ["tour_music_link", [18, "Music Island link at night"]],
  ["tour_b1_overview", [19, "B1 sports aerial view"]],
  ["tour_b1_lounge", [20, "B1 Study Lounge"]],
  ["tour_b1_activity", [21, "B1 Activity Venue"]],
  ["tour_b1_mart", [22, "B1 Mini Mart"]],
  ["tour_b1_table_tennis", [23, "B1 Table Tennis Room"]],
  ["tour_b1_yoga", [24, "B1 Yoga Room"]],
  ["tour_b1_pool", [25, "B1 Swimming Pool"]],
  ["tour_b1_weights", [26, "B1 Gym weights"]],
  ["tour_b1_cardio", [27, "B1 Gym cardio"]],
  ["tour_b1_court", [28, "B1 Indoor Court"]],
  ["tour_b1_counselling", [29, "B1 Counselling Centre"]],
  ["tour_b1_lecture_hall", [30, "B1 Smart Lecture Hall"]],
  ["tour_b1_lecture_one", [31, "B1 Smart Lecture Room 1"]],
  ["tour_b1_lecture_two", [32, "B1 Smart Lecture Room 2"]],
  ["tour_ly_buildings", [33, "LY dormitories aerial view"]],
  ["tour_d_buildings", [34, "D Buildings aerial view"]],
  ["tour_track", [35, "Track and Field"]],
  ["tour_music_island", [36, "Music Island stage"]],
  ["tour_furong_lake", [37, "Furong Lake aerial view at night"]],
  ["tour_furong_bridge", [38, "Furong Bridge at night"]],
]);

export const hasSilentTour = process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" &&
  process.env.NEXT_PUBLIC_SILENT_TOUR === "yes";

export function silentRoomPreview(value: unknown) {
  if (!hasSilentTour || typeof value !== "string") return;
  const id = value.toUpperCase().replace(/[ -]/g, "");
  if (LIBRARY_ROOM_BY_ID[id]?.category !== "silent") return;
  return { id, label: id === "N206" ? "N206 actual room" : id + " preview. Same room type, photo of N206.", exact: id === "N206" };
}

export const liveTourActions = process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes"
  ? [...liveTourScenes.keys(), ...(hasSilentTour ? ["tour_silent_study"] : []), "tour_pause", "tour_resume", "tour_close"] : [];

export const tourInstructions = liveTourActions.length ? `
For visual tours, use control_screen with the matching action immediately. Understand the user's meaning in any language, including Chinese, mixed speech, spoken building codes and follow-up changes of place or floor. Keep the same call going. For a new route use show_walking_route instead. For an unspecified view of A3 use tour_a3_inside, LY3 tour_ly3_cafeteria, D6 tour_d6_ground, B1 tour_b1_overview, campus tour_campus_centre. Use the requested view when specified. Available photos:
${Array.from(liveTourScenes, ([action, [, label]]) => action + " = " + label).join("\n")}
Only show listed photos. For an unlisted floor or room (including LY3 2F) explain it has no verified photo and offer a listed view without opening a substitute. Clarify ambiguous requests. Never claim to see live activity. Use tour_pause, tour_resume and tour_close for rotation and return to call. A tour close never ends a call.
${hasSilentTour ? "For a visual preview of a silent study room (N201 through N214), including a follow-up asking to see the proposed room before booking, use control_screen action tour_silent_study. Pass roomId if known. N206 is the only photographed room. For any other silent room explicitly say this is a same-type example photographed in N206. Never change a reservation to the example room. If a pendingAction is returned, restate the original room and time and ask for fresh approval after showing the photo. A preview never approves a booking." : ""}` : "";
