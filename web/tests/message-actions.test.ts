import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isSeenByAgent, needsTimeDivider, timeDividerLabel, remindOptions, reminderDraftFor, reminderTitle, sharePayload } from "../src/lib/message-actions.ts";
import { isSocialReactionCandidate, socialReactionFor } from "../src/lib/chat-history/interactions.ts";
import { validateDraft } from "../src/lib/plans/entries.ts";

const at = (iso: string) => new Date(iso);

test("remind me offers an hour from now, tonight and tomorrow in campus time", () => {
  const options = remindOptions(at("2026-12-14T13:20:00+08:00"));
  assert.deepEqual(options.map(o => [o.id, o.date, o.start]), [
    ["hour", "2026-12-14", "14:20"],
    ["tonight", "2026-12-14", "20:00"],
    ["tomorrow", "2026-12-15", "09:00"],
  ]);
  assert.equal(options[0].label, "In 1 hour (14:20)");
});

test("remind me rounds up to five minutes and drops choices that are no longer ahead", () => {
  const evening = remindOptions(at("2026-12-14T19:42:00+08:00"));
  assert.deepEqual(evening.map(o => [o.id, o.start]), [["hour", "20:45"], ["tomorrow", "09:00"]]);
  const late = remindOptions(at("2026-12-14T23:30:00+08:00"));
  assert.deepEqual(late.map(o => [o.id, o.date, o.start]), [["tomorrow", "2026-12-15", "09:00"]]);
});

test("remind me reads campus time even when the instant is given in UTC", () => {
  const options = remindOptions(at("2026-12-21T17:10:00Z")); // 01:10 on 22 Dec in Malaysia
  assert.equal(options[0].date, "2026-12-22");
  assert.equal(options[0].start, "02:10");
  assert.equal(options.at(-1)?.date, "2026-12-23");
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
  const option = remindOptions(at("2026-12-14T13:20:00+08:00"))[2];
  const draft = reminderDraftFor("Check the fee notice", option);
  assert.ok(draft);
  assert.equal(validateDraft(draft), null);
  assert.deepEqual([draft.kind, draft.title, draft.date, draft.start], ["reminder", "Chat: Check the fee notice", "2026-12-15", "09:00"]);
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
  assert.match(panelSource, /const renderActions = .*=> \{[\s\S]*?<MessageMoreMenu from="agent"/);
  assert.match(panelSource, /renderActions\(segment\.text, segment\.reaction, true, index\)/);
  assert.match(panelSource, /renderActions\(m\.text, m\.reaction, true\)/);
  assert.match(panelSource, /renderActions\(m\.text, m\.reaction, false\)/);
  assert.equal(panelSource.match(/<MessageMoreMenu from="user"/g)?.length, 1);
  for (const prop of ["onCopy=", "onShare=", "onRemind="]) assert.ok(panelSource.split("<MessageMoreMenu").slice(1).every(part => part.split("/>")[0].includes(prop)), prop);
});

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("hovering a message shows its action row even when the row sits one wrapper below the message", () => {
  // the student's own message and a whole reply keep the row inside a flex wrapper, so a direct-child rule alone never matched them
  assert.match(css, /\.compass-message-group:hover > \* > \.compass-message-actions button/);
  assert.match(css, /\.compass-message-group:focus-within > \* > \.compass-message-actions button/);
});

test("the microphone has no idle caption but keeps accessible transcription information and recording status", () => {
  assert.doesNotMatch(panelSource, /"Record audio"/);
  assert.match(panelSource, /showDictationStatus = Boolean\(dictationError \|\| dictationBusy \|\| dictationMessage\)/);
  assert.match(panelSource, /id="voice-dictation-description" className="sr-only"/);
  assert.match(panelSource, /id="voice-dictation-hint"[\s\S]*?className=\{showDictationStatus[\s\S]*?: "sr-only"\}/);
  assert.match(panelSource, /setTimeout\(\(\) => setDictationMessage\(null\), 3000\)/);
});

test("Seen shows only under the newest student message, once Compass has picked it up", () => {
  const u = { role: "user" }, a = { role: "agent" };
  assert.equal(isSeenByAgent([u], 0), false);
  assert.equal(isSeenByAgent([u, a], 0), true);
  assert.equal(isSeenByAgent([u, a, u], 0), false);
  assert.equal(isSeenByAgent([u, a, u], 2), false);
  assert.equal(isSeenByAgent([u, a, u, a], 2), true);
  assert.equal(isSeenByAgent([u, a], 1), false);
  assert.match(panelSource, /isSeenByAgent\(msgs, msgIdx\) && <span className="compass-seen/);
});

test("a light time label opens the chat and any pause of fifteen minutes or more", () => {
  const msgs = [
    { createdAt: "2027-01-01T09:00:00+08:00" },
    { createdAt: "2027-01-01T09:02:00+08:00" },
    { createdAt: "2027-01-01T09:20:00+08:00" },
    { createdAt: "not a date" },
  ];
  assert.deepEqual(msgs.map((_, i) => needsTimeDivider(msgs, i)), [true, false, true, false]);
});

test("time labels read Today, Yesterday or the date, in campus time", () => {
  const now = at("2027-01-02T02:30:00+08:00");
  const tz = "Asia/Kuala_Lumpur";
  assert.equal(timeDividerLabel("2027-01-02T01:05:00+08:00", now, tz), "Today 01:05");
  assert.equal(timeDividerLabel("2027-01-01T18:30:00+08:00", now, tz), "Yesterday 18:30");
  assert.equal(timeDividerLabel("2026-12-14T13:20:00+08:00", now, tz), "Mon 14 Dec 13:20");
  assert.equal(timeDividerLabel("nope", now, tz), "");
});

test("Compass replies read like a messaging app: avatar beside a bubble, typing dots, time labels", () => {
  const source = readFileSync(new URL("../src/components/agent/AgentPanel.tsx", import.meta.url), "utf8");
  assert.match(source, /compass-agent-row[^"]*items-start/);
  assert.match(source, /compass-chat-avatar/);
  assert.match(source, /compass-agent-bubble[^"]*rounded-2xl rounded-bl-md bg-surface-2/);
  assert.match(source, /compass-typing[^"]*" role="status" aria-label=\{`\$\{agentName\} is typing`\}/);
  assert.match(source, /needsTimeDivider\(msgs, msgIdx\)/);
  // the avatar sits outside the hover group, so the action row stays one wrapper below the group at most
  const row = source.indexOf("compass-agent-row");
  const avatar = source.indexOf("compass-chat-avatar", row);
  const group = source.indexOf("compass-message-group", row);
  assert.ok(row > 0 && avatar > row && group > avatar);
});
