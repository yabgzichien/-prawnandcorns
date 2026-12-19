import assert from "node:assert/strict";
import test from "node:test";
import { createMirror, isRoomCode, newRoomCode, readRoom, redactName, ROOM_KEY, ROOM_STUDENT_KEY, STUDENT_STATE_KEY, studentStateKey, type Role } from "../src/lib/room/mirror.ts";
import { CONNECTIONS_KEY } from "../src/lib/connectors/connections.ts";
import { DEMO_FOLLOWUP_KEY } from "../src/lib/sync/assignment-followup.ts";
import { SYNC_KEY } from "../src/lib/sync/store.ts";
import { SCENARIO_KEY } from "../src/lib/world/storage.ts";

const memory = () => {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};

/** A fake room: every push lands in `rows` and reaches the other device, the way Realtime would. */
function pair() {
  const rows: Record<string, string | null> = {};
  const devices: Record<Role, { storage: ReturnType<typeof memory>; mirror: ReturnType<typeof createMirror>; announced: number }> = {} as never;
  for (const role of ["student", "console"] as Role[]) {
    const storage = memory();
    const d = { storage, announced: 0, mirror: null as unknown as ReturnType<typeof createMirror> };
    d.mirror = createMirror({
      role, storage, studentName: () => (role === "student" ? storage.getItem("name") : null), announce: () => { d.announced++; },
      push: (key, value) => { rows[key] = value; devices[role === "student" ? "console" : "student"].mirror.remote(key, value); },
    });
    devices[role] = d;
  }
  return { rows, ...devices };
}

test("room codes are short, readable and checked", () => {
  const code = newRoomCode();
  assert.equal(code.length, 8);
  assert.ok(isRoomCode(code));
  assert.equal(isRoomCode("ABC"), false);
  assert.equal(isRoomCode("abc-1234"), false);
});

test("an event triggered on the phone reaches the laptop, and a reset on the laptop clears the phone", () => {
  const { rows, student, console: phone } = pair();
  student.mirror.start({});
  phone.mirror.start({ ...rows });
  phone.storage.setItem(SCENARIO_KEY, JSON.stringify(["fee-deadline"]));
  phone.mirror.scan();
  assert.equal(student.storage.getItem(SCENARIO_KEY), JSON.stringify(["fee-deadline"]));
  assert.ok(student.announced > 0);
  student.storage.removeItem(SCENARIO_KEY);
  student.mirror.scan();
  assert.equal(phone.storage.getItem(SCENARIO_KEY), null);
});

test("the laptop's student state reaches the phone under its own key, and the phone cannot overwrite it", () => {
  const { student, console: phone } = pair();
  student.storage.setItem(STUDENT_STATE_KEY, JSON.stringify({ tickets: [{ id: "t1" }] }));
  phone.storage.setItem(STUDENT_STATE_KEY, JSON.stringify({ tickets: [] })); // the phone's own AppProvider copy
  phone.mirror.start({});
  student.mirror.start({});
  assert.equal(phone.storage.getItem(ROOM_STUDENT_KEY), JSON.stringify({ tickets: [{ id: "t1" }] }));
  assert.equal(phone.storage.getItem(STUDENT_STATE_KEY), JSON.stringify({ tickets: [] }));
  student.mirror.remote(STUDENT_STATE_KEY, "{}");
  student.mirror.remote(STUDENT_STATE_KEY, null);
  assert.equal(student.storage.getItem(STUDENT_STATE_KEY), JSON.stringify({ tickets: [{ id: "t1" }] }));
});

test("a phone joining takes the room's state, so stale rehearsal events are not pushed", () => {
  const { rows, console: phone } = pair();
  phone.storage.setItem(SCENARIO_KEY, JSON.stringify(["old-rehearsal"]));
  phone.mirror.start({ [SCENARIO_KEY]: JSON.stringify(["live"]) });
  assert.equal(phone.storage.getItem(SCENARIO_KEY), JSON.stringify(["live"]));
  assert.equal(rows[SCENARIO_KEY], undefined);
});

test("oversized or unknown remote values are ignored", () => {
  const { console: phone } = pair();
  phone.mirror.start({});
  phone.mirror.remote(SCENARIO_KEY, "x".repeat(70000));
  phone.mirror.remote("compass:theme:v1", "dark");
  assert.equal(phone.storage.getItem(SCENARIO_KEY), null);
  assert.equal(phone.storage.getItem("compass:theme:v1"), null);
});

test("a typed visitor name never leaves the laptop", () => {
  const { rows, student } = pair();
  student.storage.setItem("name", "Mei Ling Wong");
  student.storage.setItem(STUDENT_STATE_KEY, JSON.stringify({ eventApplications: [{ applicant: { name: "Mei Ling Wong", id: "CST2404000" } }], tickets: [{ description: "Hi, Mei here. The air-con leaks." }] }));
  student.mirror.start({});
  const sent = rows[STUDENT_STATE_KEY]!;
  assert.doesNotMatch(sent, /Mei/);
  assert.match(sent, /Alex Tan/);
  assert.match(sent, /Hi, Alex here/);
  assert.equal(redactName('{"a":"Alex Tan"}', "Alex Tan"), '{"a":"Alex Tan"}');
});

test("console pages read the mirrored student state only while this device is the phone", () => {
  const s = memory();
  assert.equal(studentStateKey(s), STUDENT_STATE_KEY);
  s.setItem(ROOM_KEY, JSON.stringify({ room: "abcd2345", role: "console" }));
  assert.deepEqual(readRoom(s), { room: "abcd2345", role: "console" });
  assert.equal(studentStateKey(s), ROOM_STUDENT_KEY);
  s.setItem(ROOM_KEY, JSON.stringify({ room: "bad", role: "console" }));
  assert.equal(readRoom(s), null);
});

test("the phone sees what Compass connected and synced, and the follow-up trigger goes back to the laptop", () => {
  const { rows, student, console: phone } = pair();
  student.mirror.start({});
  phone.mirror.start({ ...rows });
  student.storage.setItem(CONNECTIONS_KEY, '{"moodle":true}');
  student.storage.setItem(SYNC_KEY, '{"snapshot":{"asOf":{"moodle":"x"}}}');
  student.mirror.scan();
  assert.equal(phone.storage.getItem(CONNECTIONS_KEY), '{"moodle":true}');
  assert.equal(phone.storage.getItem(SYNC_KEY), '{"snapshot":{"asOf":{"moodle":"x"}}}');
  phone.storage.setItem(DEMO_FOLLOWUP_KEY, '"moodle:a7"');
  phone.mirror.scan();
  assert.equal(student.storage.getItem(DEMO_FOLLOWUP_KEY), '"moodle:a7"');
  phone.storage.setItem(CONNECTIONS_KEY, "{}"); // the phone cannot overwrite what Compass owns
  phone.mirror.scan();
  assert.equal(rows[CONNECTIONS_KEY], '{"moodle":true}');
  assert.equal(student.storage.getItem(CONNECTIONS_KEY), '{"moodle":true}');
});
