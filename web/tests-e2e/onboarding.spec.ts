import { test, expect, type Page } from "@playwright/test";

// A first visit: no saved onboarding answer. Every other spec starts with the answer set to done.
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 800 }, isMobile: false });

const flow = (page: Page) => page.getByRole("dialog", { name: "Welcome to XMUM Compass" });
const next = (page: Page, name: string | RegExp) => flow(page).getByRole("button", { name }).click();

/** Welcome, sign in, then the four story steps, ending on the connect step. */
async function walkToConnect(page: Page, name = "Sam Lee") {
  await page.goto("/", { waitUntil: "networkidle" });
  await next(page, /Explore Compass/);
  await flow(page).getByRole("textbox", { name: "Your name" }).fill(name);
  await next(page, "Continue");
  await next(page, "Show me my subjects");
  await next(page, "What I do outside class");
  await next(page, "Show me this week");
  await next(page, "Continue");
  await expect(flow(page).getByRole("heading", { name: "Choose campus services" })).toBeVisible();
}

test("first visit opens the welcome, says it is fictional, and has no field before sign-in", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const dialog = flow(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "XMUM Compass" })).toBeVisible();
  await expect(dialog.getByText(/simulated campus records/).first()).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
});

test("sign-in asks only for a name, prints it on the card, and tells the story", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await next(page, /Explore Compass/);
  const dialog = flow(page);
  await expect(dialog.getByRole("textbox")).toHaveCount(1);
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Continue" })).toBeDisabled();
  await dialog.getByRole("textbox", { name: "Your name" }).fill("Sam Lee");
  await expect(dialog.getByText("Sam Lee", { exact: true })).toBeVisible();
  await next(page, "Continue");

  await expect(dialog.getByRole("heading", { name: "Welcome, Sam Lee." })).toBeVisible();
  await expect(dialog.locator("[data-issued]").getByText("BSc Computer Science")).toBeVisible();
  await next(page, "Show me my subjects");
  await expect(dialog.getByText("Programming Fundamentals")).toBeVisible();
  await expect(dialog.getByText(/18 credit hours/)).toBeVisible();
  await next(page, "What I do outside class");
  await expect(dialog.getByText(/Event planner/).first()).toBeVisible();
  await expect(dialog.getByText("Running Club").first()).toBeVisible();
  await next(page, "Show me this week");
  await expect(dialog.getByRole("heading", { name: "This is your week" })).toBeVisible();
  await expect(dialog.getByRole("listitem").filter({ hasText: "Sunrise Lake Run" })).toBeVisible();

  // Back keeps the typed name.
  for (let i = 0; i < 4; i++) await dialog.getByRole("button", { name: "Back" }).click();
  await expect(dialog.getByRole("textbox", { name: "Your name" })).toHaveValue("Sam Lee");
});

test("the typed name reaches Today and survives a reload", async ({ page }) => {
  await walkToConnect(page);
  await expect(flow(page).getByText("Compass uses simulated campus records. Official university accounts cannot be linked yet.")).toBeVisible();
  await next(page, "Connect all four services");
  await next(page, "Done");
  await expect(flow(page)).toBeHidden();
  await expect(page.getByRole("heading", { name: /What.s next, Sam\?$/ })).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /What.s next, Sam\?$/ })).toBeVisible();
});

test("the demo name option keeps Alex", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await next(page, /Explore Compass/);
  await next(page, "Use Alex Tan");
  await expect(flow(page).getByRole("heading", { name: "Welcome, Alex Tan." })).toBeVisible();
});

test("Skip for now closes it, connects nothing and stays closed after a reload", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await next(page, "Skip for now");
  await expect(flow(page)).toBeHidden();
  await page.reload({ waitUntil: "networkidle" });
  await expect(flow(page)).toBeHidden();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await expect(page.getByText("Not connected", { exact: true })).toHaveCount(4);
});

test("Escape counts as skipping", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(flow(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(flow(page)).toBeHidden();
  await page.reload({ waitUntil: "networkidle" });
  await expect(flow(page)).toBeHidden();
});

test("Allow connects all four, shows what was read, and Done does not bring it back", async ({ page }) => {
  await walkToConnect(page);
  const dialog = flow(page);
  await expect(dialog.getByRole("checkbox")).toHaveCount(4);
  await next(page, "Connect all four services");
  await expect(dialog.getByRole("heading", { name: "Your workspace is ready" })).toBeVisible();
  await expect(dialog.getByText("Sync active", { exact: true })).toHaveCount(4);
  await next(page, "Done");
  await expect(dialog).toBeHidden();
  await page.reload({ waitUntil: "networkidle" });
  await expect(flow(page)).toBeHidden();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await expect(page.getByText("Sync active", { exact: true })).toHaveCount(4);
});

test("switching a row off leaves that system disconnected", async ({ page }) => {
  await walkToConnect(page);
  const dialog = flow(page);
  await dialog.getByRole("checkbox", { name: /Finance Office/ }).uncheck();
  await next(page, "Connect 3 services");
  await expect(dialog.getByRole("heading", { name: "Your workspace is ready" })).toBeVisible();
  await expect(dialog.getByText("Sync active", { exact: true })).toHaveCount(3);
  await expect(dialog.getByText("Not connected", { exact: true })).toHaveCount(1);
});

test("with every row off, Allow is unavailable and Skip still works", async ({ page }) => {
  await walkToConnect(page);
  const dialog = flow(page);
  for (const box of await dialog.getByRole("checkbox").all()) await box.uncheck();
  await expect(dialog.getByRole("button", { name: "Choose a service" })).toBeDisabled();
  await next(page, "Skip for now");
  await expect(dialog).toBeHidden();
});

test("blocked storage keeps the flow open with a message, never a success", async ({ page }) => {
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "compass:connections:v1") throw new Error("blocked");
      return real.call(this, key, value);
    };
  });
  await walkToConnect(page);
  const dialog = flow(page);
  await next(page, "Connect all four services");
  await expect(dialog.getByRole("alert")).toContainText("Could not save the connections");
  await expect(dialog.getByRole("heading", { name: "Choose campus services" })).toBeVisible();
});

