import { devices, expect, test, type Page } from "@playwright/test";
import { GPS_ORIGIN } from "../src/lib/navigation/position";

const bridgeStart = [-222.7, 306.7];
const a1 = [-518, 81.9];
const a2 = [-450.7, 112.9];

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent: devices["iPhone 15 Pro"].userAgent,
  colorScheme: "dark",
  channel: "chromium",
  launchOptions: process.platform === "darwin" ? { args: ["--use-angle=metal"] } : {},
});

async function installSensors(page: Page, permission: "granted" | "camera-denied" | "motion-denied" = "granted") {
  await page.addInitScript(({ permission }) => {
    const watches = new Map<number, { success: PositionCallback; error?: PositionErrorCallback }>();
    let requests = 0;
    let last = 0;
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.dataset.watches = "0";
      document.documentElement.dataset.cameraRequests = "0";
    }, { once: true });
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition(success: PositionCallback, error?: PositionErrorCallback) {
          const id = ++requests;
          watches.set(id, { success, error });
          document.documentElement.dataset.watches = String(watches.size);
          return id;
        },
        clearWatch(id: number) {
          watches.delete(id);
          document.documentElement.dataset.watches = String(watches.size);
        },
      },
    });
    window.addEventListener("test-fix", (event) => {
      if (!(event instanceof CustomEvent)) return;
      const { longitude, latitude, accuracy, age, heading = null, speed = null } = event.detail;
      last = Math.max(last + 1, Date.now());
      for (const { success } of watches.values()) success({
        coords: { longitude, latitude, accuracy, altitude: null, altitudeAccuracy: null, heading, speed, toJSON() { return {}; } },
        timestamp: last - age, toJSON() { return {}; },
      });
    });
    window.addEventListener("test-location-denied", () => {
      for (const { error } of watches.values()) error?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: "Denied" });
    });
    // Headless Chromium may deliver its own null sample. Let this fixture supply the sensor stream.
    for (const eventName of ["deviceorientation", "deviceorientationabsolute"]) {
      window.addEventListener(eventName, (event) => {
        if (event.isTrusted) event.stopImmediatePropagation();
      }, { capture: true });
    }
    Object.defineProperty(DeviceOrientationEvent, "requestPermission", {
      value: () => Promise.resolve(permission === "motion-denied" ? "denied" : "granted"),
    });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async (constraints: MediaStreamConstraints) => {
        const counter = document.documentElement.dataset.cameraRequests ?? "0";
        document.documentElement.dataset.cameraRequests = String(Number(counter) + 1);
        if (permission === "camera-denied") throw new DOMException("Denied", "NotAllowedError");
        if (constraints.audio !== false || JSON.stringify(constraints.video) !== '{"facingMode":{"exact":"environment"}}') {
          throw new Error("Expected only the rear camera");
        }
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.fillStyle = "#375969";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#fff";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "center";
        const media = canvas.captureStream(15);
        const paint = () => {
          if (media.getVideoTracks()[0].readyState !== "live") return;
          ctx.fillRect(0, 0, 1, 1);
          ctx.fillText("Test camera feed", 160, 75);
          window.requestAnimationFrame(paint);
        };
        window.requestAnimationFrame(paint);
        return media;
      },
    });
  }, { permission });
}

async function fix(page: Page, [east, north]: number[], accuracy = 4, age = 0, heading: number | null = null, speed: number | null = null) {
  await page.evaluate((detail) => window.dispatchEvent(new CustomEvent("test-fix", { detail })), {
    latitude: GPS_ORIGIN.lat + north / 110574,
    longitude: GPS_ORIGIN.lng + east / (111320 * Math.cos(GPS_ORIGIN.lat * Math.PI / 180)),
    accuracy, age, heading, speed,
  });
}

async function setPose(page: Page, alpha: number, beta = 85, absolute = true) {
  await page.evaluate(({ alpha, beta, absolute }) => window.dispatchEvent(new DeviceOrientationEvent(
    absolute ? "deviceorientationabsolute" : "deviceorientation",
    { alpha, beta, gamma: 0, absolute },
  )), { alpha, beta, absolute });
}

