import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const origin = process.env.TEAMS_URL;
const folder = "evidence/cloud/";
const browser = await chromium.launch({
  headless: true,
});
const real = process.argv.includes("--live");
const limit = Number(process.argv.at(-1)) || 0;
let calls = 0;
const responses = [];
try {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    ...(real
      ? { recordVideo: { dir: folder, size: { width: 1366, height: 768 } } }
      : {}),
  });
  const shot = (name) => p.screenshot({ path: folder + name + ".png" });
  p.on("pageerror", (e) => console.log("page error", e.name));
  p.on("response", async (r) => {
    if (r.url() === origin + "/api/teams" && r.request().method() === "POST")
      console.log("API status", r.status());
  });
  await p.route("**/api/teams", async (route) => {
    const req = route.request();
    assert.equal(req.url(), origin + "/api/teams");
    if (req.method() !== "POST")
      return route.continue();
    if (!real) {
      const saved = JSON.parse(readFileSync(folder + "turns.json", "utf8"));
      if (!saved[calls]) {
        await click("Stop all");
        return route.abort();
      }
      return route.fulfill({ json: saved[calls++] });
    }
    if (calls >= limit) {
      await click("Stop all");
      return route.abort();
    }
    calls++;
    const response = await route.fetch({ timeout: 52000, maxRedirects: 0 });
    if (response.ok()) {
      responses.push(await response.json());
      writeFileSync(folder + "turns.json", JSON.stringify(responses));
    }
    await route.fulfill({ response });
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(origin + "/teams", { waitUntil: "domcontentloaded" });
  assert.equal(new URL(p.url()).origin, origin);
  await p
    .getByRole("button", { name: "Open Project group" })
    .waitFor({ timeout: 15000 });
  await p.waitForLoadState("networkidle");
  await shot("group");
  const box = p.getByLabel("Message", { exact: true });
  await box.fill(
    "@everyone Our demo room closes in 15 minutes. Plan a 90-second campus map demo. Ask Ryan to check one risk, then have Maya challenge it.",
  );
  await click("Send");
  await p
    .locator("article")
    .nth(1)
    .waitFor({ timeout: 55000 })
    .catch(() => {});
  await p
    .getByRole("button", { name: /^Stop / }).first()
    .waitFor({ state: "hidden", timeout: 160000 });
  await shot("conversation");
  console.log(
    "turns",
    calls,
    "messages",
    await p.locator("article").count(),
    "status",
    await p.locator(".status").innerText(),
  );
  assert((await p.locator("article").count()) >= 3);

  await click("Reply to Alex message 2");
  await box.fill("@");
  await shot("reply");
  await p.locator(".choices button").nth(2).click();
  assert.equal(await box.inputValue(), "@Ryan ");
  await click("Cancel reply");
  await box.fill("");
  await click("Search messages");
  await p.getByLabel("Search this group").fill("90-second");
  await shot("search");
  await click("Close search");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  await shot("phone");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Open chats");
  await shot("members");
  await click("Mention Alex");
  await p.emulateMedia({ colorScheme: "dark" });
  await shot("night");
  assert.equal(
    await p.evaluate(() => localStorage.getItem("compass.teams.v1")),
    null,
  );
  p.on("dialog", (d) => d.accept());
  await click("Leave demo");
  await p.getByRole("button", {name:"Prepare team message"}).waitFor();
  await p.close();
  console.log("PASS");
} finally {
  console.log(real ? "live turns" : "replayed turns", calls);
  await browser.close();
}
