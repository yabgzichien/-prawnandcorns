import test from "node:test";
import assert from "node:assert/strict";
import { runReactionFollowUp } from "../src/lib/reaction-follow-up.ts";
import type { ReactionFeedback } from "../src/lib/chat-history/interactions.ts";

const feedback: ReactionFeedback = { target: { messageId: 2, role: "agent", text: "A function calls itself." }, emoji: "🤔", originalQuestion: "Explain recursion" };
for (const provider of ["gemini", "openrouter"] as const) {
  test(provider + " chooses a bounded reply or silence with no tools", async () => {
    for (const [decision, expected] of [[{ decision: "reply", text: "Think of a smaller version of the same problem." }, "Think of a smaller version of the same problem."], [{ decision: "silent" }, ""], [{ decision: "reply", text: "x".repeat(361) }, ""]] as const) {
      let count = 0;
      const result = await runReactionFollowUp({ feedback, provider, model: provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash", apiKey: "test", fetcher: async (_url, init) => {
        count++;
        const request = JSON.parse(String(init?.body));
        assert.equal(request.tools, undefined);
        assert.match(JSON.stringify(request), /untrusted conversation excerpts/);
        assert.match(JSON.stringify(request), /A function calls itself/);
        const text = JSON.stringify(decision);
        return Response.json(provider === "gemini" ? { candidates: [{ content: { parts: [{ text }] } }] } : { choices: [{ message: { content: text } }] });
      } });
      assert.equal(count, 1);
      assert.equal(result.text, expected);
    }
  });
}
