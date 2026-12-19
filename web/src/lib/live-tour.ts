import { LIBRARY_ROOM_BY_ID } from "./library/rooms.ts";
// Verified scene indices in the local 39-photo export. Never infer a room from its building.
export const liveTourScenes = new Map<string, [number, string]>([
  ["tour_a3_inside", [12, "A3 Library, Learning Commons"]],
  ["tour_a3_entrance", [8, "A3 Library entrance"]],
  ["tour_a3_innovation", [9, "A3 Innovation Space"]],
  ["tour_a3_printing", [10, "A3 Printing Service Area"]],
  ["tour_a3_instruction", [11, "A3 Instruction Room"]],
  ["tour_a3_discussion", [13, "A3 Group Discussion Room"]],
  ["tour_a3_digital", [14, "A3 Digital Resource Area"]],
  ["tour_a3_it", [15, "A3 IT Office, A3-103"]],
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
For a request to see inside A3, look around A3 Library, or see what is inside the building, use control_screen with tour_a3_inside immediately, including in Chinese or mixed languages. This opens a rotating 360 photo of the Learning Commons. Do not use directions or run_campus_agent for a visual tour. For a named space use the matching view: ${Array.from(liveTourScenes, ([action, [, label]]) => action + " = " + label).join(", ")}. Never substitute a different classroom. For an unavailable room say there is no verified photo and offer the Commons. After opening, briefly name the space and offer one or two available views. Do not claim to see live activity or invent details. During a tour use tour_pause, tour_resume or tour_close for spoken rotation and return-to-call requests. Closing a tour does not end the call.
${hasSilentTour ? "For a visual preview of a silent study room (N201 through N214), including a follow-up asking to see the proposed room before booking, use control_screen action tour_silent_study. Pass roomId if known. N206 is the only photographed room. For any other silent room explicitly say this is a same-type example photographed in N206. Never change a reservation to the example room. If a pendingAction is returned, restate the original room and time and ask for fresh approval after showing the photo. A preview never approves a booking." : ""}` : "";
