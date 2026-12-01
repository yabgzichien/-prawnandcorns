import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, data: "fictional_demo" }),
    }),
  );
});

test("P0.2 daily briefing prioritises today's commitments, explains why, and updates when plans change", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });

  const briefing = page.getByRole("region", { name: "Daily briefing" });
  await expect(briefing).toBeVisible();
  await expect(briefing.getByText("ENG1101 Lecture", { exact: true })).toBeVisible();
  await expect(briefing.getByText("Lab 6: Loops & Arrays", { exact: true })).toBeVisible();
  await briefing.getByRole("button", { name: "Details", exact: true }).click();
  await expect(briefing).toContainText("2 active classes today");
  await expect(briefing).toContainText("1 cancelled");
  await expect(briefing).toContainText("urgent deadline");
  await expect(briefing).toContainText("160 min");
  await expect(briefing).toContainText("Leave by");

  await expect(briefing).toContainText("Additional deadlines");
  await expect(briefing).toContainText("Class changes");
  await expect(briefing).toContainText("MAT1101 Tutorial");

  await briefing.getByRole("button", { name: "View today's plan" }).click();
  const cal = page.getByRole("region", { name: "Master calendar" });
  await expect(cal.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");

  // Upstream Calendar Detail Popup coexists cleanly after switching from Daily Briefing
  await cal.getByRole("button", { name: /^Class: ENG1101 Lecture/ }).click();
  const popup = page.getByRole("dialog", { name: /^Class: ENG1101 Lecture/ });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole("link", { name: /Open in Timetable/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
});

test("P0.1 multi-turn contextual memory preserves constraints and clears on New chat", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });

  // Turn 1: D6 lunch
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("Can I go to D6 for lunch before my next class?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByLabel("Smart gap planner").last()).toBeVisible({ timeout: 15000 });
  await expect(assistant.getByLabel("Smart gap planner").last()).toContainText("Lunch at D6 Cafeteria");

  // Turn 2: LY3 instead
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What if I go to LY3 instead?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const ly3Card = assistant.getByLabel("Smart gap planner").last();
  await expect(ly3Card).toContainText("Lunch at LY3 Cafeteria", { timeout: 15000 });
  await expect(assistant.getByLabel("Active conversation context")).toContainText("To LY3");

  // Turn 3: Only 30 minutes
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What if I only have 30 minutes?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const thirtyCard = assistant.getByLabel("Smart gap planner").last();
  await expect(thirtyCard).toContainText("30 minutes free", { timeout: 15000 });
  await expect(thirtyCard).toContainText("Lunch at LY3 Cafeteria");

  // Turn 4: Ordinal second option
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("Tell me more about the second option");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant).toContainText("Option 2:", { timeout: 15000 });

  // New chat clears history & active context
  await assistant.getByRole("button", { name: "New chat" }).click();
  await expect(assistant.getByLabel("Active conversation context")).toHaveCount(0);
  await expect(assistant.getByRole("heading", { name: /What's next/ })).toBeVisible();
});

test("P0.3 + cross-feature integration: briefing -> club event what-if -> leave earlier -> alternative study -> confirm & undo", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });

  // 1. Daily Briefing surfaces Lab 6 and offers Ask Compass
  const briefing = page.getByRole("region", { name: "Daily briefing" });
  await expect(briefing).toContainText("Lab 6: Loops & Arrays");
  await briefing.getByRole("button", { name: "Details", exact: true }).click();
  await briefing.getByRole("button", { name: "Open assistant" }).click();

  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  await expect(assistant).toBeVisible();

  // 2. Ask about attending club event tonight
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What if I attend the club event tonight?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const sim1 = assistant.getByLabel("What-if simulation").last();
  await expect(sim1).toBeVisible({ timeout: 15000 });
  await expect(sim1).toContainText("Current plan");
  await expect(sim1).toContainText("Hypothetical plan");
  await expect(sim1).toContainText("220 min free");

  // 3. Follow-up: What if I leave the event earlier?
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What if I leave the event earlier?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const sim2 = assistant.getByLabel("What-if simulation").last();
  await expect(sim2).toContainText("280 min free", { timeout: 15000 });

  // 4. Adjust duration interactively in the card with zero API calls
  await sim2.getByRole("button", { name: "30 min", exact: true }).click();
  await expect(sim2).toContainText("310 min free");

  // Saved schedule is still untouched before explicit confirmation
  const readSaved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));
  expect((await readSaved()).personalEvents ?? []).toHaveLength(0);
  expect((await readSaved()).studySessions ?? []).toHaveLength(0);

  // 5. Select recommended alternative study slot, review proposed changes, and confirm
  await sim2.getByRole("checkbox").first().check();
  await sim2.getByRole("button", { name: "Apply hypothetical plan" }).click();
  const confirmBox = sim2.getByLabel("Confirm hypothetical changes");
  await expect(confirmBox).toBeVisible();
  await expect(confirmBox).toContainText("Add to calendar: Club event");
  await expect(confirmBox).toContainText("Schedule study session: Lab 6: Loops & Arrays");
  await confirmBox.getByRole("button", { name: "Confirm & save" }).click();

  await expect(sim2).toContainText("Saved in this browser");
  const afterSave = await readSaved();
  expect(afterSave.personalEvents).toHaveLength(1);
  expect(afterSave.studySessions).toHaveLength(1);

  // Undo restores original schedule cleanly
  await sim2.getByRole("button", { name: "Undo", exact: true }).click();
  const afterUndo = await readSaved();
  expect(afterUndo.personalEvents).toHaveLength(0);
  expect(afterUndo.studySessions).toHaveLength(0);
});

