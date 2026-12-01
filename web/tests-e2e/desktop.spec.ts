import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

test("desktop dashboard and keyboard assistant access work", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("textbox", { name: "Message Compass" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Compass assistant" })).toBeHidden();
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
  const models = assistant.getByRole("combobox", { name: "Gemini model" });
  await expect(models).toBeHidden();
  await assistant.getByText("Assistant settings", { exact: true }).click();
  await expect(models).toHaveValue("gemini-2.5-flash");
  await models.selectOption("gemini-4-hydrogen");
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What is due tomorrow?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByText("Fictional demo answer.")).toBeVisible();
  expect(requested).toEqual(["gemini-4-hydrogen"]);

  await models.selectOption("gemini-2.5-flash");
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What about next week?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByText("What about next week?")).toBeVisible();
  expect(requested).toEqual(["gemini-4-hydrogen", "gemini-2.5-flash"]);
});

test("default desktop widgets and calendar remain outside the assistant", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Master calendar" })).toBeVisible();
  for (const id of ["attention", "alerts", "plans"]) await expect(page.locator(`[data-widget="${id}"]`)).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Compass assistant" })).toHaveCount(0);
});

test("desktop sidebar expands, collapses and adapts to mobile", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  for (const width of [1024,1280,1600]) {
    await page.setViewportSize({ width, height: 900 });
    const sidebar = page.locator(".app-sidebar");
    await expect(sidebar).toBeVisible();
    const control = sidebar.getByRole("button", { name: /sidebar/ });
    if (await control.getAttribute("aria-expanded") === "false") await control.click();
    await expect(control).toHaveAttribute("aria-expanded","true");
    await expect.poll(async () => (await page.locator("main").boundingBox())!.x - (await sidebar.boundingBox())!.width).toBeGreaterThan(0);
    await control.click();
    await expect(control).toHaveAttribute("aria-expanded","false");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width:390,height:844 });
  await expect(page.locator(".app-sidebar")).toBeHidden();
  await expect(page.locator(".compass-bottom-nav")).toBeVisible();
});

test("calendar, chat, customization and navigation", async ({page}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Plan a break",exact:true}).click();
  await expect(page.getByLabel("Smart gap planner")).toBeVisible();
  await page.getByRole("button", { name: "Close assistant" }).click();
  await page.getByText("Month",{exact:true}).first().click();
  await expect(page.getByRole("button",{name:"Next month"})).toBeVisible();
  await page.getByRole("button",{name:"Customise",exact:true}).click();
  await page.getByRole("switch",{name:"Show My plans"}).click();
  await page.getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.locator('[data-widget="plans"]')).toHaveCount(0);
  await page.getByRole("link",{name:"Student hub",exact:true}).click();
  await expect(page.getByRole("link",{name:"Student hub",exact:true})).toHaveAttribute("aria-current","page");
});
