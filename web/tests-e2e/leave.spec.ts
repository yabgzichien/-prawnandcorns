import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false, data: "fictional_demo" }) }));
});

async function ask(page: import("@playwright/test").Page, text: string) {
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill(text);
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  return assistant;
}

test("a sick message gets a leave slip, not an email, and needs proof before it can be confirmed", async ({ page }) => {
  const assistant = await ask(page, "I cannot attend class to day because I am sick, help me apply for a sick leave");
  await expect(assistant.getByRole("checkbox",{name:"File the leave slip"})).toBeChecked();
  await expect(assistant.getByText(/Covers 2 classes/)).toBeVisible();
  await expect(assistant.getByRole("button",{name:/Approve all/})).toBeDisabled();
  await expect(assistant.getByLabel("Draft email")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").leaveSlips ?? [])).toEqual([]);
});

test("an explicit sick leave application requires proof and saves only after approval", async ({page}) => {
  const assistant = await ask(page, "Apply for sick leave today because of flu");
  const card = assistant.getByLabel("Leave slip, not confirmed");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(assistant.getByLabel("Draft email")).toHaveCount(0);
  await expect(card.getByRole("radio", { name: "Sick" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByLabel("Reason for absence")).toHaveValue(/Apply for sick leave today because of flu/);
  // Monday 23 Nov in the demo: two classes count and the cancelled tutorial is shown as already cancelled
  await expect(card.getByText("Already cancelled")).toBeVisible();
  await expect(card.getByText("2 classes covered by this slip", { exact: false })).toBeVisible();
  // no proof yet: confirming is refused and nothing is saved
  await card.getByRole("button", { name: "Confirm leave slip" }).click();
  await expect(card.getByRole("alert")).toContainText("medical certificate");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").leaveSlips ?? [])).toEqual([]);

  await card.locator("#leave-proof").setInputFiles({ name: "mc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
  await expect(card.getByText(/mc\.pdf/)).toBeVisible();
  await card.getByRole("button", { name: "Confirm leave slip" }).click();
  await expect(assistant.getByLabel("Leave slip confirmed")).toContainText("Leave slip LV-1001 saved in this browser");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").leaveSlips);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ id: "LV-1001", reason: "sick", start: "2026-11-23", end: "2026-11-23" });
  await page.goto("/helpdesk");
  const list = page.getByLabel("My leave slips");
  await expect(list).toContainText("LV-1001");
  await expect(list).toContainText("mc.pdf");
});

test("a death in the family changes the proof asked for and the dates change the classes listed", async ({ page }) => {
  const assistant = await ask(page, "My grandmother passed away, I need leave from Tuesday for 2 days");
  const card = assistant.getByLabel("Leave slip, not confirmed");
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(card.getByRole("radio", { name: "Death of a close relative" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByText("Proof: Supporting document", { exact: true })).toBeVisible();
  // Tuesday and Wednesday: MAT1101 and CST1103 on Tuesday, CST1101 and GEN1201 on Wednesday, nothing from Monday or Thursday
  await expect(card.getByRole("listitem").filter({ hasText: "MAT1101" })).toHaveCount(1);
  await expect(card.getByRole("listitem").filter({ hasText: "GEN1201" })).toHaveCount(1);
  await expect(card.getByRole("listitem").filter({ hasText: "ENG1101" })).toHaveCount(0);
  await expect(card.getByText("4 classes covered by this slip", { exact: false })).toBeVisible();
});

test("a lecturer who is absent is not a leave request", async ({ page }) => {
  const assistant = await ask(page, "Dr Lim is absent today, is my class still on?");
  await expect(assistant.getByText("Leave is filed on the university's leave page")).toHaveCount(0);
  await expect(assistant.getByLabel("Leave slip, not confirmed")).toHaveCount(0);
});
