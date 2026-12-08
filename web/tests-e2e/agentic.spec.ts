import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, colorScheme: "light" });

// No test here may reach a real model: the agent route says Gemini is not configured, and every test selects Demo.
test.beforeEach(async ({ page, context }) => {
  await context.addInitScript(() => {
    try { if (!sessionStorage.getItem("agentic-spec")) { localStorage.removeItem("xmum-compass:v1"); sessionStorage.setItem("agentic-spec", "1"); } } catch {}
  });
  await page.route("**/api/agent", (route) => route.request().method() === "GET"
    ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false, data: "fictional_demo" }) })
    : route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Gemini API key not configured." }) }));
});

const assistant = (page: Page) => page.getByLabel("Compass assistant", { exact: true });
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}")[k], key);

async function open(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  await assistant(page).getByTitle("Assistant settings", { exact: true }).click();
  await assistant(page).getByRole("button", { name: "Demo", exact: true }).click();
}
async function ask(page: Page, text: string) {
  await assistant(page).getByRole("textbox", { name: "Message Compass" }).fill(text);
  await assistant(page).getByRole("button", { name: "Send", exact: true }).click();
}

test("the assistant introduces itself and shows four things to try that run", async ({ page }) => {
  await open(page);
  await expect(assistant(page).getByRole("heading", { name: /What's next/ })).toBeVisible();
  await assistant(page).getByTitle("Assistant settings", { exact: true }).click();
  await assistant(page).getByRole("button", { name: "What can Compass do?" }).click();
  const abilities = assistant(page).getByRole("group", { name: "What Compass can do" });
  await expect(abilities.getByRole("button")).toHaveCount(4);
  await abilities.getByRole("button", { name: /Add to your calendar/ }).click();
  await expect(assistant(page).getByRole("textbox", { name: "Message Compass" })).toHaveValue("I have a meeting this Thursday from 3pm to 5pm");
  await assistant(page).getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant(page).getByLabel("New calendar entry")).toBeVisible({ timeout: 15000 });
  await expect(abilities).toBeHidden();
});

test("the intro does not scroll sideways at 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page);
  await assistant(page).getByTitle("Assistant settings", { exact: true }).click();
  await assistant(page).getByRole("button", { name: "What can Compass do?" }).click();
  await expect(assistant(page).getByRole("group", { name: "What Compass can do" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the Thursday request becomes a plan the student approves, and it differs from Plan my week", async ({ page }) => {
  await open(page);
  await ask(page, "I need to finish my part of the group presentation slides by Thursday. When should I work on it? I want time for badminton.");
  const card = assistant(page).getByLabel("Plan for a goal");
  await expect(card).toBeVisible({ timeout: 15000 });
  // no chat follow up: the card asks how long it will take and nothing is planned until that is chosen
  await expect(card.getByText("Choose how long it will take")).toBeVisible();
  expect((await stored(page, "goals")) ?? []).toHaveLength(0);
  await card.getByRole("button", { name: "3 hours", exact: true }).click();
  await expect(card.getByRole("button", { name: "Approve and save" })).toBeVisible();
  await expect(card.getByText("Study time planned", { exact: true })).toBeVisible();
  await expect(card.getByLabel("Deadline", { exact: true })).toBeHidden();
  await card.getByRole("button", { name: "Change duration or deadline" }).click();
  await expect(card.getByLabel("Deadline", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Hide plan settings" }).click();
  for (const summary of await card.getByText("Edit time & details", { exact: true }).all()) await summary.click();
  const starts = await card.locator('input[type="datetime-local"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(starts.length).toBeGreaterThanOrEqual(3); // the deadline field, then a start and an end for each session
  await card.getByText("How I decided").click();
  await expect(card.getByText(/Ran every session through the same checks/)).toBeVisible();
  expect((await stored(page, "studySessions")) ?? []).toHaveLength(0);
  await card.getByRole("button", { name: "Approve and save" }).click();
  await expect(card.getByRole("status")).toContainText("Saved in this browser");
  const goals = await stored(page, "goals");
  const sessions = await stored(page, "studySessions");
  expect(goals).toHaveLength(1);
  expect(goals[0]).toMatchObject({ effortMinutes: 180, deadline: "2026-11-26T18:00:00+08:00" });
  expect(sessions.length).toBeGreaterThan(0);
  for (const s of sessions) { expect(s.taskId).toBe(goals[0].id); expect(Date.parse(s.end)).toBeLessThanOrEqual(Date.parse("2026-11-26T15:00:00+08:00")); }
  await page.reload({ waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(assistant(page).getByLabel("Plan for a goal")).toContainText("Previously saved");
  await expect(assistant(page).getByRole("button", { name: "Approve and save" })).toHaveCount(0);
  expect(await stored(page, "goals")).toEqual(goals);
  expect(await stored(page, "studySessions")).toEqual(sessions);
});

test("remembering a routine changes the next plan, and nothing is saved until Save", async ({ page }) => {
  await open(page);
  await ask(page, "Remember that I play badminton on Tuesday and Thursday from 5 to 7pm");
  const pref = assistant(page).getByLabel("Routine to keep free");
  await expect(pref).toBeVisible({ timeout: 15000 });
  expect((await stored(page, "preferences"))?.protectedBlocks ?? []).toHaveLength(0);
  await pref.getByRole("button", { name: "Save routine" }).click();
  await expect(assistant(page).getByRole("status").filter({ hasText: "Saved in this browser: Badminton" })).toBeVisible();
  const saved = await stored(page, "preferences");
  expect(saved.protectedBlocks).toHaveLength(1);
  expect(saved.protectedBlocks[0]).toMatchObject({ days: [1, 3], start: "17:00", end: "19:00" });
  await ask(page, "I need 3 hours to finish my part of the group presentation slides by Thursday");
  const card = assistant(page).getByLabel("Plan for a goal").last();
  await expect(card.getByText(/Kept free: Badminton/)).toBeVisible({ timeout: 15000 });
});

test("a meeting that clashes is called a clash in the answer, with free times, and is not saved", async ({ page }) => {
  await open(page);
  await ask(page, "I have a meeting this Thursday from 2pm to 4pm");
  const card = assistant(page).getByLabel("New calendar entry");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(assistant(page).getByText(/clashes with CST1103 Lab/).first()).toBeVisible();
  const free = card.getByRole("group", { name: "Free times" }).getByRole("button");
  await expect(free).toHaveCount(3);
  await free.first().click();
  await expect(card.getByLabel("Starts")).not.toHaveValue("14:00");
  expect((await stored(page, "personalEvents")) ?? []).toHaveLength(0);
});

test("a committee question gets a verdict from numbers, and changing the hours changes the verdict", async ({ page }) => {
  await open(page);
  await ask(page, "Is it a good idea for me to become a committee member for Robotics Night on 3 December from 6pm to 9pm? Will it clash with my assignments?");
  const card = assistant(page).getByLabel("Commitment advice");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(card.getByText("Fits with trade-offs", { exact: true })).toBeVisible();
  await expect(card.getByText(/earlier the same day/).first()).toBeVisible();
  for (let i = 0; i < 24; i++) await card.getByRole("button", { name: "Half an hour more a week" }).click();
  await expect(card.getByText("Would overload you", { exact: true })).toBeVisible();
  await expect(card.getByText(/demo rules, not XMUM policy/).first()).toBeVisible();
});
