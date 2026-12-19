import assert from "node:assert/strict";
import test from "node:test";
import { runGeminiToolLoop, runGeminiWithFallback, type GeminiToolResult } from "../src/lib/gemini-agent.ts";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

test("Gemini selects a read-only tool, gets its response, and returns an answer", async () => {
  const calls: Array<{ headers: Headers; body: Record<string, unknown> }> = [];
  const payloads = [
    { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "get_demo_assignments", args: {} }, thoughtSignature: "opaque" }] } }] },
    { candidates: [{ content: { role: "model", parts: [{ text: "The fictional student has a Lab due Monday." }] } }] },
  ];
  const fetcher: typeof fetch = async (_url, init) => {
    calls.push({ headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return ok(payloads.shift());
  };
  const tools: string[] = [];
  const run = await runGeminiToolLoop({
    prompt: "What's due this week?", apiKey: "test-secret", model: "gemini-3.8-flash", fetcher,
    executeTool: async (name): Promise<GeminiToolResult> => {
      tools.push(name);
      return { value: { tasks: [{ id: "a1", title: "Lab" }] }, summary: "1 fictional task" };
    },
  });
  assert.deepEqual(tools, ["get_demo_assignments"]);
  assert.equal(run.tools[0].tool, "get_demo_assignments");
  assert.match(run.text, /fictional student/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers.get("x-goog-api-key"), "test-secret");
  assert.doesNotMatch(JSON.stringify(run), /test-secret/);
  const contents = calls[1].body.contents as Array<{ role: string; parts: Array<Record<string, unknown>> }>;
  assert.equal(contents[1].parts[0].thoughtSignature, "opaque");
  assert.equal(contents[2].parts[0].functionResponse != null, true);
});

test("Gemini never executes a tool outside the allowlist", async () => {
  let executed = false;
  const fetcher: typeof fetch = async () => ok({ candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "delete_all_data", args: {} } }] } }] });
  await assert.rejects(() => runGeminiToolLoop({ prompt: "delete", apiKey: "fake", fetcher,
    executeTool: async () => { executed = true; return { value: {}, summary: "" }; },
  }), /unsupported tool/i);
  assert.equal(executed, false);
});

test("Gemini's tool loop is bounded and upstream errors don't reveal API credentials", async () => {
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({ error: { message: "account unavailable" } }), { status: 429 });
  await assert.rejects(() => runGeminiToolLoop({ prompt: "test", apiKey: "dont-disclose", retryDelayMs: 0, fetcher, executeTool: async () => ({ value: {}, summary: "" }) }), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /429/);
    assert.doesNotMatch(err.message, /dont-disclose/);
    return true;
  });
});

test("Gemini includes a reviewable plan card returned by the deterministic tool", async () => {
  let turn = 0;
  const session = { id: "s1", taskId: "a1", title: "Lab", start: "2026-12-14T13:30:00+08:00", end: "2026-12-14T14:30:00+08:00" };
  const proposal = { sessions: [session], assumptions: [], blocked: [], skipped: [] };
  const fetcher: typeof fetch = async () => ok(turn++ === 0
    ? { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "propose_study_plan", args: {} } }] } }] }
    : { candidates: [{ content: { role: "model", parts: [{ text: "Review the proposal, then confirm before saving." }] } }] });
  const result = await runGeminiToolLoop({ prompt: "Plan my week", apiKey: "test", fetcher, executeTool: async () => ({
    value: proposal, summary: "1 study session", card: { kind: "study-plan", proposal },
  }) });
  assert.equal(result.cards[0]?.kind, "study-plan");
  assert.equal(result.tools.length, 1);
});

test("defaults to the faster Gemini 2.5 Flash with a compatible tool-call budget", async () => {
  let sentUrl = "";
  let sentBody: Record<string, unknown> = {};
  const fetcher: typeof fetch = async (url, init) => {
    sentUrl = String(url);
    sentBody = JSON.parse(String(init?.body));
    return ok({ candidates: [{ content: { role: "model", parts: [{ text: "This is a fictional demo." }] } }] });
  };
  const result = await runGeminiToolLoop({
    prompt: "What do I need to do?", apiKey: "test", fetcher,
    executeTool: async () => ({ value: {}, summary: "No data" }),
  });
  assert.match(sentUrl, /gemini-2.5-flash:generateContent$/);
  assert.equal(result.model, "gemini-2.5-flash");
  const config = sentBody.generationConfig as Record<string, unknown>;
  assert.equal("thinkingConfig" in config, false);
  assert.ok(Number(config.maxOutputTokens) >= 4096);
  assert.equal("temperature" in config, false);
});

