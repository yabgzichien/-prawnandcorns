import { test } from "node:test";
import assert from "node:assert/strict";
import { readVoiceCampusTool } from "../src/lib/voice-campus-tools.ts";
import { CLASSES, ASSIGNMENTS } from "../src/lib/data/academics.ts";

test("voice reads the same fictional timetable and assignments as chat", () => {
  const ctx = { timetable: { classes: CLASSES, notices: [] }, assignments: ASSIGNMENTS, submitted: [] };
  const result = readVoiceCampusTool("get_demo_timetable", ctx);
  assert.equal("classes" in result, true);
  assert.equal("tasks" in readVoiceCampusTool("get_demo_assignments", ctx), true);
  assert.deepEqual(readVoiceCampusTool("book_library_room", ctx), { error: "This action is not available in voice. Continue in text chat for review and approval." });
  assert.equal("error" in readVoiceCampusTool("get_demo_timetable", { submitted: [] }), true);
});
