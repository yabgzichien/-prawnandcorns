import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

for (const width of [390, 1280]) {
  test(`AskA workspace transfers ticket and shares the assistant at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const input = page.getByRole("textbox", { name: "Message Compass" });
    await input.fill("The aircon in D3-512 is leaking water since yesterday");
    await input.press("Enter");
    const card = page.getByRole("region", { name: "AskA ticket ready to review" });
    await expect(card).toBeVisible();
    const original = await card.locator("pre").textContent();
    await card.getByRole("button", { name: "Review and submit" }).click();
    await expect(page).toHaveURL(/\/workspace\?task=/);
    const ticket = page.getByRole("region", { name: "AskA ticket workspace" });
    await expect(ticket.getByLabel("Description")).toHaveValue(original!);
    await expect(ticket.getByLabel("Block", { exact: true })).toHaveValue("D3");
    await expect(ticket.getByLabel("Room number")).toHaveValue("512");
    const dock = page.getByRole("form", { name: "AskA assistant dock" });
    await dock.getByRole("textbox").fill("Change title to Aircon leak");
    await dock.getByRole("button", { name: "Send task request" }).click();
    await expect(page.getByText("I've prepared a ticket suggestion. Close the assistant to review and apply it. Nothing was submitted.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close assistant" }).click();
    const suggestion = ticket.getByRole("region", { name: "Suggested ticket change" });
    await expect(ticket.getByRole("button", { name: "Submit ticket" })).toBeDisabled();
    await suggestion.getByRole("button", { name: "Apply changes" }).click();
    await expect(ticket.getByLabel("Title", { exact: true })).toHaveValue("Aircon leak");
    await ticket.getByLabel("Room number").fill("305");
    await expect(ticket.getByRole("button", { name: "Submit ticket" })).toBeDisabled();
    await ticket.getByLabel("Room number").fill("512");
    await page.reload();
    await expect(ticket.getByLabel("Title", { exact: true })).toHaveValue("Aircon leak");
    await expect(ticket.getByLabel("Room number")).toHaveValue("512");
    await ticket.getByRole("button", { name: "Submit ticket" }).click();
    await expect(ticket.getByText(/Ticket T-\d+ saved in this browser/)).toBeVisible();
    await expect(ticket.getByRole("button", { name: "Submit ticket" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("Finance workspace offers guidance without making a payment", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("How much do I owe?");
  await input.press("Enter");
  await page.getByRole("button", { name: "Finance", exact: true }).and(page.locator("button:not(nav button)")).click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByText("Tuition outstanding", { exact: true })).toBeVisible();
  const dock = page.getByRole("form", { name: "Finance assistant dock" });
  await dock.getByRole("textbox").fill("Pay now");
  await dock.getByRole("button", { name: "Send task request" }).click();
  await expect(page.getByText(/No payment was made\./).last()).toBeVisible();
});
