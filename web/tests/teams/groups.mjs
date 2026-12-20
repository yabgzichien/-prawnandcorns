import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const remote = process.argv.includes("--hosted");
const base = remote
  ? process.env.TEAMS_URL
  : "http://127.0.0.1:3788";
const dir = "evidence/" + (remote ? "groups-hosted" : "groups-local");
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  serviceWorkers:"block",
  viewport: { width: 1366, height: 820 },
  recordVideo: { dir, size: { width: 1366, height: 820 } },
});
const button = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => button(name).click();
const input = page.getByLabel("Message", { exact: true });
const screen = async (name) => {
  await page.waitForTimeout(280);
  await page.screenshot({ path: dir + "/" + name + ".png" });
};
const requests = [];
let failed = false,
  held = false;
const saved = ["@Ryan check the map.", "@Maya check timing.", "@Alex consider a backup.", "Use a screenshot."].map((text,i)=>({text,reply:i+1}));
page.setDefaultTimeout(14000);
page.on("pageerror", (e) => console.log(e.message));
await page.route("**/api/**", r=>r.request().method()==="POST"?r.fulfill({status:503,json:{}}):r.continue());
await page.route("**/api/teams", async (route) => {
  const req = route.request();
  assert.equal(req.url(), base + "/api/teams");
  if (req.method() === "GET")
    return route.continue();
  requests.push(req.postDataJSON());
  if (req.postDataJSON().history.at(-1).text === "hold")
    await new Promise((r) => setTimeout(r, 1200));
  const { task, history } = req.postDataJSON();
  const root = history.findLast((m) => m.from === "You").text;
  if (root === "hi") {
    if (task.name === "Mei") await page.waitForTimeout(850);
    return route.fulfill({json:{text:"Hi!",reply:task.target}});
  }
  if (root.includes("network test") && task.name === "Alex" && !failed) {
    failed = true;
    return route.fulfill({ status: 502, json: {} });
  }
  if (root.includes("stop test") && task.name === "Alex" && !held) {
    held = true;
    await new Promise((r) => setTimeout(r, 3000));
  }
  if (
    root.includes("only me") ||
    root.includes("network test") ||
    root.includes("stop test")
  ) {
    return route
      .fulfill({
        json: {
          reply: task.target,
          text: task.name + " answered. @Ryan",
          mention: "Ryan",
        },
      })
      .catch(() => {});
  }
  await route
    .fulfill({
      json: saved[requests.length - 1] || {
        text: "Understood.",
        reply: 1,
        mention: "NONE",
      },
    })
    .catch(() => {});
});
try {
  await page.goto(base + "/teams");

  await button("New chat").waitFor();
  await click("New chat");
  await page.getByLabel("Chat name").fill("Campus map pitch");
  for (const n of ["Alex", "Ryan", "Maya"]) await click("Select " + n);
  await screen("invite");
  await click("Create group");
  await click("Pin Campus map pitch");
  await input.fill(
    "@everyone Our demo room closes in 15 minutes. Plan a 90-second campus map demo. Ask Ryan to check one risk, then have Maya challenge it.",
  );
  await click("Send");
  await page.locator("article").nth(4).waitFor();
  await click("New chat");
  await page.getByLabel("Chat name").fill("Study plan");
  for (const n of ["Maya", "Ryan"]) await click("Select " + n);
  await click("Create group");
  await input.fill("@Alex hidden");
  await click("Send");
  assert.equal(requests.length, 4);
  await input.fill("draft for study");
  await click("Chat details");
  await page.getByLabel("Chat name").fill("Exam week");
  await click("Save changes");
  await click("Open Campus map pitch");
  await click("Reply to Alex message 2");
  await input.fill("@");
  await screen("mention");
  assert.equal(await page.locator(".choices button").count(), 4);
  await click("Open Exam week");
  assert.equal(await input.inputValue(), "draft for study");
  await input.fill("@everyone plan");
  await click("Send");
  await page.locator("article").nth(2).waitFor();
  assert.deepEqual(
    requests[4].team.map((a) => a.name),
    ["Maya", "Ryan"],
  );
  assert.equal(requests[4].history.length, 1);
  await click("Chat details");
  await click("Select Alex");
  await click("Save changes");
  await click("Chat with Ryan");
  await input.fill("hold");
  await click("Send");
  await page.waitForTimeout(150);
  await click("Open Campus map pitch");
  await page.waitForTimeout(1500);
  assert.equal(await page.locator("article").count(), 5);
  assert.equal(await input.inputValue(), "@");
  await click("Cancel reply");
  await input.fill("");
  await page.locator(".log").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await screen("chats");
  await click("Unpin Campus map pitch");
  await click("Pin Campus map pitch");
  await click("Chat with Ryan");
  assert.equal(await page.locator("article").count(), 1);
  await click("Open Exam week");
  await click("Chat details");
  assert.equal(
    await button("Select Alex").getAttribute("aria-pressed"),
    "true",
  );
  await click("Cancel");
  await click("Add agent");
  await page.getByLabel("Name", { exact: true }).fill("Kai");
  await page.getByLabel("Identity").fill("Pitch coach");
  await page.getByLabel("Work instructions").fill("Review the opening line.");
  await click("Save agent");
  await click("Chat details");
  await click("Select Kai");
  await click("Select Ryan");
  await click("Save changes");
  await click("Chat details");
  assert.equal(
    await button("Select Ryan").getAttribute("aria-pressed"),
    "false",
  );
  assert.equal(await button("Select Kai").getAttribute("aria-pressed"), "true");
  await click("Cancel");
  assert.equal(requests[5].task.name, "Ryan");
  assert(!JSON.stringify(requests[5].history).includes("demo room"));
  await click("Open Project group");
  const start = requests.length;
  await input.fill("@Alex only me");
  await click("Send");
  await page.locator("#msg2").waitFor();
  await page.waitForTimeout(200);
  assert.deepEqual(
    requests.slice(start).map((r) => r.task.name),
    ["Alex"],
  );
  await input.fill("@Alex @Maya @Alex network test");
  await click("Send");
  await page.locator("#msg5").waitFor();
  assert.deepEqual(
    requests.slice(start + 1).map((r) => r.task.name),
    ["Alex", "Maya"],
  );
  assert(!requests.at(-1).history.some((m) => m.issue));
  const sibling = await page.locator("#msg5").innerText();
  await screen("failed");
  await click("Retry Alex");
  await button("Retry Alex").waitFor({ state: "hidden" });
  assert.equal(requests.at(-1).task.name, "Alex");
  assert.equal(await page.locator("#msg5").innerText(), sibling);
  assert.equal(await page.locator("article").count(), 5);
  await input.fill("@Alex @Ryan @Maya stop test");
  await click("Send");
  await button("Stop all").waitFor();
  await screen("queue");
  assert.doesNotMatch(await page.locator("body").innerText(), /is typing|queued/i);
  await page.getByLabel("Reply controls").click();
  await button("Skip Maya").waitFor();
  await click("Stop Alex");
  await page.locator("#msg9").waitFor();
  await button("Retry Alex").waitFor();
  const siblings = await page.locator("#msg8,#msg9").allInnerTexts();
  assert.deepEqual(
    requests.slice(start + 4).map((r) => r.task.name),
    ["Alex", "Ryan", "Maya"],
  );
  await screen("stopped");
  await click("Retry Alex");
  await button("Retry Alex").waitFor({ state: "hidden" });
  assert.equal(await page.locator("article").count(), 9);
  assert.deepEqual(await page.locator("#msg8,#msg9").allInnerTexts(), siblings);
  assert.equal(requests.length, start + 8);
  await screen("recovered");
  await input.fill("@Maya @Alex hi");
  await click("Send");
  await page.locator("#msg12").waitFor();
  assert.deepEqual(requests.slice(start + 8).map(r => r.task.name), ["Maya", "Alex"]);
  assert(requests.slice(start + 8).every(r => r.last && !r.checks.length));
  await click("New chat");
  await page.getByLabel("Chat name").fill("Run team");
  for (const n of ["Aisha","Mei","Alex","Maya"]) await click("Select " + n);
  await click("Create group");
  const beforeGreeting = requests.length;
  await input.fill("hi");
  await click("Send");
  await page.getByLabel("Mei is responding").waitFor();
  await screen("greeting");
  await page.locator("#msg5").waitFor();
  await screen("alex");
  assert.deepEqual(requests.slice(beforeGreeting).map(r => r.task.name), ["Aisha","Mei","Alex","Maya"]);
  assert(requests.slice(beforeGreeting).every(r => r.last && !r.checks.length && r.task.target === 1));
  await click("Open Exam week");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Open chats");
  await screen("drawer");
  await click("Open Campus map pitch");
  await page.emulateMedia({ colorScheme: "dark" });
  await screen("mobile");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1366, height: 820 });
  await screen("dark");
  if (remote) {
    assert.equal(
      await page.evaluate(() => localStorage.getItem("compass.teams.v2")),
      null,
    );
    page.on("dialog", (d) => d.accept());
    await page.getByText("Session settings",{exact:true}).click();
    await click("Clear temporary chats");
    await button("Prepare team message").waitFor();
  } else {
    await page.reload();
    await button("Unpin Campus map pitch").waitFor();
    await button("Open Exam week").waitFor();
  }
  console.log("PASS", base, requests.length, "intercepted turns");
} catch (e) {
  await screen("failure");
  throw e;
} finally {
  await page.close();
  await browser.close();
}
