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

test.use({ ...(process.env.RECORD_LIVE_DEMO === "1" ? {video: "on" as const} : {}), ...(process.env.TEST_LOCAL_TOUR === "1" ? {channel:"chromium"} : {}), launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }, permissions: ["microphone"] });
test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("unconfigured Live shows setup guidance and does not start a call", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Voice is unavailable/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Back to chat" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close live conversation" }).click();
  await expect(dialog).toHaveCount(0);
});

test("Live retries a failed availability check without reserving a call", async ({ page }) => {
  let checks = 0;
  await page.route("**/api/live-token", route => {
    expect(route.request().method()).toBe("GET");
    if (++checks === 1) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { configured: false } });
  });
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await dialog.getByRole("button", { name: "Retry call" }).click();
  await expect(dialog.getByText(/Voice is unavailable/)).toBeVisible();
  expect(checks).toBe(2);
});

async function mockLiveAudio(page: Page) {
  // Headless macOS can leave AudioContext.resume pending. Exercise the actual
  // WebSocket client and UI with deterministic WebAudio and microphone adapters.
  await page.addInitScript(() => {
    const track = { enabled: true, readyState: "live", stop() { this.readyState = "ended"; } };
    Object.defineProperty(window, "__liveTracks", { value: [track] });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => ({
      getTracks: () => [track], getAudioTracks: () => [track],
    }) });
    let micSample = 0;
    document.addEventListener("test-mic", event => { micSample = (event as CustomEvent).detail; });
    class FakeContext {
      destination = {};
      currentTime = 0;
      audioWorklet = { addModule: async () => { if (location.search === "?delayCapture") await new Promise(resolve => document.addEventListener("capture-ready", resolve, { once: true })); } };
      resume = async () => {};
      close = async () => {};
      createAnalyser() { return { fftSize: 256, connect() {}, disconnect() {}, getFloatTimeDomainData(samples: Float32Array) { samples.fill(.18); } }; }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createBuffer(_channels: number, length: number, rate: number) {
        return { duration: length / rate, getChannelData: () => new Float32Array(length) };
      }
      createBufferSource() { return { buffer: null, onended: null, connect() {}, disconnect() {}, start() { document.addEventListener("finish-audio", () => (this.onended as (() => void) | null)?.(), { once: true }); }, stop() { Object.defineProperty(window, "__playbackStopped", { value: true, configurable: true }); } }; }
    }
    class FakeWorklet {
      private tick: ReturnType<typeof setInterval>;
      port = { onmessage: null as ((ev: { data: Float32Array }) => void) | null, close: () => clearInterval(this.tick) };
      constructor() { this.tick = setInterval(() => this.port.onmessage?.({ data: new Float32Array(320).fill(micSample) }), 20); }
      connect() {}
      disconnect() { clearInterval(this.tick); }
    }
    Object.defineProperty(window, "AudioContext", { value: FakeContext, configurable: true });
    Object.defineProperty(window, "AudioWorkletNode", { value: FakeWorklet, configurable: true });
  });
}

test("Live overlaps capture loading with token setup and closes after the final goodbye audio", async ({ page }, testInfo) => {
  await mockLiveAudio(page);
  let posts = 0;
  await page.route("**/api/live-token", route => {
    if (route.request().method() === "POST") posts++;
    return route.fulfill({ json: { configured: true, token: "test", model: "test" } });
  });
  let send!: (content: object) => void;
  let requestEnd!: (id: string) => void;
  let acknowledged = "";
  let closed = false;
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    ws.onClose(() => { closed = true; });
    requestEnd = id => ws.send(JSON.stringify({ toolCall: { functionCalls: [{ id, name: "end_call" }] } }));
    send = content => ws.send(JSON.stringify({ serverContent: content }));
    ws.onMessage(raw => {
      const message = JSON.parse(String(raw));
      const result = message.toolResponse?.functionResponses[0];
      if (result?.response.ok) acknowledged = result.id;
      if (message.setup) ws.send(JSON.stringify({ setupComplete: {} }));
    });
  });
  await page.goto("/?delayCapture");
  await showAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => posts).toBe(1);
  await page.evaluate(() => document.dispatchEvent(new Event("capture-ready")));
  const orb = dialog.locator("[data-live-orb]");
  await expect(orb).toHaveAttribute("data-phase", "listening");
  const audio = { parts: [{ inlineData: { mimeType: "audio/pcm", data: "AAAAAA==" } }] };
  send({ inputTranscription: { text: "By the way, what classes do I have?" }, outputTranscription: { text: "Math." }, turnComplete: true });
  send({ inputTranscription: { text: "Why did you say bye bye?" }, outputTranscription: { text: "Sorry." }, turnComplete: true });
  send({ inputTranscription: { text: "Please disconnect." } });
  requestEnd("first");
  await expect.poll(() => acknowledged).toBe("first");
  send({ modelTurn: audio, turnComplete: true });
  await expect(orb).toHaveAttribute("data-phase", "speaking");
  send({ interrupted: true, turnComplete: true });
  await expect(orb).toHaveAttribute("data-phase", "listening");
  send({ inputTranscription: { text: "我先去上课了，" } });
  send({ inputTranscription: { text: "今天就聊到这吧。" } });
  requestEnd("second");
  await expect.poll(() => acknowledged).toBe("second");
  send({ outputTranscription: { text: "Bye Alex. Take care!" }, modelTurn: audio, turnComplete: true });
  await expect(orb).toHaveAttribute("data-phase", "speaking");
  expect(closed).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("farewell.png") });
  await page.evaluate(() => document.dispatchEvent(new Event("finish-audio")));
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => closed).toBe(true);
  await expect(page.getByText("Bye Alex. Take care!", { exact: true }).last()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __liveTracks: MediaStreamTrack[] }).__liveTracks[0].readyState)).toBe("ended");
  await page.screenshot({ path: testInfo.outputPath("returned.png") });
});

