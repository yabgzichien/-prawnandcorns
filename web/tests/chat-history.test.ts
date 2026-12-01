import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import {
  createConversation,
  deriveFollowUpSuggestions,
  generateConversationTitle,
  groupConversationsByDate,
  previewOfConversation,
  pruneConversations,
  rebuildMemoryForMessages,
  sanitizeConversationRecord,
  searchConversations,
} from "../src/lib/chat-history/helpers.ts";
import {
  createChatHistoryStore,
  LS_CHATS_KEY,
  LS_META_KEY,
} from "../src/lib/chat-history/storage.ts";
import { MAX_FALLBACK_CONVERSATIONS } from "../src/lib/chat-history/types.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump: map,
  };
}

test("generateConversationTitle creates clean concise titles without decorative punctuation", () => {
  assert.equal(generateConversationTitle("Can you please check if I can go to D6 for lunch?"), "If I can go to D6 for lunch");
  assert.equal(generateConversationTitle("what are the clubs that I join"), "What are the clubs that I join");
  assert.equal(generateConversationTitle("   ", "bookings"), "Library bookings");
  const longTitle = generateConversationTitle(
    "What if I attend the robotics club showcase tonight at 7pm and still finish my Lab 6 assignment before midnight?",
  );
  assert.ok(longTitle.length <= 51);
  assert.ok(longTitle.endsWith("..."));
});

test("groupConversationsByDate buckets Pinned, Today, Yesterday, Previous 7 days, and Older", () => {
  const nowMs = Date.parse("2026-11-30T10:00:00+08:00");
  const pinnedOld = { ...createConversation("DEMO-0000", { id: "c-pin", nowIso: "2026-11-01T10:00:00+08:00", title: "Pinned plan" }), pinned: true };
  const today = createConversation("DEMO-0000", { id: "c-today", nowIso: "2026-11-30T08:30:00+08:00", title: "Today lunch" });
  const yesterday = createConversation("DEMO-0000", { id: "c-yest", nowIso: "2026-11-29T18:00:00+08:00", title: "Yesterday clubs" });
  const weekAgo = createConversation("DEMO-0000", { id: "c-week", nowIso: "2026-11-25T14:00:00+08:00", title: "Wed study" });
  const older = createConversation("DEMO-0000", { id: "c-old", nowIso: "2026-11-10T09:00:00+08:00", title: "Old fees" });
  const archived = { ...createConversation("DEMO-0000", { id: "c-arch", nowIso: "2026-11-30T09:00:00+08:00", title: "Archived" }), archived: true };
  const temp = createConversation("DEMO-0000", { id: "c-temp", temporary: true, nowIso: "2026-11-30T09:00:00+08:00" });

  const grouped = groupConversationsByDate([older, archived, weekAgo, temp, yesterday, pinnedOld, today], nowMs);
  assert.deepEqual(
    grouped.map((g) => [g.bucket, g.items.map((i) => i.id)]),
    [
      ["Pinned", ["c-pin"]],
      ["Today", ["c-today"]],
      ["Yesterday", ["c-yest"]],
      ["Previous 7 days", ["c-week"]],
      ["Older", ["c-old"]],
    ],
  );
});

test("searchConversations matches titles and message contents and builds snippets", () => {
  const c1 = createConversation("DEMO-0000", { id: "c1", title: "Library inquiry" });
  c1.messages.push(
    { id: 1, role: "user", text: "What rooms have I booked today?", createdAt: c1.createdAt },
    { id: 2, role: "agent", plan: [], step: 0, tools: [], text: "You booked R2-18 at 15:00 in A3 Library.", cards: [], done: true, createdAt: c1.createdAt },
  );
  const c2 = createConversation("DEMO-0000", { id: "c2", title: "D6 Cafeteria walk" });
  c2.messages.push({ id: 1, role: "user", text: "Can I eat at D6?", createdAt: c2.createdAt });

  const byContent = searchConversations([c1, c2], "R2-18");
  assert.equal(byContent.length, 1);
  assert.equal(byContent[0].conversation.id, "c1");
  assert.equal(byContent[0].matchedIn, "message");
  assert.ok(byContent[0].snippet.includes("R2-18"));

  const byTitle = searchConversations([c1, c2], "Cafeteria");
  assert.equal(byTitle.length, 1);
  assert.equal(byTitle[0].conversation.id, "c2");
  assert.equal(byTitle[0].matchedIn, "title");
  assert.ok(previewOfConversation(c2).includes("D6"));
});

