import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false, data: "fictional_demo" }) }));
});

test("gap planner computes a demo gap and shows actual executed tool results", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("I have 45 minutes free, can I eat at D6?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const card = assistant.getByLabel("Smart gap planner");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(card.getByText("45 minutes free")).toBeVisible();
  await expect(card.getByRole("button", { name: /Lunch at D6 Cafeteria/ })).toBeVisible();
  await card.getByText("How this was estimated").click();
  await expect(card.getByText(/Walking estimates use campus footprint/)).toBeVisible();
  const trace = assistant.getByRole("button", { name: /Execution trace: 2 tool calls completed/ });
  await expect(trace).toBeVisible();
  if (await trace.getAttribute("aria-expanded") === "false") await trace.click();
  await expect(assistant.getByLabel("Actual tool execution results")).toContainText("evaluate_smart_gap");
  await expect(assistant.getByLabel("Actual tool execution results")).toContainText("45 free minutes");
});

test("recovery proposes a move and only changes browser plans on approval", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("intelligence-seeded")) return;
    const key = "xmum-compass:v1";
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    data.studySessions = [{ id: "recovery-test", taskId: "a1", title: "Lab 6", start: "2026-11-23T16:00:00+08:00", end: "2026-11-23T17:00:00+08:00" }];
    localStorage.setItem(key, JSON.stringify(data));
    sessionStorage.setItem("intelligence-seeded", "1");
  });
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("Help me recover my day and resolve schedule conflicts");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const card = assistant.getByLabel("Adaptive day recovery");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(card.getByText(/1 affected commitments. 1 proposed study moves/)).toBeVisible();
  const readStart = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions[0].start);
  expect(await readStart()).toBe("2026-11-23T16:00:00+08:00");
  await card.getByRole("button", { name: /Approve selected/ }).click();
  await expect(card.getByText(/Saved in this browser/)).toBeVisible();
  expect(await readStart()).not.toBe("2026-11-23T16:00:00+08:00");
  await card.getByRole("button", { name: "Undo", exact: true }).click();
  expect(await readStart()).toBe("2026-11-23T16:00:00+08:00");
});

test("a presenter triggers a fictional make-up class and the agent recovers the saved plan", async ({ page, context }) => {
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Connect", exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Allow" }).click();
    await expect(page.getByText("Connected", { exact: true })).toHaveCount(i + 1);
  }
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("Help me plan my week");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("heading", { name: "Proposed study plan" })).toBeVisible();
  await assistant.getByRole("button", { name: "Confirm & save" }).click();
  await expect(assistant.getByText(/Study sessions confirmed and saved/)).toBeVisible();
  await page.keyboard.press("Escape");
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions);
  const before = await saved();
  const presenter = await context.newPage();
  await presenter.goto("/demo", { waitUntil: "networkidle" });
  await presenter.getByRole("listitem").filter({ hasText: "Add a Monday make-up class at 14:00" }).getByRole("button", { name: "Trigger" }).click();
  await expect(page.getByRole("status").filter({ hasText: /updates? from AC|updates? from Academic Centre/ })).toBeVisible({ timeout: 10000 });
  await page.keyboard.press("ControlOrMeta+k");
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("Recover my day");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const recovery = assistant.getByLabel("Adaptive day recovery").last();
  await expect(recovery).toBeVisible({ timeout: 15000 });
  await expect(recovery.getByText(/2 affected commitments. 2 proposed study moves/)).toBeVisible();
  expect(await saved()).toEqual(before);
  await recovery.getByRole("button", { name: "Approve selected (2)" }).click();
  await expect(recovery.getByText(/Saved in this browser/)).toBeVisible();
  expect(await saved()).not.toEqual(before);
  await recovery.getByRole("button", { name: "Undo", exact: true }).click();
  expect(await saved()).toEqual(before);
  await presenter.close();
});

test("gap card fits a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("I have 45 minutes free, can I eat at D6?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const card = assistant.getByLabel("Smart gap planner");
  await expect(card).toBeVisible({ timeout: 15000 });
  expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("assistant starts with four task shortcuts, opens Explore tools popover, and budget interaction updates fits", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const shortcuts = assistant.getByRole("group", { name: "Quick tasks" });
  await expect(shortcuts.getByRole("button")).toHaveCount(4);
  await assistant.getByRole("button", { name: "Explore tools" }).click();
  const explore = assistant.getByRole("region", { name: "Explore tools" });
  await expect(explore).toBeVisible();
  expect(await explore.getByRole("button").count()).toBeGreaterThan(8);
  await page.keyboard.press("Escape");
  await expect(explore).toBeHidden();
  await expect(assistant).toBeVisible();
  await shortcuts.getByRole("button", { name: "Plan a break" }).click();
  const card = assistant.getByLabel("Smart gap planner");
  await expect(card).toBeVisible({ timeout: 15000 });
  // The chat follows the end of a long answer, so bring the card's heading into view first.
  await card.getByText("45 minutes free").scrollIntoViewIfNeeded();
  await expect(card.getByText("45 minutes free")).toBeInViewport();
  await card.getByRole("button", { name: "60 min", exact: true }).click();
  await expect(card.getByText("60 minutes free")).toBeVisible();
  await expect(card.getByRole("button", { name: /Lunch at D6 Cafeteria.*Estimated fit/ })).toBeVisible();
  await card.getByRole("button", { name: "15 min", exact: true }).click();
  await expect(card.getByText("15 minutes free")).toBeVisible();
  await expect(card.getByRole("button", { name: /Lunch at D6 Cafeteria.*Too tight/ })).toBeVisible();
  await card.getByRole("button", { name: /Get a drink at D6/ }).click();
  await expect(card.getByRole("link", { name: "View on campus map" })).toBeVisible();
  await expect(assistant.getByRole("button", { name: /Execution trace:/ })).toHaveAttribute("aria-expanded", "false");
});

test("home quick actions are discoverable and desktop navigation is single-line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  // The quick tasks now sit in the inline assistant, and the primary navigation is in the header.
  const tasks = page.getByLabel("Compass assistant", { exact: true }).getByRole("group", { name: "Quick tasks" });
  const start = tasks.getByRole("button", { name: "Plan a break" });
  await expect(start).toBeInViewport();
  const nav = page.locator('header nav[aria-label="Primary"] a > span:last-child');
  expect(await nav.count()).toBeGreaterThan(0);
  for (const label of await nav.all()) {
    expect(await label.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    })).toBe(1);
  }
  await start.click();
  await expect(page.getByLabel("Compass assistant", { exact: true }).getByLabel("Smart gap planner")).toBeVisible({ timeout: 15000 });
});

test("gap map link shows the three-stop trip and estimated legs, not fictional directions", async ({page})=>{
  await page.goto("/");
  await page.getByLabel("Compass assistant",{exact:true}).getByRole("group",{name:"Quick tasks"}).getByRole("button",{name:"Plan a break"}).click();
  const card=page.getByLabel("Smart gap planner");
  await expect(card).toBeVisible({timeout:15000});
  await card.getByRole("link",{name:"View on campus map"}).click();
  const trip=page.getByRole("region",{name:"Campus trip preview"});
  await expect(trip).toBeVisible();
  await expect(trip).toContainText("A2-203");
  await expect(trip).toContainText("D6");
  await expect(trip).toContainText("A3-601");
  await expect(trip).toContainText("14m");
  await expect(trip).toContainText("13m");
  await expect(trip).toContainText("not verified walking directions");
  await trip.getByRole("button",{name:"Close trip preview"}).click();
  await expect(trip).toBeHidden();
});