test("mocked audio pipeline streams, mutes, interrupts and returns transcript to Chat", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let starts = 0;
  page.on("request", request => {
    if (request.url().endsWith("/api/live-token") && request.method() === "POST") starts++;
  });
  let audioCount = 0;
  let socketClosed = false;
  let streamEnded = false;
  let toolResult: Record<string, unknown> | undefined;
  await mockLiveAudio(page);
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
  await page.setViewportSize({ width: 390, height: 844 });
  await openAssistant(page);
  const chat = page.locator("[data-chat-main]:visible").first();
  await chat.getByRole("textbox", { name: "Message Compass" }).fill("Can I go to D6 for lunch before my next class?");
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByLabel("Smart gap planner").last()).toBeVisible({ timeout: 15000 });
  await chat.getByRole("button", { name: "New chat" }).click();
  await chat.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect(dialog.getByText("Hello, how can I help?")).toBeVisible({ timeout: 20000 });
  await expect.poll(() => toolResult?.source).toBe("fictional_demo");
  expect(Array.isArray(toolResult?.classes)).toBe(true);
  await expect(dialog.locator("[data-live-orb]")).toHaveAttribute("data-phase", "speaking");
  await expect.poll(async () => Number(await dialog.locator("[data-live-orb]").evaluate(el => (el as HTMLElement).style.getPropertyValue("--live-level")))).toBeGreaterThan(.2);
  await expect(dialog).toHaveCSS("position", "fixed");
  await expect(dialog.locator(".live-call-shell")).toHaveCSS("display", "grid");
  const ringScale = () => dialog.locator(".live-call-voiceRing").evaluate(el => Number.parseFloat(getComputedStyle(el).scale) || 1);
  await expect.poll(ringScale).toBeGreaterThan(1.01);
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  await expect(dialog.locator(".live-call-pillAvatar")).not.toHaveCSS("box-shadow", "none");
  await dialog.getByRole("button", { name: "Expand voice call" }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(dialog.locator(".live-call-avatar")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  const captionsBtn = dialog.getByRole("button", { name: "Toggle captions" });
  // Measure after the expanded dialog finishes its entrance transform.
  await dialog.evaluate(async el => {
    await Promise.all(el.getAnimations().filter(a => a instanceof CSSAnimation && a.animationName === "live-call-arrive").map(a => a.finished));
  });
  const beforeCaptions = await dialog.getByRole("button", { name: "End call", exact: true }).boundingBox();
  const iconOn = await captionsBtn.locator("svg").innerHTML();
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "on");
  await captionsBtn.click();
  await expect(dialog.getByLabel("Live transcript")).toHaveCount(0);
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "off");
  const iconOff = await captionsBtn.locator("svg").innerHTML();
  expect(iconOff).not.toBe(iconOn);
  const afterCaptions = await dialog.getByRole("button", { name: "End call", exact: true }).boundingBox();
  expect(Math.abs(beforeCaptions!.y - afterCaptions!.y)).toBeLessThan(2);
  await captionsBtn.click();
  await expect(captionsBtn).toHaveAttribute("data-captions-state", "on");
  await expect(dialog.getByText("Hello, how can I help?")).toBeVisible();
  await expect.poll(() => audioCount).toBeGreaterThan(2);
  await dialog.getByRole("button", { name: "Mute microphone" }).click();
  await expect.poll(() => streamEnded).toBe(true);
  await expect(dialog.getByText("Microphone muted", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __playbackStopped: boolean }).__playbackStopped)).toBe(true);
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  await expect(dialog.getByRole("button", { name: "Expand voice call" })).toBeInViewport();
  const composer = page.getByRole("textbox", { name: "Message Compass" });
  await expect(composer).not.toBeFocused();
  await composer.fill("An unsent draft");
  await page.getByRole("button", { name: "Toggle conversation history" }).click();
  const history = page.getByRole("complementary", { name: "Conversation history" });
  await history.getByRole("button").filter({ hasText: /D6/ }).first().click();
  const preview = page.getByRole("region", { name: "Chat history preview" });
  await expect(preview).toContainText("Can I go to D6 for lunch before my next class?");
  await preview.getByRole("button", { name: "Back to chat" }).click();
  await expect(composer).toHaveValue("An unsent draft");
  await expect(composer).not.toBeFocused();
  await composer.clear();
  await expect(chat.getByRole("region", { name: "Voice call transcript" })).toContainText("Hello Compass");
  await page.getByRole("button", { name: "Return to voice call" }).click();
  await expect(dialog.getByRole("button", { name: "Unmute microphone" })).toBeVisible();
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  await dialog.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog.getByText("Microphone muted", { exact: true })).toBeVisible();
  expect(starts).toBe(1);
  expect(socketClosed).toBe(false);
  await expect.poll(ringScale).toBe(1);
  const before = audioCount;
  await page.waitForTimeout(300);
  expect(audioCount - before).toBeLessThan(3);
  await dialog.getByRole("button", { name: "Unmute microphone" }).click();
  await expect.poll(ringScale).toBeLessThan(1.01);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("test-mic", { detail: .2 })));
  await expect.poll(ringScale).toBeGreaterThan(1.01);
  await dialog.getByRole("button", { name: "End call", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(chat.getByText("Hello Compass", { exact: true })).toBeVisible();
  await expect(composer).not.toBeFocused();
  await expect(chat.getByText("Hello, how can I help?", { exact: true })).toBeVisible();
  await expect.poll(() => socketClosed).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __liveTracks: MediaStreamTrack[] }).__liveTracks.every(t => t.readyState === "ended"))).toBe(true);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test("live call surface fits " + viewport.width + "x" + viewport.height, async ({ page }) => {
    await page.route("**/api/live-token", route => route.fulfill({ json: { configured: true, localOnly: true } }));
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: () => new Promise(() => {}) });
    });
    await page.setViewportSize(viewport);
    await openAssistant(page);
    const composer = page.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("A message");
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open live conversation" })).toHaveCount(0);
    await composer.clear();
    await page.getByRole("button", { name: "Open live conversation" }).click();
    const dialog = page.getByRole("dialog", { name: "Compass Live" });
    if (viewport.width <= 600) {
      const chat = page.locator("[data-chat-main]:visible").first();
      const shell = dialog.locator(".live-call-shell");
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
        await expect(shell).toHaveCSS("background-image", "none");
        await expect(shell).toHaveCSS("background-color", await chat.evaluate(el => getComputedStyle(el).backgroundColor));
        await expect(shell).toHaveCSS("color", await chat.evaluate(el => getComputedStyle(el).color));
      }
    }
    const rect = await dialog.boundingBox();
    expect(rect!.height).toBeGreaterThan(viewport.height * .75);
    expect(rect!.width).toBeGreaterThanOrEqual(Math.min(viewport.width, 480) - 1);
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(viewport.height + 1);
    await expect(dialog.getByRole("button", { name: "End call" })).toBeInViewport();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await dialog.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
    await dialog.getByRole("button", { name: "End call" }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("animated ring pixels remain centered and undistorted on dark and light surfaces", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: () => new Promise(() => {}) });
  });
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: true, localOnly: true } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAssistant(page);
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
  await openAssistant(page);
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
  await expect(page.getByRole("button", { name: "Open live conversation" })).toBeVisible();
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
  await openAssistant(page);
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
  await expect(call.getByText("Call unavailable", { exact: true })).toBeVisible();
  await expect(call.getByText("Ready when you are, Jamie.")).toHaveCount(0);
  await expect(call.locator(".live-call-avatar")).toHaveAttribute("src", /prawn-teacher/);
});

test("custom avatar is cropped locally, shared between chat and calls, and removable", async ({ page }) => {
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: false, localOnly: true } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAssistant(page);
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
  await expect(page.getByRole("button", { name: "Open live conversation" })).toBeVisible();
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
  await openAssistant(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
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
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const call = page.getByRole("dialog", { name: "Compass Live" });
  await expect(call.getByRole("alert")).toContainText("You can still use text chat.");
  await expect(call.getByRole("button", { name: "Back to chat" })).toBeVisible();
  await call.getByRole("button", { name: "Close live conversation" }).click();
  await expect(page.getByRole("textbox", { name: "Message Compass" })).toBeVisible();
});

