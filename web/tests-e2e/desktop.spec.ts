import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

test("desktop dashboard and keyboard assistant access work", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("textbox", { name: "Message Compass" })).toBeFocused();
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  await expect(assistant).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(assistant).toBeHidden();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(1280);
  expect(errors).toEqual([]);
});

test("invalid cross-origin requests do not access the Gemini endpoint", async ({ request }) => {
  const response = await request.post("/api/agent", {
    data: JSON.stringify({ prompt: "Hello" }),
    headers: { "Content-Type": "application/json", Origin: "http://untrusted.example" },
  });
  expect(response.status()).toBe(403);
});

test("Gemini model chooser sends only the selected allowlisted model", async ({ page }) => {
  const requested: string[] = [];
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }) });
      return;
    }
    const body = route.request().postDataJSON() as { model?: string };
    requested.push(body.model ?? "missing");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      mode: "gemini", model: body.model, text: "Fictional demo answer.", tools: [], cards: [], saved: false,
    }) });
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  await expect(assistant).toBeVisible();
  const settings = assistant.getByTitle("Assistant settings", { exact: true });
  const models = assistant.getByRole("combobox", { name: "Model" });
  await expect(models).toBeHidden();
  await settings.click();
  await expect(models).toBeVisible();
  await expect(models).toHaveValue("gemini-2.5-flash");
  await models.selectOption("gemini-4-hydrogen");
  await settings.click();
  await expect(models).toBeHidden();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What is due tomorrow?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByText("Fictional demo answer.")).toBeVisible();
  expect(requested).toEqual(["gemini-4-hydrogen"]);

  await settings.click();
  await models.selectOption("gemini-2.5-flash");
  await settings.click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What about next week?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByText("What about next week?")).toBeVisible();
  expect(requested).toEqual(["gemini-4-hydrogen", "gemini-2.5-flash"]);
});

test("desktop Today shows the briefing above the expandable calendar and opens chat on demand", async ({ page }) => {
  await page.goto("/");
  const briefing = page.getByRole("heading", { name: "Daily briefing" });
  const calendar = page.locator('[data-widget="calendar"]');
  await expect(briefing).toBeVisible();
  await expect(calendar).toBeVisible();
  expect((await calendar.boundingBox())!.y).toBeGreaterThan((await briefing.boundingBox())!.y);
  await expect(calendar).toHaveJSProperty("open", false);
  await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Compass assistant" })).toBeVisible();
});

test("Today reflows across desktop widths and the calendar toggles by keyboard", async ({ page }) => {
  await page.goto("/");
  const calendar = page.locator('[data-widget="calendar"]');
  const toggle = calendar.locator(":scope > summary");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(calendar).toHaveJSProperty("open", true);
  for (const width of [1024, 1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(calendar.getByText("Month", { exact: true })).toBeVisible();
    await expect.poll(() => calendar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => calendar.locator("[data-duration]").evaluateAll(labels =>
      labels.every(label => label.getBoundingClientRect().bottom <= label.parentElement!.getBoundingClientRect().bottom + 1)
    )).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await toggle.press("Space");
  await expect(calendar).toHaveJSProperty("open", false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page).toHaveURL(/\/today$/);
  await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Message Compass" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("calendar, chat and navigation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Smart Breaks/ }).click();
  await expect(page.getByRole("dialog", { name: "Smart Breaks" })).toBeVisible();
  await page.keyboard.press("Escape");
  const calendar = page.locator('[data-widget="calendar"]');
  await calendar.locator(":scope > summary").click();
  await calendar.getByText("Month", { exact: true }).click();
  await expect(calendar.getByRole("button", { name: "Next month" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Student hub", exact: true })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Campus tools" }).getByRole("button", { name: "Timetable" }).click();
  await expect(page.locator('[data-tool-page="timetable"]')).toBeVisible();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
});
