import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dispatch,
  makePrompt,
  validTeam,
  tags,
  parseTurn,
  roster,
} from "../src/lib/team.ts";
const user = { id: 1, from: "You", text: "@alex Decide" };
const m = { id: 2, from: "Alex", text: "@Ryan can you check? @Ryan", reply: 1 };
const task = { name: "Ryan", target: 2 };
test("unique handles including Chinese", () => {
  assert(validTeam([...roster, { ...roster[0], name: "小明" }]));
  for (const name of ["you", "Alex", "alex", "everyone", "@Joe", "A B"])
    assert(!validTeam([...roster, { ...roster[0], name }]));
  assert.deepEqual(
    tags("a@Ryan.com @小明，@Alexandra", [
      { ...roster[0], name: "小明" },
      ...roster,
    ]),
    ["小明"],
  );
});
test("direct mentions replace a queued broadcast and target the new message", () => {
  const all = dispatch({ ...user, text: "Hello" }, roster, [], [], new Map());
  assert.equal(all.length, 3);
  assert.deepEqual(dispatch(user, roster, [], [], new Map()), [
    { name: "Alex", target: 1 },
  ]);
  assert.deepEqual(
    dispatch(
      m,
      roster,
      [{ ...user, text: "Hello" }, m],
      all.slice(1),
      new Map(),
    ),
    [task, all[2]],
  );
});
test("quote routes to its author, explicit mention takes priority", () => {
  assert.deepEqual(
    dispatch(
      { ...user, text: "Why?", reply: 2 },
      roster,
      [user, m],
      [],
      new Map(),
    ),
    [{ name: "Alex", target: 1 }],
  );
  assert.deepEqual(
    dispatch(
      { ...user, text: "@Maya Why?", reply: 2 },
      roster,
      [user, m],
      [],
      new Map(),
    ),
    [{ name: "Maya", target: 1 }],
  );
});
test("ignore self mentions and stop ping pong", () => {
  assert.deepEqual(
    dispatch(
      { ...m, text: "@Alex @Ryan" },
      roster,
      [user, m],
      [],
      new Map([["Ryan", 2]]),
    ),
    [],
  );
});
test("role and quoted message are actually passed into the next request", () => {
  const req = makePrompt(roster, [user, m], task, false);
  assert(req.instructions.includes(roster[1].job));
  assert(req.prompt.includes(m.text));
  assert.deepEqual(
    parseTurn(
      { reply: 555, text: "Maya, check this. NONE", mention: "Maya" },
      roster,
      [user, m],
      task,
    ),
    { reply: 2, text: "@Maya, check this." },
  );
  assert.deepEqual(
    parseTurn(
      { reply: 1, text: "OK", mention: "unknown" },
      roster,
      [user, m],
      task,
    ),
    { reply: 1, text: "OK" },
  );
});
test("deduplicate explicit recipients and never forward their answers", () => {
  for (const text of ["@Alex", "@Alex @Ryan @alex"]) {
    const root = { ...user, text };
    const tasks = dispatch(root, roster, [root], [], new Map());
    assert.deepEqual(
      tasks.map((t) => t.name),
      text === "@Alex" ? ["Alex"] : ["Alex", "Ryan"],
    );
    assert.deepEqual(
      dispatch(
        { ...m, text: "@Maya please check" },
        roster,
        [root, m],
        tasks.slice(1),
        new Map(),
      ),
      tasks.slice(1),
    );
  }
});
test("no claims of real Moodle or AC connections in the agent instructions", () => {
  const instructions = makePrompt(roster, [user, m], task, false).instructions;
  assert.match(
    instructions,
    /Moodle and Academic Centre \(AC\) are disconnected/,
  );
});