test("voice run_campus_agent runs full agent tools and surfaces interactive cards in chat", async ({ page }, testInfo) => {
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
  await openAssistant(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => toolResult?.source, { timeout: 20000 }).toBe("fictional_demo");
  expect(toolResult?.requiresConfirmationInChat).toBe(false);
  expect(Array.isArray(toolResult?.cardsPrepared) && (toolResult.cardsPrepared as string[]).includes("rooms")).toBe(true);
  expect(toolResult?.pendingAction).toBeUndefined();
  expect((toolResult?.availableRooms as unknown[]).length).toBeGreaterThan(1);
  await expect(dialog.locator(".live-call-proposal")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /review in chat/i })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("call-without-review.png") });
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  await dialog.getByRole("button", { name: "Expand voice call" }).click();
  await dialog.getByRole("button", { name: "End call", exact: true }).click();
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
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => toolResult?.shownInCall, { timeout: 20000 }).toBe(true);
  await expect(dialog.getByRole("heading", { name: "Which time slot do you prefer?" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /review in chat/i })).toHaveCount(0);
  await dialog.getByText("14:00 to 16:00").click();
  await dialog.getByRole("button", { name: "Review" }).click();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect.poll(() => clientText, { timeout: 10000 }).toContain("14:00 to 16:00");
  expect(clientText).toContain("Room D1-201 is available from 14:00 to 16:00.");
  await dialog.getByRole("button", { name: "End call", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

async function mockLiveTools(page: Page) {
  await page.route("**/api/live-token", route => route.fulfill({ json: route.request().method() === "GET" ? { configured: true, localOnly: true } : { token: "auth_tokens/test", model: "gemini-test" } }));
  const responses: Record<string, Record<string, unknown>> = {};
  let connections = 0;
  await page.addInitScript(() => {
    let requests = 0;
    const track = { enabled: true, readyState: "live", stop() { this.readyState = "ended"; } };
    Object.defineProperty(window, "testVoiceCapture", {get: () => [requests, track.readyState]});
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      requests++;
      return {
      getTracks: () => [track], getAudioTracks: () => [track],
    }; } });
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
  let send!: (frame: object) => void;
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    connections++;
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
  const ask = (id: string, request: string) => send({ toolCall: { functionCalls: [{ id, name: "run_campus_agent", args: { request } }] } });
  const reply = (id: string, proposal: string, text: string, decision = "approve") => {
    const { actionId, summary } = responses[proposal].pendingAction as { actionId: string; summary: string };
    send({ serverContent: { inputTranscription: { text: proposal }, outputTranscription: { text: summary + "?" }, turnComplete: true } });
    send({ serverContent: { inputTranscription: { text } } });
    send({ toolCall: { functionCalls: [{ id, name: "confirm_campus_action", args: { actionId, decision, reply: text } }] } });
  };
  return { connections: () => connections, responses, ask, reply, send: (frame: object) => send(frame) };
}

test("Live shows a fitted A3 to LY3 route and guides each walking step", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { responses, ask, send } = await mockLiveTools(page);
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await expect.poll(() => responses.schedule?.classes).toBeTruthy();
  const request = "Show me the walking route from block A3 to LY3 cafeteria.";
  send({ toolCall: { functionCalls: [{ id: "missing", name: "show_walking_route", args: { to: "LY3" } }] } });
  await expect.poll(() => responses.missing?.ok).toBe(false);
  await expect(page.locator("[data-live-destination]")).toHaveCount(0);
  ask("route", request);
  await expect.poll(() => responses.route?.feedback, { timeout: 20000 }).toMatch(/A3.*LY3.*359 m/i);
  send({ serverContent: { inputTranscription: { text: request }, outputTranscription: { text: responses.route.feedback }, turnComplete: true } });
  const path = page.locator('[data-walk-route="2d"]');
  const dot = page.locator("[data-walk-guide]");
  await expect(path).toBeVisible();
  await expect(dot).toBeHidden();
  await expect.poll(() => path.evaluate(el => el.getBoundingClientRect().height / el.closest("svg")!.getBoundingClientRect().height)).toBeGreaterThan(0.43);
  await expect(path).toBeInViewport({ ratio: 1 });
  const scale = () => path.evaluate(el => (el as SVGPathElement).getScreenCTM()!.a);
  await expect.poll(scale).toBeGreaterThan(1);
  await page.waitForTimeout(800);
  const overviewScale = await scale();
  const endpoints = await path.evaluate((el: SVGPathElement) => [0, el.getTotalLength()].map(d => {
    const point = el.getPointAtLength(d);
    return [point.x, point.y];
  }));
  for (const [index, selector] of ["[data-walk-origin=A3]", "[data-map-pin=LY3]"].entries()) {
    const center = (await page.locator(selector).getAttribute("data-world"))!.split(",").map(Number);
    expect(endpoints[index][0]).toBeCloseTo(center[0], 2);
    expect(endpoints[index][1]).toBeCloseTo(center[1], 2);
  }
  await page.screenshot({ path: info.outputPath("overview.png") });
  const show = (id: string) => send({ toolCall: { functionCalls: [{ id, name: "control_screen", args: { action: "walking_steps" } }] } });
  show("steps");
  const step = page.locator('[data-live-steps] [aria-current="step"]');
  await expect(step).toContainText("11 m");
  await expect(dot).toBeVisible();
  await expect(step).toContainText("222 m");
  await expect.poll(scale).toBeGreaterThan(overviewScale * 1.7);
  await expect(dot).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("guide.png") });
  await expect(step).toContainText("126 m", { timeout: 12000 });
  await expect(step).toHaveCount(0, { timeout: 12000 });
  await expect.poll(() => dot.evaluate(el => {
    const route = document.querySelector<SVGPathElement>('[data-walk-route="2d"]')!;
    const end = route.getPointAtLength(route.getTotalLength()).matrixTransform(route.getScreenCTM()!);
    const box = el.getBoundingClientRect();
    return Math.hypot(box.x + box.width / 2 - end.x, box.y + box.height / 2 - end.y);
  })).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath("destination.png") });
  await expect.poll(scale).toBeCloseTo(overviewScale, 1);
  show("replay");
  await expect(step).toContainText("11 m");
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(dot).toBeHidden();
  await page.getByRole("button", { name: "Replay route" }).click();
  await expect(dot).toBeVisible();
  await page.getByRole("button", { name: "Walking steps" }).click();
  await expect(dot).toBeHidden();
  send({ toolCall: { functionCalls: [{ id: "reverse", name: "show_walking_route", args: { from: "LY tree", to: "A 三" } }] } });
  await expect.poll(() => responses.reverse?.feedback).toMatch(/LY3.*A3.*359 m/i);
  await expect(page.locator("[data-live-destination]")).toHaveAttribute("data-live-destination", /A3/);
  send({ toolCall: { functionCalls: [{ id: "misheard", name: "show_walking_route", args: { from: "V6", to: "V1" } }] } });
  await expect.poll(() => responses.misheard?.feedback).toMatch(/D6.*B1/i);
});

