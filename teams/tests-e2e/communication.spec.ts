import { expect, test } from "@playwright/test";

test("mail guidance requires a clear request and preserves the answer in the draft", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/mail?dept=finance&need=I%20need%20help%20with%20my%20fees");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const guide = page.getByRole("region", { name: "Guided questions" });
  const draft = page.getByRole("region", { name: "Email draft" });
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("button", { name: "Review draft" })).toBeDisabled();
  await guide.getByLabel("What would you like the office to do?").fill("Confirm the amount due");
  await guide.getByRole("button", { name: "Review draft" }).click();
  await expect(draft.getByLabel("Message")).toHaveValue(/Could you please confirm the amount due\?/);
  await expect(draft.getByRole("button", { name: "Send email" })).toBeEnabled();
  await draft.getByLabel("Message").fill("Please confirm the amount due by [date].");
  await expect(draft.getByRole("button", { name: "Send email" })).toBeDisabled();
  await expect(draft.getByRole("link", { name: "Open in mail app" })).toHaveCount(0);
});

test("AskA clarifies symptoms and saves only reviewed details", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/helpdesk");
  await page.getByRole("textbox", { name: "Describe the problem" }).fill("The aircon is not working");
  await page.getByRole("button", { name: "Prepare ticket" }).click();
  const form = page.getByRole("dialog", { name: "Submit an AskA ticket" });
  await form.getByLabel("Block", { exact: true }).selectOption("D4");
  await form.getByLabel("Room number", { exact: true }).fill("305");
  await form.getByLabel("What exactly happens?").fill("Not cooling");
  await form.getByLabel("When did it start?").fill("22 November 2026");
  await form.getByRole("button", { name: "Review ticket" }).click();
  await expect(form.getByLabel("Description", { exact: true })).toHaveValue(/Observed issue: Not cooling/);
  await form.getByRole("button", { name: "Submit ticket" }).click();
  await expect(form).toBeHidden();
  const tickets = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").tickets);
  expect(tickets[0].description).toContain("staying in D4-305");
  expect(tickets[0].description).toContain("Observed issue: Not cooling");
  expect(tickets[0].description).not.toContain("I can let them in");
});