test("sanitizeConversationRecord enforces profile isolation, attachment metadata safety, and cardStates validation", () => {
  const wrongProfile = sanitizeConversationRecord({ id: "c1", profileId: "OTHER-999", messages: [] }, "DEMO-0000");
  assert.equal(wrongProfile, null);

  const sanitized = sanitizeConversationRecord(
    {
      id: "c-valid",
      profileId: "DEMO-0000",
      title: "Event poster\u2014check",
      titleSource: "user",
      createdAt: "2026-11-30T10:00:00.000Z",
      updatedAt: "2026-11-30T10:05:00.000Z",
      pinned: true,
      archived: false,
      messages: [
        {
          id: 1,
          role: "user",
          text: "Can I go?",
          createdAt: "2026-11-30T10:00:00.000Z",
          attachmentMeta: { kind: "image", name: "poster.png", sizeBytes: 4200, rawBase64: "SHOULD_BE_STRIPPED" },
        },
        {
          id: 2,
          role: "agent",
          plan: ["Check"],
          step: 1,
          tools: [{ id: "t1", tool: "check_event_fit", input: "poster", status: "running" }],
          text: "Fits cleanly.",
          cards: [{ kind: "plan-entry" }],
          cardStates: {
            0: { status: "saved", summary: "Added to calendar", at: "2026-11-30T10:01:00.000Z", savedId: "ev-1" },
            bad: { status: "saved" },
          },
          done: false,
          createdAt: "2026-11-30T10:00:30.000Z",
        },
      ],
    },
    "DEMO-0000",
  );

  assert.ok(sanitized);
  assert.equal(sanitized.title, "Event poster-check");
  const u = sanitized.messages[0];
  assert.equal(u.role, "user");
  assert.equal("rawBase64" in (u.attachmentMeta ?? {}), false);
  const a = sanitized.messages[1];
  assert.equal(a.role, "agent");
  assert.equal(a.done, true);
  assert.equal(a.tools[0].status, "stopped");
  assert.equal(a.cardStates?.[0]?.status, "saved");
  assert.equal(a.cardStates?.[0]?.savedId, "ev-1");
});

test("pruneConversations protects pinned chats and drops oldest unpinned archived first", () => {
  const list = [
    { ...createConversation("DEMO-0000", { id: "pin-oldest", nowIso: "2026-11-01T00:00:00Z" }), pinned: true },
    { ...createConversation("DEMO-0000", { id: "arch-old", nowIso: "2026-11-05T00:00:00Z" }), archived: true },
    createConversation("DEMO-0000", { id: "act-old", nowIso: "2026-11-10T00:00:00Z" }),
    createConversation("DEMO-0000", { id: "act-new", nowIso: "2026-11-29T00:00:00Z" }),
  ];
  const pruned = pruneConversations(list, 3);
  assert.deepEqual(new Set(pruned.map((c) => c.id)), new Set(["pin-oldest", "act-new", "act-old"]));
});

test("rebuildMemoryForMessages isolates branched conversations from pruned future turns", () => {
  const messages = [
    { id: 1, role: "user" as const, text: "Can I go to D6 for lunch?", createdAt: "2026-11-30T09:00:00Z" },
    {
      id: 2,
      role: "agent" as const,
      plan: [],
      step: 0,
      tools: [],
      text: "You can walk to D6.",
      cards: [
        {
          kind: "smart-gap" as const,
          result: {
            until: "2026-11-23T16:00:00+08:00",
            minutes: 45,
            availableMinutes: 160,
            origin: "A2-203",
            originExplicit: false,
            destination: "D6",
            next: null,
            options: [],
            notes: [],
          },
        },
      ],
      done: true,
      createdAt: "2026-11-30T09:00:01Z",
    },
    { id: 3, role: "user" as const, text: "What if I go to LY3 instead?", createdAt: "2026-11-30T09:01:00Z" },
    {
      id: 4,
      role: "agent" as const,
      plan: [],
      step: 0,
      tools: [],
      text: "LY3 works too.",
      cards: [
        {
          kind: "smart-gap" as const,
          result: {
            until: "2026-11-23T16:00:00+08:00",
            minutes: 30,
            availableMinutes: 160,
            origin: "A2-203",
            originExplicit: false,
            destination: "LY3",
            next: null,
            options: [],
            notes: [],
          },
        },
      ],
      done: true,
      createdAt: "2026-11-30T09:01:01Z",
    },
  ];

  const prefixMem = rebuildMemoryForMessages(messages.slice(0, 2), "DEMO-0000", "stamp-1", ASSIGNMENTS);
  assert.equal(prefixMem.confirmed.destination, "D6");
  assert.equal(prefixMem.confirmed.timeBudgetMinutes, 45);
  assert.equal(prefixMem.recentTurns.length, 2);
});

