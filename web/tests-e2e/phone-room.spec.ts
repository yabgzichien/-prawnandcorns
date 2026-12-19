import { test, expect } from "@playwright/test";

// Needs the public Supabase values in the environment, so it skips where phone control is off.
test("a phone triggers the Proactive Agent walkthrough while the laptop stays on Compass", async ({ browser }) => {
  const laptop = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await laptop.goto("/demo", { waitUntil: "networkidle" });
  const link = laptop.getByRole("button", { name: "Link a phone" });
  test.skip(!(await link.count()), "phone control is not set up in this environment");
  await link.click();
  const room = (await laptop.evaluate(() => JSON.parse(localStorage.getItem("compass:room:v1") ?? "{}"))).room as string;

  await expect(laptop.getByRole("img", { name: /QR code for the phone link/ })).toBeVisible();
  await laptop.goto("/connections", { waitUntil: "networkidle" });
  await expect(laptop.getByRole("status").filter({ hasText: /Phone control.*live/ })).toBeVisible({ timeout: 20000 });
  await laptop.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await laptop.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(laptop.getByRole("region", { name: "Moodle" }).getByText(/Last read at/)).toBeVisible();

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await phone.goto(`/demo?room=${room}`, { waitUntil: "networkidle" });
  await expect(phone.getByText("Moodle: Ready")).toBeVisible({ timeout: 20000 });
  await phone.getByRole("button", { name: "Trigger new assignment" }).click();
  await expect.poll(() => laptop.evaluate(() => localStorage.getItem("compass:scenario-events:v1") ?? ""), { timeout: 20000 }).toContain("new-moodle-assignment");
});

test("scanning the QR code works even while the laptop is still on /demo", async ({ browser }) => {
  const laptop = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await laptop.goto("/connections", { waitUntil: "networkidle" });
  await laptop.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await laptop.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(laptop.getByRole("region", { name: "Moodle" }).getByText(/Last read at/)).toBeVisible();

  await laptop.goto("/demo", { waitUntil: "networkidle" });
  const link = laptop.getByRole("button", { name: "Link a phone" });
  test.skip(!(await link.count()), "phone control is not set up in this environment");
  await link.click();
  await expect(laptop.getByRole("status").filter({ hasText: /Phone control.*live/ })).toBeVisible({ timeout: 20000 });
  const room = (await laptop.evaluate(() => JSON.parse(localStorage.getItem("compass:room:v1") ?? "{}"))).room as string;

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await phone.goto(`/demo?room=${room}`, { waitUntil: "networkidle" });
  await expect(phone.getByText("Moodle: Ready")).toBeVisible({ timeout: 20000 });
  const trigger = phone.getByRole("button", { name: "Trigger new assignment" });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await expect.poll(() => laptop.evaluate(() => localStorage.getItem("compass:scenario-events:v1") ?? ""), { timeout: 20000 }).toContain("new-moodle-assignment");
});
