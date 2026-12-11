import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { remindOptions, reminderDraftFor, reminderTitle, sharePayload } from "../src/lib/message-actions.ts";
import { isSocialReactionCandidate, socialReactionFor } from "../src/lib/chat-history/interactions.ts";
import { validateDraft } from "../src/lib/plans/entries.ts";

const at = (iso: string) => new Date(iso);

test("remind me offers an hour from now, tonight and tomorrow in campus time", () => {
  const options = remindOptions(at("2026-11-23T13:20:00+08:00"));
  assert.deepEqual(options.map(o => [o.id, o.date, o.start]), [
    ["hour", "2026-11-23", "14:20"],
    ["tonight", "2026-11-23", "20:00"],
    ["tomorrow", "2026-11-24", "09:00"],
  ]);
  assert.equal(options[0].label, "In 1 hour (14:20)");
});

test("remind me rounds up to five minutes and drops choices that are no longer ahead", () => {
  const evening = remindOptions(at("2026-11-23T19:42:00+08:00"));
  assert.deepEqual(evening.map(o => [o.id, o.start]), [["hour", "20:45"], ["tomorrow", "09:00"]]);
  const late = remindOptions(at("2026-11-23T23:30:00+08:00"));
  assert.deepEqual(late.map(o => [o.id, o.date, o.start]), [["tomorrow", "2026-11-24", "09:00"]]);
});

test("remind me reads campus time even when the instant is given in UTC", () => {
  const options = remindOptions(at("2026-11-30T17:10:00Z")); // 01:10 on 1 Dec in Malaysia
  assert.equal(options[0].date, "2026-12-01");
  assert.equal(options[0].start, "02:10");
  assert.equal(options.at(-1)?.date, "2026-12-02");
});

test("a reminder title is the first readable line of the message, without markdown", () => {
  assert.equal(reminderTitle("**Your CST2203 report** is due Friday.\nSecond line"), "Chat: Your CST2203 report is due Friday.");
  assert.equal(reminderTitle("\n\n- [Library](https://example.invalid) closes at 10 PM"), "Chat: Library closes at 10 PM");
  assert.equal(reminderTitle("   "), "");
  const long = reminderTitle("a".repeat(200));
  assert.equal(long.length, 80);
  assert.ok(long.endsWith("..."));
});

test("a reminder draft from a message passes the same checks as one typed in My plans", () => {
  const option = remindOptions(at("2026-11-23T13:20:00+08:00"))[2];
  const draft = reminderDraftFor("Check the fee notice", option);
  assert.ok(draft);
  assert.equal(validateDraft(draft), null);
  assert.deepEqual([draft.kind, draft.title, draft.date, draft.start], ["reminder", "Chat: Check the fee notice", "2026-11-24", "09:00"]);
  assert.equal(reminderDraftFor("", option), null);
});

test("share hands over the message text with a plain title, and nothing for an empty message", () => {
  assert.deepEqual(sharePayload("  Room SSR1 is free at 3 PM  ", "agent"), { title: "From XMUM Compass", text: "Room SSR1 is free at 3 PM" });
  assert.equal(sharePayload(" ", "user"), null);
});

test("short social messages get a reaction, while questions, approvals and tasks do not", () => {
  const social: Record<string, string> = {
    "Thanks": "🙏", "Thank you again!": "🙏", "Thanks 🙏": "🙏", "谢谢啦": "🙏",
    "I passed my exam!": "🎉", "I just submitted the project": "🎉",
    "haha": "😂", "lol": "😂", "哈哈哈": "😂",
    "That's awesome": "🔥", "Perfect!": "🔥", "You're the best": "🔥", "太棒了": "🔥",
    "Good night": "❤️", "See you tomorrow": "❤️", "晚安": "❤️",
  };
  for (const [prompt, emoji] of Object.entries(social)) {
    assert.equal(isSocialReactionCandidate(prompt), true, prompt);
    assert.equal(socialReactionFor(prompt), emoji, prompt);
  }
  for (const prompt of ["Yes", "OK send it", "👍", "Thanks, can you check the timetable?", "Perfect, book it", "Great, what is next?", "Good night, remind me at 7", "haha can you help", "Is that perfect?"]) {
    assert.equal(isSocialReactionCandidate(prompt), false, prompt);
    assert.equal(socialReactionFor(prompt), undefined, prompt);
  }
});

// The offline agent runs in the browser and cannot be imported here, so these guard its source text.
const agentSource = readFileSync(new URL("../src/lib/agent.ts", import.meta.url), "utf8");
const panelSource = readFileSync(new URL("../src/components/agent/AgentPanel.tsx", import.meta.url), "utf8");

test("the offline agent answers with only a reaction when, and only when, the chat allows it", () => {
  assert.match(agentSource, /const social = ctx\.allowSocialReaction && !ctx\.attachment \? socialReactionFor\(prompt\) : undefined;/);
  assert.match(panelSource, /runAgent\(contextualPrompt, \{ \.\.\.ctx, attachment, allowSocialReaction: socialEligible \}/);
});

test("every chat bubble gets the three-dot menu with reply, copy, share and remind me", () => {
  assert.equal(panelSource.match(/<MessageMoreMenu from="agent"/g)?.length, 2);
  assert.equal(panelSource.match(/<MessageMoreMenu from="user"/g)?.length, 1);
  for (const prop of ["onCopy=", "onShare=", "onRemind="]) assert.ok(panelSource.split("<MessageMoreMenu").slice(1).every(part => part.split("/>")[0].includes(prop)), prop);
});

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("hovering a message shows its action row even when the row sits one wrapper below the message", () => {
  // the student's own message and a whole reply keep the row inside a flex wrapper, so a direct-child rule alone never matched them
  assert.match(css, /\.compass-message-group:hover > \* > \.compass-message-actions button/);
  assert.match(css, /\.compass-message-group:focus-within > \* > \.compass-message-actions button/);
});

test("the Record audio label shows on hover or keyboard focus only, not after a mouse click leaves focus on the mic", () => {
  assert.match(panelSource, /text-label opacity-0 group-hover\/mic:opacity-100 group-has-\[:focus-visible\]\/mic:opacity-100/);
  assert.doesNotMatch(panelSource, /group-focus-within\/mic/);
  assert.match(panelSource, /setTimeout\(\(\) => setDictationMessage\(null\), 3000\)/);
});