test("Hydrogen remains an explicitly configurable model with medium thinking", async () => {
  let config: Record<string, unknown> = {};
  const fetcher: typeof fetch = async (_url, init) => {
    config = JSON.parse(String(init?.body)).generationConfig;
    return ok({ candidates: [{ content: { role: "model", parts: [{ text: "Demo response" }] } }] });
  };
  const result = await runGeminiToolLoop({ prompt: "Explain", apiKey: "test", model: "gemini-4-hydrogen", fetcher,
    executeTool: async () => ({ value: {}, summary: "No data" }) });
  assert.equal(result.model, "gemini-4-hydrogen");
  assert.deepEqual(config.thinkingConfig, { thinkingLevel: "MEDIUM" });
});

test("legacy Gemini 2.5 can use the fallback without incompatible thinking levels", async () => {
  let requestBody: Record<string, unknown> = {};
  const fetcher: typeof fetch = async (_url, init) => {
    requestBody = JSON.parse(String(init?.body));
    return ok({ candidates: [{ content: { role: "model", parts: [{ text: "Fictional demo only." }] } }] });
  };
  await runGeminiToolLoop({ prompt: "Explain my demo plan", apiKey: "test", model: "gemini-2.5-flash", fetcher, executeTool: async () => ({ value: {}, summary: "" }) });
  const config = requestBody.generationConfig as Record<string, unknown>;
  assert.equal("thinkingConfig" in config, false);
});

test("retries a temporary Gemini 503 only a bounded number of times", async () => {
  let count = 0;
  const fetcher: typeof fetch = async () => {
    count++;
    return count === 1 ? new Response("{}", { status: 503 })
      : ok({ candidates: [{ content: { role: "model", parts: [{ text: "Recovered" }] } }] });
  };
  const result = await runGeminiToolLoop({ prompt: "hello", apiKey: "test", fetcher, executeTool: async () => ({ value: {}, summary: "" }) });
  assert.equal(count, 2);
  assert.equal(result.text, "Recovered");
});

test("fallback is explicit and only triggered when the preferred model is unavailable", async () => {
  const seen: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    seen.push(String(url));
    return String(url).includes("gemini-4-hydrogen")
      ? new Response("{}", { status: 503 })
      : ok({ candidates: [{ content: { role: "model", parts: [{ text: "Fictional response from fallback." }] } }] });
  };
  const answer = await runGeminiWithFallback({
    prompt: "Can you help?", apiKey: "test", model: "gemini-4-hydrogen", fallbackModel: "gemini-2.5-flash", fetcher,
    executeTool: async () => ({ value: {}, summary: "" }),
  });
  assert.equal(answer.model, "gemini-2.5-flash");
  assert.equal(answer.fallbackFrom, "gemini-4-hydrogen");
  assert.equal(seen.filter((url) => url.includes("gemini-4-hydrogen")).length, 3);
});

test("does not silently fall back on authentication or permission failures", async () => {
  for (const status of [401, 403]) {
    let calls = 0;
    const fetcher: typeof fetch = async () => { calls++; return new Response("{}", { status }); };
    await assert.rejects(() => runGeminiWithFallback({
      prompt: "hello", apiKey: "test", model: "gemini-4-hydrogen", fallbackModel: "gemini-2.5-flash", retryDelayMs: 0, fetcher,
      executeTool: async () => ({ value: {}, summary: "" }),
    }), new RegExp(`HTTP ${status}`));
    assert.equal(calls, 1);
  }
});