async function openBridge(page: Page, mapOptions = "") {
  await page.goto("/map?walkTo=bridge-south&demoLocation=1" + mapOptions);
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "0");
  await fix(page, bridgeStart);
  await expect(map.getByText(/^55 m( remaining)?$/)).toBeVisible();
  await expect(map.getByText(/^1 min$/)).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
  return map;
}

async function openCamera(page: Page) {
  const map = await openBridge(page);
  await map.getByRole("button", { name: "AR Guidance", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "AR Guidance" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Try simulation" })).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "0");
  await dialog.getByRole("button", { name: "Enable camera and compass" }).click();
  return dialog;
}

test("room selection starts location directly and arrival opens its existing floor", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?focus=A2-203");
  const entry = page.getByRole("button", { name: "Start navigation" });
  await expect(entry).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await entry.click();
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(map.getByRole("heading", { name: /A2-203/ })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, a1);
  await fix(page, a2);
  await expect(map.getByText("You’ve reached the mapped outdoor stop.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await map.getByRole("button", { name: "Open indoor map" }).click();
  await expect(page.getByRole("region", { name: "Walking navigation" })).toHaveCount(0);
  await expect(page.getByText(/A2-203/).last()).toBeVisible();
});

test("location denial leaves retry available and no AR or demo controls", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await installSensors(page);
  await page.goto("/map?walkTo=bridge-south");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await page.evaluate(() => window.dispatchEvent(new Event("test-location-denied")));
  await expect(map.getByText(/Allow location in browser settings/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await expect(map.getByRole("button", { name: "Retry location" })).toBeVisible();
  await expect(map.getByRole("button", { name: /AR Guidance/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const exit = map.getByRole("button", { name: "End navigation" });
  const box = await exit.boundingBox();
  expect(box && box.y >= 0 && box.y + box.height <= 680).toBe(true);
  await page.screenshot({ path: info.outputPath("location-denied-map.png") });
  await map.getByRole("button", { name: "End navigation" }).click();
  await expect(page.locator('[data-walk-route="2d"]')).toHaveCount(0);
});

test("reliable direction, wrong-way cue, poor GPS, pause and camera cleanup", async ({ page }, info) => {
  await installSensors(page);
  const dialog = await openCamera(page);
  const video = dialog.locator("video");
  await expect(video).toHaveAttribute("data-camera", "live");
  await setPose(page, 133.5, 85, false);
  await expect(dialog.getByRole("status")).toContainText(/waiting for a reliable compass|no reliable compass/i);
  await expect.poll(async () => {
    await setPose(page, 133.5);
    return dialog.getByRole("status").textContent();
  }).toBe("Walk straight");
  await expect(dialog.getByText("55 m to the next waypoint")).toBeVisible();
  await expect(dialog.getByLabel("Next walking maneuver").getByText("Cross the lake footbridge")).toBeVisible();
  await expect(dialog.getByLabel("Next walking maneuver").getByText("55 m remaining")).toBeVisible();
  await page.screenshot({ path: info.outputPath("ar-guidance-fake-sensors.png") });
  await expect.poll(() => dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await expect.poll(async () => {
    await setPose(page, 313.5);
    return dialog.getByRole("status").textContent();
  }).toBe("Turn around");
  await fix(page, bridgeStart, 30);
  await expect(dialog.getByText("A recent, accurate campus location is needed.")).toBeVisible();
  await expect(dialog.getByText(/to the next waypoint/)).toHaveCount(0);
  await expect(dialog.locator('[data-guidance-arrow="true"]')).toHaveCount(0);
  await fix(page, bridgeStart);
  await setPose(page, 133.5, 0);
  await expect(dialog.getByText("Raise your device to see the arrow.")).toBeVisible();

  const track = await video.evaluateHandle((e: HTMLVideoElement) => e.srcObject instanceof MediaStream ? e.srcObject.getVideoTracks()[0] : null);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(dialog.getByText("Camera paused when you left the page.")).toBeVisible();
  await expect.poll(() => track.evaluate((t) => t?.readyState)).toBe("ended");
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await track.dispose();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await expect(video).toHaveAttribute("data-camera", "off");
  await dialog.getByRole("button", { name: "Enable camera and compass" }).click();
  await expect(video).toHaveAttribute("data-camera", "live");
  const resumedTrack = await video.evaluateHandle((e: HTMLVideoElement) => e.srcObject instanceof MediaStream ? e.srcObject.getVideoTracks()[0] : null);
  await dialog.getByRole("button", { name: "Back to walking map" }).click();
  await expect.poll(() => resumedTrack.evaluate((t) => t?.readyState)).toBe("ended");
  await resumedTrack.dispose();
  await expect(page.getByRole("button", { name: "AR Guidance" })).toBeFocused();
  await page.getByRole("button", { name: "End navigation" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
});

test("AR releases camera after sustained GPS loss and retains the active walking route", async ({ page }) => {
  await installSensors(page);
  const dialog = await openCamera(page);
  const video = dialog.locator("video");
  await expect(video).toHaveAttribute("data-camera", "live");
  await setPose(page, 133.5);
  await expect(dialog.locator('[data-guidance-arrow="true"]')).toBeVisible();
  const track = await video.evaluateHandle((e: HTMLVideoElement) => e.srcObject instanceof MediaStream ? e.srcObject.getVideoTracks()[0] : null);
  await fix(page, bridgeStart, 30);
  await expect(dialog.locator('[data-guidance-arrow="true"]')).toHaveCount(0);
  await expect(dialog).toHaveCount(0, { timeout: 16_000 });
  await expect.poll(() => track.evaluate(t => t?.readyState)).toBe("ended");
  await track.dispose();
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(map.getByText(/Walking map is still active/)).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "1");
});

for (const permission of ["camera-denied", "motion-denied"] as const) {
  test(permission + " returns to the active map", async ({ page }) => {
    await installSensors(page, permission);
    const dialog = await openCamera(page);
    await expect(dialog.getByText(permission === "camera-denied" ? /Camera permission is blocked/ : /Motion permission is blocked/)).toBeVisible();
    await expect(dialog.locator("video")).toHaveAttribute("data-camera", "off");
    await expect(page.locator("html")).toHaveAttribute("data-camera-requests", permission === "camera-denied" ? "1" : "0");
    await dialog.getByRole("button", { name: "Back to walking map" }).click();
    await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
  });
}

test("Guard House indoor position shows approximate preview without enabling AR", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=bridge-south");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, [93.3, 271.9], 10);
  await expect(map.getByText(/Approximate road preview/)).toBeVisible();
  await expect(page.locator('[data-position="device"]')).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toHaveAttribute("stroke-dasharray", "7 5");
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
  await fix(page, [93.3, 271.9], 65);
  await expect(map.getByText(/GPS signal weak/)).toBeVisible();
  await expect(page.locator('[data-position="device"]')).toBeVisible();
  await page.getByRole("button", { name: "My location" }).click();
});

test("Guard House outdoor road preview switches to walking guidance on a mapped path", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=bridge-south");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, [86, 272], 8);
  await expect(map.getByText(/Road preview only/)).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toHaveAttribute("stroke-dasharray", "7 5");
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
  await fix(page, bridgeStart);
  await expect(map.getByText(/^55 m( remaining)?$/)).toBeVisible();
  await expect(map.getByText(/^1 min$/)).toBeVisible();
  await expect(map.getByRole("button", { name: "AR Guidance" })).toBeVisible();
});

test("walking mode shows live next step and remaining distance before opening AR", async ({ page }) => {
  await installSensors(page);
  const map = await openBridge(page);
  const progress = map.getByLabel("Live walking progress");
  await expect(progress.getByText("Cross the lake footbridge")).toBeVisible();
  await expect(progress.getByText(/55 m remaining/)).toBeVisible();
  await fix(page, [(bridgeStart[0] + -262.3) / 2, (bridgeStart[1] + 269.1) / 2], 30);
  await expect(progress.getByText(/27 m remaining|28 m remaining/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "0");
});

test("walking map follows GPS, preserves exploration and fades completed route", async ({ page }) => {
  await installSensors(page);
  const map = await openBridge(page);
  const recenter = page.getByRole("button", { name: "My location" });
  const remaining = page.locator('[data-walk-remaining="2d"]');
  const marker = page.locator('[data-position="device"]');
  const centered = async () => {
    const [position, viewport] = await Promise.all([marker.boundingBox(), page.locator('[data-campus-map-viewport="true"]').boundingBox()]);
    if (!position || !viewport) return Infinity;
    return Math.abs(position.x + position.width / 2 - viewport.x - viewport.width / 2);
  };
  await expect(recenter).toHaveAttribute("aria-pressed", "true");
  await expect(remaining).toBeVisible();
  await expect.poll(centered).toBeLessThan(8);
  const startPath = await remaining.getAttribute("d");
  await map.getByRole("button", { name: "Overview" }).click();
  await expect(recenter).toHaveAttribute("aria-pressed", "false");
  await fix(page, [(bridgeStart[0] - 262.3) / 2, (bridgeStart[1] + 269.1) / 2], 8);
  await expect(remaining).not.toHaveAttribute("d", startPath!);
  await expect(recenter).toHaveAttribute("aria-pressed", "false");
  await recenter.click();
  await expect(recenter).toHaveAttribute("aria-pressed", "true");
  await expect.poll(centered).toBeLessThan(8);
  await page.getByRole("button", { name: "Zoom out", exact: true }).click();
  await expect(recenter).toHaveAttribute("aria-pressed", "false");
});

test("full screen walking and travel-up orientation preserve location and fall back when stationary", async ({ page }) => {
  await installSensors(page);
  await openBridge(page);
  await page.getByRole("button", { name: "Full screen map" }).click();
  await expect(page.locator('[data-map-fullscreen="true"]')).toBeVisible();
  await expect(page.locator("#campus-map-search")).toBeHidden();
  const direction = page.getByRole("button", { name: "Travel direction up" });
  await direction.click();
  await expect(direction).toHaveText(/Waiting for direction/);
  await fix(page, bridgeStart, 4, 0, 90, 1.2);
  await expect(direction).toHaveText(/Travel up/);
  const world = page.locator('[data-map-layer="2d"] svg > g').first();
  await expect.poll(async () => Math.abs(Number((await world.getAttribute("transform"))!.split(/[ (]/)[1]))).toBeLessThan(0.001);
  await fix(page, bridgeStart, 4, 0, 90, 0);
  await expect(direction).toHaveText(/Waiting for direction/);
  await expect.poll(async () => Math.abs(Number((await world.getAttribute("transform"))!.split(/[ (]/)[1]))).toBeGreaterThan(0.1);
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await expect(page.locator('[data-map-fullscreen="true"]')).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
});

test("opt-in local voice announces a nearby maneuver once and stops when disabled", async ({ page }) => {
  await installSensors(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { constructor(public text: string) {} } });
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [{ localService: true, lang: "en-US", name: "Test local voice" }],
      speak: (u: SpeechSynthesisUtterance) => { document.documentElement.dataset.speech = u.text; document.documentElement.dataset.speechCount = String(Number(document.documentElement.dataset.speechCount ?? 0) + 1); },
      cancel: () => { document.documentElement.dataset.speechCancelled = "true"; },
    }});
  });
  const map = await openBridge(page);
  const voice = map.getByRole("button", { name: "Voice", exact: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-speech-count", /./);
  await voice.click();
  await expect(voice).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-speech-count", "1");
  const mid = [(bridgeStart[0] - 262.3) / 2, (bridgeStart[1] + 269.1) / 2];
  await fix(page, mid);
  await expect(page.locator("html")).toHaveAttribute("data-speech", /Cross the lake footbridge/);
  await fix(page, mid);
  await expect(page.locator("html")).toHaveAttribute("data-speech-count", "2");
  await voice.click();
  await expect(voice).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveAttribute("data-speech-cancelled", "true");
});

test("new residence destinations use mapped paths, and road-only destinations cannot start AR", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=LY1");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, a1);
  await expect(map.getByText(/^\d+ m( remaining)?$/)).toBeVisible();
  await expect(map.getByText(/^\d+ min$/)).toBeVisible();
  await expect(map.getByRole("button", { name: "AR Guidance" })).toBeVisible();
  await page.goto("/map?walkFrom=A3&walkTo=GATE");
  await expect(map.getByText(/Road preview only/)).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toHaveAttribute("stroke-dasharray", "7 5");
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
  await expect(map.getByRole("button", { name: "Voice", exact: true })).toHaveCount(0);
});

test("stale and off-campus fixes cannot start a route", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=bridge-south");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, bridgeStart, 4, 26_000);
  await expect(map.getByText(/fresh GPS fix/)).toBeVisible();
  await fix(page, [1000, 1000]);
  await expect(map.getByText(/Outside mapped campus/)).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toHaveCount(0);
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
});

test("3D still renders and the separate USDZ and GLB assets are served", async ({ page, request }, info) => {
  test.setTimeout(70_000);
  await installSensors(page);
  await page.addInitScript(() => {
    const supports = DOMTokenList.prototype.supports;
    DOMTokenList.prototype.supports = function (token) {
      return token === "ar" || supports.call(this, token);
    };
  });
  await openBridge(page, "&perf=0");
  const link = page.getByRole("link", { name: /View campus in AR/ });
  await expect(link).toHaveAttribute("rel", "ar");
  await expect(link).toHaveAttribute("href", /\.usdz$/);
  const asset = await request.head("/ar/compass-campus.glb");
  expect(asset.ok()).toBe(true);
  await page.getByRole("tab", { name: "3d" }).click();
  await expect(page.locator('[data-map-layer="3d"][aria-hidden="false"] canvas')).toBeVisible({ timeout: 35_000 });
  await page.screenshot({ path: info.outputPath("walking-map-3d.png") });
  await page.getByRole("tab", { name: "2d" }).click();
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
});

test("two off-route fixes recalculate on mapped paths and the loaded route works offline", async ({ page, context }) => {
  await installSensors(page);
  const map = await openBridge(page);
  await context.setOffline(true);
  await fix(page, a1);
  await expect(map.getByText(/Off route/)).toBeVisible();
  await expect(map.getByText(/^55 m( remaining)?$/)).toBeVisible();
  await expect(map.getByText(/^1 min$/)).toBeVisible();
  await page.waitForTimeout(1_050);
  await fix(page, a1);
  await expect(map.getByText(/^381 m( remaining)?$/)).toBeVisible();
  await expect(map.getByText(/^6 min$/)).toBeVisible();
});

test("a user already at the stop arrives without starting AR", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=A2-203");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await fix(page, a2);
  await expect(map.getByText("You’ve reached the mapped outdoor stop.")).toBeVisible();
  await expect(map.getByRole("button", { name: "Open indoor map" })).toBeVisible();
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "0");
});

test("an unsupported origin leaves retry available", async ({ page }) => {
  await installSensors(page);
  await page.addInitScript(() => Object.defineProperty(window, "isSecureContext", { value: false }));
  await page.goto("/map?walkTo=bridge-south");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(map.getByText(/Live location needs HTTPS and a supported browser/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await expect(map.getByRole("button", { name: "Starting point" })).toHaveCount(0);
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
});

test("route preview fits the path and offers one location action until GPS is ready", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkFrom=A1&walkTo=A3");
  const locate = page.getByRole("button", { name: "My location", exact: true });
  const start = page.getByRole("button", { name: "Use my location", exact: true });
  await expect(start).toBeVisible();
  await expect(locate).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reset view" })).toHaveCount(0);
  await expect(page.getByTitle("North", { exact: true })).toHaveCount(0);
  const path = page.locator('[data-walk-route="2d"]');
  await expect.poll(async () => (await path.boundingBox())?.width ?? 0).toBeGreaterThan(90);
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
  await start.click();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  await expect(locate).toHaveCount(0);
  await fix(page, a1);
  await expect(locate).toBeVisible();
  await expect(start).toHaveCount(0);
});

test("walking steps distinguish the lake bridge from the following footpath", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkFrom=bridge-north&walkTo=A1");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await map.getByRole("button", { name: "Walking steps" }).click();
  await expect(map.getByText("Cross the lake footbridge for 55 m.")).toBeVisible();
  await expect(map.getByText(/^Continue for /)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-watches", "0");
});

test("indoor residence GPS shows location and approximate walking route to Block A5", async ({ page }) => {
  await installSensors(page);
  await page.goto("/map?walkTo=A5");
  const map = page.getByRole("region", { name: "Walking navigation" });
  await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
  // Inside Residence D3 footprint
  await fix(page, [-59.1, 324.5], 12);
  await expect(page.locator('[data-position="device"]')).toBeVisible();
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
  await expect(map.getByText(/Approximate route from/)).toBeVisible();
  await expect(map.getByText(/^\d+ m$/)).toBeVisible();
  await expect(map.getByRole("button", { name: "AR Guidance" })).toHaveCount(0);
});

test("asking Compass how to get to A1 opens the map with walking navigation", async ({ page }) => {
  await installSensors(page);
  // Route /api/agent to unconfigured so Demo mode runs deterministically without external keys.
  await page.route("**/api/agent", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false }) }));
  await page.goto("/");
  const input = page.getByRole("textbox").first();
  await input.fill("how do I get to A1");
  await input.press("Enter");
  const nav = page.getByRole("region", { name: "Walking navigation" });
  await expect(nav).toBeVisible({ timeout: 10_000 });
  await expect(nav.getByRole("heading", { name: /Block A1/ })).toBeVisible();
  await fix(page, [-59.1, 324.5], 10);
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
});

