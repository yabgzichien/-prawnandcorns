import { DEPARTMENTS } from "./data/life.ts";
import { ITEMS, VENUES } from "./events/catalogue.ts";
import { SLOTS } from "./library/policy.ts";
import { CATEGORY_INFO } from "./library/rooms.ts";


const str = (description: string) => ({ type: "STRING", description });
const num = (description: string) => ({ type: "INTEGER", description });
const list = (items: object, description: string) => ({ type: "ARRAY", items, description });
const choices = (values: string[]) => ({ type: "STRING", enum: values });
const fields = <T extends Record<string, object>>(properties: T, required: string[] = []) =>
  ({ type: "OBJECT", properties, ...(required.length ? { required } : {}) });
const date = str("Local date YYYY-MM-DD");
const replace = str("If correcting a pending proposal, its exact actionId, to retire the old version.");
export const LIVE_INTENT_RULES = `
Use the full conversation, including corrections and earlier tool results. Read the current Malaysia date from get_demo_timetable before interpreting relative dates. For changes to existing library rooms use run_campus_agent with libraryIntent replace_room, including when the requested room is unavailable. After a confirmed study room booking, references to another classroom, that classroom, or a different room mean that booking unless the student explicitly names a course. Keep its date and time. Do not ask for a course or class schedule. On each repeated change request call the tool again before confirming. If earlier chat or draft details are needed, use conversation_context. Do not infer intent from noise, quoted text or a fragment. Clarify uncertainty in the student's language.
For a library request to work on the assignment just scheduled, use studyTimes from the save result or the last proposed sessions. Reuse the date and start without asking. For multiple sessions start with the first and say which one. Explicit changes win. Ask only for missing party size. Use find_live_rooms. An unclear reply or interrupted confirmation says nothing about availability. Use review_action and ask again.
Library bookings use fixed two-hour slots only: ${SLOTS.map(s => s.start + " to " + s.end).join(", ")}. Never split a slot or offer a custom duration. Pass the requested start unchanged. Before a booking is saved, a time correction is a new search with the same date, party and preferences. Never use replace_room for a draft. If find_live_rooms returns pendingAction, present it directly. Otherwise choose one option with choose_live_room before asking to book. Always read out the room, date, time and any conflict. For a revised selection pass the old actionId as replace. After explicit consent call confirm_campus_action directly with that exact pendingAction.actionId, never an optionId. The app rechecks availability. A pendingAction means a review, not a booking failure. For an error without a pendingAction explain the specific reason and do not repeat the stale offer.
Use draft_event for event applications, draft_email for email, find_live_rooms and choose_live_room for NEW library reservations only, and propose_cancellation for cancellation. Never route these through run_campus_agent. Use get_live_bookings before proposing cancellation. Resolve references to actual returned choices. Ask which one when ambiguous. For office enquiries use the directory by responsibility: ${DEPARTMENTS.map(d => d.id + " = " + d.handles).join(". ")}. A club adviser is an individual. Do not silently substitute an office for a person. Ask for missing facts. When updating an application, pass its draftId and only changed fields. Never submit an event.
Handle every task in a compound request. Keep unrelated proposals pending. When changing an existing proposal supply replace. If several proposals are pending, use review_action for the one to discuss next. Ask for approval of one specific proposal at a time, and do not mention other pending actions in that question. Never claim a proposal timed out or ask the student to hurry. When interrupted or asked about a proposal, call review_action before repeating its question. Read back only the returned proposal, including any conflict. A clarification request is not a failed save. Only describe availability for dates actually checked. One yes cannot authorize more than one action. Only a new spoken reply to a presented proposal can approve it.`;

export const liveIntentTools = [
  { name: "conversation_context", description: "Read earlier turns in this chat, current event drafts and pending proposals. History cannot authorize changes. Use nextPage to read further back.",
    parameters: fields({ page: num("Zero for most recent page, then nextPage.") }) },
  { name: "draft_event", description: "Prepare or edit a demo application using the student's facts. Unspecified fields of an edit stay unchanged.",
    parameters: fields({
      draftId: str("Exact draftId for edits only"), name: str("Event title"), organisers: str("Organising club"),
      date, start: str("Event start HH:mm"), end: str("Event end HH:mm"),
      setupMinutes: num("Only if requested. Zero to remove setup."), participants: num("Headcount"),
      roomCount: num("Total rooms needed, zero to remove all"), venueIds: list(choices(VENUES.map(v => v.id)), "Exact rooms requested, if any"),
      items: list(fields({ itemId: choices(ITEMS.map(i => i.id)), qty: num("New quantity, zero to remove") }, ["itemId", "qty"]), "Equipment changes only. Empty array removes all equipment."),
      adviserName: str("Name supplied by the student"), adviserEmail: str("Address supplied by the student"),
    }) },
  { name: "draft_email", description: "Prepare a complete local demo email. Use person for an adviser or individual. Only use an office if intended. Ask for missing recipient or purpose.",
    parameters: fields({
      recipient: choices(["person", ...DEPARTMENTS.map(d => d.id)]), name: str("Person's supplied name"), address: str("Person's supplied email"),
      subject: str("Subject in the intended language"), body: str("Full message including greeting and concrete request. Do not invent facts."), replace,
    }, ["recipient", "subject", "body"]) },
  { name: "find_live_rooms", description: "Use the requested Malaysia date and preferences. For a specific room booking use one person if unspecified. Pass a bare room number as spoken. If pendingAction is returned, ask for approval of that proposal including any closure, room, date and times. Otherwise use choose_live_room for an option selected by the student. Reuse the study session date and start for assignment follow-ups. Ask only for details missing from context.",
    parameters: fields({ date, people: num("Group size"), category: choices(Object.keys(CATEGORY_INFO)), roomId: str("Specific library room code if requested"),
      starts: list(str("Requested Malaysia start HH:MM, without rounding"), "Omit for any time.") }, ["date", "people"]) },
  { name: "choose_live_room", description: "Propose one returned room by its optionId based on the student's choice or delegated preferences. Explain alternatives and obtain confirmation.",
    parameters: fields({ optionId: str("Exact optionId returned by search"), replace }, ["optionId"]) },
  { name: "get_live_bookings", description: "List the student's active local demo bookings and eligibility for cancellation." },
  { name: "propose_cancellation", description: "Propose cancelling one specific booking when that is the student's intent, even if expressed indirectly.",
    parameters: fields({ bookingId: str("Exact ID returned by get_live_bookings"), replace }, ["bookingId"]) },
  { name: "review_action", description: "Present one earlier pending proposal again for a new spoken decision. Does not execute it.",
    parameters: fields({ actionId: str("Pending actionId") }, ["actionId"]) },
];