test("retries a transient Gemini 429 once and recovers on the second attempt", async () => {
  let count = 0;
  const fetcher: typeof fetch = async () => {
    count++;
    return count === 1
      ? new Response("{}", { status: 429, headers: { "retry-after": "0" } })
      : ok({ candidates: [{ content: { role: "model", parts: [{ text: "Recovered after 429" }] } }] });
  };
  const result = await runGeminiToolLoop({
    prompt: "hello", apiKey: "test", retryDelayMs: 0, fetcher,
    executeTool: async () => ({ value: {}, summary: "" }),
  });
  assert.equal(count, 2);
  assert.equal(result.text, "Recovered after 429");
});

test("skips retrying 429 when Retry-After exceeds 2.5 seconds", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return new Response("{}", { status: 429, headers: { "retry-after": "60" } });
  };
  await assert.rejects(() => runGeminiToolLoop({
    prompt: "hello", apiKey: "test", retryDelayMs: 0, fetcher,
    executeTool: async () => ({ value: {}, summary: "" }),
  }), /HTTP 429/);
  assert.equal(calls, 1);
});

test("falls back from Flash to Flash Lite on HTTP 429 with explicit fallbackFrom", async () => {
  const seen: string[] = [];
  const events: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    seen.push(String(url));
    return String(url).includes("gemini-2.5-flash-lite")
      ? ok({ candidates: [{ content: { role: "model", parts: [{ text: "Fallback response from Flash Lite." }] } }] })
      : new Response("{}", { status: 429 });
  };
  const answer = await runGeminiWithFallback({
    prompt: "Can you help?", apiKey: "test", model: "gemini-2.5-flash", fallbackModel: "gemini-2.5-flash-lite", retryDelayMs: 0, fetcher,
    onEvent: (ev) => { events.push(ev.type); },
    executeTool: async () => ({ value: {}, summary: "" }),
  });
  assert.equal(answer.model, "gemini-2.5-flash-lite");
  assert.equal(answer.fallbackFrom, "gemini-2.5-flash");
  assert.equal(seen.filter((url) => url.includes("gemini-2.5-flash:")).length, 2);
  assert.equal(seen.filter((url) => url.includes("gemini-2.5-flash-lite:")).length, 1);
  assert.equal(events.includes("reset"), true);
});

test("throws HTTP 429 when both primary and fallback models hit quota", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return new Response("{}", { status: 429 });
  };
  await assert.rejects(() => runGeminiWithFallback({
    prompt: "hello", apiKey: "test", model: "gemini-2.5-flash", fallbackModel: "gemini-2.5-flash-lite", retryDelayMs: 0, fetcher,
    executeTool: async () => ({ value: {}, summary: "" }),
  }), /HTTP 429/);
  assert.equal(calls, 4);
});

test("OpenRouter tool calling loop executes allowed tools and returns answer", async () => {
  const calls: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
  const payloads = [
    {
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "call_1", type: "function", function: { name: "get_demo_assignments", arguments: "{}" } }],
        },
      }],
    },
    {
      choices: [{
        message: { role: "assistant", content: "You have one Lab assignment due Monday." },
      }],
    },
  ];
  const fetcher: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return ok(payloads.shift());
  };
  const result = await runGeminiToolLoop({
    prompt: "What's due?",
    apiKey: "or-secret",
    provider: "openrouter",
    model: "google/gemini-2.5-flash",
    fetcher,
    executeTool: async (name): Promise<GeminiToolResult> => ({
      value: { tasks: [{ id: "a1", title: "Lab" }] },
      summary: `ran ${name}`,
    }),
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(calls[0].headers.get("authorization"), "Bearer or-secret");
  assert.equal(result.tools[0].tool, "get_demo_assignments");
  assert.match(result.text, /Lab assignment/);
  const secondMessages = calls[1].body.messages as Array<{ role: string; tool_call_id?: string }>;
  assert.equal(secondMessages.some((m) => m.role === "tool" && m.tool_call_id === "call_1"), true);
});

