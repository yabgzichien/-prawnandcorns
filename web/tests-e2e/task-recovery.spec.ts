import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("resume an edited email after visiting another task and reloading the same chat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  await input.press("Enter");
  await page.getByRole("button", { name: "Review email", exact: true }).click();
  await expect(page).toHaveURL(/\/mail\?task=/);
  const originalUrl = page.url();
  await page.getByLabel("Subject", { exact: true }).fill("My unfinished draft");
  await page.getByRole("link", { name: "Back to Compass" }).click();
  await expect(page).toHaveURL(/\/$/);
  await openHomeChat(page);
  await input.fill("How much do I owe?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Finance", exact: true }).and(page.locator("button:not(nav button)")).click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await page.getByRole("link", { name: "Back to Compass" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await openHomeChat(page);
  const resume = page.getByText("Resume tasks (2)", { exact: true });
  await expect(resume).toBeVisible();
  await resume.click();
  await page.getByRole("link", { name: "My unfinished draft" }).click();
  await expect(page).toHaveURL(originalUrl);
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("My unfinished draft");
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem("compass:tasks:v2") ?? "[]"));
  expect(saved).toHaveLength(2);
  expect(saved.map((t: {kind: string}) => t.kind).sort()).toEqual(["email", "finance"]);
  await page.getByRole("link", { name: "Back to Compass" }).click();
  await expect(page).toHaveURL(/\/$/);
  await openHomeChat(page);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.getByText(/Resume tasks? \(/)).toHaveCount(0);
});

test("temporary chat drafts are not written to tab storage", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  await page.getByRole("button", { name: "Temporary chat", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  await input.press("Enter");
  await page.getByRole("button", { name: "Review email", exact: true }).click();
  await expect(page.getByRole("region", { name: "Email draft" })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem("compass:tasks:v2") ?? "[]"));
  expect(saved).toHaveLength(0);
  await page.reload();
  await expect(page.getByText(/This draft is no longer available/)).toBeVisible();
});
