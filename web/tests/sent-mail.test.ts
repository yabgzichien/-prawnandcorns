import assert from "node:assert/strict";
import test from "node:test";
import { addSent, parseSent } from "../src/lib/sent-mail.ts";

const mail = { to: { name: "Finance Office", email: "finance@xmu.edu.my" }, subject: "Query", body: "Hello" };

test("sending the same message twice keeps one entry, newest first", () => {
  const one = addSent([], mail, "2026-12-02T02:00:00.000Z");
  assert.equal(addSent(one, mail, "2026-12-02T02:01:00.000Z").length, 1);
  const two = addSent(one, { ...mail, subject: "Another" }, "2026-12-02T02:02:00.000Z");
  assert.deepEqual(two.map((m) => m.subject), ["Another", "Query"]);
});

test("a damaged sent list is ignored and the list is capped", () => {
  assert.deepEqual(parseSent("nope"), []);
  assert.deepEqual(parseSent('[{"id":1}]'), []);
  let list = parseSent("[]");
  for (let i = 0; i < 40; i++) list = addSent(list, { ...mail, body: `b${i}` }, `2026-12-02T02:00:${String(i).padStart(2, "0")}.000Z`);
  assert.equal(list.length, 30);
});