test("Gemini failure falls back gracefully and P0 UI fits narrow 375px mobile viewport", async ({ page }) => {
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }) });
    } else {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Service unavailable" }) });
    }
  });
  await page.route("**/api/briefing", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }) });
    } else {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Unavailable" }) });
    }
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "networkidle" });

  const briefing = page.getByRole("region", { name: "Daily briefing" });
  await briefing.getByRole("button", { name: "Details", exact: true }).click();
  await expect(briefing).toContainText("Deterministic brief");
  expect(await briefing.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

  await page.getByRole("button", { name: "Ask Compass" }).click();
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What if I spend one hour at D6?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();

  await expect(assistant).toContainText("Offline demo mode", { timeout: 15000 });
  const simCard = assistant.getByLabel("What-if simulation").last();
  await expect(simCard).toBeVisible();
  expect(await simCard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

for (const width of [1440, 375]) {
  test(`Daily briefing fits at ${width}px with Details open and closed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/briefing", (route) => route.fulfill({ json: { configured: false } }));
    await page.goto("/");
    const paper = page.getByRole("region", { name: "Daily briefing" });
    const toggle = paper.getByRole("button", { name: "Details", exact: true });
    const assistant = paper.getByRole("button", { name: "Open assistant" });
    await expect(assistant).toBeHidden();
    const collapsed = await paper.boundingBox();
    for (const expanded of [true, false]) {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", String(expanded));
      await expect(assistant).toBeVisible({ visible: expanded });
      const layout = await paper.evaluate((el) => ({
        height: el.clientHeight,
        fits: el.scrollWidth <= el.clientWidth + 1,
        rows: new Set(Array.from(el.querySelectorAll(".briefing-facts > div"), (item) => item.getBoundingClientRect().top)).size,
      }));
      expect(layout.fits).toBe(true);
      expect(layout.rows).toBe(1);
      if (expanded) {
        expect(layout.height).toBeGreaterThan(collapsed!.height);
        const columns = paper.locator(".briefing-detail-columns > section");
        const left = await columns.first().boundingBox();
        const right = await columns.last().boundingBox();
        if (width === 1440) expect(right!.y).toBe(left!.y);
        else expect(right!.y).toBeGreaterThanOrEqual(left!.y + left!.height);
        await paper.getByText("Why these suggestions?", { exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(paper.getByText("Deterministic brief", { exact: true })).toBeVisible();
      }
    }
  });
}
