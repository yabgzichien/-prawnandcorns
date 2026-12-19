import assert from "node:assert/strict";
import test from "node:test";
import { clientRequest } from "./campus-helpers.ts";
import { EMPTY_PLAN } from "../src/lib/updates/types.ts";
import { sanitizeFields } from "../src/lib/eventfit/read.ts";
import { campusRequest } from "../src/lib/agent-tools/request.ts";

test("ordinary campus requests omit all custom mail and personal labels but retain availability", async () => {
  const custom = [{ id: "custom-1-abc", from: "Demo sender", subject: "Private subject", body: "Private text", date: "2026-12-14T13:45:00+08:00" }];
  const { body } = await clientRequest([], EMPTY_PLAN, { custom });
  assert.doesNotMatch(JSON.stringify(body), /Private|Demo sender|custom-1-abc/);
  const event = { id: "demo", title: "Private appointment", start: "2026-12-14T13:45:00+08:00", end: "2026-12-14T14:45:00+08:00" };
  const data = campusRequest({ submitted: [], studySessions: [], personalEvents: [event] });
  assert.equal(data.personalEvents[0].start, event.start);
  assert.doesNotMatch(JSON.stringify(data), /Private appointment/);
});

test("poster text keeps the event, drops invisible formatting and destinations", () => {
  const out = sanitizeFields({ title: "Open\u200b Day https://example.invalid", place: "A1", extra: "unused" }, "picture");
  assert.doesNotMatch(JSON.stringify(out), /\u200b|example.invalid|unused/);
  assert.match(JSON.stringify(out), /Open Day/);
});

import { protectText, safeSource, mailPreview, safeQuery } from "../src/lib/security/external.ts";
test("sensitive data and links stay out of model searches and previews", () => {
  for (const value of ["person@example.invalid", "CST1234567", "+60 12 345 6789", "OTP 123456", "验证码 123456", "password: private", "https://example.invalid"]) {
    assert.equal(safeQuery(value), false);
    assert.ok(!protectText(value).includes(value));
  }
  assert.equal(mailPreview("Test", "OTP 123456"), null);
  assert.equal(safeQuery("library hours"), true);
  assert.ok(safeSource("https://www.xmu.edu.my/"));
  for (const url of ["https://example.invalid", "http://www.xmu.edu.my", "https://www.xmu.edu.my/?q=private"]) assert.equal(safeSource(url), false);
});

import { reviewOneMail } from "../src/lib/security/mail.ts";
import { readPictureWithGemini } from "../src/lib/eventfit/picture.ts";
import { searchKnowledge, loadIndex } from "../src/lib/knowledge/search.ts";
import { readFileSync } from "node:fs";
import { mailtoHref, composeLecturerEmail } from "../src/lib/email.ts";
const mockAnswer = (value: unknown) => Response.json({ candidates: [{content:{parts:[{text: JSON.stringify(value)}]}}] });
test("one-mail consent is mandatory and extraction has no tools, links, or campus roster", async () => {
  const sent: RequestInit[] = [];
  const settings = { provider: "gemini" as const, apiKey: "fixture", model: "gemini-2.5-flash",
    fetcher: async (url: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(new URL(String(url)).hostname, "generativelanguage.googleapis.com");
      sent.push(init!);
      return mockAnswer({facts:[{ type:"no_action", confidence:"high", summary:"No change", quote:"" }]});
    } };
  const data = {subject:"Club", body:"Demo", provider:"gemini", consent:true};
  for (const variant of [{consent:false},{provider:"openrouter"},{body:"person@example.invalid"},{body:"OTP 123456"}]) {
    assert.equal(await reviewOneMail({...data,...variant}, settings), null);
  }
  assert.equal(sent.length, 0);
  await reviewOneMail({...data, history:"Private sample"}, settings);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].redirect, "error");
  assert.doesNotMatch(String(sent[0].body), /Private sample|CST1101|student's assignments|"tools"/);
});
test("poster extraction only uses configured model and validates model fields", async () => {
  const out = await readPictureWithGemini({picture:{mime:"image/png",data:"AAAA"}, model:"gemini-2.5-flash", apiKey:"fixture", now:"2026-12-14", fetcher: async (url, init) => {
    assert.equal(new URL(String(url)).hostname, "generativelanguage.googleapis.com");
    assert.equal(init?.redirect, "error");
    assert.doesNotMatch(String(init?.body), /"tools"|personalEvents|studySessions/);
    return mockAnswer({title:"Club meeting", start:"15:00", end:"16:00", date:"2026-12-18", place:"A1", unused:"extra data"});
  }});
  assert.match(JSON.stringify(out), /Club meeting/);
  assert.doesNotMatch(JSON.stringify(out), /extra data/);
});
test("private searches skip remote embeddings and unapproved recipients cannot open mail", async () => {
  let count=0;
  const index=loadIndex(JSON.parse(readFileSync("knowledge/index.json","utf8")));
  await searchKnowledge("library person@example.invalid",index,{ vector:async()=>{count++;return [];} });
  assert.equal(count,0);
  assert.equal(mailtoHref(composeLecturerEmail("Demo", "person@example.invalid", "Class time")), undefined);
  assert.ok(mailtoHref(composeLecturerEmail("Demo", "person@demo.invalid", "Class time"))?.startsWith("mailto:"));
});

import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
test("after outside text, a separate request is required for unrelated tools", async () => {
  for (const [source, args] of [["read_notice", {noticeId:"demo"}], ["search_campus_info", {query:"library"}]] as const) {
    const calls: string[] = [];
    const steps = [{functionCall:{name:source,args}}, {functionCall:{name:"get_demo_finance",args:{}}}, {text:"Review complete."}];
    const out = await runGeminiToolLoop({prompt:"Review campus information",apiKey:"fixture",model:"gemini-2.5-flash",
      fetcher: async () => Response.json({ candidates:[{content:{role:"model",parts:[steps.shift()]}}] }),
      executeTool: async (name) => {calls.push(name); return {value:{},summary:"Read fixture"};} });
    assert.deepEqual(calls,[source]);
    assert.equal(out.cards.length,0);
  }
});

import { modelJSON } from "../src/lib/security/external.ts";
import { STUDENT } from "../src/lib/data/academics.ts";
test("the demo profile still matches the server while free text is masked", () => {
  const result = JSON.parse(modelJSON({profileId:STUDENT.id, prompt:STUDENT.id}));
  assert.equal(result.profileId,STUDENT.id);
  assert.equal(result.prompt,"[student ID]");
});
