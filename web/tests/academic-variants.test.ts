import assert from "node:assert/strict";
import test from "node:test";
import { academicAnswer } from "../src/lib/academic-answer.ts";
import { buildCampusContext } from "../src/lib/agent-tools/server-context.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { createSessionMemory } from "../src/lib/agent-memory.ts";

const snapshot = (ac: string[] = []) => sanitizeDemoContext({ campus: {asOf:{ac, moodle:[]}} });
const recovery = ["recovery-monday-makeup"];
const current = buildCampusContext(snapshot(recovery)).data;
const history = (...turns: string[]) => turns.map(text => ({role:"user", text}));

test("equivalent English and Chinese questions use the same rows before and after a change", async () => {
  for (const prompt of ["Which class is on Mon at 2 pm?", "What class is on 23 Nov at 14:00?", "Monday Nov 23 2pm class?", "Which lecture should I attend at 2:30 PM today?", "周一下午两点我上哪节课？", "星期一下午2点半有课吗？","11月23日14：00哪节课取消了？", "2026-11-23 14:05课表"]) {
    for (const ac of [[], recovery]) {
      const executeTool = createDemoExecutor({prompt,context:snapshot(ac),apiKey:"",model:"test"});
      const result = await runGeminiToolLoop({prompt, executeTool, apiKey:"offline", fetcher:async () => { throw Error(prompt); }});
      const card = result.cards[0];
      assert.ok(card?.kind === "schedule",prompt);
      assert.equal(card.items.some(c => c.room === "A1-210"), !!ac.length, prompt);
      assert.equal(result.text.includes("A1-210"), !!ac.length, prompt);
      assert.match(result.text,/A4-105/);
      assert.match(result.text,/A2-104/);
    }
  }
});

test("an invented slot with swapped course, room, day and time follows records, not any fixed answer", () => {
  const data = {...current, classes:[{...current.classes[0],id:"test-session",courseId:"gen1201",day:2,start:"17:15",end:"18:30",room:"TEST-777"}]};
  const result = academicAnswer("周三下午五点半上什么课",data,[])!;
  assert.match(result.text,/GEN1201.*TEST-777/);
  assert.doesNotMatch(result.text,/A1-210|ENG1101|MAT1101/);
  assert.ok(result.card?.kind === "schedule" && result.card.items[0].id === "test-session");
});

test("multi-turn corrections update time and day, use fresh rooms and stop at a topic change", async () => {
  const turns = history("Mon at 2pm which class?", "你确定吗？","What about Tuesday?", "Which room?");
  for (const ac of [[],["move-class-tue"],[]]) {
    const context = snapshot(ac);
    context.memory = {...createSessionMemory(), recentTurns: turns.map(t=>({role:"user",text:t.text}))};
    const result = createDemoExecutor({prompt:"再查一下",context,apiKey:"",model:"test"}).academicAnswer()!;
    assert.match(result.text,ac.length ? /CST1103.*A1-210/ : /CST1103.*A4-301/);
    assert.doesNotMatch(result.text,/MAT1101|ENG1101/);
  }
  assert.match(academicAnswer("那上午九点呢？",current,[],turns)!.text,/MAT1101.*A3-601/);
  assert.equal(academicAnswer("Are you sure?",current,[],[...turns,...history("How much tuition do I owe?")]),undefined);
  assert.match(academicAnswer("Which class at 14:00?",current,[])!.text,/Which day/);
  for (const prompt of ["What class on Monday 23 Dec at 14:00?", "周二11月23日下午两点上什么课", "课表 2027-11-23 14:00"]) {
    const response = academicAnswer(prompt,current,[])!;
    assert.equal(response.card,undefined);
    assert.doesNotMatch(response.text,/A1-210|ENG1101/);
  }
});

test("coursework follows the named item and current local marker in both languages", () => {
  const turns = history("Have I handed in Quiz 4?", "那 Lab 6 呢？", "确定吗？");
  const response = academicAnswer("现在呢？",current,["a1"],turns)!.text;
  assert.match(response,/Lab 6.*仅在本机/);
  assert.doesNotMatch(response,/Quiz 4/);
  assert.match(academicAnswer("Check again",current,[],turns)!.text,/Lab 6.*no submission/);
  assert.match(academicAnswer("Lab 6 交了吗？",current,["a1"])!.text,/没有上传/);
  assert.doesNotMatch(academicAnswer("Did I submit Lab 600?",current,["a1"])!.text,/Lab 6/);
  assert.match(academicAnswer("Have I submitted Mini Project Proposal?",current,[])!.text,/submitted in sample records/);
});
