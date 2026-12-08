import assert from "node:assert/strict";
import test from "node:test";
import { matchOpenTool } from "../src/lib/tool-intent.ts";
import { fixCampusTypos } from "../src/lib/spelling.ts";

test("a plain request to open a campus tool names that tool", () => {
  const cases = [
    ["open assignment tab", "assignments"],
    ["Open Assignments", "assignments"],
    ["can you open my timetable?", "timetable"],
    ["go to the campus map", "map"],
    ["open courses page", "courses"],
    ["open clubs & events", "clubs"],
    ["take me to finance", "finance"],
    ["open bookings please", "bookings"],
    ["show me the help desk page", "helpdesk"],
    ["open GE planner", "electives"],
  ] as const;
  for (const [text, section] of cases) assert.equal(matchOpenTool(text), section, text);
});

test("questions and other requests that mention a tool still go to the assistant", () => {
  const cases = [
    "What are my upcoming deadlines?",
    "show my classes today",
    "show timetable",
    "open a ticket about my air-con",
    "when does the library open",
    "open assignments and plan my week",
    "is the help desk open",
  ];
  for (const text of cases) assert.equal(matchOpenTool(text), null, text);
});

test("typos and a tool name on its own still open the tool", () => {
  const cases = [
    ["open assignmnt", "assignments"],
    ["opne asignments", "assignments"],
    ["Assignment", "assignments"],
    ["timetabel", "timetable"],
    ["open campus mpa", "map"],
    ["go to finanse", "finance"],
    ["open bookigns tab", "bookings"],
  ] as const;
  for (const [text, section] of cases) assert.equal(matchOpenTool(text), section, text);
  for (const text of ["open mail", "help", "open the door", "thanks"]) assert.equal(matchOpenTool(text), null, text);
});

test("misspelt campus words are put right and other words are left alone", () => {
  assert.equal(fixCampusTypos("what are my deadlnes tomorow?"), "what are my deadlines tomorrow?");
  assert.equal(fixCampusTypos("Email Dr. Lim about the lab"), "Email Dr. Lim about the lab");
});
