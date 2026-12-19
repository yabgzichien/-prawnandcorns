import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 900 } });

async function installAudioRecorderMock(page: Page, options: { denyPermission?: boolean } = {}) {
  await page.addInitScript(({ denyPermission }) => {
    let stoppedTracks = 0;
    const fakeStream = {
      getTracks: () => [{ stop: () => { stoppedTracks++; } }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (denyPermission) throw new DOMException("Permission denied", "NotAllowedError");
          return fakeStream;
        },
      },
    });

    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      mimeType = "audio/webm";
      state: RecordingState = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onerror: (() => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["hello"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }

    Object.defineProperty(window, "MediaRecorder", { configurable: true, value: FakeMediaRecorder });
    Object.assign(window, { __stoppedTracksCount: () => stoppedTracks });
  }, options);
}

test("configured transcription bypasses broken browser speech and preserves the draft", async ({ page }) => {
  await installAudioRecorderMock(page);
  await page.addInitScript(() => {
    class BrokenSpeech { start() { throw new Error("Browser speech network failure"); } }
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: BrokenSpeech });
    Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: BrokenSpeech });
  });
  let uploads = 0;
  let sends = 0;
  await page.route("**/api/agent", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash" } });
    sends++;
    return route.fulfill({ status: 500 });
  });
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/transcribe", route => {
    uploads++;
    expect(route.request().postDataJSON().audio).toMatch(/^data:audio\/webm;base64,/);
    return route.fulfill({ json: { transcript: "check my timetable", saved: false } });
  });
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const chat = page.getByRole("complementary", { name: "Compass assistant" })
    .or(page.getByRole("dialog", { name: "Compass assistant" }));
  // The provider label is gone from the header; voice dictation turning on shows the AI configuration loaded.
  await expect(chat.getByRole("button", { name: "Start voice dictation" })).toBeEnabled();
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Please");
  const form = chat.locator("form").filter({ has: page.getByRole("textbox", { name: "Message Compass" }) });
  const initialHeight = (await form.boundingBox())!.height;
  const hint = chat.locator("[data-mic-anchor] #voice-dictation-hint");
  const startMic = chat.getByRole("button", { name: "Start voice dictation" });
  await expect(startMic).toBeEnabled();
  await startMic.hover();
  await startMic.focus();
  await expect(chat.locator("#voice-dictation-hint")).toHaveText("");
  await expect(startMic).toHaveAccessibleDescription("Audio is sent to the configured AI provider for transcription.");
  await startMic.click();
  await expect(chat.locator("#voice-dictation-hint")).toContainText("Listening");
  await expect(hint).toHaveCSS("position", "absolute");
  const mic = await chat.getByRole("button", { name: "Stop voice dictation" }).boundingBox();
  const status = await chat.locator("[data-dictation-meter]").boundingBox();
  expect(status!.x + status!.width).toBeLessThanOrEqual(mic!.x);
  expect(Math.abs((await form.boundingBox())!.height - initialHeight)).toBeLessThan(2);
  await chat.getByRole("button", { name: "Stop voice dictation" }).click();
  await expect(input).toHaveValue("Please check my timetable");
  await expect(hint).toHaveText("Transcript added");
  expect(uploads).toBe(1);
  expect(sends).toBe(0);
  await expect(chat.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await expect(chat.locator("#voice-dictation-hint")).toHaveText("");
  expect(await page.evaluate(() => (window as unknown as { __stoppedTracksCount: () => number }).__stoppedTracksCount())).toBeGreaterThan(0);
});

test("API-only voice disables the mic without a configured provider even when browser recognition exists", async ({ page }) => {
  await installAudioRecorderMock(page);
  await page.addInitScript(() => {
    class ForbiddenSpeech { constructor() { throw new Error("Browser speech must never be used"); } }
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: ForbiddenSpeech });
    Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: ForbiddenSpeech });
  });
  let uploads = 0;
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/transcribe", route => { uploads++; return route.fulfill({ status: 503 }); });
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Existing draft");
  await expect(chat.getByRole("button", { name: "Voice dictation unavailable" })).toBeDisabled();
  await expect(chat.getByRole("button", { name: /on-device|speech pack|browser speech/i })).toHaveCount(0);
  await expect(input).toHaveValue("Existing draft");
  await expect(chat.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  expect(uploads).toBe(0);
});

test("API transcription failure keeps draft and never switches to native speech", async ({ page }) => {
  await installAudioRecorderMock(page);
  await page.addInitScript(() => {
    let nativeCalls = 0;
    class ForbiddenSpeech { constructor() { nativeCalls++; throw new Error("Native speech is forbidden"); } }
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: ForbiddenSpeech });
    Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: ForbiddenSpeech });
    Object.assign(window, { __nativeCalls: () => nativeCalls });
  });
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: true, model: "gemini-2.5-flash" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/transcribe", route => route.fulfill({ status: 502, json: { error: "Voice transcription is unavailable right now." } }));
  await page.goto("/", {waitUntil:"networkidle"});
  await page.keyboard.press("ControlOrMeta+k");
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Existing draft");
  await chat.getByRole("button", { name: "Start voice dictation" }).click();
  await expect(chat.locator("#voice-dictation-hint")).toContainText("Listening");
  await chat.getByRole("button", { name: "Stop voice dictation" }).click();
  await expect(chat.locator("[data-mic-anchor] [role=alert]")).toContainText("Voice transcription is unavailable");
  await expect(chat.getByRole("button", { name: "Start voice dictation" })).toBeEnabled();
  await expect(input).toHaveValue("Existing draft");
  expect(await page.evaluate(() => (window as unknown as { __nativeCalls: () => number }).__nativeCalls())).toBe(0);
});