test("voice call minimizes to corner pill on map directions and books a library room by voice", async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00+08:00"));
  test.setTimeout(90000);
  const { responses, ask, reply, send } = await mockLiveTools(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect.poll(() => responses.schedule?.classes).toEqual(expect.arrayContaining([expect.objectContaining({ day: "Tuesday" })]));
  await expect.poll(() => responses.due?.tasks).toEqual(expect.arrayContaining([expect.objectContaining({ due: expect.any(String) })]));
  await page.setViewportSize({ width: 1440, height: 900 });
  const longReply = "Tomorrow you have MAT1101 at 9 AM in A3-601 and CST1103 at 2 PM in A4-301. Lab 6 is due tonight at 11:59 PM, and your Boolean Algebra quiz is due tomorrow at 8 PM.";
  send!({ serverContent: { inputTranscription: { text: "What classes do I have tomorrow and what assignments are due soon?" }, outputTranscription: { text: longReply }, turnComplete: true } });
  await expect(dialog.locator(".live-call-captionAnswer")).toContainText(longReply);
  await expect(dialog.locator(".live-call-captionAnswer .whitespace-nowrap")).toHaveText(["9 AM", "A3-601", "2 PM", "A4-301", "Lab 6", "11:59 PM", "8 PM"]);
  await expect.poll(() => dialog.getByLabel("Live transcript").evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
  await page.screenshot({ path: testInfo.outputPath("long-caption.png") });
  const directions = "I'm lost near the library. How do I walk to Block A1?";
  const workshop = "Book 2 classrooms and 30 plastic chairs for our Cybersecurity Club workshop on 28 December from 4pm to 8pm for 50 people";
  ask("legacy-workshop", workshop);
  await expect.poll(() => responses["legacy-workshop"]?.error, { timeout: 15000 }).toContain("draft_event");
  send({ toolCall: { functionCalls: [{ id: "workshop", name: "draft_event", args: {
    name: "Cybersecurity Club workshop", organisers: "Cybersecurity Club", date: "2026-12-28",
    start: "16:00", end: "20:00", participants: 50, roomCount: 2, items: [{ itemId: "plastic-chair", qty: 30 }],
  } }] } });
  await expect.poll(() => responses.workshop?.cardsPrepared).toContain("event");
  send!({ serverContent: { inputTranscription: { text: workshop }, outputTranscription: { text: "Draft ready." }, turnComplete: true } });
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  const draft = page.getByRole("region", { name: "Club event application ready to review" });
  await expect(draft).toContainText("30 x Plastic chair");
  await expect(draft).not.toContainText("15:00");
  await expect(draft).toContainText("16:00 to 20:00");
  await expect(draft).toContainText("Not submitted");
  await expect(draft.getByRole("button", { name: "Review and submit" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("in-call-event.png") });
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(draft).toHaveCount(0);
  ask("dir-test", directions);
  await expect.poll(() => responses["dir-test"]?.minimizedInCorner, { timeout: 20000 }).toBe(true);
  expect(responses["dir-test"].pendingAction).toBeUndefined();
  expect(responses["dir-test"].feedback).toMatch(/overview.*A3.*A1.*144 m/i);
  await expect(dialog.locator(".live-call-proposal")).toHaveCount(0);
  send!({ serverContent: { inputTranscription: { text: directions }, outputTranscription: { text: responses["dir-test"].feedback }, turnComplete: true } });
  await expect(dialog).toHaveAttribute("data-minimized", "true");
  await expect(dialog.getByRole("button", { name: "Expand voice call" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Walking navigation" })).toBeVisible({ timeout: 15000 });
  const pill = await dialog.boundingBox();
  const composer = await page.getByRole("textbox", { name: "Message Compass" }).boundingBox();
  if (composer && pill) expect(pill.y + pill.height).toBeLessThanOrEqual(composer.y);
  const path = page.locator('[data-walk-route="2d"]');
  const overview = page.getByRole("button", { name: "Overview", exact: true });
  await expect(path).toBeVisible();
  // Let both the initial camera animation and delayed destination focus settle.
  await page.waitForTimeout(1400);
  const initial = (await path.boundingBox())!;
  expect(initial.width).toBeGreaterThan(75);
  await page.setViewportSize({ width: 1152, height: 900 });
  await expect.poll(async () => (await path.boundingBox())!.width).toBeLessThan(initial.width * 0.85);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => Math.abs((await path.boundingBox())!.width - initial.width)).toBeLessThan(3);
  await page.screenshot({ path: testInfo.outputPath("directions.png") });
  const control = async (id: string, action: string, ok = true) => {
    send!({ toolCall: { functionCalls: [{ id, name: "control_screen", args: { action } }] } });
    await expect.poll(() => responses[id]?.ok).toBe(ok);
    send!({ serverContent: { inputTranscription: { text: action }, outputTranscription: { text: "Screen checked." }, turnComplete: true } });
  };
  await control("check", "inspect");
  expect(responses.check.controls).toEqual(expect.arrayContaining(["overview", "walking_steps", "map_3d"]));
  expect(responses.check.route).toMatch(/A1/);
  await control("steps", "walking_steps");
  expect(responses.steps.steps).toEqual(expect.arrayContaining([expect.stringMatching(/144 m/)]));
  await expect(page.getByRole("button", { name: "Walking steps" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-walk-guide]")).toBeHidden();
  await control("again", "walking_steps");
  await expect(page.getByRole("button", { name: "Walking steps" })).toHaveAttribute("aria-expanded", "true");
  await page.screenshot({ path: testInfo.outputPath("steps.png") });
  await control("zoom", "zoom_in");
  await expect.poll(async () => (await path.boundingBox())!.width).toBeGreaterThan(initial.width * 1.3);
  await control("fit-2d", "map_2d");
  await expect.poll(async () => Math.abs((await path.boundingBox())!.width - initial.width)).toBeLessThan(3);
  await control("zoom-again", "zoom_in");
  await expect.poll(async () => (await path.boundingBox())!.width).toBeGreaterThan(initial.width * 1.3);
  await control("fit", "overview");
  await expect(overview).toBeVisible();
  await expect.poll(async () => Math.abs((await path.boundingBox())!.width - initial.width)).toBeLessThan(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("dialog", { name: "Campus tool" })).toBeVisible();
  await expect(path).toBeVisible();
  const mobileBar = page.locator("[data-tool-call-bar]");
  await expect(mobileBar.getByRole("button", { name: "End call", exact: true })).toBeInViewport({ ratio: 1 });
  await mobileBar.getByRole("button", { name: "Expand voice call" }).click();
  await dialog.getByRole("button", { name: "Minimize voice call" }).click();
  await control("mobile-overview", "overview");
  await expect(path).toBeInViewport({ ratio: 0.98 });
  await page.screenshot({ path: testInfo.outputPath("mobile-route.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("dialog", { name: "Campus tool" })).toHaveCount(0);
  send!({ toolCall: { functionCalls: [
    { id: "week", name: "control_screen", args: { action: "timetable" } },
    { id: "day", name: "control_screen", args: { action: "tuesday" } },
  ] } });
  await expect.poll(() => responses.day?.ok).toBe(true);
  await expect(page.locator('[data-live-control="tuesday"]')).toHaveAttribute("aria-selected", "true");
  await control("stale", "overview", false);
  await control("full-week", "timetable_week");
  await expect(page.locator('[data-live-control="timetable_week"]')).toHaveAttribute("aria-selected", "true");
  await control("assignments", "assignments");
  await control("filter", "assignments_done");
  await expect(page.locator('[data-live-control="assignments_done"]')).toHaveAttribute("aria-selected", "true");
  await control("rooms", "bookings");
  await control("events", "club_events");
  await expect(page.getByRole("tab", { name: "Club events" })).toHaveAttribute("aria-selected", "true");
  await control("invalid", "submit", false);
  await control("back", "chat");
  await expect(page.locator("[data-tool-page]")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog).not.toHaveAttribute("data-minimized", "true");
  const choose = async (id: string) => {
    const search = id + "-search";
    send({ toolCall: { functionCalls: [{ id: search, name: "find_live_rooms", args: { date: responses.schedule.tomorrow, people: 2, starts: ["13:00"] } }] } });
    await expect.poll(() => responses[search]?.availableRooms).toBeTruthy();
    const options = responses[search].availableRooms as { optionId: string; roomId: string }[];
    expect(options.length).toBeGreaterThan(1);
    expect(responses[search].pendingAction).toBeUndefined();
    send({ toolCall: { functionCalls: [{ id, name: "choose_live_room", args: { optionId: options[1].optionId } }] } });
  };
  const bookings = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").bookings ?? []);
  await choose("decline");
  await expect.poll(() => responses.decline?.pendingAction).toBeTruthy();
  expect((responses.decline.pendingAction as {summary: string}).summary).toMatch(/Overlaps CST1103.*14:00 to 16:00.*Book anyway/);
  reply("refused", "decline", "不要", "decline");
  await expect.poll(() => responses.refused?.ok).toBe(false);
  expect(await bookings()).toHaveLength(0);
  send!({ serverContent: { outputTranscription: { text: "Nothing changed." }, turnComplete: true } });
  await choose("unavailable");
  await expect.poll(() => responses.unavailable?.pendingAction).toBeTruthy();
  await page.route("**/api/mock/library/rooms?*", route => route.fulfill({ status: 503 }), { times: 1 });
  reply("failed", "unavailable", "yes");
  await expect.poll(() => responses.failed?.ok).toBe(false);
  expect(responses.failed.error).toContain("did not answer");
  await expect(dialog.locator(".live-call-proposal")).toHaveCount(0);
  await expect(dialog.getByText(/did not answer/).first()).toBeVisible();
  expect(await bookings()).toHaveLength(0);
  send!({ serverContent: { outputTranscription: { text: responses.failed.error }, turnComplete: true } });
  await choose("find");
  await expect.poll(() => responses.find?.pendingAction).toBeTruthy();
  send!({ serverContent: { outputTranscription: { text: "Shall I reserve this room for you?" } } });
  const caption = dialog.locator(".live-call-captionAnswer");
  for (const [width, height] of [[1920, 1080], [1366, 650], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(caption).toBeInViewport({ ratio: 0.98 });
    expect(await caption.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(20);
    await expect(dialog.locator(".live-call-proposal")).toHaveText((responses.find.pendingAction as { summary: string }).summary);
    await expect(dialog.getByRole("button", { name: "End call", exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath("proposal-" + width + ".png") });
  }
  reply("unsure", "find", "I need to think about it.", "unclear");
  await expect.poll(() => responses.unsure?.pendingAction).toEqual(responses.find.pendingAction);
  expect(await bookings()).toHaveLength(0);
  reply("book", "find", "Yes, sir.");
  await expect.poll(() => responses.book?.ok).toBe(true);
  expect(responses.book.savedInBrowser).toBe(true);
  const selected = (responses["find-search"].availableRooms as { roomId: string; date: string; slot: number }[])[1];
  expect(await bookings()).toMatchObject([{ roomId: selected.roomId, date: selected.date, slot: selected.slot }]);
  await expect(page.getByLabel("Saved on this day")).toContainText(selected.roomId);
  await expect(dialog).toHaveAttribute("data-minimized", "true");
  await page.screenshot({ path: testInfo.outputPath("room-dashboard.png") });
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: selected.roomId })).toBeVisible();
  const receipt = dialog.getByRole("status").filter({ hasText: selected.roomId });
  await expect(receipt).toContainText("Room " + selected.roomId + " booked");
  const tomorrow = new Date(await page.evaluate(() => Date.now()) + 86_400_000);
  const timeZone = "Asia/Kuala_Lumpur";
  expect(selected.date).toBe(tomorrow.toLocaleDateString("en-CA", { timeZone }));
  const weekday = tomorrow.toLocaleDateString("en-GB", { timeZone, weekday: "short" });
  const date = tomorrow.toLocaleDateString("en-GB", { timeZone, day: "numeric", month: "short" });
  await expect(receipt).toContainText(weekday + ", " + date);
  expect([2, 3]).toContain(selected.slot);
  const start = 9 + selected.slot * 2;
  await expect(receipt).toContainText(start + ":00 to " + (start + 2) + ":00");
  await expect(receipt).toContainText("saved in this browser only");
  await expect(dialog.getByRole("button", { name: /Review .*chat/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("booking.png") });
  await dialog.getByRole("button", { name: "Toggle captions" }).click();
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(receipt).toBeInViewport({ ratio: 1 });
    await expect(receipt).toBeVisible();
    await expect.poll(() => receipt.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
    await expect(dialog.getByRole("button", { name: "End call", exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath("booking-" + width + ".png") });
  }
  await dialog.getByRole("button", { name: "Toggle captions" }).click();
  reply("replay", "find", "yes");
  await expect.poll(() => responses.replay?.ok).toBe(false);
  expect(await bookings()).toHaveLength(1);
  send!({ serverContent: { outputTranscription: { text: "Already handled." }, turnComplete: true } });
  send({ toolCall: { functionCalls: [{ id: "current", name: "get_live_bookings" }] } });
  await expect.poll(() => responses.current?.bookings).toMatchObject([{ roomId: selected.roomId }]);
  const bookingId = (responses.current.bookings as { id: string }[])[0].id;
  send({ serverContent: { inputTranscription: { text: "I don't need this room anymore." } } });
  send({ toolCall: { functionCalls: [{ id: "release", name: "propose_cancellation", args: { bookingId } }] } });
  await expect.poll(() => responses.release?.pendingAction).toBeTruthy();
  expect(await bookings()).toHaveLength(1);
  reply("cancelled", "release", "Yes, release it.");
  await expect.poll(() => responses.cancelled?.ok).toBe(true);
  await expect.poll(bookings).toHaveLength(0);
  send({ serverContent: { outputTranscription: { text: "Cancelled." }, turnComplete: true } });
  ask("plan", "Help me plan my week");
  await expect.poll(() => responses.plan?.pendingAction, { timeout: 15000 }).toBeTruthy();
  reply("save", "plan", "确认");
  await expect.poll(() => responses.save?.ok).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").studySessions.length)).toBeGreaterThan(0);
  send!({ serverContent: { outputTranscription: { text: responses.save.feedback }, turnComplete: true } });
  await expect(page.getByLabel("Updated dashboard")).toBeVisible();
  await expect(page.getByLabel("Saved on this day")).toContainText(/Lab|Quiz|Worksheet|Assignment|essay|report/i);
  await page.screenshot({ path: testInfo.outputPath("plan-dashboard.png") });
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Study sessions confirmed" })).toBeVisible();
  await dialog.getByRole("button", { name: "End call", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Study sessions confirmed and saved" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm & save", exact: true })).toHaveCount(0);
});

test("Live keeps separate proposals, reads edits and never applies a yes to another task", async ({ page }, testInfo) => {
  await mockLiveAudio(page);
  await page.route("**/api/live-token", route => route.fulfill({ json: { configured: true, token: "test", model: "test" } }));
  type Proposal = { actionId: string; summary: string };
  type Response = { ok?: boolean; draftId?: string; pendingAction?: Proposal; pendingActions?: Proposal[]; events?: { roomCount: number }[] };
  const responses = new Map<string, Response>();
  let send!: (data: object) => void;
  await page.routeWebSocket(/BidiGenerateContentConstrained/, ws => {
    send = data => ws.send(JSON.stringify(data));
    ws.onMessage(raw => {
      const message = JSON.parse(String(raw));
      if (message.setup) send({ setupComplete: {} });
      for (const result of message.toolResponse?.functionResponses ?? []) responses.set(result.id, result.response);
    });
  });
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  const dialog = page.getByRole("dialog", { name: "Compass Live" });
  await expect(dialog.locator("[data-live-orb]")).toHaveAttribute("data-phase", "listening");
  async function call(id: string, name: string, args: object = {}) {
    send({ toolCall: { functionCalls: [{ id, name, args }] } });
    await expect.poll(() => responses.has(id)).toBe(true);
    return responses.get(id)!;
  }
  const complete = (text: string, reply: string) => send({ serverContent: {
    inputTranscription: { text }, outputTranscription: { text: reply }, turnComplete: true,
  } });
  const draft = await call("draft", "draft_event", { name: "Workshop", organisers: "Cybersecurity Club", date: "2026-12-28",
    start: "16:00", end: "20:00", participants: 50, roomCount: 2, items: [{ itemId: "plastic-chair", qty: 30 }] });
  expect(draft.draftId).toBeTruthy();
  complete("Prepare the workshop.", "Draft ready.");
  await call("edit", "draft_event", { draftId: draft.draftId, roomCount: 1 });
  expect((await call("read", "conversation_context")).events?.[0].roomCount).toBe(1);
  complete("One room please.", "Updated.");
  const email = await call("mail", "draft_email", { recipient: "eca", subject: "Workshop", body: "请审核我们社团的活动申请。" });
  expect(email.pendingAction?.summary).toContain("ECA Office");
  complete("Write to ECA.", email.pendingAction!.summary);
  const second = await call("mail2", "draft_email", { recipient: "finance", subject: "Fees", body: "Could you confirm my tuition fees?" });
  expect(second.pendingActions).toHaveLength(2);
  expect(second.pendingAction).toBeUndefined();
  const finance = second.pendingActions!.find(p => p.actionId !== email.pendingAction!.actionId)!;
  const presented = await call("present", "review_action", { actionId: finance.actionId });
  complete("And ask Finance.", presented.pendingAction!.summary);
  const approve = (id: string) => {
    send({ serverContent: { inputTranscription: { text: "Yes." } } });
    return call(id, "confirm_campus_action", { actionId: email.pendingAction!.actionId, reply: "Yes.", decision: "approve" });
  };
  expect((await approve("wrong")).ok).toBe(false);
  const sent = () => page.evaluate(() => JSON.parse(localStorage.getItem("compass:sent-mail:v1") ?? "[]"));
  expect(await sent()).toHaveLength(0);
  send({ serverContent: { outputTranscription: { text: "No changes." }, turnComplete: true } });
  const reviewed = await call("review", "review_action", { actionId: email.pendingAction!.actionId });
  expect(reviewed.pendingAction).toEqual(email.pendingAction);
  complete("Go back to the club one.", reviewed.pendingAction!.summary);
  const saved = await approve("approved");
  expect(saved.ok).toBe(true);
  expect(saved.pendingActions).toEqual([finance]);
  expect(await sent()).toMatchObject([{ to: { name: "ECA Office" } }]);
  send({ serverContent: { outputTranscription: { text: "Saved in demo Sent." }, turnComplete: true } });
  expect((await call("stale", "review_action", { actionId: email.pendingAction!.actionId })).ok).toBe(false);
  await dialog.getByRole("button", { name: "End call", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Saved in demo Sent.", { exact: true }).last()).toBeVisible();
  await expect(page.getByRole("region", { name: "Club event application ready to review" })).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath("separate-tasks.png") });
});

test("Live plans a new Moodle assignment and revises before saving", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-19T19:31:00+08:00"));
  const { ask, responses, reply, send } = await mockLiveTools(page);
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await expect.poll(() => responses.schedule?.classes).toBeTruthy();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").studySessions ?? []);
  ask("first", "I just got a new assignment on Moodle");
  await expect.poll(() => responses.first?.answer, { timeout: 12000 }).toMatch(/Group Presentation Slides.*23:59.*180 minutes.*20:00/i);
  ask("estimate", "I don't know how to estimate. Shouldn't you estimate it?");
  await expect.poll(() => responses.estimate?.pendingAction).toBeTruthy();
  ask("adjust", "Make it 45 minutes");
  await expect.poll(() => responses.adjust?.answer).toMatch(/45 minutes/);
  expect(await saved()).toHaveLength(0);
  await info.attach("Tool proposals", { body: JSON.stringify(responses, null, 2), contentType: "application/json" });
  reply("approved", "adjust", "yes");
  await expect.poll(() => responses.approved?.ok).toBe(true);
  const sessions = await saved();
  expect(sessions).toHaveLength(1);
  expect(Date.parse(sessions[0].end) - Date.parse(sessions[0].start)).toBe(45 * 60000);
  send({ serverContent: { outputTranscription: { text: responses.approved.feedback }, turnComplete: true } });
  await expect(page.getByLabel("Saved on this day")).toContainText("Group Presentation Slides");
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Study sessions confirmed" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("confirmed.png") });
});

test.describe("A3 voice panorama", () => {
  test.skip(process.env.TEST_LOCAL_TOUR !== "1", "Requires the local scene export");
  for (const width of [1440,390]) test("tour controls and return to the same call at " + width, async ({page}, info) => {
    test.setTimeout(110000);
    await page.setViewportSize({width,height:width===390?844:900});
    await page.emulateMedia({reducedMotion:width===390?"reduce":"no-preference"});
    // Keep local Fast Refresh rebuilds from interrupting this long-running call.
    await page.routeWebSocket(/\/_next\/(?:webpack-)?hmr/, ws => {
      const server = ws.connectToServer();
      server.onMessage(data => {
        if (typeof data === "string" && /"type":"(?:reloadPage|turbopack-message|serverComponentChanges)"/.test(data)) return;
        ws.send(data);
      });
    });
    const {responses,send,connections}=await mockLiveTools(page);
    await page.goto("/", { waitUntil:"domcontentloaded", timeout:60000 });
    const live = page.getByRole("button", { name: "Open live conversation" });
    await expect(async () => {
      await showAssistant(page);
      await expect(live).toBeVisible({ timeout: 2500 });
    }).toPass({timeout:45000});
    await live.click();
    await expect.poll(()=>responses.schedule?.classes,{timeout:15000}).toBeTruthy();
    const command=(action:string)=>send({toolCall:{functionCalls:[{id:action,name:"control_screen",args:{action}}]}});
    command("tour_a3_inside");
    const dialog=page.getByRole("dialog",{name:"Compass Live"});
    const tour=page.locator('[data-tool-page="panorama"]');
    const view=tour.frameLocator("iframe");
    await expect(dialog).toHaveAttribute("data-minimized","true");
    await expect(dialog.getByRole("button",{name:"Expand voice call"})).toBeVisible();
    send({serverContent:{inputTranscription:{text:"Show me inside A3."},outputTranscription:{text:"This is the Learning Commons."},turnComplete:true}});
    const transcript=page.getByRole("region",{name:"Voice call transcript"});
    if (width===1440) await expect(transcript).toContainText("Learning Commons");
    await expect(view.locator("#loc")).toContainText("Learning Commons",{timeout:20000});
    await expect(view.locator("#status")).toBeHidden();
    const camera=()=>view.locator("canvas").evaluate("yaw");
    await expect(view.locator("html")).toHaveAttribute("data-viewer", "campus");
    const surface = await tour.evaluate(el => getComputedStyle(el).backgroundColor);
    await expect(view.locator("header")).toHaveCSS("background-color", surface);
    const pane = dialog;
    const bounds = (await tour.locator("iframe").boundingBox())!;
    const call = (await pane.boundingBox())!;
    if (width >= 900) {
      expect(bounds.width).toBeGreaterThan(width * .6);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(call.x + 1);
    } else expect(call.y + call.height).toBeLessThanOrEqual(bounds.y + 1);
    await expect(pane.getByRole("button", {name:"Mute microphone"})).toBeInViewport();
    await expect(pane.getByRole("button", {name:"End call"})).toBeInViewport();
    const start=await camera();
    if(width===390){
      await expect(tour.getByRole("button",{name:"Resume rotation"})).toBeVisible();
      await page.waitForTimeout(400);
      expect(await camera()).toBe(start);
      command("tour_resume");
    }
    await expect.poll(camera).not.toBe(start);
    await page.screenshot({path:info.outputPath("commons.png")});
    await view.locator("canvas").click({position:{x:110,y:260},force:true});
    await expect(tour.getByRole("button",{name:"Resume rotation"})).toBeVisible();
    const stopped=await camera();
    await page.waitForTimeout(350);
    expect(await camera()).toBe(stopped);
    await tour.getByRole("button",{name:"Resume rotation"}).click();
    await expect.poll(camera).not.toBe(stopped);
    command("tour_pause");
    await expect(tour.getByRole("button",{name:"Resume rotation"})).toBeVisible();
    await view.locator('[data-to="13"]').first().evaluate((button: HTMLButtonElement) => button.click());
    await expect(view.locator("#loc")).toContainText("discussion room");
    command("tour_a3_inside");
    await expect(view.locator("#loc")).toContainText("Learning Commons");
    command("tour_a3_discussion");
    await expect(view.locator("#loc")).toContainText("discussion room",{timeout:15000});
    await expect(view.locator("#status")).toBeHidden();
    await page.screenshot({path:info.outputPath("discussion.png")});
    if (width === 1440) {
      const {liveTourScenes} = await import("../src/lib/live-tour");
      expect([...liveTourScenes.values()].map(([index]) => index).sort((a,b)=>a-b)).toEqual(Array.from({length:39},(_,i)=>i));
      for (const [action,[index]] of liveTourScenes) {
        if (index === 12 || index === 13) continue;
        command(action);
        const frame = tour.frameLocator('iframe[src$="#scene-' + index + '"]');
        await expect(frame.locator("#loc")).not.toBeEmpty();
        await expect(frame.locator("#status")).toHaveAttribute("hidden","");
        if ([1,5,25,36].includes(index)) {
          const initial = await camera();
          await expect.poll(camera).not.toBe(initial);
          await page.screenshot({path:info.outputPath(action+".png")});
        }
      }
    }
    await dialog.getByRole("button",{name:"Mute microphone"}).click();
    command("map");
    await expect(page.locator('[data-tool-page="map"]')).toBeVisible();
    await expect(dialog.getByRole("button",{name:"Unmute microphone"})).toBeVisible();
    command("timetable");
    await expect(page.locator('[data-tool-page="timetable"]')).toBeVisible();
    command("tour_ly3_cafeteria");
    await expect(view.locator("#loc")).toContainText("Cafeteria 1F");
    await expect(dialog.getByRole("button",{name:"Unmute microphone"})).toBeVisible();
    await dialog.getByRole("button",{name:"Unmute microphone"}).click();
    await dialog.getByRole("button",{name:"Expand voice call"}).click();
    await dialog.getByRole("button",{name:"Minimize voice call"}).click();
    await expect(view.locator("#loc")).toContainText("Cafeteria 1F");
    command("tour_close");
    await expect(tour).toHaveCount(0);
    command("chat");
    await expect(page.locator("[data-tool-page]")).toHaveCount(0);
    await expect(transcript).toContainText("Show me inside A3.");
    await expect(dialog.getByRole("button",{name:"End call"})).toBeVisible();
    expect(connections()).toBe(1);
    expect(await page.evaluate(() => Reflect.get(window,"testVoiceCapture"))).toEqual([1,"live"]);
    await dialog.getByRole("button",{name:"End call"}).click();
  });
});

for (const scenario of ["fresh approval", "second approval", "direct request", "late selection", "preview and go ahead"]) test("N201 lecture conflict with " + scenario, async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.setFixedTime(new Date("2026-12-20T10:15:00+08:00"));
  const { responses, send } = await mockLiveTools(page);
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await expect.poll(() => responses.schedule?.classes).toBeTruthy();
  const input = (text: string) => send({ serverContent: { inputTranscription: { text } } });
  const end = (text: string) => send({ serverContent: { outputTranscription: { text }, turnComplete: true } });
  const call = async (id: string, name: string, args: object = {}) => {
    send({ toolCall: { functionCalls: [{ id, name, args }] } });
    await expect.poll(() => responses[id], { timeout: 12000 }).toBeTruthy();
    return responses[id];
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings ?? []);
  input(scenario === "direct request" ? "Book a silent study room for two people tomorrow at 5 PM." : "Show silent rooms for two tomorrow at 5 PM.");
  const found = await call("list", "find_live_rooms", { people: 2, category: "silent", date: "2026-12-21", starts: ["17:00"] });
  const [room] = found.availableRooms as { roomId: string; optionId: string; conflict: string }[];
  expect(room.roomId).toBe("N201");
  expect(room.conflict).toMatch(/ENG1101/);
  const question = "December 21st, from 5:00 PM to 7:00 PM, in silent study room N201, which overlaps your ENG1101 Lecture from 4:00 PM to 6:00 PM. Would you like to book it anyway?";
  if (scenario !== "direct request") expect(found.pendingAction).toBeUndefined();
  if (scenario === "late selection") {
    end(question);
    input("Yeah, sure.");
    const missing = await call("missing", "confirm_campus_action", { actionId: room.optionId, decision: "approve", reply: "Yeah, sure." });
    expect(missing.ok).toBe(false);
    expect(await saved()).toHaveLength(0);
    expect(missing.pendingAction, JSON.stringify(missing)).toBeTruthy();
  }
  const choice = scenario === "late selection" ? responses.missing : scenario === "direct request" ? found :
    await call("pick", "choose_live_room", { optionId: room.optionId });
  expect(choice.pendingAction, JSON.stringify(choice)).toBeTruthy();
  const {actionId, summary} = choice.pendingAction as {actionId: string; summary: string};
  expect(summary).toMatch(/N201.*17:00 to 19:00.*ENG1101/);
  end(question);
  await page.screenshot({ path: info.outputPath("offer.png") });
  expect(await saved()).toHaveLength(0);
  if (scenario === "second approval") {
    input("Yes, but later.");
    const mixed = await call("mixed", "confirm_campus_action", {actionId, decision: "approve", reply: "Yes"});
    expect(mixed.pendingAction).toEqual(choice.pendingAction);
    expect(await saved()).toHaveLength(0);
    end("Should I reserve room N201 for tomorrow, December 21st, from 5:00 PM to 7:00 PM, even though it conflicts with your lecture?");
  }
  const preview = scenario === "preview and go ahead";
  if (preview) {
    input("Can I see the room in 360?");
    await call("preview", "control_screen", { action: "tour_silent_study", roomId: "N201" });
    end("Same room type, photographed in N206. " + question);
    await expect(page.locator('[data-tool-page="panorama"]')).toBeVisible();
    input("Close the tour.");
    await call("close", "control_screen", { action: "tour_close" });
    end(question);
    await expect(page.locator('[data-tool-page="panorama"]')).toHaveCount(0);
    expect(await saved()).toHaveLength(0);
  }
  input(preview ? "Sure, go ahead." : scenario === "fresh approval" ? "Yeah, sure." : "Yes. Yes.");
  await call("clock", "get_malaysia_clock");
  await call("checkSchedule", "get_demo_timetable");
  await call("checkBookings", "get_live_bookings");
  const result = await call("confirm", "confirm_campus_action", { actionId, decision: "approve", reply: preview ? "Sure" : "Yes" });
  await info.attach("Room confirmation", { body: JSON.stringify(result), contentType: "application/json" });
  expect(result.ok, JSON.stringify(result)).toBe(true);
  end(String(result.feedback));
  await expect(page.getByLabel("Saved on this day")).toContainText("N201");
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Room N201 booked" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("confirmed.png") });
  input("Yes. Yes.");
  const duplicate = await call("again", "confirm_campus_action", {actionId, decision: "approve", reply: "Yes. Yes."});
  expect(duplicate.ok).toBe(false);
  await page.reload({waitUntil: "networkidle"});
  expect(await saved()).toMatchObject([{roomId: "N201", date: "2026-12-21", slot: 4, people: 2}]);
  await page.screenshot({ path: info.outputPath("reloaded.png") });
});

for (const scenario of ["spoken consent", "short consent", "interrupted room", "repeated room question", "revised evening slot"]) test("Sunday slides with " + scenario, async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-20T00:30:00+08:00"));
  const { responses, ask, send } = await mockLiveTools(page);
  await openAssistant(page);
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await expect.poll(() => responses.schedule?.classes).toBeTruthy();
  const input = (text: string) => send({ serverContent: { inputTranscription: { text } } });
  const end = (text: string, interrupted = false) => send({ serverContent: { outputTranscription: { text }, interrupted, turnComplete: true } });
  const call = async (id: string, name: string, args: object) => {
    send({ toolCall: { functionCalls: [{ id, name, args }] } });
    await expect.poll(() => responses[id]).toBeTruthy();
    return responses[id];
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}"));
  const request = "Yeah sure, can you maybe um arrange some of my time to cook with the slides?";
  input(request);
  ask("slides", request);
  await expect.poll(() => responses.slides?.pendingAction, { timeout: 15000 }).toBeTruthy();
  const slides = responses.slides.pendingAction as { actionId: string; summary: string };
  expect(slides.summary).toMatch(/180 minutes.*09:00 to 11:00.*09:00 to 10:00/);
  end(slides.summary + " Shall I add that?");
  if (scenario === "short consent") {
    input("Yes, but wait.");
    const paused = await call("pause", "confirm_campus_action", { actionId: slides.actionId, decision: "approve", reply: "Yes, but wait." });
    expect(paused.ok).toBe(false);
    expect((await saved()).studySessions ?? []).toHaveLength(0);
    end(slides.summary + " Shall I save it?");
    input("Yeah, sure. Go ahead.");
    const result = await call("save", "confirm_campus_action", { actionId: slides.actionId, decision: "approve", reply: "Go ahead" });
    expect(result.ok, JSON.stringify(result)).toBe(true);
    end(String(result.feedback));
    await expect(page.getByLabel("Saved on this day")).toContainText("Group Presentation Slides");
    await page.screenshot({ path: info.outputPath("confirmed-study.png") });
    await page.reload({waitUntil: "networkidle"});
    expect((await saved()).studySessions).toHaveLength(2);
    return;
  }
  if (scenario === "spoken consent") {
    input("Yeah, that that works for me. Go ahead and save it.");
    await call("beforeSave", "get_malaysia_clock", {});
    const result = await call("save", "confirm_campus_action", { actionId: slides.actionId, decision: "approve", reply: "Yeah, that works for me. Go ahead and save it." });
    expect(result.ok, JSON.stringify(result)).toBe(true);
    end(String(result.feedback));
    await expect(page.getByLabel("Saved on this day")).toContainText("Group Presentation Slides");
    await page.screenshot({ path: info.outputPath("slides.png") });
    expect((await saved()).studySessions).toHaveLength(2);
    expect(result.studyTimes).toHaveLength(2);
    const follow = "I think I will cook the assignment inside your library. Can you maybe book a room for me?";
    input(follow);
    const party = await call("party", "run_campus_agent", { request: follow });
    expect(party).toMatchObject({ date: "2026-12-20", start: "09:00", answer: expect.stringContaining("how many") });
    end("How many people?");
    input("Two people.");
    const matching = await call("matching", "find_live_rooms", { people: 2, date: "2026-12-20" });
    expect(matching.availableRooms).toMatchObject(Array(4).fill({ date: "2026-12-20", start: "09:00", end: "11:00" }));
    await page.screenshot({ path: info.outputPath("study-room.png") });
    return;
  }
  input("It's okay. Actually, I would like to work on my slide in the library. Can you maybe book a silent study room for two people tomorrow at 5:00 p.m.?");
  const search = await call("search", "find_live_rooms", { people: 2, category: "silent", date: "2026-12-20", starts: ["17:00"] });
  const [option] = search.availableRooms as { date: string; optionId: string }[];
  expect(option.date).toBe("2026-12-21");
  end("Which room?", true);
  input("Just randomly pick one.");
  const choice = await call("choice", "choose_live_room", { optionId: option.optionId });
  await page.screenshot({ path: info.outputPath("choice.png") });
  expect(choice.pendingAction, JSON.stringify(choice)).toBeTruthy();
  const { actionId, summary } = choice.pendingAction as { actionId: string; summary: string };
  end(summary + " Is that okay?", scenario === "interrupted room");
  if (scenario === "interrupted room") {
    input("falscher als der Schiedsrichter ist er auch.");
    await call("context", "conversation_context", {});
    end("Could you repeat that?");
    input("はい。");
    end("", true);
  }
  if (scenario === "revised evening slot") {
    expect(search.availableRooms).toMatchObject(Array(4).fill({ conflict: expect.stringContaining("ENG1101") }));
    expect(summary).toMatch(/Overlaps.*ENG1101/);
    const preferences = { people: 2, category: "silent", date: option.date };
    input("Six PM");
    const invalid = await call("six", "find_live_rooms", { ...preferences, starts: ["18:00"] });
    expect(invalid.error).toMatch(/fixed two-hour.*19:00 to 21:00/);
    end("The next slot starts at seven. Check it?");
    input("Yeah, 7:00 p.m.");
    const evening = await call("seven", "find_live_rooms", { ...preferences, starts: ["19:00"] });
    const [free] = evening.availableRooms as { optionId: string; conflict: string | null }[];
    expect(free.conflict).toBeNull();
    const revised = await call("revise", "choose_live_room", { optionId: free.optionId, replace: actionId });
    const proposal = revised.pendingAction as { actionId: string; summary: string };
    expect(proposal.summary).toMatch(/N201.*19:00 to 21:00/);
    expect((await saved()).bookings ?? []).toHaveLength(0);
    end(proposal.summary + " Shall I book that?");
    input("Yes. Proceed.");
    const savedRoom = await call("eveningSave", "confirm_campus_action", { actionId: proposal.actionId, decision: "approve", reply: "Yes. Proceed." });
    expect(savedRoom.ok, JSON.stringify(savedRoom)).toBe(true);
    end(String(savedRoom.feedback));
    await page.getByRole("button", { name: "Expand voice call" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Room N201 booked" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("evening.png") });
    await page.reload();
    expect((await saved()).bookings).toMatchObject([{ date: option.date, roomId: "N201", people: 2, slot: 5 }]);
    return;
  }
  if (scenario === "repeated room question") {
    input("proposal");
    end("I can book N201 for you tomorrow at 5 PM, but it would overlap your lecture which runs until 6. Do you want to book it anyway?");
  }
  input("Yes, please.");
  await call("beforeReview", "get_malaysia_clock", {});
  const review = await call("reviewInterrupted", "confirm_campus_action", { actionId, decision: "approve", reply: "Yes, please." });
  expect(review.pendingAction).toEqual(choice.pendingAction);
  expect((await saved()).bookings ?? []).toHaveLength(0);
  end(summary + " Shall I book it?");
  if (scenario === "repeated room question") {
    input("Yes, please.");
    const mismatch = await call("mismatch", "confirm_campus_action", { actionId: actionId + "-wrong", decision: "approve", reply: "Yes, please." });
    expect(mismatch.ok).toBe(false);
    expect((await saved()).bookings ?? []).toHaveLength(0);
    expect(mismatch.pendingAction).toEqual(choice.pendingAction);
    end(summary + " Shall I book it?");
  }
  input("Yes, yes.");
  const booked = await call("book", "confirm_campus_action", { actionId, decision: "approve", reply: "Yes, yes." });
  expect(booked.ok, JSON.stringify(booked)).toBe(true);
  expect((await saved()).bookings).toMatchObject([{ date: "2026-12-21", roomId: "N201" }]);
  expect((await saved()).studySessions ?? []).toHaveLength(0);
  end(String(booked.feedback));
  await page.getByRole("button", { name: "Expand voice call" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Room N201 booked" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("booked.png") });
  input("Yes.");
  await call("beforeReplay", "get_malaysia_clock", {});
  const replay = await call("replay", "confirm_campus_action", { actionId, decision: "approve", reply: "Yes." });
  expect(replay.ok).toBe(false);
  expect(replay.pendingAction).toBeUndefined();
  expect((await saved()).bookings).toHaveLength(1);
  expect((await saved()).studySessions ?? []).toHaveLength(0);
});

test("phone walking preview yields to dragging and respects reduced motion", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
  await page.goto("/map?walkFrom=A3&walkTo=LY3");
  const steps = page.getByRole("button", { name: "Walking steps" });
  const dot = page.locator("[data-walk-guide]");
  await steps.click();
  await expect(dot).toBeVisible();
  await expect(page.locator('[data-live-steps] [aria-current="step"]')).toContainText("222 m");
  await expect(dot).toBeInViewport({ ratio: 1 });
  await expect(page.locator("[data-preview-step]")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("phone.png") });
  const path = page.locator('[data-walk-route="2d"]');
  const matrix = () => path.evaluate(el => el.parentElement!.getAttribute("transform"));
  const box = (await dot.boundingBox())!;
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + 45, box.y + 40, { steps: 5 });
  const moved = await matrix();
  await page.waitForTimeout(350);
  expect(await matrix()).toBe(moved);
  await page.mouse.up();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await steps.click();
  await expect(page.locator("[data-live-steps]")).toBeVisible();
  await expect(dot).toBeHidden();
  await expect(page.locator("[data-replay-walk]")).toHaveCount(0);
});
test("Live survives a short 3D audio backlog and still disconnects on a stalled socket", async ({ page }) => {
  const { responses, connections } = await mockLiveTools(page);
  await openAssistant(page);
  await page.evaluate(() => {
    const Original = window.WebSocket;
    window.WebSocket = class extends Original {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (!String(url).includes("BidiGenerateContent")) return;
        Object.defineProperty(this, "bufferedAmount", { get() {
          const bytes = Reflect.get(window, "testQueueBytes") ?? 0;
          if (bytes) Reflect.set(window, "testHighReads", (Reflect.get(window, "testHighReads") ?? 0) + 1);
          return bytes;
        } });
      }
    };
  });
  await page.getByRole("button", { name: "Open live conversation" }).click();
  await expect.poll(() => responses.schedule?.classes).toBeTruthy();
  const backlog = (bytes: number) => page.evaluate(n => Reflect.set(window, "testQueueBytes", n), bytes);
  await backlog(256404);
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "testHighReads"))).toBeGreaterThan(0);
  await backlog(0);
  await page.waitForTimeout(650);
  await expect(page.locator('[data-phase="listening"]')).toBeVisible({timeout: 1500});
  expect(connections()).toBe(1);
  await backlog(300000);
  await expect(page.getByText(/Connection too slow for live audio/)).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "testVoiceCapture"))).toEqual([1, "ended"]);
});

test.describe("Sunday presentation on desktop", () => {
  test.use({ viewport: {width: 1440, height: 900} });
  test("one call offers the slides, books the study venue and keeps the route", async ({page}, info) => {
    test.setTimeout(90000);
    await page.clock.setFixedTime(new Date("2026-12-20T11:00:00+08:00"));
    const {responses, send, connections} = await mockLiveTools(page);
    await openAssistant(page);
    await page.getByRole("button", {name: "Open live conversation"}).click();
    await expect.poll(() => responses.due?.tasks).toBeTruthy();
    expect(responses.due.pendingAction).toBeUndefined();
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));
    const say = (text: string) => send({serverContent: {inputTranscription: {text}}});
    const end = (text: string) => send({serverContent: {outputTranscription: {text}, turnComplete: true}});
    const call = async (id: string, name: string, args: object = {}) => {
      send({toolCall: {functionCalls: [{id, name, args}]}});
      await expect.poll(() => responses[id], {timeout: 15000}).toBeTruthy();
      return responses[id];
    };
    const shot = async (name: string) => page.screenshot({path: info.outputPath(name + ".png")});
    say("Hey Compass, do I have any upcoming assignments? What's due next, and when?");
    const lookup = await call("upcoming", "get_demo_assignments");
    const plan = lookup.pendingAction as {actionId: string; summary: string};
    expect(plan?.summary, JSON.stringify(lookup)).toMatch(/Slides.*21 Dec 23:59.*today.*17:00 to 19:00/);
    end(plan.summary);
    await expect(page.locator(".live-call-proposal")).toContainText("17:00 to 19:00");
    await shot("suggested");
    expect((await state()).studySessions ?? []).toHaveLength(0);
    say("Yes, go ahead.");
    await call("scheduleCheck", "get_demo_timetable");
    const save = await call("save", "confirm_campus_action", {actionId: plan.actionId, decision: "approve", reply: "Yes"});
    expect(save.ok, JSON.stringify(save)).toBe(true);
    end(String(save.feedback));
    await expect(page.getByLabel("Saved on this day")).toContainText("Group Presentation Slides");
    await shot("study");
    say("Book the first available silent study room for two people today at 5 PM for those slides.");
    const search = await call("today", "find_live_rooms", {people: 2, category: "silent", date: "2026-12-20", starts: ["17:00"]});
    const first = (search.availableRooms as {optionId: string; roomId: string; conflict: string | null}[])[0];
    expect(first).toMatchObject({roomId: "N201", conflict: null});
    const room = search.pendingAction ? search : await call("pick", "choose_live_room", {optionId: first.optionId});
    const offer = room.pendingAction as {actionId: string; summary: string};
    expect(offer.summary).toMatch(/N201.*20 Dec.*17:00 to 19:00/);
    expect(offer.summary).not.toContain("Overlaps");
    end(offer.summary + " Book it?");
    say("Show me a 360 preview.");
    await call("tour", "control_screen", {action: "tour_silent_study", roomId: "N201"});
    end("Same room type, photographed in N206. " + offer.summary);
    const tour = page.locator('[data-tool-page="panorama"]');
    await expect(tour).toContainText("N206");
    await expect(tour.frameLocator("iframe").locator("canvas").first()).toBeVisible();
    await shot("preview");
    say("Close the tour.");
    await call("close", "control_screen", {action: "tour_close"});
    end(offer.summary + " Book it?");
    await expect(tour).toHaveCount(0);
    expect((await state()).bookings ?? []).toHaveLength(0);
    say("Sure, go ahead.");
    const booked = await call("book", "confirm_campus_action", {actionId: offer.actionId, decision: "approve", reply: "Sure"});
    expect(booked.ok, JSON.stringify(booked)).toBe(true);
    end(String(booked.feedback));
    await expect(page.getByLabel("Saved on this day")).toContainText("N201");
    await expect(page.locator('[aria-label*="N201"][aria-label*="overlaps another"]')).toHaveCount(0);
    await shot("booking");
    say("Show walking directions from A3 Library to Block A1.");
    const route = await call("route", "show_walking_route", {from: "A3", to: "A1"});
    expect(route.feedback).toMatch(/A3.*A1.*144 m/);
    end(String(route.feedback));
    await expect(page.getByLabel("Walking navigation")).toContainText("144 m");
    await shot("route");
    say("Switch the map to 3D.");
    expect((await call("map", "control_screen", {action:"map_3d"})).ok).toBe(true);
    end("The 3D map is loading.");
    await expect(page.locator('[data-map-layer="3d"][aria-hidden="false"] canvas')).toBeVisible({timeout:30000});
    await expect(page.locator('[data-phase="listening"]')).toBeVisible();
    await page.getByRole("button", {name: "Mute microphone", exact: true}).click();
    await expect(page.locator('[data-phase="muted"]')).toBeVisible();
    await shot("map");
    expect(connections()).toBe(1);
    await page.getByRole("button", {name: "End call", exact: true}).click();
    await expect(page.getByRole("dialog", {name: "Compass Live"})).toHaveCount(0);
    await page.reload({waitUntil: "networkidle"});
    const saved = await state();
    expect(saved.studySessions).toMatchObject([{taskId:"a5", start:"2026-12-20T17:00:00+08:00", end:"2026-12-20T19:00:00+08:00"}]);
    expect(saved.bookings).toMatchObject([{roomId:"N201", date:"2026-12-20", slot:4, people:2, studySessionId:saved.studySessions[0].id}]);
  });
});
