import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("assignment handoff restores referenced assignments", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Show my assignment deadlines");
  await input.press("Enter");
  await page.getByRole("button", { name: "Open Assignments" }).click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByRole("heading", { name: "Assignments", exact: true })).toBeVisible();
  await expect(page.getByText(/\d+ assignments? from your conversation/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("form", { name: "Academic assistant dock" })).toBeVisible();
  await page.getByRole("button", { name: "Show all assignments" }).click();
  await expect(page.getByText(/assignments? from your conversation/)).toHaveCount(0);
});

test("timetable opens the day from the conversation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Show my classes tomorrow");
  await input.press("Enter");
  await page.getByRole("button", { name: "Open timetable", exact: true }).first().click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByRole("heading", { name: "Timetable", exact: true })).toBeVisible();
  const day = await page.evaluate(() => {
    const tasks = JSON.parse(sessionStorage.getItem("compass:tasks:v2") ?? "[]");
    return tasks.find((t: { id: string }) => t.id === new URLSearchParams(location.search).get("task"))?.day;
  });
  expect(day).toBe(1);
  await expect(page.getByRole("tab", { name: /Tue/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("form", { name: "Academic assistant dock" })).toBeVisible();
});

test("map restores the selected campus destination", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Where is A3-601?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Show on map", exact: true }).first().click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByText("Destination: A3-601", { exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "Campus map assistant dock" })).toBeVisible();
  const dock = page.getByRole("form", { name: "Campus map assistant dock" });
  await dock.getByRole("textbox").fill("Which floor is this?");
  await dock.getByRole("button", { name: "Send task request" }).click();
  await expect(page.getByText(/A3-601 is in .*Floor 6/)).toBeVisible();
  await page.getByRole("button", { name: "Close assistant" }).click();
  await page.reload();
  await expect(page.getByText("Destination: A3-601", { exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "Campus map assistant dock" })).toBeVisible();
});