test("Reset demo brings it back and forgets the name, and other pages never show it", async ({ page }) => {
  await walkToConnect(page);
  await next(page, "Skip for now");
  await expect(flow(page)).toBeHidden();
  await expect(page.getByRole("heading", { name: /What.s next, Sam\?$/ })).toBeVisible();
  await page.getByRole("button", { name: "Reset demo" }).first().click();
  await expect(flow(page)).toBeVisible();
  await next(page, "Skip for now");
  await expect(page.getByRole("heading", { name: /What.s next, Alex\?$/ })).toBeVisible();
  await page.goto("/demo", { waitUntil: "networkidle" });
  await expect(flow(page)).toHaveCount(0);

  await page.evaluate(() => localStorage.removeItem("compass:onboarding:v1"));
  await page.goto("/connections", { waitUntil: "networkidle" });
  await expect(flow(page)).toHaveCount(0);
  await page.goto("/demo", { waitUntil: "networkidle" });
  await expect(flow(page)).toHaveCount(0);
});

test("Meet Compass opens the assistant with a personalized first message", async ({ page }) => {
  await walkToConnect(page);
  await next(page, "Connect all four services");
  await next(page, "Meet Compass");
  await expect(page.locator('[aria-label="Compass assistant"]')).toBeVisible();
  const chat = page.locator('[aria-label="Compass assistant"]');
  await expect(chat.getByText(/Hi Sam, I.m Compass/)).toBeVisible();
  await expect(chat.getByText(/Needs attention:/)).toBeVisible();
  await expect(chat.getByText(/Next class:/)).toBeVisible();
  await expect(chat.getByRole("button", { name: "Plan my week", exact: true })).toBeVisible();
  await expect(chat.locator("[data-agent-response]")).toHaveCount(1);
  await expect(chat.locator("[data-chat-message-id]:not([data-agent-response])")).toHaveCount(0);
  // The assistant is a dialog on phones and an inline panel on desktop. Focus must stay in it, not return to a control behind it when the welcome finishes closing.
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[aria-label="Compass assistant"]') ? "Compass assistant" : null)).toBe("Compass assistant");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("compass:welcome-briefing:v1"))).toBe("delivered");
  await page.reload({ waitUntil: "networkidle" });
  await expect(chat.locator("[data-agent-response]")).toHaveCount(1);
  await expect(chat.getByText(/Hi Sam, I.m Compass/)).toBeVisible();

});

test("after Reset demo, Meet Compass still leaves focus in the assistant", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await next(page, "Skip for now");
  await expect(flow(page)).toBeHidden();
  await page.getByRole("button", { name: "Reset demo" }).first().click();
  await expect(flow(page)).toBeVisible();
  await walkToConnect(page);
  await next(page, "Connect all four services");
  await next(page, "Meet Compass");
  await expect(page.locator('[aria-label="Compass assistant"]')).toBeVisible();
  await page.waitForTimeout(1200);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[aria-label="Compass assistant"]') ? "Compass assistant" : null)).toBe("Compass assistant");
});

test("fits at 320 px with the buttons reachable on every step", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/", { waitUntil: "networkidle" });
  const fits = async (button: string | RegExp) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // The dialog clips its own content, so also check that the current step is no wider than the screen.
    const inner = await page.evaluate(() => Math.max(...[...document.querySelectorAll("dialog .overflow-y-auto")].map((el) => el.scrollWidth - window.innerWidth)));
    expect(inner).toBeLessThanOrEqual(0);
    await expect(flow(page).getByRole("button", { name: button })).toBeInViewport();
  };
  await fits(/Explore Compass/);
  await fits("Skip for now");
  await next(page, /Explore Compass/);
  await flow(page).getByRole("textbox", { name: "Your name" }).fill("A very long demo name for a narrow phone");
  await fits("Continue");
  await next(page, "Continue");
  await fits("Show me my subjects");
  await next(page, "Show me my subjects");
  await fits("What I do outside class");
  await next(page, "What I do outside class");
  await fits("Show me this week");
  await next(page, "Show me this week");
  await fits("Continue");
  await next(page, "Continue");
  await fits("Connect all four services");
  await fits("Skip for now");
});