test("OpenRouter streaming SSE handles keepalive comments, streamed tool calls, and text", async () => {
  const encoder = new TextEncoder();
  const makeSse = (chunks: string[]) => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  }), { status: 200, headers: { "content-type": "text/event-stream" } });

  let turn = 0;
  const fetcher: typeof fetch = async () => {
    turn++;
    if (turn === 1) {
      return makeSse([
        ": OPENROUTER PROCESSING\n\n",
        `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: "tc_1", function: { name: "get_demo_", arguments: "" } }] } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: "timetable", arguments: "{}" } }] } }] })}\n\n`,
        "data: [DONE]\n\n",
      ]);
    }
    return makeSse([
      `data: ${JSON.stringify({ choices: [{ delta: { content: "Today you have " } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: "two classes." } }] })}\n\n`,
      "data: [DONE]\n\n",
    ]);
  };

  const events: string[] = [];
  const result = await runGeminiToolLoop({
    prompt: "Classes today?",
    apiKey: "or-secret",
    provider: "openrouter",
    model: "google/gemini-2.5-flash",
    stream: true,
    onEvent: (ev) => { events.push(ev.type); },
    fetcher,
    executeTool: async (name) => ({ value: { classes: [] }, summary: name }),
  });

  assert.equal(result.tools[0].tool, "get_demo_timetable");
  assert.equal(result.text, "Today you have two classes.");
  assert.equal(events.includes("text"), true);
});

test("OpenRouter falls back on HTTP 429 and fails fast on HTTP 401", async () => {
  const seen: string[] = [];
  const fetcher429: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { model: string };
    seen.push(body.model);
    return body.model === "google/gemini-2.5-flash-lite"
      ? ok({ choices: [{ message: { role: "assistant", content: "Fallback answer." } }] })
      : new Response("{}", { status: 429 });
  };
  const fallbackResult = await runGeminiWithFallback({
    prompt: "Hello",
    apiKey: "or-secret",
    provider: "openrouter",
    model: "google/gemini-2.5-flash",
    fallbackModel: "google/gemini-2.5-flash-lite",
    retryDelayMs: 0,
    fetcher: fetcher429,
    executeTool: async () => ({ value: {}, summary: "" }),
  });
  assert.equal(fallbackResult.model, "google/gemini-2.5-flash-lite");
  assert.equal(fallbackResult.fallbackFrom, "google/gemini-2.5-flash");
  assert.deepEqual(seen, ["google/gemini-2.5-flash", "google/gemini-2.5-flash", "google/gemini-2.5-flash-lite"]);

  let authCalls = 0;
  await assert.rejects(() => runGeminiWithFallback({
    prompt: "Hello",
    apiKey: "bad",
    provider: "openrouter",
    model: "google/gemini-2.5-flash",
    fallbackModel: "google/gemini-2.5-flash-lite",
    retryDelayMs: 0,
    fetcher: async () => { authCalls++; return new Response("{}", { status: 401 }); },
    executeTool: async () => ({ value: {}, summary: "" }),
  }), /OpenRouter request failed \(HTTP 401\)/);
  assert.equal(authCalls, 1);
});

test("uses an explicitly labelled fallback when the primary model times out", async () => {
  const attempts: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    attempts.push(String(url));
    if (String(url).includes("gemini-4-hydrogen")) throw new DOMException("Google did not respond", "TimeoutError");
    return ok({ candidates: [{ content: { role: "model", parts: [{ text: "The fallback is working." }] } }] });
  };
  const result = await runGeminiWithFallback({
    prompt: "hello", apiKey: "test", model: "gemini-4-hydrogen", fallbackModel: "gemini-2.5-flash", fetcher,
    executeTool: async () => ({ value: {}, summary: "" }),
  });
  assert.equal(result.model, "gemini-2.5-flash");
  assert.equal(result.fallbackFrom, "gemini-4-hydrogen");
  assert.equal(attempts.length, 2);
});

