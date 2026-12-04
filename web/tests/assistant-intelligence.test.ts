import { test } from "node:test";
import assert from "node:assert/strict";
import { rippleImpacts } from "../src/lib/assistant-intelligence/ripple.ts";
import { compareCommitment } from "../src/lib/assistant-intelligence/compare.ts";
import { assignmentOutcome } from "../src/lib/assistant-intelligence/follow-through.ts";
import { CLASSES, ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { parseCommitmentQuestion } from "../src/lib/advice/commitment.ts";
import type { Change } from "../src/lib/sync/types.ts";
const changed = { ...CLASSES[1], status: "makeup" as const };
const change: Change = { id: "change-1", type: "changed", system: "ac", itemId: "ac:class:" + changed.id, itemKind: "class", item: { id: "ac:class:" + changed.id, source: "ac", kind: "class", courseId: changed.courseId, courseCode: "MAT1101", sessionKind: "Tutorial", day: changed.day, start: changed.start, end: changed.end, room: changed.room, status: "make-up" }, since: [], now: [] };
const session = { id: "study-1", taskId: "a1", title: "Lab 6", start: "2026-11-23T14:00:00+08:00", end: "2026-11-23T15:00:00+08:00" };
test("Ripple identifies affected study and personal plans from a changed class, not unrelated clashes", () => {
 const impacts = rippleImpacts([change], { thisWeek: [changed], studySessions: [session], assignments: ASSIGNMENTS, personalEvents: [{ id:"meeting",title:"Meeting",start:session.start,end:session.end },{ id:"other",title:"Other",start:"2026-11-24T14:00:00+08:00",end:"2026-11-24T15:00:00+08:00" }] });
 assert.ok(impacts.some(i => i.kind === "study" && i.assignmentId === "a1"));
 assert.ok(impacts.some(i => i.kind === "event" && i.targetId === "meeting"));
 assert.ok(!impacts.some(i => i.targetId === "other"));
 assert.deepEqual(rippleImpacts([{...change,type:"removed"}],{thisWeek:[changed],studySessions:[session]}),[]);
});
test("What if compares same assumptions and never mutates the original request", () => {
 const request = parseCommitmentQuestion("Should I join the hackathon committee? 5 hours a week");
 const baseline = JSON.stringify(request);
 const result = compareCommitment({ request, sources: { thisWeek: CLASSES, assignments: ASSIGNMENTS }, assignments: ASSIGNMENTS }, 2);
 assert.equal(JSON.stringify(request),baseline);
 assert.equal(result.full.hours,5);
 assert.equal(result.reduced.hours,2);
 assert.equal(result.none.hours,0);
 assert.ok(result.reduced.minimumSlack >= result.full.minimumSlack);
 assert.ok(result.none.minimumSlack >= result.reduced.minimumSlack);
});
test("follow-through distinguishes planned work, locally marked done and fictional source submission", () => {
 const task = ASSIGNMENTS.find(a=>a.id==="a1")!;
 assert.equal(assignmentOutcome(task, [], []).state,"needs-plan");
 assert.equal(assignmentOutcome(task, [session], []).state,"planned");
 assert.equal(assignmentOutcome(task, [session], ["a1"]).state,"marked-done");
 assert.equal(assignmentOutcome({...task,status:"submitted"},[],[]).state,"submitted");
 assert.equal(assignmentOutcome(undefined,[],[]).state,"unavailable");
});

test("follow-through records quiet plan transitions and resumes attention only once per lost plan", async () => {
 const { reconcileWatches, watchNotifications, parseWatches } = await import("../src/lib/assistant-intelligence/follow-through.ts");
 const task = ASSIGNMENTS.find(a=>a.id==="a1")!;
 const observedAt = "2026-11-23T13:30:00+08:00";
 const watches = [{ assignmentId: "a1", startedAt: observedAt, lastState: "needs-plan" as const, revision: 0 }];
 const base = { watches, assignments: [task], studySessions: [session], submitted: [], observedAt };
 const planned = reconcileWatches(base);
 assert.equal(planned[0].lastState, "planned");
 assert.equal(watchNotifications({...base,watches:planned,store:{}}).length, 0);
 const lost = reconcileWatches({...base,watches:planned,studySessions:[]});
 const notice = watchNotifications({...base,watches:lost,studySessions:[],store:{}});
 assert.equal(notice.length,1);
 assert.equal(notice[0].action,true);
 assert.deepEqual(reconcileWatches({...base,watches:lost,studySessions:[]}), lost);
 assert.deepEqual(parseWatches(JSON.stringify(lost)),lost);
 const done = reconcileWatches({...base,watches:lost,studySessions:[],submitted:["a1"]});
 const completion = watchNotifications({...base,watches:done,studySessions:[],submitted:["a1"],store:{}});
 assert.notEqual(completion[0].key,notice[0].key);
 assert.equal(completion[0].action,false);
 assert.match(completion[0].text,/not confirmed/);
});
