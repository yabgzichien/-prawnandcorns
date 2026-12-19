import { expect, test, type Page } from "@playwright/test";

async function showAssistant(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) >= 1024 && !(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) {
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  }
}

async function openAssistant(page: Page) {
  await page.goto("/");
  await showAssistant(page);
}

test.use({ channel: "chromium", video: "on", launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }, permissions: ["microphone"] });
test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});
for (const { width, normal } of [
  { width: 1024, normal: true }, { width: 390, normal: true },
  { width: 1280, normal: false }, { width: 390, normal: false },
]) test("Live room changes " + (normal ? "without maintenance" : "during maintenance") + " at " + width, async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  const responses: Record<string, Record<string, unknown>> = {};
  await page.addInitScript(() => {
    const track = { enabled: true, readyState: "live", stop() { this.readyState = "ended"; } };
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => ({
      getTracks: () => [track], getAudioTracks: () => [track],
    }) });
    class FakeContext {
      destination = {};
      currentTime = 0;
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = async () => {};
      createAnalyser() { return { fftSize: 256, connect() {}, disconnect() {}, getFloatTimeDomainData(samples: Float32Array) { samples.fill(0); } }; }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createBuffer(_channels: number, length: number, rate: number) { return { duration: length / rate, getChannelData: () => new Float32Array(length) }; }
      createBufferSource() { return { buffer: null, onended: null, connect() {}, disconnect() {}, start() {}, stop() {} }; }
    }
    class FakeWorklet {
      private tick: ReturnType<typeof setInterval>;
      port = { onmessage: null as ((ev: { data: Float32Array }) => void) | null, close: () => clearInterval(this.tick) };
      constructor() { this.tick = setInterval(() => this.port.onmessage?.({ data: new Float32Array(320) }), 40); }
      connect() {}
      disconnect() { clearInterval(this.tick); }
    }
    Object.defineProperty(window, "AudioContext", { value: FakeContext, configurable: true });
    Object.defineProperty(window, "AudioWorkletNode", { value: FakeWorklet, configurable: true });
  });
  let send: (frame: object) => void = () => { throw Error("Live socket has not connected"); };
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    send = frame => ws.send(JSON.stringify(frame));
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      if (msg.setup) {
        send({ setupComplete: {} });
        send({ toolCall: { functionCalls: [
          { id: "schedule", name: "get_demo_timetable", args: {} },
          { id: "due", name: "get_demo_assignments", args: {} },
        ] } });
      }
      for (const res of msg.toolResponse?.functionResponses ?? []) responses[res.id] = res.response;
    });
  });
  await page.setViewportSize({ width, height: 844 });
  await page.clock.setFixedTime(new Date("2026-12-19T10:45:00+08:00"));
  if (!normal) {
    await page.addInitScript(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["library-room-maintenance"])));
    // Keep N201 busy so the first alternative matches the transcript.
    await page.route("**/api/mock/library/rooms?*", async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.rooms.find((r: {id: string}) => r.id === "N201").slots[0].status = "reserved";
      const closed = json.rooms.find((r: {id: string}) => r.id === "N205");
      closed.remark = "Under maintenance";
      for (const slot of closed.slots) slot.status = "closed";
      await route.fulfill({ response, json });
    });
  }
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => responses.schedule?.classes).toEqual(expect.arrayContaining([expect.objectContaining({ day: "Tuesday" })]));
  await expect.poll(() => responses.due?.tasks).toEqual(expect.arrayContaining([expect.objectContaining({ due: expect.any(String) })]));
  const bookings = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").bookings ?? []);
  const turn = async (id: string, text: string, proposal?: string, decision = "approve", intent?: string) => {
    send({ serverContent: { inputTranscription: { text } } });
    const action = proposal && responses[proposal].pendingAction as {actionId: string};
    const name = action ? "confirm_campus_action" : "run_campus_agent";
    const args = action ? { actionId: action.actionId, decision, reply: text } : { libraryIntent: intent, request: id === "first" ? "Book N205 on Wednesday November 25" : text };
    if (id === "first" && width === 1280) {
      send({ toolCall: { functionCalls: [{ id, name: "find_live_rooms",
        args: { roomId: "A205", date: "2026-11-25", people: 1 } }] } });
    } else if (id === "first" || id === "reserve") {
      send({ toolCall: { functionCalls: [{ id: "search", name, args }] } });
      await expect.poll(() => responses.search?.availableRooms, { timeout: 15000 }).toBeTruthy();
      expect(responses.search.pendingAction).toBeUndefined();
      const option = (responses.search.availableRooms as { roomId: string; optionId: string }[]).find(r => id === "reserve" || r.roomId === "N202");
      expect(option).toBeTruthy();
      send({ toolCall: { functionCalls: [{ id, name: "choose_live_room", args: { optionId: option!.optionId } }] } });
    } else send({ toolCall: { functionCalls: [{ id, name, args }] } });
    await expect.poll(() => responses[id], { timeout: 15000 }).toBeTruthy();
    const r = responses[id];
    const answer = String(r.answer ?? r.feedback ?? r.error);
    console.log(id, text, answer, await bookings());
    send({ serverContent: { outputTranscription: { text: answer }, turnComplete: true } });
    return answer;
  };
  if (normal) {
    const day = await (await page.request.get("/api/mock/library/rooms?date=2026-12-20")).json();
    const groups = day.rooms.filter((r: { category: string }) => r.category === "group");
    const slot = groups[0].slots.findIndex((_: unknown, i: number) =>
      groups.filter((r: {slots: {status: string}[]}) => r.slots[i].status === "available").length >= 2 && i > 0);
    expect(slot).toBeGreaterThan(0);
    await turn("reserve", "Book a group study room for 4 people tomorrow at " + (9 + 2 * slot) + ":00");
    await turn("reserveYes", "Yes", "reserve");
    const before = await bookings();
    expect(before).toMatchObject([{ date: "2026-12-20", slot, people: 4 }]);
    if (width >= 1024) await turn("clock", "What time is it?");
    const words = "Okay, I changed my mind. I want to change to another room. Can you help me with that?";
    await turn("swap", words, undefined, "approve", width < 1024 ? "replace_room" : undefined);
    expect(responses.swap.pendingAction).toBeTruthy();
    expect(await bookings()).toEqual(before);
    await page.screenshot({path:testInfo.outputPath("before.png")});
    await turn("accept", "Yes", "swap");
    const after = await bookings();
    expect(after).toMatchObject([{ date: before[0].date, slot: before[0].slot, people: 4 }]);
    expect(after[0].roomId).not.toBe(before[0].roomId);
    expect(responses.accept.booking).toMatchObject({ roomId: after[0].roomId });
    await page.screenshot({path:testInfo.outputPath("after.png")});
    await turn("replay", "Yes", "swap");
    expect(responses.replay.ok).toBe(false);
    expect(await bookings()).toEqual(after);
    await turn("rethink", "Could we go somewhere else instead?", undefined, "approve", "replace_room");
    expect(responses.rethink.pendingAction).toBeTruthy();
    await turn("decline", "No", "rethink", "decline");
    expect(await bookings()).toEqual(after);
    await turn("storage", "Can we switch rooms?", undefined, "approve", "replace_room");
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "xmum-compass:v1") {
          Storage.prototype.setItem = write;
          throw new Error("Simulated storage failure");
        }
        write.call(this, key, value);
      };
    });
    await turn("unsaved", "Yes", "storage");
    expect(responses.unsaved.ok).toBe(false);
    expect(await bookings()).toEqual(after);
    await turn("stale", "Can we move the booking?");
    const saved = await page.evaluate(() => {
      const key = "xmum-compass:v1";
      const snapshot = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...snapshot, bookings: [] }));
      return snapshot;
    });
    await turn("staleYes", "Yes", "stale");
    expect(responses.staleYes.ok).toBe(false);
    expect(await bookings()).toEqual([]);
    await page.evaluate(snapshot => localStorage.setItem("xmum-compass:v1", JSON.stringify(snapshot)), saved);
    await turn("retry", "换一间吧", undefined, "approve", "replace_room");
    await page.route("**/api/mock/library/rooms?*", async route => {
      const response = await route.fetch();
      const json = await response.json();
      for (const room of json.rooms) room.slots[after[0].slot].status = "reserved";
      await route.fulfill({ response, json });
    });
    await turn("conflict", "Yes", "retry");
    expect(responses.conflict.ok).toBe(false);
    await turn("full", "Switch my booking");
    expect(responses.full.pendingAction).toBeUndefined();
    expect(await bookings()).toEqual(after);
    return;
  }
  expect(await turn("first", "Hello, can you help me to book a 205 for tomorrow?")).toMatch(/N205.*maintenance.*N202.*Sun.*20 Dec.*09:00.*11:00/i);
  await page.screenshot({path:testInfo.outputPath("proposal.png")});
  if (process.env.TEST_LOCAL_TOUR === "1") {
    send({ serverContent: { inputTranscription: { text: "Can I see the room before I book it?" } } });
    send({ toolCall: { functionCalls: [{ id: "preview", name: "control_screen", args: { action: "tour_silent_study" } }] } });
    await expect.poll(() => responses.preview?.pendingAction).toEqual(responses.first.pendingAction);
    const tour = page.locator('[data-tool-page="panorama"]');
    await expect(dialog.getByRole("button", {name:"Expand voice call"})).toBeVisible();
    await expect(tour.getByText(/N202 preview.*photo of N206/)).toBeVisible();
    const frame = tour.frameLocator("iframe");
    await expect(frame.locator("h1")).toHaveText("N206");
    await expect(frame.locator("#spin")).toBeHidden();
    await tour.getByRole("button", {name:"Resume rotation"}).click();
    await expect.poll(() => frame.locator("canvas").evaluate("yaw")).not.toBe(90);
    expect(await bookings()).toHaveLength(0);
    await page.screenshot({path:testInfo.outputPath("same-type.png")});
    send({ serverContent: { outputTranscription: { text: "This photo shows N206, the same room type. Book N202 for Sunday from 9 to 11?" }, turnComplete: true } });
    await tour.getByRole("button", {name:"Close preview"}).click();
    await expect(dialog.locator(".live-call-proposal")).toContainText("N202");
  }
  await turn("unclear", width === 1280 ? "Yashu" : "야수", "first", "approve");
  expect(responses.unclear.pendingAction).toEqual(responses.first.pendingAction);
  expect(await bookings()).toHaveLength(0);
  await turn("yes", "Yes. Please.", "unclear");
  const original = [{ roomId: "N202", date: "2026-12-20", slot: 0 }];
  expect(await bookings()).toMatchObject(original);
  expect(await turn("blocked", "I change my I change my mic. Can you help me to make it to " + (width === 1280 ? "N2O5?" : "N205?"))).toMatch(/N205.*unavailable.*N202/);
  expect(await bookings()).toMatchObject(original);
  expect(await turn("another", "Can you help me to change that classroom to another classroom?")).toMatch(/N202.*N203/);
  const repeat = "Nothing. Just help me to change the classroom they are from just now to another classroom.";
  if (width === 1280) {
    // Real Live sometimes asks the same question without issuing another tool call.
    send({ serverContent: { inputTranscription: { text: repeat }, outputTranscription: {
      text: "Right, should I switch from room N202 to N203 tomorrow at 9 AM?"
    }, turnComplete: true } });
  } else {
    await turn("again", repeat, "another", "approve");
    expect(responses.again.pendingAction).toEqual(responses.another.pendingAction);
  }
  expect(await bookings()).toMatchObject(original);
  await turn("change", "Yeah, sure.", width === 1280 ? "another" : "again");
  const changed = [{ roomId: "N203", date: "2026-12-20", slot: 0 }];
  expect(await bookings()).toMatchObject(changed);
  await expect(page.getByLabel("Saved on this day")).toContainText("N203");
  await expect(page.getByLabel("Saved on this day")).not.toContainText("N202");
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog.getByRole("status").filter({hasText:"N203"})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("changed.png")});
  expect(await turn("today", "What day is today?")).toContain("Saturday, 2026-12-19");
  expect(await turn("time", "What time is now?")).toContain("10:45");
  expect(await turn("tomorrow", "Say tomorrow what day is that?")).toContain("Sunday, 2026-12-20");
  expect(await turn("why", 'But just now I asked, "Can you help me to book a room for tomorrow?" Why you say it\'s Wednesday?')).toContain("Sunday, 2026-12-20");
  expect(await bookings()).toMatchObject(changed);
  await turn("retry", "Change to another room");
  await page.route("**/api/mock/library/rooms?*", route => route.fulfill({status:503}), {times:1});
  await turn("failed", "Yes", "retry");
  expect(responses.failed.ok).toBe(false);
  expect(await bookings()).toMatchObject(changed);
});
