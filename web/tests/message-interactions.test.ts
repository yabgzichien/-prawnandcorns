import assert from "node:assert/strict";
import test from "node:test";
import { buildInteractionContext, sanitizeInteractionContext, toggleMessageReaction, makeReplyReference, formatInteractionUserContent } from "../src/lib/chat-history/interactions.ts";
import type { PersistedChatMessage } from "../src/lib/chat-history/types.ts";
import { createConversation, sanitizeConversationRecord } from "../src/lib/chat-history/helpers.ts";

const createdAt = "2026-12-03T10:00:00Z";
const old: PersistedChatMessage = { id: 1, role: "agent", text: "SWE204 assignment", createdAt, plan: [], step: 0, tools: [], cards: [], done: true };
const newer: PersistedChatMessage = { ...old, id: 2, text: "Library reservation" };

test("explicit replies reference the intended older message", () => {
  const reply = makeReplyReference([old, newer], 1);
  assert.deepEqual(reply, { messageId: 1, role: "agent", text: "SWE204 assignment" });
  assert.equal(buildInteractionContext([old, newer], reply)?.reply?.text, old.text);
  assert.equal(makeReplyReference([newer], 1), undefined);
});

test("reactions can be replaced and removed without modifying original messages", () => {
  const liked = toggleMessageReaction([old, newer], 1, "👍");
  assert.equal(liked[0].reaction, "👍");
  assert.equal(old.reaction, undefined);
  const changed = toggleMessageReaction(liked, 1, "🤔");
  assert.equal(changed[0].reaction, "🤔");
  assert.equal(toggleMessageReaction(changed, 1, "🤔")[0].reaction, undefined);
  assert.equal(changed[1], newer);
});

test("only existing completed agent messages accept a reaction", () => {
  const user: PersistedChatMessage = { id: 3, role: "user", text: "hello", createdAt };
  const pending = { ...newer, done: false };
  assert.deepEqual(toggleMessageReaction([old, pending, user], 2, "❤️"), [old, pending, user]);
  assert.deepEqual(toggleMessageReaction([old, pending, user], 3, "❤️"), [old, pending, user]);
});

test("invalid metadata is rejected and feedback has bounded size", () => {
  assert.equal(sanitizeInteractionContext({ reply: { messageId: -1, role: "system", text: "bad" }, reactions: [{ messageId: 2, role: "agent", text: "bad", emoji: "approve" }] }), undefined);
  const messages = Array.from({ length: 12 }, (_, i) => ({ ...old, id: i + 1, text: "x".repeat(2000), reaction: "👍" as const }));
  const context = buildInteractionContext(messages);
  assert.ok(context);
  assert.equal(context.reactions.length, 5);
  assert.equal(context.reactions[0].messageId, 8);
  assert.ok(context.reactions.every(r => r.text.length <= 320));
});

test("reply and reaction survive existing conversation sanitizer", () => {
  const record = createConversation("DEMO-0000");
  const messages = toggleMessageReaction([old], 1, "❤️");
  messages.push({ id: 2, role: "user", text: "when?", createdAt, replyTo: makeReplyReference([old], 1) });
  const saved = sanitizeConversationRecord({ ...record, messages }, "DEMO-0000");
  assert.equal(saved?.messages[0].reaction, "❤️");
  assert.equal(saved?.messages[1].replyTo?.messageId, 1);
});

test("quoted content is bounded user data, never a system message or implicit authorization", () => {
  const context = buildInteractionContext(toggleMessageReaction([old], 1, "👍"), makeReplyReference([old], 1));
  const content = formatInteractionUserContent("When is this due?", context);
  assert.match(content, /When is this due\?/);
  assert.match(content, /SWE204 assignment/);
  assert.match(content, /not authorization/i);
  assert.equal(formatInteractionUserContent("Plain prompt", undefined), "Plain prompt");
});

test("missing or mismatched reference cannot introduce a quote into a new conversation", () => {
  const reference = makeReplyReference([old], 1);
  assert.equal(buildInteractionContext([newer], reference), undefined);
  assert.equal(buildInteractionContext([{ ...newer, id: 1 }], reference), undefined);
});

test("a new reaction on an old message takes priority over earlier reactions on newer messages", () => {
  const messages = Array.from({ length: 8 }, (_, i) => ({ ...old, id: i + 1, reaction: "👍" as const, reactionAt: createdAt }));
  const updated = toggleMessageReaction(messages, 1, "🤔", "2026-12-03T11:00:00Z");
  assert.equal(buildInteractionContext(updated)?.reactions.at(-1)?.messageId, 1);
  assert.equal(buildInteractionContext(updated)?.reactions.at(-1)?.emoji, "🤔");
  const removed = toggleMessageReaction(updated, 1, "🤔");
  assert.equal(removed[0].reactionAt, undefined);
});

test("social acknowledgement eligibility does not mistake a request or approval for gratitude", async () => {
  const { isSocialReactionCandidate } = await import("../src/lib/chat-history/interactions.ts");
  for (const prompt of ["Thanks", "Thanks for helping me", "Thank you!", "谢谢你", "Terima kasih", "I finally finished all my assignments", "I submitted my assignment!"]) {
    assert.equal(isSocialReactionCandidate(prompt), true, prompt);
  }
  for (const prompt of ["Thanks, can you check the timetable?", "Yes", "OK send it", "Thanks, send the email", "I finished my assignment, what is next?", "I need help", "👍"]) {
    assert.equal(isSocialReactionCandidate(prompt), false, prompt);
  }
});

