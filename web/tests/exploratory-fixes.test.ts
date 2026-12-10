import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES, NOTICES } from "../src/lib/data/academics.ts";
import { buildDailyBriefing } from "../src/lib/briefing.ts";
import { findClubs, getMyClubs, isMyClubsQuery, sanitizeJoinedClubs } from "../src/lib/clubs.ts";
import { resolveContextualTurn, createSessionMemory } from "../src/lib/agent-memory.ts";
import { analyzeReportedAbsence, isLecturerAbsenceQuery, matchCourseOrLecturer } from "../src/lib/lecturer-absence.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { parsePlanRequest, readingFromArgs } from "../src/lib/plans/parse.ts";
import { detectBookingDate } from "../src/lib/library/bookings.ts";
import { parseRoomRequest } from "../src/lib/library/search.ts";
import { parseWhatIfRequest, simulateScenario } from "../src/lib/simulation.ts";
import { parseDate } from "../src/lib/events/request.ts";
import { hasExplicitClockTime, parseRelativeDate } from "../src/lib/relative-date.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

test("P0.1 club participation query detection and state separation", async () => {
  assert.equal(isMyClubsQuery("what are the clubs that I join"), true);
  assert.equal(isMyClubsQuery("which clubs am I in?"), true);
  assert.equal(isMyClubsQuery("am I on any club waitlist?"), true);

  assert.equal(isMyClubsQuery("I like robotics and photography. Which clubs fit?"), false);
  assert.equal(isMyClubsQuery("Add a finance widget and hide clubs"), false);
  assert.equal(isMyClubsQuery("Book 3 classrooms for our club event"), false);

  const empty = getMyClubs([]);
  assert.equal(empty.totalSaved, 0);
  assert.equal(empty.confirmedMemberships.length, 0);
  assert.match(empty.message, /no saved club interests or waitlists/i);
  assert.match(empty.disclaimer, /does not connect to an official/i);

  const mixed = getMyClubs(["robo", "badm", "unknown-id"]);
  assert.deepEqual(sanitizeJoinedClubs(["robo", "badm", "robo", "invalid"]), ["robo", "badm"]);
  assert.equal(mixed.savedInterests.length, 1);
  assert.equal(mixed.savedInterests[0].id, "robo");
  assert.equal(mixed.waitlisted.length, 1);
  assert.equal(mixed.waitlisted[0].id, "badm");
  assert.equal(mixed.confirmedMemberships.length, 0);
  assert.match(mixed.message, /Confirmed official memberships: 0 verified/);

  const sanitized = sanitizeDemoContext({ joined: ["robo", "badm"] });
  const executor = createDemoExecutor({
    prompt: "what are the clubs that I join",
    context: sanitized,
    apiKey: "test",
    model: "gemini-2.5-flash",
  });
  const res = await executor("get_my_clubs", {});
  assert.equal(res.card?.kind, "my-clubs");
  const value = res.value as { savedInterests: unknown[]; waitlisted: unknown[]; confirmedMemberships: unknown[]; saved: boolean };
  assert.equal(value.saved, false);
  assert.equal(value.savedInterests.length, 1);
  assert.equal(value.waitlisted.length, 1);
  assert.equal(value.confirmedMemberships.length, 0);
});

test("findClubs and find_clubs match recruiting demo clubs by interests", async () => {
  const match = findClubs("I like robotics and photography. Which clubs fit?", CLASSES);
  assert.equal(match.matched, true);
  assert.deepEqual(match.clubs.map((c) => c.id), ["robo", "photo"]);
  assert.equal(match.clashes.length, 0);

  const aiMatch = findClubs("any ai clubs?", CLASSES);
  assert.equal(aiMatch.matched, true);
  assert.equal(aiMatch.clubs[0].id, "robo");

  const executor = createDemoExecutor({
    prompt: "I like robotics and photography. Which clubs fit?",
    context: sanitizeDemoContext({}),
    apiKey: "test",
    model: "gemini-2.5-flash",
  });
  const res = await executor("find_clubs", { query: "I like robotics and photography. Which clubs fit?" });
  assert.equal(res.card?.kind, "clubs");
  const value = res.value as { matched: boolean; clubs: { id: string }[]; clashes: unknown[] };
  assert.equal(value.matched, true);
  assert.deepEqual(value.clubs.map((c) => c.id), ["robo", "photo"]);
  assert.equal(value.clashes.length, 0);
});

