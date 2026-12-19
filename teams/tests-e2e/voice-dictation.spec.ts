import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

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

test("mic button records and transcribes via Gemini without auto-sending", async ({ page }) => {
  await installAudioRecorderMock(page);
  let agentPosts = 0;
  let transcribePosts = 0;

  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
      });
      return;
    }
    agentPosts++;
    await route.fulfill({ status: 500 });
  });

  await page.route("**/api/transcribe", async (route) => {
    transcribePosts++;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ transcript: "check my timetable tomorrow", saved: false, data: "fictional_demo" }),
    });
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("complementary", { name: "Compass assistant" })
    .or(page.getByRole("dialog", { name: "Compass assistant" }));
  const input = dialog.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Please");

  const startMic = dialog.getByRole("button", { name: "Start voice dictation" });
  await expect(startMic).toBeEnabled();
  await expect(dialog.locator("#voice-dictation-hint")).toHaveText("");
  await expect(startMic).toHaveAccessibleDescription("Audio is sent to the configured AI provider for transcription.");
  await startMic.tap();
  const stopMicButton = dialog.getByRole("button", { name: "Stop voice dictation" });
  await expect(stopMicButton).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator("[data-dictation-meter]")).toContainText("Listening");
  await expect(input).toHaveAttribute("readonly");
  await expect(dialog.getByRole("status").last()).toContainText("Listening");
  await expect(dialog.locator("[data-mic-anchor] #voice-dictation-hint")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await stopMicButton.click();
  await expect(input).toHaveValue("Please check my timetable tomorrow");
  await expect(dialog.getByRole("status").last()).toContainText("Transcript added");
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await expect(dialog.locator("#voice-dictation-hint")).toHaveText("");
  expect(transcribePosts).toBe(1);
  expect(agentPosts).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __stoppedTracksCount: () => number }).__stoppedTracksCount())).toBeGreaterThan(0);
});

test("permission denial is explained without losing the typed prompt", async ({ page }) => {
  await installAudioRecorderMock(page, { denyPermission: true });
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  const input = dialog.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Please check");
  await dialog.getByRole("button", { name: "Start voice dictation" }).click();
  await expect(dialog.getByRole("alert")).toContainText("permission was denied");
  await expect(input).toHaveValue("Please check");
  await expect(dialog.getByRole("button", { name: "Start voice dictation" })).toBeEnabled();
});

test("starting a new chat stops microphone tracks and does not transcribe", async ({ page }) => {
  await installAudioRecorderMock(page);
  let transcribePosts = 0;
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
      });
      return;
    }
    await route.continue();
  });
  await page.route("**/api/transcribe", async (route) => {
    transcribePosts++;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ transcript: "should not appear", saved: false, data: "fictional_demo" }),
    });
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await dialog.getByRole("button", { name: "Start voice dictation" }).click();
  await expect(dialog.getByRole("status").last()).toContainText("Listening");
  await dialog.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Start voice dictation" })).toBeEnabled();
  expect(transcribePosts).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __stoppedTracksCount: () => number }).__stoppedTracksCount())).toBeGreaterThan(0);
});

test("unconfigured Gemini keeps mic disabled and typing available", async ({ page }) => {
  await installAudioRecorderMock(page);
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: false, data: "fictional_demo" }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await expect(dialog.getByRole("button", { name: "Voice dictation unavailable" })).toBeDisabled();
  await expect(dialog.getByRole("status").last()).toContainText("Voice input unavailable");
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("Hello from my keyboard");
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
});

test("the dictation waveform follows the recorded stream and settles in silence", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: true, model: "gemini-2.5-flash" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/transcribe", route => route.fulfill({ json: { transcript: "Voice test" } }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async () => {
      const audio = new AudioContext();
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      const out = audio.createMediaStreamDestination();
      gain.gain.value = 0;
      tone.connect(gain).connect(out);
      tone.start();
      await audio.resume();
      document.addEventListener("volume", event => { gain.gain.value = (event as CustomEvent).detail; });
      return out.stream;
    } });
  });
  await page.goto("/");
  const mic = page.getByRole("button", { name: "Start voice dictation" });
  await mic.tap();
  const canvas = page.locator("[data-dictation-meter] canvas");
  await expect(canvas).toBeVisible();
  const height = () => canvas.evaluate(el => {
    const c = el as HTMLCanvasElement;
    const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let rows = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (pixels[4 * (c.width * y + x) + 3]) { rows++; break; }
      }
    }
    return rows / c.height;
  });
  const volume = (detail: number) => page.evaluate(value => document.dispatchEvent(new CustomEvent("volume", { detail: value })), detail);
  await expect.poll(height).toBeLessThan(.2);
  await volume(.04);
  await expect.poll(height).toBeGreaterThan(.25);
  expect(await height()).toBeLessThan(.65);
  await volume(.28);
  await expect.poll(height).toBeGreaterThan(.8);
  await volume(0);
  await expect.poll(height).toBeLessThan(.2);
  await page.getByRole("button", { name: "Stop voice dictation" }).tap();
  await expect(canvas).toHaveCount(0);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await expect(input).toHaveValue("Voice test");
  const hint = page.locator("#voice-dictation-hint");
  await expect(hint).toHaveText("Transcript added");
  const box = (await hint.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await input.boundingBox())!.y);
});
