import { test } from "node:test";
import assert from "node:assert/strict";
import { modelJSON } from "../src/lib/security/external.ts";
import { LiveTasks } from "../src/lib/live-tasks.ts";
import { readVoiceCampusTool } from "../src/lib/voice-campus-tools.ts";
import { CLASSES } from "../src/lib/data/academics.ts";
import { sanitizeBookings } from "../src/lib/library/policy.ts";
import { liveSetup } from "../src/lib/live-protocol.ts";

const workshop = {
  name: "网络安全工作坊", organisers: "Cybersecurity Club", participants: 50,
  date: "2026-12-28", start: "16:00", end: "20:00", roomCount: 2,
  items: [{ itemId: "plastic-chair", qty: 30 }, { itemId: "megaphone", qty: 1 }],
};
const supplied = (s: string) => s === "lim@demo.invalid";

test("contextual event patches preserve unrelated details and only add explicit setup", async () => {
  const tasks = new LiveTasks();
  const event = (a: Record<string, unknown>) => tasks.prepare("draft_event", a, {}, supplied);
  const initial = await event(workshop);
  assert.ok(initial?.card?.kind === "event");
  const { draftId } = initial.response;
  assert.equal(initial.response.submitted, false);
  assert.deepEqual(initial.card.draft.lines.flatMap(l => l.kind === "venue" ? [l.start] : []), ["16:00", "16:00"]);
  assert.ok(initial.card.issues.some(i => i.missing));
  const edit = await event({ draftId, roomCount: 1, items: [{ itemId: "plastic-chair", qty: 40 }] });
  assert.ok(edit?.card?.kind === "event");
  const d = edit.card.draft;
  assert.deepEqual([d.name, d.organisers, d.date, d.start, d.end, d.participants], [workshop.name, workshop.organisers, workshop.date, "16:00", "20:00", 50]);
  assert.equal(d.lines.filter(l => l.kind === "venue").length, 1);
  assert.deepEqual(d.lines.flatMap(l => l.kind === "item" ? [l.qty] : []), [40, 1]);
  const setup = await event({ draftId, setupMinutes: 45 });
  assert.ok(setup?.card?.kind === "event");
  assert.deepEqual(setup.card.draft.lines.flatMap(l => l.kind === "venue" ? [l.start] : []), ["15:15"]);
  for (const change of [{ draftId: "wrong" }, { start: "23:00" }, { date: "2026-11-31" }, { items: [{ itemId: "plastic-chair", qty: 999 }] }, { venueIds: ["__proto__"] }]) {
    assert.equal((await event({ draftId, ...change }))?.response.ok, false);
  }
  assert.equal(tasks.events.length, 1);
  assert.equal(tasks.events[0].start, "16:00");
});

test("club matters remain with ECA while an individual needs a supplied address", async () => {
  const tasks = new LiveTasks();
  const draft = (args: Record<string, unknown>) => tasks.prepare("draft_email", {
    subject: "Club workshop", body: "请帮忙审核我们的社团活动申请。", ...args,
  }, {}, supplied);
  const office = await draft({ recipient: "eca" });
  assert.ok(office?.card?.kind === "email");
  assert.equal(office.card.draft.to.email, "eca@xmu.edu.my");
  assert.equal((await draft({ recipient: "person" }))?.response.ok, false);
  assert.equal((await draft({ recipient: "person", name: "Dr Lim", address: "other@demo.invalid" }))?.response.ok, false);
  const person = await draft({ recipient: "person", name: "Dr Lim", address: "lim@demo.invalid" });
  assert.ok(person?.card?.kind === "email");
  assert.equal(person.card.draft.to.email, "lim@demo.invalid");
  assert.equal(person.response.delivered, false);
});

test("cancellation uses a returned ID and current eligibility even with several bookings", async () => {
  const tasks = new LiveTasks();
  const bookings = sanitizeBookings([{ roomId: "N205", date: "2026-12-15", slot: 2 }, { roomId: "N206", date: "2026-12-16", slot: 3 }]);
  const library = { bookings, events: [] };
  const cancel = () => tasks.prepare("propose_cancellation", { bookingId: bookings[1].id }, { library }, supplied);
  assert.equal((await cancel())?.response.ok, false);
  await tasks.prepare("get_live_bookings", {}, { library }, supplied);
  assert.equal((await cancel())?.bookingId, bookings[1].id);
  library.bookings = [];
  assert.equal((await cancel())?.response.ok, false);
});

test("the complete demo day is dated and no reply length or first-room directive remains", () => {
  const data = readVoiceCampusTool("get_demo_timetable", { timetable: { classes: CLASSES, notices: [] }, submitted: [] }) as { classes: { date: string }[]; regularNextWeek: { date: string }[] };
  assert.equal(data.classes.filter(c => c.date === "2026-12-15").length, CLASSES.filter(c => c.day === 1).length);
  assert.ok(data.classes.length > 1);
  assert.ok(data.regularNextWeek.length > 0 && data.regularNextWeek.every(c => c.date >= "2026-12-21" && c.date <= "2026-12-27"));
  const prompt = liveSetup("test").systemInstruction.parts[0].text;
  assert.doesNotMatch(prompt, /16 words|only the first option|only the next active/i);
  assert.match(prompt, /all matching classes/);
});

test("room references survive model serialization and expire on the next search", async () => {
  const tasks = new LiveTasks();
  const card = { kind: "rooms" as const, summary: "Silent", alternatives: false,
    options: [{ roomId: "N201", date: "2026-12-21", slot: 4, people: 2 }] };
  const search = () => JSON.parse(modelJSON(tasks.rememberRooms(card))).availableRooms[0].optionId as string;
  const first = search();
  const next = search();
  assert.notEqual(first, next);
  const choose = (optionId: string) => tasks.prepare("choose_live_room", { optionId }, {}, supplied);
  assert.equal((await choose(first))?.selected, undefined);
  assert.deepEqual((await choose(next))?.selected, card.options[0]);
});
