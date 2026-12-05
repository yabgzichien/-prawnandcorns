import { expect, test } from "@playwright/test";

test("presenter can seek a simulated journey without accessing live sensors", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { value: { watchPosition: () => { throw new Error("Replay must not request live location"); } } });
  });
  await page.goto("/map/journey-lab");
  const playback = page.getByRole("region", { name: "Journey playback" });
  await expect(playback.getByText("Simulated sensor input")).toBeVisible();
  await expect(playback.locator('[data-replay-status="true"]')).toHaveText("Walk straight");
  await playback.getByRole("button", { name: "Wrong direction" }).click();
  await expect(playback.locator('[data-replay-status="true"]')).toHaveText("Turn left");
  await playback.getByRole("button", { name: "Poor GPS" }).click();
  await expect(playback.locator('[data-replay-arrow="true"]')).toHaveCount(0);
  await playback.getByRole("button", { name: "Recovery" }).click();
  await expect(playback.locator('[data-replay-arrow="true"]')).toBeVisible();
  await playback.getByRole("button", { name: "Arrival" }).click();
  await expect(playback.locator('[data-replay-status="true"]')).toContainText("Arrived");
  await playback.getByRole("button", { name: "Reset" }).click();
  await expect(playback.locator('[data-replay-status="true"]')).toHaveText("Walk straight");
  await expect(page.getByRole("button", { name: "Start sensor recording" })).toBeDisabled();
});

test("consented recorder releases location on stop and supports local review and discard", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { value: {
      watchPosition: (success: PositionCallback) => {
        document.documentElement.dataset.recordingWatch = "1";
        window.setTimeout(() => success({ coords: { latitude: 2.8331467, longitude: 101.7048072, accuracy: 4, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON() { return {}; } }, timestamp: Date.now(), toJSON() { return {}; } }), 0);
        return 1;
      }, clearWatch: () => { document.documentElement.dataset.recordingWatch = "0"; },
    }});
  });
  await page.goto("/map/journey-lab");
  await page.getByRole("checkbox", { name: /I consent to record/ }).check();
  await page.getByRole("button", { name: "Start sensor recording" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-recording-watch", "1");
  await expect(page.getByText("Recording: 1 samples")).toBeVisible();
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-recording-watch", "0");
  await page.getByRole("button", { name: "Review recorded journey" }).click();
  await expect(page.getByText("Recorded sensor input (file-declared)")).toBeVisible();
  await page.getByRole("button", { name: "Discard recording" }).click();
  await expect(page.getByText("Simulated sensor input")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export sensor JSON" })).toHaveCount(0);
});

async function installCaptureMocks(page: import('@playwright/test').Page, deny = false) {
  await page.addInitScript(({ deny }) => {
    Object.defineProperty(navigator, "geolocation", { value: {
      watchPosition: (success: PositionCallback) => {
        document.documentElement.dataset.recordingWatch = "1";
        window.setTimeout(() => success({ coords: { latitude: 2.8331467, longitude: 101.7048072, accuracy: 4, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON() { return {}; } }, timestamp: Date.now(), toJSON() { return {}; } }), 0);
        return 1;
      }, clearWatch: () => { document.documentElement.dataset.recordingWatch = "0"; },
    }});
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: async (constraints: MediaStreamConstraints) => {
      document.documentElement.dataset.captureAudio = String(constraints.audio);
      if (deny) throw new DOMException("Denied", "NotAllowedError");
      const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 240;
      const ctx = canvas.getContext("2d")!;
      const draw = () => { ctx.fillStyle = "#345678"; ctx.fillRect(0, 0, 320, 240); ctx.fillStyle = "white"; ctx.fillText(String(performance.now()), 10, 30); };
      draw();
      const stream = canvas.captureStream(10);
      const track = stream.getVideoTracks()[0];
      const timer = setInterval(draw, 100);
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(timer); stop(); document.documentElement.dataset.cameraStopped = track.readyState; };
      return stream;
    }});
  }, { deny });
}

test("optional video capture exports and reimports a matching clip with recorded timing", async ({ page }, testInfo) => {
  await installCaptureMocks(page);
  await page.goto("/map/journey-lab");
  await page.getByRole("checkbox", { name: /I consent to record/ }).check();
  await page.getByRole("checkbox", { name: /Also record rear-camera/ }).check();
  await page.getByRole("button", { name: "Start sensor recording" }).click();
  await expect(page.getByLabel("Recording camera preview")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-capture-audio", "false");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-camera-stopped", "ended");
  await expect(page.locator("html")).toHaveAttribute("data-recording-watch", "0");
  await page.getByRole("button", { name: "Review recorded journey" }).click();
  await expect(page.getByText("Matched captured footage, approximate sync")).toBeVisible();
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export sensor JSON" }).click();
  const json = testInfo.outputPath("capture.json"); await (await jsonDownload).saveAs(json);
  const clipDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export recorded video" }).click();
  const exported = await clipDownload;
  const clip = testInfo.outputPath(exported.suggestedFilename()); await exported.saveAs(clip);
  await page.getByRole("button", { name: "Discard recording" }).click();
  await page.getByLabel("Import journey JSON").setInputFiles(json);
  await expect(page.getByText("Recorded sensor input (file-declared)")).toBeVisible();
  await page.getByLabel("Attach local campus footage (optional)").setInputFiles(clip);
  await expect(page.getByText("Matching captured footage found. Recorded start offset applied.")).toBeVisible();
  await page.getByLabel("Attach local campus footage (optional)").setInputFiles({ name: "different.mp4", mimeType: "video/mp4", buffer: Buffer.from("different video") });
  await expect(page.getByText("This clip does not match the recorded file. Manual alignment only.")).toBeVisible();
});

test("denied camera keeps sensor recording and backgrounding releases the watch", async ({ page }) => {
  await installCaptureMocks(page, true);
  await page.goto("/map/journey-lab");
  await page.getByRole("checkbox", { name: /I consent to record/ }).check();
  await page.getByRole("checkbox", { name: /Also record rear-camera/ }).check();
  await page.getByRole("button", { name: "Start sensor recording" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Rear camera unavailable/ })).toBeVisible();
  await expect(page.getByText("Recording: 1 samples")).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect(page.locator("html")).toHaveAttribute("data-recording-watch", "0");
  await expect(page.getByRole("button", { name: "Export sensor JSON" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export recorded video" })).toHaveCount(0);
});
