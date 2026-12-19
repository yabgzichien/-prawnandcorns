import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { TOOL_EFFECTS, type RegisteredToolName } from "../src/lib/agent-harness/tool-registry.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { loadIndex, searchKnowledge } from "../src/lib/knowledge/search.ts";
import type { KnowledgeIndex } from "../src/lib/knowledge/types.ts";

const index = loadIndex(JSON.parse(readFileSync(new URL("../knowledge/index.json", import.meta.url), "utf8")) as KnowledgeIndex);

test("every registered tool in TOOL_EFFECTS executes cleanly via createDemoExecutor", async () => {
  const context = sanitizeDemoContext({
    joined: ["robo"],
    campus: {
      connected: ["moodle", "ac", "finance", "mail"],
      asOf: "2026-12-14T13:20:00+08:00",
    },
  });

  const executor = createDemoExecutor({
    prompt: "test all tools",
    context,
    apiKey: "",
    model: "gemini-2.5-flash",
    searchKnowledge: (q) => searchKnowledge(q, index),
  });

  const inputs: Record<RegisteredToolName, Record<string, unknown>> = {
    ask_guided_questions: {
      questions: [{ id: "q1", prompt: "Which day works best?", kind: "single", options: ["Monday", "Tuesday"] }],
    },
    evaluate_smart_gap: { destination: "D6" },
    simulate_what_if: { request: "what if I spend an hour at D6" },
    propose_day_recovery: {},
    get_demo_assignments: {},
    get_demo_timetable: {},
    propose_study_plan: {},
    find_demo_room: { query: "A2-305" },
    get_demo_finance: {},
    get_recent_changes: {},
    read_notice: { noticeId: "n1" },
    extract_notice: { noticeId: "n1" },
    detect_conflicts: {},
    propose_updates: {
      items: [{ kind: "reschedule", sessionId: "s1", newDate: "2026-12-15", newStart: "10:00", newEnd: "11:00", reason: "avoid clash" }],
    },
    plan_goal: { request: "finish my slides by Thursday, 2 hours" },
    assess_commitment: { request: "is it a good idea to join Robotics Night committee for 3 hours a week?" },
    prepare_preference: { request: "remember that I play badminton on Tuesday 5pm to 7pm" },
    get_my_library_bookings: {},
    get_my_clubs: {},
    find_clubs: { query: "I like robotics and photography. Which clubs fit?" },
    get_upcoming_events: {},
    get_event_applications: {},
    assess_reported_lecturer_absence: { request: "my CST1101 lecturer will be absent this week" },
    find_library_rooms: { request: "book a study room for 2 tomorrow at 3pm" },
    prepare_event_application: { request: "3 classrooms and 30 chairs for Robotics Demo Night on 31 December, 4pm to 8pm, 50 people" },
    find_finance_documents: { request: "my tuition invoice for instalment 2" },
    prepare_aska_ticket: { problem: "air-conditioner leaking in D3-402 since morning" },
    suggest_general_electives: { request: "I need 4 credits of GE and I like languages and film" },
    check_event_fit: { request: "can I go to Hack-day: Build in 6 hours?" },
    prepare_calendar_entry: { request: "remind me to buy a calculator tomorrow", kind: "todo", title: "Buy a calculator" },
    get_semester_status: {},
    search_campus_info: { query: "how much are the tuition fees" },
    prepare_leave_slip: { request: "I am sick and cannot attend class tomorrow" },
    draft_email: { department: "eca", need: "ask about joining a robotics society" },
  };

  const toolNames = Object.keys(TOOL_EFFECTS) as RegisteredToolName[];
  assert.equal(toolNames.length, Object.keys(inputs).length);

  for (const name of toolNames) {
    const result = await executor(name, inputs[name]);
    assert.ok(result && typeof result === "object", `${name} should return an object`);
    assert.ok(typeof result.summary === "string" && result.summary.length > 0, `${name} should return a non-empty summary`);
    assert.ok(result.value !== undefined, `${name} should return a value`);
  }

  // Spot-check the newly added club and event discovery tools
  const clubsRes = await executor("find_clubs", inputs.find_clubs);
  assert.equal(clubsRes.card?.kind, "clubs");
  const clubsVal = clubsRes.value as { matched: boolean; clubs: { id: string }[] };
  assert.equal(clubsVal.matched, true);
  assert.deepEqual(clubsVal.clubs.map((c) => c.id), ["robo", "photo"]);

  const upcomingRes = await executor("get_upcoming_events", {});
  const upcomingVal = upcomingRes.value as { events: { id: string }[] };
  assert.ok(upcomingVal.events.length >= 4);

  assert.deepEqual(upcomingRes.card, { kind: "upcoming-events", eventIds: upcomingVal.events.map(event => event.id) });

  const appRes = await executor("get_event_applications", {});
  assert.equal(appRes.card?.kind, "event-status");

  // Spot-check campus directions tool returning a navigable room card
  const dirExec = createDemoExecutor({
    prompt: "how do I get to A1",
    context,
    apiKey: "",
    model: "gemini-2.5-flash",
    searchKnowledge: (q) => searchKnowledge(q, index),
  });
  const a1Res = await dirExec("find_demo_room", { query: "A1", navigate: true });
  assert.equal(a1Res.card?.kind, "room");
  if (a1Res.card?.kind === "room") {
    assert.equal(a1Res.card.place.id, "A1");
    assert.equal(a1Res.card.navigate, true);
  }
  const b1Res = await dirExec("find_demo_room", { query: "B1" });
  assert.equal(b1Res.card?.kind, "room");
  if (b1Res.card?.kind === "room") {
    assert.equal(b1Res.card.place.id, "B1");
    assert.equal(b1Res.card.navigate, true);
  }
});

test("map cards support campus buildings and exact rooms, rejecting partial room codes", async () => {
  const run = createDemoExecutor({
    prompt: "Where is A1-210?", context: sanitizeDemoContext({}), apiKey: "", model: "test",
  });
  for (const query of ["A1-210", "a1 210"]) {
    const { card } = await run("find_demo_room", { query });
    assert.ok(card?.kind === "room");
    assert.equal(card.room.code, "A1-210");
    assert.equal(card.place.id, card.room.place);
  }
  const building = await run("find_demo_room", { query: "A1" });
  assert.equal(building.card?.kind, "room");
  if (building.card?.kind === "room") {
    assert.equal(building.card.place.id, "A1");
    assert.equal(building.card.room.code, "A1");
  }
  for (const query of ["A1-21", "Z9-999", ""]) {
    assert.equal((await run("find_demo_room", { query })).card, undefined);
  }
});
