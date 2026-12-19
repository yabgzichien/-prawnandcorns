import assert from "node:assert/strict";
import test from "node:test";
import { lookupService, readAfterSync } from "../src/lib/sync-read.ts";
import { localMinute, submissionChoices, submissionNotices } from "../src/lib/submission-reminders.ts";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { reminderFromDraft } from "../src/lib/plans/entries.ts";
import { buildCampusContext } from "../src/lib/agent-tools/server-context.ts";
import { sanitizeDemoContext } from "../src/lib/gemini-tools.ts";

test("resumed questions use the current rows, not a previous answer or an action", () => {
  const data = buildCampusContext(sanitizeDemoContext({campus:{asOf:{ac:["recovery-monday-makeup"],moodle:["extend-lab6-deadline"]}}})).data;
  for (const prompt of ["What classes do I have today?", "今天有哪些课？"]) {
    assert.match(readAfterSync("ac",prompt,data,null,[],[])!.text,/ENG1101.*A1-210/);
  }
  assert.match(readAfterSync("moodle","Lab 6 哪天交？",data,null,[],[])!.text,/27 Nov/);
  assert.match(readAfterSync("ac","那下午两点呢？",data,null,[],[{role:"user",text:"What classes do I have today?"}])!.text,/应上：ENG1101/);
  for (const p of ["Don't sync Moodle", "暂不连接课表", "Send my timetable", "pay fees", "预约学习室", "Remind me about Lab 6"]) {
    assert.equal(readAfterSync("ac",p,data,null,[],[]), undefined);
  }
});

test("submission reminders are timed in Malaysia, exclude past choices and stop after submission", () => {
  const now = Date.parse("2026-11-23T18:00:00+08:00");
  const task = ASSIGNMENTS.find(a => a.id === "a1")!;
  assert.deepEqual(submissionChoices(now,task.due).map(c => localMinute(c.at).slice(-5)), ["18:30","20:00","22:59"]);
  assert.equal(submissionChoices(now + 86400000,task.due).length,2);
  const r = reminderFromDraft({kind:"reminder",submissionId:task.id,title:"Submit Lab 6",date:"2026-11-23",start:"20:00",end:"",place:""},"test");
  assert.equal(submissionNotices([r],[task],new Date(now).toISOString()).length,0);
  assert.equal(submissionNotices([r],[task],r.at).length,1);
  assert.equal(submissionNotices([r],[{...task,status:"submitted"}],r.at).length,0);
});

test("combined class and deadline requests stay on the multi-tool path", () => {
  for (const prompt of ["Which classes are tomorrow and what assignments are due?", "明天有哪些课程和即将截止的作业？"]) {
    assert.equal(lookupService(prompt), undefined);
  }
});