test("chatHistoryStore recovers from corrupted fallback storage, skips temporary chats, and falls back when IDB fails", async () => {
  const ls = makeMemoryStorage();
  const idbFail = async () => {
    throw new Error("IDB unavailable");
  };

  ls.setItem(LS_CHATS_KEY, "{broken-json");
  const store = createChatHistoryStore({
    idbReadAll: idbFail,
    idbPut: idbFail,
    idbDelete: idbFail,
    idbClearProfile: idbFail,
    getLocalStorage: () => ls,
  });

  const corruptedLoad = await store.loadAll("DEMO-0000");
  assert.equal(corruptedLoad.backend, "localstorage");
  assert.equal(corruptedLoad.recoveredCorrupted, true);
  assert.equal(corruptedLoad.conversations.length, 0);

  const saved = createConversation("DEMO-0000", { id: "c-save", title: "Saved discussion" });
  saved.messages.push({ id: 1, role: "user", text: "Hello", createdAt: saved.createdAt });
  const saveRes = await store.saveConversation(saved);
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.backend, "localstorage");
  store.setActiveId("DEMO-0000", "c-save");

  const temp = createConversation("DEMO-0000", { id: "c-temp", temporary: true });
  temp.messages.push({ id: 1, role: "user", text: "Secret temp", createdAt: temp.createdAt });
  await store.saveConversation(temp);

  const reload = await store.loadAll("DEMO-0000");
  assert.equal(reload.conversations.length, 1);
  assert.equal(reload.conversations[0].id, "c-save");
  assert.equal(reload.activeId, "c-save");
  assert.equal(ls.getItem(LS_META_KEY)?.includes("c-save"), true);

  // Verify layoutMode preference persists without clobbering activeId, and clears on reset
  assert.equal(store.getLayoutMode("DEMO-0000"), "side");
  store.setLayoutMode("DEMO-0000", "fullscreen");
  assert.equal(store.getLayoutMode("DEMO-0000"), "fullscreen");
  assert.equal(store.getActiveId("DEMO-0000"), "c-save");
  await store.clearProfile("DEMO-0000");
  assert.equal(store.getLayoutMode("DEMO-0000"), "side");

  // Verify fallback count cap
  for (let i = 0; i < MAX_FALLBACK_CONVERSATIONS + 5; i++) {
    const c = createConversation("DEMO-0000", { id: `bulk-${i}`, nowIso: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString() });
    c.messages.push({ id: 1, role: "user", text: `Prompt ${i}`, createdAt: c.createdAt });
    await store.saveConversation(c);
  }
  const capped = await store.loadAll("DEMO-0000");
  assert.ok(capped.conversations.length <= MAX_FALLBACK_CONVERSATIONS);
});

test("runGeminiToolLoop streams running/done tool events and SSE text chunks incrementally", async () => {
  const sseBody = (events: unknown[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        const enc = new TextEncoder();
        for (const ev of events) {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
        }
        controller.close();
      },
    });

  let callCount = 0;
  const eventsSeen: string[] = [];
  const textSnapshots: string[] = [];

  const result = await runGeminiToolLoop({
    prompt: "what are the clubs that I join",
    apiKey: "test-key",
    model: "gemini-2.5-flash",
    stream: true,
    onEvent: (ev) => {
      eventsSeen.push(ev.type === "tool" ? `${ev.type}:${ev.tool}:${ev.status}` : ev.type);
      if (ev.type === "text") textSnapshots.push(ev.text);
    },
    executeTool: async (name) => ({
      value: { ok: true, count: 0 },
      summary: `Executed ${name}`,
    }),
    fetcher: async (url) => {
      callCount++;
      assert.ok(String(url).includes(":streamGenerateContent?alt=sse"));
      if (callCount === 1) {
        return new Response(
          sseBody([{ candidates: [{ content: { parts: [{ functionCall: { name: "get_my_clubs", args: {} } }] } }] }]),
          { status: 200, headers: { "content-type": "text/event-stream" } },
        );
      }
      return new Response(
        sseBody([
          { candidates: [{ content: { parts: [{ text: "You currently have " }] } }] },
          { candidates: [{ content: { parts: [{ text: "no saved clubs." }] } }] },
        ]),
        { status: 200, headers: { "content-type": "text/event-stream" } },
      );
    },
  });

  assert.equal(result.text, "You currently have no saved clubs.");
  assert.deepEqual(textSnapshots, ["You currently have", "You currently have no saved clubs."]);
  assert.deepEqual(eventsSeen, [
    "tool:get_my_clubs:running",
    "tool:get_my_clubs:done",
    "text",
    "text",
  ]);
});

test("deriveFollowUpSuggestions provides contextual next questions when no explicit suggest card exists", () => {
  const mem = createConversation("DEMO-0000").memory;
  const suggestions = deriveFollowUpSuggestions(
    {
      id: 2,
      role: "agent",
      plan: [],
      step: 0,
      tools: [],
      text: "Here is your booking.",
      cards: [{ kind: "bookings", result: { filter: "all", activeCount: 1, upcomingCount: 1, recentCount: 1, completedCount: 0, cancelledCount: 0, mostRecentBooking: null, nextScheduledBooking: null, ambiguous: false, items: [], message: "1 booking" } }],
      done: true,
      createdAt: "2026-11-30T10:00:00Z",
    },
    mem,
  );
  assert.ok(suggestions.length >= 2);
});
