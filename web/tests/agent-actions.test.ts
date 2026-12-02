import test from "node:test";
import assert from "node:assert/strict";
import {
  ACTION_CATEGORIES,
  AGENT_ACTIONS,
  formatFollowUpAction,
  getEmptyStateSubtitle,
  selectQuickActions,
} from "../src/lib/agent-actions.ts";

test("action catalog separates short display labels from prompts across all 4 categories", () => {
  assert.deepEqual(
    ACTION_CATEGORIES.map((c) => c.label),
    ["Plan & organise", "Academic", "Campus services", "Explore possibilities"],
  );
  assert.ok(AGENT_ACTIONS.length >= 20);

  for (const action of AGENT_ACTIONS) {
    assert.ok(action.label.length > 0 && action.label.length <= 28, action.id);
    assert.ok(action.description.length > 0 && action.description.length <= 60, action.id);
    assert.notEqual(action.label, action.prompt, action.id);
    if (action.mode === "prefill") {
      assert.ok(action.prefillHint && action.prefillHint.length > 0, `${action.id} needs prefillHint`);
    }
  }
});

test("complex user-specific actions prefill instead of silently submitting fictional details", () => {
  const mustPrefill = ["book-room", "add-event", "set-reminder", "report-fault", "finance-email", "report-absence", "find-room"];
  for (const id of mustPrefill) {
    const found = AGENT_ACTIONS.find((a) => a.id === id);
    assert.ok(found, id);
    assert.equal(found.mode, "prefill", `${id} should prefill`);
  }

  const readOnlyRun = ["plan-break", "recover-day", "plan-week", "upcoming-deadlines", "my-bookings", "my-clubs"];
  for (const id of readOnlyRun) {
    const found = AGENT_ACTIONS.find((a) => a.id === id);
    assert.ok(found, id);
    assert.equal(found.mode, "run", `${id} should run immediately`);
  }
});

test("selectQuickActions deterministically picks 4 context-relevant actions without Gemini calls", () => {
  const homeDefault = selectQuickActions({
    pathname: "/",
    bookingsCount: 0,
    joinedClubsCount: 0,
    urgentDeadlinesCount: 2,
    hasScheduleChanges: false,
  });
  assert.deepEqual(homeDefault.map((a) => a.id), ["plan-break", "recover-day", "plan-week", "upcoming-deadlines"]);

  const homeWithBooking = selectQuickActions({
    pathname: "/",
    bookingsCount: 1,
    joinedClubsCount: 0,
    urgentDeadlinesCount: 1,
    hasScheduleChanges: false,
  });
  assert.deepEqual(homeWithBooking.map((a) => a.id), ["plan-break", "recover-day", "my-bookings", "upcoming-deadlines"]);

  const libraryNew = selectQuickActions({
    pathname: "/library",
    bookingsCount: 0,
    joinedClubsCount: 0,
    urgentDeadlinesCount: 0,
    hasScheduleChanges: false,
  });
  assert.deepEqual(libraryNew.map((a) => a.id), ["book-room", "my-bookings", "plan-break", "upcoming-deadlines"]);

  const libraryWithBooking = selectQuickActions({
    pathname: "/hub",
    hubSection: "library",
    bookingsCount: 2,
    joinedClubsCount: 0,
    urgentDeadlinesCount: 0,
    hasScheduleChanges: false,
  });
  assert.deepEqual(libraryWithBooking.map((a) => a.id), ["my-bookings", "book-room", "plan-break", "upcoming-deadlines"]);

  const clubsJoined = selectQuickActions({
    pathname: "/clubs",
    bookingsCount: 0,
    joinedClubsCount: 1,
    urgentDeadlinesCount: 0,
    hasScheduleChanges: false,
  });
  assert.equal(clubsJoined[0].id, "my-clubs");

  const assignments = selectQuickActions({
    pathname: "/hub",
    hubSection: "assignments",
    bookingsCount: 0,
    joinedClubsCount: 0,
    urgentDeadlinesCount: 3,
    hasScheduleChanges: false,
  });
  assert.deepEqual(assignments.map((a) => a.id), ["upcoming-deadlines", "plan-week", "what-if-event", "set-reminder"]);
  assert.match(
    getEmptyStateSubtitle({
      pathname: "/hub",
      hubSection: "assignments",
      bookingsCount: 0,
      joinedClubsCount: 0,
      urgentDeadlinesCount: 3,
      hasScheduleChanges: false,
    }),
    /3 assignments due soon/,
  );

  assert.deepEqual(
    selectQuickActions({
      pathname: "/hub",
      hubSection: "timetable",
      bookingsCount: 0,
      joinedClubsCount: 0,
      urgentDeadlinesCount: 0,
      hasScheduleChanges: false,
    }).map((a) => a.id),
    ["check-class", "recover-day", "plan-break", "report-absence"],
  );
  assert.deepEqual(
    selectQuickActions({
      pathname: "/hub",
      hubSection: "courses",
      bookingsCount: 0,
      joinedClubsCount: 0,
      urgentDeadlinesCount: 0,
      hasScheduleChanges: false,
    }).map((a) => a.id),
    ["find-electives", "exam-dates", "upcoming-deadlines", "plan-week"],
  );
  assert.equal(
    selectQuickActions({
      pathname: "/hub",
      hubSection: "events",
      bookingsCount: 0,
      joinedClubsCount: 1,
      urgentDeadlinesCount: 0,
      hasScheduleChanges: false,
    })[0].id,
    "my-clubs",
  );
});

test("formatFollowUpAction shortens verbose prompts while preserving exact underlying prompt", () => {
  const f1 = formatFollowUpAction("What if I go to LY3 instead?");
  assert.equal(f1.label, "Try LY3 instead");
  assert.equal(f1.prompt, "What if I go to LY3 instead?");
  assert.equal(f1.mode, "run");

  const f2 = formatFollowUpAction("My lecturer for CST1101 will be absent this week");
  assert.equal(f2.label, "CST1101 absent");
  assert.equal(f2.prompt, "My lecturer for CST1101 will be absent this week");

  const f3 = formatFollowUpAction("Help me plan my week around my deadlines");
  assert.equal(f3.label, "Plan my week");
});
