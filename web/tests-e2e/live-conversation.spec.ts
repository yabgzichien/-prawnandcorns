import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }, permissions: ["microphone"] });
test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("unconfigured Live shows setup guidance and does not start a call", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  if (!(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Voice is unavailable/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Start call" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close live conversation" }).click();
  await expect(dialog).toHaveCount(0);
});

test("mocked audio pipeline streams, mutes, interrupts and returns transcript to Chat", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  let audioCount = 0;
  let socketClosed = false;
  let streamEnded = false;
  let toolResult: Record<string, unknown> | undefined;
  // Headless macOS can leave AudioContext.resume pending. Exercise the actual
  // WebSocket client and UI with deterministic WebAudio and microphone adapters.
  await page.addInitScript(() => {
    const track = { enabled: true, readyState: "live", stop() { this.readyState = "ended"; } };
    Object.defineProperty(window, "__liveTracks", { value: [track] });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => ({
      getTracks: () => [track], getAudioTracks: () => [track],
    }) });
    class FakeContext {
      destination = {};
      currentTime = 0;
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      close = async () => {};
      createAnalyser() { return { fftSize: 256, connect() {}, disconnect() {}, getFloatTimeDomainData(samples: Float32Array) { samples.fill(.18); } }; }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createBuffer(_channels: number, length: number, rate: number) {
        return { duration: length / rate, getChannelData: () => new Float32Array(length) };
      }
      createBufferSource() { return { buffer: null, onended: null, connect() {}, disconnect() {}, start() {}, stop() { Object.defineProperty(window, "__playbackStopped", { value: true, configurable: true }); } }; }
    }
    class FakeWorklet {
      private tick: ReturnType<typeof setInterval>;
      port = { onmessage: null as ((ev: { data: Float32Array }) => void) | null, close: () => clearInterval(this.tick) };
      constructor() { this.tick = setInterval(() => this.port.onmessage?.({ data: new Float32Array(320) }), 20); }
      connect() {}
      disconnect() { clearInterval(this.tick); }
    }
    Object.defineProperty(window, "AudioContext", { value: FakeContext, configurable: true });
    Object.defineProperty(window, "AudioWorkletNode", { value: FakeWorklet, configurable: true });
  });
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    ws.onClose(() => { socketClosed = true; });
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      if (msg.setup) { ws.send(JSON.stringify({ setupComplete: {} })); ws.send(JSON.stringify({ toolCall: { functionCalls: [{ id: "timetable-test", name: "get_demo_timetable" }] } })); }
      if (msg.toolResponse) toolResult = msg.toolResponse.functionResponses[0]?.response;
      if (msg.realtimeInput?.audio) {
        audioCount++;
        if (audioCount === 2) {
          ws.send(JSON.stringify({ serverContent: { inputTranscription: { text: "Hello Compass" }, outputTranscription: { text: "Hello, how can I help?" }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: Buffer.alloc(48000).toString("base64") } }] } } }));
        }
      }
      if (msg.realtimeInput?.audioStreamEnd) {
        streamEnded = true;
        ws.send(JSON.stringify({ serverContent: { interrupted: true, turnComplete: true } }));
      }
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "Compass assistant" });
  await chat.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Start call" }).click();
  await expect(dialog.getByText("Hello, how can I help?")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => toolResult?.source).toBe("fictional_demo");
  expect(Array.isArray(toolResult?.classes)).toBe(true);
  await expect(dialog.locator("[data-live-orb]")).toHaveAttribute("data-phase", "speaking");
  await expect.poll(async () => Number(await dialog.locator("[data-live-orb]").evaluate(el => (el as HTMLElement).style.getPropertyValue("--live-level")))).toBeGreaterThan(.2);
  await expect(dialog).toHaveCSS("position", "fixed");
  await expect(dialog.locator(".live-call-shell")).toHaveCSS("display", "grid");
  const captionsBtn = dialog.getByRole("button", { name: "Toggle captions" });
  const beforeCaptions = await dialog.getByRole("button", { name: "End call" }).boundingBox();
  const iconOn = await captionsBtn.locator("svg").innerHTML();
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "on");
  await captionsBtn.click();
  await expect(dialog.getByLabel("Live transcript")).toHaveCount(0);
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "off");
  const iconOff = await captionsBtn.locator("svg").innerHTML();
  expect(iconOff).not.toBe(iconOn);
  const afterCaptions = await dialog.getByRole("button", { name: "End call" }).boundingBox();
  expect(Math.abs(beforeCaptions!.y - afterCaptions!.y)).toBeLessThan(2);
  await captionsBtn.click();
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "on");
  await expect(dialog.getByText("Hello, how can I help?")).toBeVisible();
  await expect.poll(() => audioCount).toBeGreaterThan(2);
  await dialog.getByRole("button", { name: "Mute microphone" }).click();
  await expect.poll(() => streamEnded).toBe(true);
  await expect(dialog.getByText("Microphone muted", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __playbackStopped: boolean }).__playbackStopped)).toBe(true);
  const before = audioCount;
  await page.waitForTimeout(300);
  expect(audioCount - before).toBeLessThan(3);
  await dialog.getByRole("button", { name: "End call" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(chat.getByText("Hello Compass", { exact: true })).toBeVisible();
  await expect(chat.getByText("Hello, how can I help?", { exact: true })).toBeVisible();
  await expect.poll(() => socketClosed).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __liveTracks: MediaStreamTrack[] }).__liveTracks.every(t => t.readyState === "ended"))).toBe(true);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test("live call surface fits " + viewport.width + "x" + viewport.height, async ({ page }) => {
    await page.route("**/api/live-token", route => route.fulfill({ json: { configured: true, localOnly: true } }));
    await page.setViewportSize(viewport);
    await page.goto("/");
    if (!(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const composer = page.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("A message");
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open live conversation" })).toHaveCount(0);
    await composer.clear();
    await page.getByRole("button", { name: "Open live conversation" }).click();
    const dialog = page.getByRole("dialog", { name: "Compass Live" });
    const rect = await dialog.boundingBox();
    expect(rect!.height).toBeGreaterThan(viewport.height * .75);
    expect(rect!.width).toBeGreaterThanOrEqual(Math.min(viewport.width, 480) - 1);
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(dialog.getByRole("button", { name: "Start call" })).toBeInViewport();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await dialog.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
    await dialog.getByRole("button", { name: "Close live conversation" }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("animated ring pixels remain centered and undistorted on dark and light surfaces", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: true, localOnly: true } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  const canvas = dialog.locator("[data-live-orb] canvas");
  await expect(canvas).toBeVisible();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    if (width === 320) await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await expect.poll(async () => canvas.evaluate(el => {
      const c = el as HTMLCanvasElement;
      const ctx = c.getContext("2d");
      if (!ctx || c.width !== c.height) return false;
      const box = c.getBoundingClientRect();
      if (Math.abs(box.width - box.height) > 1 || Math.abs(box.x + box.width / 2 - innerWidth / 2) > 2) return false;
      const { width: w, height: h } = c;
      const pixels = ctx.getImageData(0, 0, w, h).data;
      let alpha = 0, sx = 0, sy = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = pixels[(y * w + x) * 4 + 3];
        if (a > 24) { alpha += a; sx += x * a; sy += y * a; }
      }
      return alpha > 0 && Math.abs(sx / alpha / w - .5) < .08 && Math.abs(sy / alpha / h - .5) < .08;
    })).toBe(true);
  }
  await expect(dialog.locator(".live-call-ringFallback")).toHaveCount(0);
});

test("desktop agent personalization persists across calls and reloads", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Customize agent" }).click();
  await dialog.getByLabel("Agent name").fill("Milo");
  await dialog.getByRole("button", { name: "Corn mascot" }).click();
  await dialog.getByLabel("Voice", { exact: true }).selectOption("Kore");
  await dialog.getByLabel("Conversation style").selectOption("concise");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog.getByRole("heading", { name: "Milo" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close live conversation" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Customize agent" })).toContainText("Milo");
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await dialog.getByRole("button", { name: "Customize agent" }).click();
  await expect(dialog.getByLabel("Agent name")).toHaveValue("Milo");
  await expect(dialog.getByRole("button", { name: "Corn mascot" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Voice", { exact: true })).toHaveValue("Kore");
  await expect(dialog.getByLabel("Conversation style")).toHaveValue("concise");
});

test("chat identity uses onboarding nickname without a separate permission switch", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.addInitScript(() => localStorage.setItem("compass:student-name:v1", "Jamie Example"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const identity = page.getByRole("button", { name: "Customize agent" });
  await expect(identity).toContainText("Compass");
  await expect(identity.locator("img")).toHaveAttribute("src", /corn-graduate/);
  await identity.click();
  const settings = page.getByRole("dialog", { name: "Customize agent" });
  await expect(settings.getByText("Call me Jamie")).toHaveCount(0);
  await expect(settings.getByRole("checkbox", { name: "Allow AI to use my first name" })).toHaveCount(0);
  await settings.getByLabel("Agent name").fill("Milo");
  await settings.getByRole("button", { name: "Prawn mascot" }).click();
  await settings.getByRole("button", { name: "Save changes" }).click();
  await expect(identity).toContainText("Milo");
  await expect(identity.locator("img")).toHaveAttribute("src", /prawn-teacher/);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const call = page.getByRole("dialog", { name: "Compass Live" });
  await expect(call.getByRole("heading", { name: "Milo" })).toBeVisible();
  await expect(call.getByText("Ready when you are, Jamie.")).toBeVisible();
  await expect(call.locator(".live-call-avatar")).toHaveAttribute("src", /prawn-teacher/);
});

test("custom avatar is cropped locally, shared between chat and calls, and removable", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const identity = page.getByRole("button", { name: "Customize agent" });
  await identity.click();
  const settings = page.getByRole("dialog", { name: "Customize agent" });
  const chooser = settings.getByLabel("Choose avatar image");
  await chooser.setInputFiles({ name: "invalid.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(settings.getByRole("alert")).toContainText("Choose a JPG");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#e59944"; ctx.fillRect(0, 0, 320, 180);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await chooser.setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(settings.getByRole("button", { name: "Custom avatar" })).toHaveAttribute("aria-pressed", "true");
  await settings.getByLabel("Agent name").fill("Nova");
  await settings.getByRole("button", { name: "Save changes" }).click();
  await expect(identity.locator("img")).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  await expect(identity).toContainText("Nova");
  await page.reload();
  await expect(identity).toContainText("Nova");
  await expect(identity.locator("img")).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const call = page.getByRole("dialog", { name: "Compass Live" });
  await expect(call.locator(".live-call-avatar")).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  await expect(call.getByRole("heading", { name: "Nova" })).toBeVisible();
  await call.getByRole("button", { name: "Close live conversation" }).click();
  await identity.click();
  await settings.getByRole("button", { name: "Remove uploaded avatar" }).click();
  await settings.getByRole("button", { name: "Save changes" }).click();
  await expect(identity.locator("img")).toHaveAttribute("src", /corn-graduate/);
});
test("text provider receives the current first name and agent name automatically", async ({ page }) => {
  let request: Record<string, unknown> | undefined;
  await page.addInitScript(() => {
    localStorage.setItem("compass:student-name:v1", "Jamie Example");
    localStorage.setItem("compass:agent-profile:v1", JSON.stringify({ name: "Nova" }));
  });
  await page.route("**/api/agent", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
    request = route.request().postDataJSON();
    return route.fulfill({ json: { mode: "gemini", model: "gemini-2.5-flash", text: "Hello Jamie!", tools: [], cards: [], saved: false } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "Compass assistant" });
  await chat.getByRole("textbox", { name: "Message Compass" }).fill("What is due tomorrow?");
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText("Hello Jamie!")).toBeVisible();
  expect(request?.addressName).toBe("Jamie");
  expect(request?.agentName).toBe("Nova");
  // Existing campus tools use the complete display name for demo drafts.
  // Only the new conversational address field is restricted to the first name.
  expect((request?.context as { studentName?: string }).studentName).toBe("Jamie Example");
});

test("deployed voice disabled state explains that text chat is still available", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, reason: "deployment_disabled", localOnly: true } }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const call = page.getByRole("dialog", { name: "Compass Live" });
  await expect(call.getByRole("alert")).toContainText("You can still use text chat.");
  await expect(call.getByRole("button", { name: "Start call" })).toBeDisabled();
  await call.getByRole("button", { name: "Close live conversation" }).click();
  await expect(page.getByRole("textbox", { name: "Message Compass" })).toBeVisible();
});

test("voice run_campus_agent runs full agent tools and surfaces interactive cards in chat", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  let toolResult: Record<string, unknown> | undefined;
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
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      if (msg.setup) {
        ws.send(JSON.stringify({ setupComplete: {} }));
        ws.send(JSON.stringify({
          toolCall: {
            functionCalls: [{
              id: "agent-room-test",
              name: "run_campus_agent",
              args: { request: "Help me book a library study room for 2 people tomorrow afternoon" },
            }],
          },
        }));
      }
      if (msg.toolResponse) {
        toolResult = msg.toolResponse.functionResponses[0]?.response;
        ws.send(JSON.stringify({
          serverContent: {
            inputTranscription: { text: "Help me book a library study room" },
            outputTranscription: { text: "I found available study rooms and prepared the booking card in chat." },
            turnComplete: true,
          },
        }));
      }
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  if (!(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) {
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  }
  const chat = page.getByRole("complementary", { name: "Compass assistant" });
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Start call" }).click();
  await expect.poll(() => toolResult?.source, { timeout: 20000 }).toBe("fictional_demo");
  expect(toolResult?.requiresConfirmationInChat).toBe(true);
  expect(Array.isArray(toolResult?.cardsPrepared) && (toolResult.cardsPrepared as string[]).includes("rooms")).toBe(true);
  const reviewBtn = dialog.getByRole("button", { name: /Review card in chat/ });
  await expect(reviewBtn).toBeVisible();
  await reviewBtn.click();
  await expect(dialog).toHaveCount(0);
  const chatSurface = (await chat.isVisible()) ? chat : page;
  await expect(chatSurface.getByText("I found available study rooms and prepared the booking card in chat.")).toBeVisible();
  await expect(chatSurface.getByRole("button", { name: "Book", exact: true }).first()).toBeVisible();
});

test("voice call shows clarifying questions directly in the call and accepts clicks or typing", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  let agentPostCount = 0;
  let clientText = "";
  let toolResult: Record<string, unknown> | undefined;
  await page.route("**/api/agent", route => {
    if (route.request().method() === "GET") {
      return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
    }
    agentPostCount += 1;
    if (agentPostCount === 1) {
      return route.fulfill({
        json: {
          mode: "gemini",
          model: "gemini-2.5-flash",
          text: "Which time slot do you prefer?",
          tools: [],
          cards: [{
            kind: "model-questions",
            request: {
              original: "Help me book a library study room",
              flow: {
                id: "q-library",
                questions: [{
                  id: "slot",
                  prompt: "Which time slot do you prefer?",
                  options: ["14:00 to 16:00", "16:00 to 18:00"],
                }],
              },
            },
          }],
          saved: false,
        },
      });
    }
    return route.fulfill({
      json: {
        mode: "gemini",
        model: "gemini-2.5-flash",
        text: "Room D1-201 is available from 14:00 to 16:00.",
        tools: [],
        cards: [],
        saved: false,
      },
    });
  });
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
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      if (msg.setup) {
        ws.send(JSON.stringify({ setupComplete: {} }));
        ws.send(JSON.stringify({
          toolCall: {
            functionCalls: [{
              id: "agent-q-test",
              name: "run_campus_agent",
              args: { request: "Help me book a library study room" },
            }],
          },
        }));
      }
      if (msg.toolResponse) toolResult = msg.toolResponse.functionResponses[0]?.response;
      if (msg.clientContent?.turns?.[0]?.parts?.[0]?.text) {
        clientText = msg.clientContent.turns[0].parts[0].text;
      }
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  if (!(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) {
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  }
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Start call" }).click();
  await expect.poll(() => toolResult?.shownInCall, { timeout: 20000 }).toBe(true);
  await expect(dialog.getByRole("heading", { name: "Which time slot do you prefer?" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Review card in chat/ })).toHaveCount(0);
  await dialog.getByText("14:00 to 16:00").click();
  await dialog.getByRole("button", { name: "Review" }).click();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect.poll(() => clientText, { timeout: 10000 }).toContain("14:00 to 16:00");
  expect(clientText).toContain("Room D1-201 is available from 14:00 to 16:00.");
  await dialog.getByRole("button", { name: "End call" }).click();
  await expect(dialog).toHaveCount(0);
});

test("voice call minimizes to corner pill on map directions and books a library room by voice", async ({ page }) => {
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
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    ws.onMessage(raw => {
      const msg = JSON.parse(String(raw));
      if (msg.setup) {
        ws.send(JSON.stringify({ setupComplete: {} }));
        ws.send(JSON.stringify({
          toolCall: {
            functionCalls: [{
              id: "dir-test",
              name: "run_campus_agent",
              args: { request: "Give me walking directions to A1" },
            }],
          },
        }));
      }
      if (msg.toolResponse) {
        const res = msg.toolResponse.functionResponses[0];
        responses[res.id] = res.response;
        if (res.id === "dir-test") {
          ws.send(JSON.stringify({
            toolCall: {
              functionCalls: [{
                id: "find-room",
                name: "run_campus_agent",
                args: { request: "Help me book a library study room for 2 people tomorrow afternoon" },
              }],
            },
          }));
        } else if (res.id === "find-room") {
          const first = (res.response.availableRooms as { roomId: string; date: string; slot: number }[])?.[0];
          if (first) {
            ws.send(JSON.stringify({
              toolCall: {
                functionCalls: [{
                  id: "book-room",
                  name: "book_demo_library_room",
                  args: { roomId: first.roomId, date: first.date, slot: first.slot },
                }],
              },
            }));
          }
        }
      }
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  if (!(await page.getByRole("button", { name: "Open live conversation" }).isVisible())) {
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  }
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Start call" }).click();
  await expect.poll(() => responses["dir-test"]?.minimizedInCorner, { timeout: 20000 }).toBe(true);
  await expect(dialog).toHaveAttribute("data-minimized", "true");
  await expect(dialog.getByRole("button", { name: "Expand voice call" })).toBeVisible();
  await expect.poll(() => responses["book-room"]?.ok, { timeout: 20000 }).toBe(true);
  expect(responses["book-room"]?.savedInBrowser).toBe(true);
  await dialog.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog).not.toHaveAttribute("data-minimized", "true");
  await dialog.getByRole("button", { name: "End call" }).click();
  await expect(dialog).toHaveCount(0);
});
