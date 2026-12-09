import { test } from "node:test";
import assert from "node:assert/strict";
import { EVENTS } from "../src/lib/data/life.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { isUpcomingCampusEventsQuery, upcomingCampusEvents } from "../src/lib/events/upcoming.ts";

test("upcoming events use the demo clock and start-time order", () => {
  assert.deepEqual(upcomingCampusEvents().map(event => event.id), ["e1", "e4", "e2", "e3"]);
  assert.deepEqual(upcomingCampusEvents(new Date("2026-11-28T08:00:00+08:00")).map(event => event.id), ["e4", "e2", "e3"]);
  assert.deepEqual(upcomingCampusEvents(new Date("2026-12-09T00:00:00+08:00")), []);
  assert.ok(EVENTS.every(event => Date.parse(`${event.date}T${event.end}:00+08:00`) > DEMO_NOW.getTime()));
});

test("event listing requests do not catch club recommendations", () => {
  assert.equal(isUpcomingCampusEventsQuery("Upcoming club events"), true);
  assert.equal(isUpcomingCampusEventsQuery("What club events are coming up?"), true);
  assert.equal(isUpcomingCampusEventsQuery("Which clubs fit my interests?"), false);
});
