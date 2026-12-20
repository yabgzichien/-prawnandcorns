import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  readWorkspace,
  editAgent,
  updateChat,
  sortedChats,
  storageKey,
  validDirectory,
  members,
} from "../src/lib/conversations.ts";
import { roster, dispatch } from "../src/lib/team.ts";
test("v1 import retains history and only reads the old record", () => {
  const old = {
    team: roster,
    history: [{ id: 1, from: "You", text: "hello" }],
  };
  const w = readWorkspace({
    getItem: (k) => (k === storageKey ? null : JSON.stringify(old)),
  });
  assert.deepEqual(w.chats[0].history, old.history);
  assert.deepEqual(readWorkspace({ getItem: () => JSON.stringify(w) }), w);
});
test("separate groups, directory rename, pin and search", () => {
  const w = fresh();
  w.chats.push({
    ...w.chats[0],
    id: "b",
    title: "Pitch",
    members: ["Alex", "Ryan"],
    updatedAt: 10,
  });
  const n = updateChat(w, "project", {
    pinned: true,
    history: [{ id: 1, text: "alpha", from: "You" }],
  });
  assert.deepEqual(
    sortedChats(n, "").map((c) => c.id),
    ["project", "b"],
  );
  assert.deepEqual(
    sortedChats(n, "alpha").map((c) => c.id),
    ["project"],
  );
  assert.deepEqual(n.chats[1].history, []);
  const changed = editAgent(n, "Ryan", { ...roster[1], name: "Kai" });
  assert.deepEqual(
    members(changed, changed.chats[1]).map((a) => a.name),
    ["Alex", "Kai"],
  );
  assert.equal(changed.chats[0].history[0].text, "alpha");
  assert(!validDirectory([...roster, { ...roster[1], name: "alex" }]));
});
test("everyone includes only this chat even when replying", () => {
  const pending = dispatch(
    { id: 2, from: "You", text: "@everyone hello", reply: 1 },
    roster.slice(1),
    [{ id: 1, text: "hi", from: "Ryan" }],
    [],
    new Map(),
  );
  assert.deepEqual(
    pending.map((p) => p.name),
    ["Ryan", "Maya"],
  );
});
