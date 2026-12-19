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

test("desktop Today puts the briefing beside the assistant and the calendar below it", async ({ page }) => {
  // Today is the Daily briefing and the Master calendar beside the inline assistant (the summary cards were retired).
  await page.goto("/");
  const chat = (await page.getByRole("complementary", { name: "Compass assistant" }).boundingBox())!;
  const briefing = (await page.getByRole("region", { name: "Daily briefing" }).boundingBox())!;
  const calendar = (await page.getByRole("region", { name: "Master calendar" }).boundingBox())!;
  expect(chat.x + chat.width).toBeLessThan(briefing.x);
  expect(calendar.y).toBeGreaterThanOrEqual(briefing.y + briefing.height);
});

test("Today reflows during dragging and supports keyboard resize and reset", async ({ page }) => {
  await page.goto("/");
  const divider = page.getByRole("separator", { name: "Ask Compass width" });
  const chat = page.locator("#today-chat");
  const dashboard = page.locator(".home-view");
  const calendar = page.locator('[data-widget="calendar"]');
  for (const width of [1024, 1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(divider).toBeVisible();
    const initial = (await chat.boundingBox())!.width;
    const handle = (await divider.boundingBox())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 80);
    await page.mouse.down();
    for (const x of [width / 2, width - 5]) {
      await page.mouse.move(x, handle.y + 80, { steps: 8 });
      expect((await chat.boundingBox())!.width).toBeGreaterThan(initial);
      expect((await dashboard.boundingBox())!.width).toBeGreaterThanOrEqual(479);
      await expect.poll(() => calendar.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await expect.poll(() => calendar.locator("[data-duration]").evaluateAll(labels =>
        labels.every(label => label.getBoundingClientRect().bottom <= label.parentElement!.getBoundingClientRect().bottom + 1)
      )).toBe(true);
    }
    await page.mouse.up();
    await divider.focus();
    await page.keyboard.press("Home");
    await expect.poll(async () => (await chat.boundingBox())!.width).toBe(304);
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await chat.boundingBox())!.width).toBe(320);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await chat.boundingBox())!.width).toBe(initial);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(divider).toBeHidden(); // on phones the root is the chat alone; Today is its own tab
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("calendar, chat and navigation", async ({page}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Plan a break",exact:true}).click();
  await expect(page.getByLabel("Smart gap planner")).toBeVisible();
  await page.getByText("Month",{exact:true}).first().click();
  await expect(page.getByRole("button",{name:"Next month"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Student hub",exact:true})).toHaveCount(0);
  // mid-conversation, the campus tools are in Explore tools
  await page.getByRole("button",{name:"Add attachments or tools"}).click();
  await page.getByRole("button",{name:"Explore tools",exact:true}).click();
  await page.getByRole("region",{name:"Explore tools"}).getByRole("button",{name:/^Timetable/}).click();
  await expect(page.locator('[data-tool-page="timetable"]')).toBeVisible();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
});