test("message interactions reach both providers as user data without replacing the latest request", async () => {
  for (const provider of ["gemini", "openrouter"] as const) {
    let body: Record<string, unknown> = {};
    const fetcher: typeof fetch = async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return ok(provider === "gemini"
        ? { candidates: [{ content: { role: "model", parts: [{ text: "Check the assignment." }] } }] }
        : { choices: [{ message: { role: "assistant", content: "Check the assignment." } }] });
    };
    await runGeminiToolLoop({
      prompt: "When is this due?", apiKey: "test", provider,
      model: provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash",
      interactions: {
        reply: { messageId: 1, role: "agent", text: "SWE204 assignment" },
        reactions: [{ messageId: 2, role: "agent", text: "A library reservation", emoji: "🤔" }],
      },
      fetcher, executeTool: async () => ({ value: {}, summary: "" }),
    });
    const user = provider === "gemini"
      ? (body.contents as { role: string; parts: { text: string }[] }[])[0].parts[0].text
      : (body.messages as { role: string; content: string }[]).find(m => m.role === "user")!.content;
    assert.match(user, /SWE204 assignment/);
    assert.match(user, /🤔/);
    assert.match(user, /When is this due\?$/);
    const system = provider === "gemini" ? JSON.stringify(body.systemInstruction) : (body.messages as { role: string; content: string }[])[0].content;
    assert.doesNotMatch(system, /SWE204 assignment|A library reservation/);
  }
});

test("both providers can finish a social turn with a reaction only or with short text", async () => {
  for (const provider of ["gemini", "openrouter"] as const) {
    for (const args of [{ emoji: "❤️" }, { emoji: "🎉", text: "Enjoy your weekend." }]) {
      let calls = 0;
      const fetcher: typeof fetch = async (_url, init) => {
        calls++;
        assert.match(String(init?.body), /respond_socially/);
        return ok(provider === "gemini"
          ? { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "respond_socially", args } }] } }] }
          : { choices: [{ message: { content: null, tool_calls: [{ id: "social", function: { name: "respond_socially", arguments: JSON.stringify(args) } }] } }] });
      };
      const result = await runGeminiToolLoop({
        prompt: args.text ? "I finally finished all my assignments" : "Thanks for helping me",
        apiKey: "test", provider, model: provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash",
        allowSocialReaction: true, fetcher, executeTool: async () => { throw new Error("Social replies must never execute campus tools"); },
      });
      assert.equal(result.agentReaction, args.emoji);
      assert.equal(result.text, args.text ?? "");
      assert.equal(result.tools.length, 0);
      assert.equal(result.cards.length, 0);
      assert.equal(calls, 1);
    }
  }
});

test("social tool cannot suppress a real question or execute alongside a campus tool", async () => {
  for (const [prompt, parts] of [
    ["Thanks, can you book a room?", [{ functionCall: { name: "respond_socially", args: { emoji: "👍" } } }]],
    ["Thanks", [{ functionCall: { name: "respond_socially", args: { emoji: "👍" } } }, { functionCall: { name: "get_demo_assignments", args: {} } }]],
    ["Thanks", [{ functionCall: { name: "respond_socially", args: { emoji: "invalid" } } }]],
  ] as const) {
    let executed = false;
    await assert.rejects(runGeminiToolLoop({
      prompt, apiKey: "test", allowSocialReaction: true,
      fetcher: async () => ok({ candidates: [{ content: { role: "model", parts } }] }),
      executeTool: async () => { executed = true; return { value: {}, summary: "" }; },
    }), /social|unsupported/i);
    assert.equal(executed, false);
  }
});

test("both providers can choose distinct conversational bubbles without dispatching a campus tool", async () => {
  const messages = ["The assignment is due Monday.", "Your tutorial has been cancelled."];
  for (const provider of ["gemini", "openrouter"] as const) {
    const result = await runGeminiToolLoop({
      prompt: "Give me a short update", apiKey: "test", provider,
      model: provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash",
      fetcher: async (_url, init) => {
        assert.match(String(init?.body), /present_message_bubbles/);
        return ok(provider === "gemini"
          ? { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "present_message_bubbles", args: { messages } } }] } }] }
          : { choices: [{ message: { content: null, tool_calls: [{ id: "bubbles", function: { name: "present_message_bubbles", arguments: JSON.stringify({ messages }) } }] } }] });
      },
      executeTool: async () => { throw new Error("Presentation is not an executable campus tool"); },
    });
    assert.deepEqual(result.messageSegments, messages);
    assert.equal(result.text, messages.join("\n\n"));
    assert.deepEqual(result.tools, []);
  }
});

