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
for (const width of [1280, 390]) test("Live replays all eleven room and Malaysia clock turns at " + width, async ({ page }, testInfo) => {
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
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => responses.schedule?.classes).toEqual(expect.arrayContaining([expect.objectContaining({ day: "Tuesday" })]));
  await expect.poll(() => responses.due?.tasks).toEqual(expect.arrayContaining([expect.objectContaining({ due: expect.any(String) })]));
  const bookings = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").bookings ?? []);
  const turn = async (id: string, text: string, proposal?: string, decision = "approve") => {
    send({ serverContent: { inputTranscription: { text } } });
    const action = proposal && responses[proposal].pendingAction as {actionId: string};
    const name = action ? "confirm_campus_action" : "run_campus_agent";
    const args = action ? { actionId: action.actionId, decision, reply: text } : { request: id === "first" ? "Book N205 on Wednesday November 25" : text };
    send({ toolCall: { functionCalls: [{ id, name, args }] } });
    await expect.poll(() => responses[id], { timeout: 15000 }).toBeTruthy();
    const r = responses[id];
    const answer = String(r.answer ?? r.feedback ?? r.error);
    console.log(id, text, answer, await bookings());
    send({ serverContent: { outputTranscription: { text: answer }, turnComplete: true } });
    return answer;
  };
  expect(await turn("first", "Hello, can you help me to book a 205 for tomorrow?")).toMatch(/N205.*maintenance.*N202.*Sun.*20 Dec.*09:00.*11:00/i);
  await page.screenshot({path:testInfo.outputPath("proposal.png")});
  await turn("unclear", "Yashu", "first", "unclear");
  expect(responses.unclear.pendingAction).toEqual(responses.first.pendingAction);
  expect(await bookings()).toHaveLength(0);
  await turn("yes", "Yes. Please.", "unclear");
  const original = [{ roomId: "N202", date: "2026-12-20", slot: 0 }];
  expect(await bookings()).toMatchObject(original);
  expect(await turn("blocked", "I change my I change my mic. Can you help me to make it to N205?")).toMatch(/N205.*unavailable.*N202/);
  expect(await bookings()).toMatchObject(original);
  expect(await turn("another", "Can you help me to change that classroom to another classroom?")).toMatch(/N202.*N203/);
  const repeat = "Nothing. Just help me to change the classroom they are from just now to another classroom.";
  if (width === 1280) {
    // Real Live sometimes asks the same question without issuing another tool call.
    send({ serverContent: { inputTranscription: { text: repeat }, outputTranscription: {
      text: "Right, should I switch from room N202 to N203 tomorrow at 9 AM?"
    }, turnComplete: true } });
  } else {
    expect(await turn("again", repeat)).toMatch(/N202.*N203/);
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
