import { openHomeChat } from "./open-home-chat";
import { expect, test, type Page } from "@playwright/test";

const chat = (page: Page) => page.locator('[aria-label="Compass assistant"]:visible');
const ask = async (page: Page, prompt: string) => {
  const input = chat(page).getByRole("textbox", { name: "Message Compass" });
  await input.fill(prompt);
  await input.press("Enter");
};
const snapshot = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));

test.use({ viewport: { width: 1280, height: 900 } });
test.beforeEach(async ({ context }) => {
  await context.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await context.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("A: a fictional campus update leads to an approval-gated repair", async ({ page, context }) => {
  await page.goto("/connections");
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Connect", exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Sync active", { exact: true })).toHaveCount(i + 1);
  }
  await page.goto("/");
  await openHomeChat(page);
  await ask(page, "Help me plan my week");
  await expect(chat(page).getByRole("heading", { name: "Proposed study plan" })).toBeVisible();
  await chat(page).getByRole("button", { name: "Confirm & save" }).click();
  await expect(chat(page).getByText(/Study sessions confirmed and saved/)).toBeVisible();
  const before = await snapshot(page);
  expect(before.studySessions).toHaveLength(3);
  const presenter = await context.newPage();
  await presenter.goto("/demo");
  await presenter.getByRole("listitem").filter({ hasText: /Extend the Lab 6 report deadline/ }).getByRole("button", { name: "Trigger" }).click();
  await expect(chat(page).getByText("I noticed a new campus update.", { exact: false })).toBeVisible({ timeout: 15000 });
  await expect(chat(page).getByText("Review my latest campus updates", { exact: true })).toHaveCount(0);
  // The review is a Ripple card: the impact first, then the suggested changes and one approval button.
  await expect(chat(page).getByText("Review the impact", { exact: true })).toBeVisible({ timeout: 15000 });
  expect((await snapshot(page)).studySessions).toEqual(before.studySessions);
  await chat(page).getByRole("button", { name: /^Approve 2 changes/ }).click();
  await expect(chat(page).getByRole("button", { name: "Undo", exact: true }).first()).toBeVisible();
  const after = await snapshot(page);
  expect(after.studySessions).not.toEqual(before.studySessions);
  expect(after.reminders).toHaveLength(1);
  await chat(page).getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(chat(page).getByRole("button", { name: /^Approve 2 changes/ })).toBeVisible();
  expect((await snapshot(page)).studySessions).toEqual(before.studySessions);
  await presenter.close();
});

test("B: a student reviews and simulates sending an email", async ({ page }) => {
  await page.goto("/");
  await openHomeChat(page);
  await ask(page, "Help me write an email to Academic Affairs asking for an assignment extension");
  const card = chat(page).getByRole("region", { name: "Guided questions" });
  await expect(card.getByText("Which module or assignment is affected?")).toBeVisible();
  await card.getByRole("textbox", { name: "Other answer" }).fill("CST1101 Assignment 1");
  await card.getByRole("button", { name: "Next" }).click();
  await card.getByRole("radio", { name: "Overlapping deadlines" }).check();
  await card.getByRole("button", { name: "Next" }).click();
  await card.locator('input[type="date"]').fill("2026-12-10");
  await card.getByRole("button", { name: "Review" }).click();
  await card.getByRole("button", { name: "Continue" }).click();
  await expect(chat(page).getByText("Not sent yet.", { exact: false })).toBeVisible();
  await expect(chat(page).locator("pre").filter({ hasText: "CST1101 Assignment 1" })).toContainText("December 10, 2026");
  const sent = () => page.evaluate(() => JSON.parse(localStorage.getItem("compass:sent-mail:v1") ?? "[]"));
  expect(await sent()).toHaveLength(0);
  await chat(page).getByRole("button", { name: "Send email" }).click();
  await expect(chat(page).getByText("Sent in the demo, not delivered anywhere")).toBeVisible();
  expect(await sent()).toHaveLength(1);
});

test("C: conversational next-class lookup opens the correct campus map", async ({ page }) => {
  await page.goto("/");
  await openHomeChat(page);
  await ask(page, "When is my next class?");
  // Show on map is a button that opens the campus map workspace with the room as the destination.
  const mapButton = chat(page).getByRole("button", { name: "Show on map" }).first();
  await expect(mapButton).toBeVisible({ timeout: 15000 });
  await expect(chat(page).getByText("A3-601", { exact: true }).first()).toBeVisible();
  await mapButton.click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByRole("heading", { name: "Campus map" })).toBeVisible();
  await expect(page.getByText("Destination: A3-601")).toBeVisible();
  await expect(page.getByText("A3-601, Lecture Hall 601")).toBeVisible();
});
