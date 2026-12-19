import assert from "node:assert/strict";
import test from "node:test";
import { academicAnswer } from "../src/lib/academic-answer.ts";
import { buildCampusContext } from "../src/lib/agent-tools/server-context.ts";
import { sanitizeDemoContext } from "../src/lib/gemini-tools.ts";

const { data } = buildCampusContext(sanitizeDemoContext({}));
test("next location uses active classes, respects room updates and handles an empty timetable", () => {
  for (const q of ["Where is my next class?", "Where's my next class?", "下一堂课在哪里？", "我下一节课在哪上？"]) {
    const answer = academicAnswer(q, data, []);
    assert.ok(answer?.card?.kind === "class", q);
    assert.equal(answer.card.session.room, "A3-601");
    const moved = {...answer.card.session, room:"A2-104", status:"room-changed" as const};
    const updated = academicAnswer(q, {...data, classes:[moved]}, []);
    assert.ok(updated?.card?.kind === "class");
    assert.equal(updated.card.session.room, "A2-104");
    assert.equal(academicAnswer(q, {...data, classes:[]}, [])?.card, undefined);
  }
  assert.equal(academicAnswer("Can I go to D6 for lunch before my next class?",data,[]), undefined);
});