test("P0.2 consistent demo clock anchors relative dates to DEMO_NOW without inventing times", async () => {
  assert.equal(parseRelativeDate("I need to go to swimming later", DEMO_NOW)?.date, "2026-11-23");
  assert.equal(hasExplicitClockTime("I need to go to swimming later"), false);
  assert.equal(hasExplicitClockTime("I need to go to swimming later at 5pm"), true);

  const plan = parsePlanRequest("I need to go to swimming later", DEMO_NOW);
  assert.equal(plan.isRequest, true);
  assert.equal(plan.kind, "event");
  assert.equal(plan.draft.date, "2026-11-23");
  assert.equal(plan.draft.start, "");
  assert.equal(plan.draft.end, "");
  assert.deepEqual(plan.missing, ["start"]);

  // Rejects drifted OS date (e.g. 2026-11-30) and invented clock times from model args
  const checked = readingFromArgs(
    { kind: "event", title: "Swimming", date: "2026-11-30", start: "17:00", end: "18:00" },
    "I need to go to swimming later",
    DEMO_NOW,
  );
  assert.equal(checked.draft.date, "2026-11-23");
  assert.equal(checked.draft.start, "");
  assert.equal(checked.draft.end, "");
  assert.deepEqual(checked.missing, ["start"]);

  const executor = createDemoExecutor({
    prompt: "I need to go to swimming later",
    context: sanitizeDemoContext({}),
    apiKey: "test",
    model: "gemini-2.5-flash",
  });
  const toolRes = await executor("prepare_calendar_entry", {
    request: "Go to swimming",
    kind: "event",
    title: "Swimming",
    date: "2026-11-30",
    start: "18:00",
    end: "19:00",
  });
  const val = toolRes.value as { entry: { date: string; start: string; end: string }; missing: string[]; saved: boolean };
  assert.equal(val.saved, false);
  assert.equal(val.entry.date, "2026-11-23");
  assert.equal(val.entry.start, "");
  assert.deepEqual(val.missing, ["start"]);

  // Other date consumers remain anchored to DEMO_NOW
  assert.equal(detectBookingDate("What did I book yesterday?", DEMO_NOW), "2026-11-22");
  assert.equal(detectBookingDate("What did I book next Monday?", DEMO_NOW), "2026-11-30");
  assert.equal(parseRoomRequest("book a study room for 2 tomorrow at 3pm", DEMO_NOW).date, "2026-11-24");
  assert.equal(parseDate("tomorrow", DEMO_NOW), "2026-11-24");
  const sim = parseWhatIfRequest("What if I spend one hour at D6 today?", {
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [],
    personalEvents: [],
    bookings: [],
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(sim.date, "2026-11-23");
});

test("P0.3 user-reported lecturer absence separates official notices, clarifies course, and simulates safely", async () => {
  assert.equal(isLecturerAbsenceQuery("my lecturer will absent this week"), true);
  assert.equal(isLecturerAbsenceQuery("Is my 2pm class still on?"), false);
  assert.equal(matchCourseOrLecturer("Dr. Lim")?.code, "CST1101");
  assert.equal(matchCourseOrLecturer("CST1101")?.code, "CST1101");

  const unclear = analyzeReportedAbsence({
    text: "my lecturer will absent this week",
    classes: CLASSES,
    notices: NOTICES,
    now: DEMO_NOW,
  });
  assert.equal(unclear.status, "needs-clarification");
  assert.match(unclear.officialNoticesSummary, /MAT1101/);

  // Multi-turn follow-up resolution via Contextual Memory
  const turn1 = resolveContextualTurn("my lecturer will absent this week", createSessionMemory(), {
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [],
    personalEvents: [],
    bookings: [],
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(turn1.nextMemory.pendingAbsenceClarification, true);
  const turn2 = resolveContextualTurn("CST1101", turn1.nextMemory, {
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [],
    personalEvents: [],
    bookings: [],
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(turn2.intentOverride, "lecturer-absence");
  assert.equal(turn2.nextMemory.confirmed.courseCode, "CST1101");
  assert.equal(turn2.nextMemory.pendingAbsenceClarification, false);

  const identified = analyzeReportedAbsence({
    text: "My lecturer for CST1101 will absent this week",
    classes: CLASSES,
    notices: NOTICES,
    now: DEMO_NOW,
  });
  assert.equal(identified.status, "identified");
  assert.equal(identified.affectedUpcoming.length, 2); // Wed Lab + Fri Tutorial
  assert.equal(CLASSES.filter((c) => c.courseId === "cst1101" && c.status === "cancelled").length, 0);

  const sim = simulateScenario(identified.simulationParams, {
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [],
    personalEvents: [],
    bookings: [],
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(sim.params.kind, "lecturer_absence");
  assert.equal(sim.deltaStudyMinutes, 120);
  assert.equal(sim.proposedChanges.length, 0);
  assert.ok(sim.alternatives.length > 0);
  assert.match(sim.assumptions[0], /official timetable entries remain unchanged/i);

  // MAT1101 distinguishes officially cancelled Mon 14:00 tutorial from upcoming Tue/Thu sessions
  const mat = analyzeReportedAbsence({
    text: "Prof. Chen will be absent this week",
    classes: CLASSES,
    notices: NOTICES,
    now: DEMO_NOW,
  });
  assert.equal(mat.status, "identified");
  assert.equal(mat.alreadyOfficiallyCancelled.length, 1);
  assert.equal(mat.affectedUpcoming.length, 2);

  const executor = createDemoExecutor({
    prompt: "my lecturer will absent this week",
    context: sanitizeDemoContext({}),
    apiKey: "test",
    model: "gemini-2.5-flash",
  });
  const step1 = await executor("assess_reported_lecturer_absence", { request: "my lecturer will absent this week" });
  assert.equal((step1.value as { status: string; officialTimetableModified: boolean }).status, "needs_clarification");
  assert.equal((step1.value as { officialTimetableModified: boolean }).officialTimetableModified, false);

  const step2 = await executor("assess_reported_lecturer_absence", {
    request: "My lecturer for CST1101 will absent this week",
    courseOrLecturer: "CST1101",
  });
  assert.equal(step2.card?.kind, "what-if");
  assert.equal((step2.value as { officialTimetableModified: boolean }).officialTimetableModified, false);
});

test("P1 daily briefing distinguishes next study session, next class, next deadline, and active vs cancelled counts", () => {
  const baseBrief = buildDailyBriefing({
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [],
    personalEvents: [],
    bookings: [],
    notices: NOTICES,
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(baseBrief.metrics.classesToday, 2);
  assert.equal(baseBrief.metrics.cancelledToday, 1);
  assert.equal(baseBrief.nextCommitment?.kindLabel, "Next class");
  assert.equal(baseBrief.nextDeadline?.title, "Lab 6: Loops & Arrays");

  const withStudyBrief = buildDailyBriefing({
    classes: CLASSES,
    assignments: ASSIGNMENTS,
    studySessions: [
      {
        id: "s1",
        taskId: "a1",
        title: "Lab 6: Loops & Arrays",
        start: "2026-11-23T13:30:00+08:00",
        end: "2026-11-23T14:30:00+08:00",
      },
    ],
    personalEvents: [],
    bookings: [],
    notices: NOTICES,
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(withStudyBrief.nextCommitment?.kindLabel, "Next study session");
  assert.equal(withStudyBrief.nextCommitment?.label, "Lab 6: Loops & Arrays");
  assert.equal(withStudyBrief.nextCommitment?.start, "13:30");
  assert.equal(withStudyBrief.nextClass?.label, "ENG1101 Lecture");
  assert.equal(withStudyBrief.nextClass?.start, "16:00");
  assert.equal(withStudyBrief.nextDeadline?.title, "Lab 6: Loops & Arrays");
});