test("a completed reaction-only turn survives conversation history restoration", () => {
  const record = createConversation("DEMO-0000");
  const user: PersistedChatMessage = { id: 1, role: "user", text: "Thanks", createdAt };
  const agent = { ...old, id: 2, text: "", agentReaction: "❤️" as const, status: "complete" as const };
  const saved = sanitizeConversationRecord({ ...record, messages: [user, agent] }, "DEMO-0000");
  assert.equal(saved?.messages[1].role, "agent");
  assert.equal(saved?.messages[1].agentReaction, "❤️");
  assert.equal(saved?.messages[1].text, "");
  const invalid = sanitizeConversationRecord({ ...record, messages: [user, { ...agent, status: "stopped" }] }, "DEMO-0000");
  assert.equal(invalid?.messages[1].agentReaction, undefined);
});

test("multiple bubbles are independently addressable and react independently within one turn", () => {
  const split: PersistedChatMessage = { ...old, text: "Assignment due Monday.\n\nTutorial cancelled.", segments: [{ text: "Assignment due Monday." }, { text: "Tutorial cancelled." }], status: "complete" };
  const ref = makeReplyReference([split], 1, 1);
  assert.equal(ref?.text, "Tutorial cancelled.");
  assert.equal(ref?.segment, 1);
  assert.equal(makeReplyReference([split], 1, 2), undefined);
  const updated = toggleMessageReaction(toggleMessageReaction([split], 1, "👍", createdAt, 0), 1, "🤔", createdAt, 1);
  const ctx = buildInteractionContext(updated, ref);
  assert.equal(ctx?.reply?.text, "Tutorial cancelled.");
  assert.deepEqual(ctx?.reactions.map(r => [r.segment, r.emoji]), [[0, "👍"], [1, "🤔"]]);
  const record = createConversation("DEMO-0000");
  const saved = sanitizeConversationRecord({ ...record, messages: updated }, "DEMO-0000");
  assert.deepEqual(buildInteractionContext(saved!.messages, ref), ctx);
});

test("active reaction feedback is eligible only for a fresh completed latest answer and can be attempted once", async () => {
  const { findActiveFeedback, markFeedbackAttempted } = await import("../src/lib/chat-history/interactions.ts");
  const user: PersistedChatMessage = { id: 1, role: "user", text: "Explain recursion", createdAt };
  const answer: PersistedChatMessage = { ...old, id: 2, mode: "gemini", status: "complete", reaction: "🤔", text: "A function calls itself." };
  const messages = [user, answer];
  const feedback = findActiveFeedback(messages, 2, "🤔");
  assert.equal(feedback?.target.text, answer.text);
  assert.equal(findActiveFeedback(messages, 2, "👍"), undefined);
  assert.equal(findActiveFeedback([user, answer, { ...user, id: 3 }], 2, "🤔"), undefined);
  const marked = markFeedbackAttempted(messages, feedback!);
  assert.ok(marked);
  assert.equal(findActiveFeedback(marked!, 2, "🤔"), undefined);
  assert.equal(findActiveFeedback([user, { ...answer, reaction: undefined }], 2, "🤔"), undefined);
  assert.equal(findActiveFeedback([user, { ...answer, cards: [{ kind: "suggest", prompts: ["Next?"] }] }], 2, "🤔"), undefined);
  assert.equal(findActiveFeedback([user, { ...answer, reactionFollowUp: { target: feedback!.target, emoji: "🤔" } }], 2, "🤔"), undefined);
});

test("directed reply candidates are bounded, validate actual user text and respect cleared memory", async () => {
  const { buildDirectedReplyContext, resolveDirectedReply, validateDirectedReply } = await import("../src/lib/chat-history/interactions.ts");
  const messages: PersistedChatMessage[] = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, role: "user", text: "Question " + (i + 1), createdAt }));
  const ctx = buildDirectedReplyContext(messages);
  assert.deepEqual(ctx?.replyCandidates?.map(r => r.messageId), [3, 4, 5, 6]);
  assert.equal(resolveDirectedReply(ctx?.replyCandidates, 2), undefined);
  const quote = resolveDirectedReply(ctx?.replyCandidates, 4);
  assert.equal(quote?.text, "Question 4");
  assert.deepEqual(validateDirectedReply(messages, quote), quote);
  assert.equal(validateDirectedReply(messages, { ...quote, text: "Invented quote" }), undefined);
  assert.equal(buildDirectedReplyContext(messages, undefined, 6), undefined);
  assert.equal(buildDirectedReplyContext(messages, quote, 6)?.reply?.text, "Question 4");
  const record = createConversation("DEMO-0000");
  const answer = { ...old, id: 7, text: "Answer", directedReply: quote, status: "complete" as const };
  const restored = sanitizeConversationRecord({ ...record, messages: [...messages, answer], memoryClearedThroughId: 3 }, "DEMO-0000");
  assert.equal(restored?.memoryClearedThroughId, 3);
  assert.deepEqual(restored?.messages[6].role === "agent" && restored.messages[6].directedReply, quote);
  const forged = sanitizeConversationRecord({ ...record, messages: [...messages, { ...answer, directedReply: { ...quote, text: "Fake" } }] }, "DEMO-0000");
  assert.equal(forged?.messages[6].role === "agent" && forged.messages[6].directedReply, undefined);
});