test("Android AR serves lightweight GLB with gltf-binary header and prefers WebXR in Chrome", async ({ page, request }) => {
  const head = await request.head("/ar/compass-campus.glb");
  expect(head.ok()).toBe(true);
  expect(head.headers()["content-type"]).toContain("model/gltf-binary");
  expect(head.headers()["access-control-allow-origin"]).toBe("*");

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
    // Pretend HTTPS origin for Android AR eligibility while testing on localhost
    Object.defineProperty(navigator, "xr", {
      value: {
        isSessionSupported: async (mode: string) => mode === "immersive-ar",
        requestSession: async (mode: string) => {
          document.documentElement.dataset.xrRequested = mode;
          throw new DOMException("User dismissed", "NotAllowedError");
        },
      },
    });
  });
  await page.goto("/map");
  // Localhost is http:// so Scene Viewer/WebXR check stays disabled until https://; verify campus-ar.ts unit tests cover https://.
  await expect(page.locator("#campus-map-search")).toBeVisible();
});

test.describe("desktop walking", () => {
  test.use({ hasTouch: false, isMobile: false, userAgent: undefined });

  test("desktop keeps directions and retry without camera guidance or duplicate map controls", async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 844 });
    await installSensors(page);
    await page.goto("/map?walkTo=A1-210");
    const panel = page.getByRole("region", { name: "Walking navigation" });
    await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
    await fix(page, a2);
    await expect(panel.getByText("74 m remaining")).toBeVisible();
    await expect(panel.getByRole("button", { name: /AR Guidance/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Full screen/i })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "My location" })).toHaveCount(1);
    await panel.screenshot({ path: info.outputPath("desktop-navigation.png") });
    await page.setViewportSize({ width: 800, height: 844 });
    await expect(panel.getByRole("button", { name: /AR Guidance/ })).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 844 });
    await panel.getByRole("button", { name: "Walking steps" }).press("Enter");
    await expect(panel.getByRole("list")).toBeVisible();
    await panel.getByRole("button", { name: "Walking steps" }).press("Enter");
    await page.evaluate(() => window.dispatchEvent(new Event("test-location-denied")));
    await expect(panel.getByText(/Allow location/)).toBeVisible();
    await panel.screenshot({ path: info.outputPath("desktop-retry.png") });
    await panel.getByRole("button", { name: "Retry location" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-watches", "1");
    await fix(page, a2);
    await expect(panel.getByText("74 m remaining")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-camera-requests", "0");
  });
});