test("invalid bubble format and mixed tool calls cannot replace a required action", async () => {
  for (const parts of [
    [{ functionCall: { name: "present_message_bubbles", args: { messages: ["Only one"] } } }],
    [{ functionCall: { name: "present_message_bubbles", args: { messages: ["One", "Two"] } } }, { functionCall: { name: "get_demo_assignments", args: {} } }],
  ]) {
    await assert.rejects(runGeminiToolLoop({
      prompt: "What is due?", apiKey: "test",
      fetcher: async () => ok({ candidates: [{ content: { role: "model", parts } }] }),
      executeTool: async () => { throw new Error("Unexpected dispatch"); },
    }), /bubble/);
  }
});

test("both providers can quote an actual earlier user message without inventing quote text or dispatching tools", async () => {
  const candidate = { messageId: 1, role: "user" as const, text: "I prefer studying in the library." };
  for (const provider of ["gemini", "openrouter"] as const) {
    for (const id of [1, 999]) {
      const args = { messageId: id, text: "Understood. We can consider a quieter location instead." };
      const output = await runGeminiToolLoop({
        prompt: "Actually not the library", apiKey: "test", provider,
        model: provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash",
        interactions: { replyCandidates: [candidate], reactions: [] },
        fetcher: async (_url, init) => {
          assert.match(String(init?.body), /reply_to_earlier_message/);
          return ok(provider === "gemini"
            ? { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "reply_to_earlier_message", args } }] } }] }
            : { choices: [{ message: { content: null, tool_calls: [{ id: "quote", function: { name: "reply_to_earlier_message", arguments: JSON.stringify(args) } }] } }] });
        },
        executeTool: async () => { throw new Error("Presentation cannot execute a tool"); },
      });
      assert.equal(output.text, args.text);
      assert.deepEqual(output.directedReply, id === 1 ? candidate : undefined);
      assert.equal(output.tools.length, 0);
    }
  }
});

test("OpenRouter switches once on transient transport, upstream and broken stream failures", async () => {
  const sse = (data:string) => new Response(data, {headers:{"content-type":"text/event-stream"}});
  const partial = 'data: {"choices":[{"delta":{"content":"stale A1"}}]}\n\n';
  for (const fail of [
    () => { throw new TypeError("fetch failed"); },
    ...[408,500,502,504].map(status => () => new Response(null,{status})),
    () => new Response("bad json"),
    () => sse(partial),
    () => sse(partial+'data: {"error":{"code":502}}\n\n'),
    () => sse("data: [DONE]\n\n"),
  ]) {
    const events:string[] = [];
    let calls = 0;
    const result = await runGeminiWithFallback({
      prompt:"Compare D6 and LY3", provider:"openrouter", apiKey:"test", stream:true,
      model:"google/gemini-3.1-flash-lite", fallbackModel:"google/gemini-2.5-flash-lite",
      fetcher:async () => ++calls === 1 ? fail() : ok({choices:[{message:{content:"D6 and LY3"}}]}),
      onEvent:e=>events.push(e.type), executeTool:async()=>({value:{},summary:""}),
    });
    assert.equal(calls,2);
    assert.equal(result.fallbackFrom,"google/gemini-3.1-flash-lite");
    assert.equal(result.text,"D6 and LY3");
    assert.deepEqual(events.slice(events.indexOf("reset")),["reset","text"]);
  }
});

test("a transient connection loss before the backup responds has one bounded retry", async () => {
  for (const recover of [true, false]) {
    let calls = 0;
    const run = runGeminiWithFallback({
      prompt:"Compare D6 and LY3", provider:"openrouter", apiKey:"test", retryDelayMs:0,
      model:"google/gemini-3.1-flash-lite", fallbackModel:"google/gemini-2.5-flash-lite",
      fetcher:async () => {
        if (++calls === 3 && recover) return ok({choices:[{message:{content:"D6 and LY3"}}]});
        throw new TypeError("fetch failed");
      },
      executeTool:async()=>({value:{},summary:""}),
    });
    if (recover) assert.equal((await run).model,"google/gemini-2.5-flash-lite");
    else await assert.rejects(run,/provider response interrupted/);
    assert.equal(calls,3);
  }
});
