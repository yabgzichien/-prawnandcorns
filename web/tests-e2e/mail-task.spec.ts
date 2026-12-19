import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

for (const width of [390, 1280]) {
  test(`chat transfers exact email and applies a contextual edit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const input = page.getByRole("textbox", { name: "Message Compass" });
    await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
    await input.press("Enter");
    await expect(page.getByRole("button", { name: "Review email", exact: true })).toBeVisible();
    const original = await page.locator("pre").filter({ hasText: "CST1101" }).textContent();
    await page.getByRole("button", { name: "Review email", exact: true }).click();
    await expect(page).toHaveURL(/\/mail\?task=/);
    const draft = page.getByRole("region", { name: "Email draft" });
    await expect(draft.getByLabel("Message")).toHaveValue(original!);
    await expect(draft.getByText("Academic Affairs Office", { exact: true })).toBeVisible();
    const dock = page.getByRole("form", { name: "Email assistant dock" });
    await expect(dock).toBeVisible();
    await dock.getByRole("textbox").fill("Change subject to Assignment extension request");
    await dock.getByRole("button", { name: "Send email editing request" }).click();
    await expect(page.getByText("I've prepared a suggested edit. Close the assistant to review and apply it in your email workspace. Nothing has been sent.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close assistant" }).click();
    const proposal = page.getByRole("region", { name: "Suggested email change" });
    await expect(proposal).toBeVisible();
    await expect(draft.getByLabel("Subject")).not.toHaveValue("Assignment extension request");
    await expect(draft.getByRole("button", { name: "Send email" })).toBeDisabled();
    await proposal.getByRole("button", { name: "Apply changes" }).click();
    await expect(draft.getByLabel("Subject")).toHaveValue("Assignment extension request");
    await expect(draft.getByLabel("Message")).toHaveValue(original!);
    await expect(draft.getByRole("button", { name: "Send email" })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "Back to Compass" }).click();
    if (width >= 1024) await openHomeChat(page);
    await expect(page.getByText("Change subject to Assignment extension request", { exact: true })).toBeVisible();
  });
}

test("reload restores the edited draft but does not retain AI consent", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  await input.press("Enter");
  await page.getByRole("button", { name: "Review email", exact: true }).click();
  const draft = page.getByRole("region", { name: "Email draft" });
  await draft.getByLabel("Subject").fill("My saved subject");
  await draft.getByRole("checkbox", { name: /Enable AI wording/ }).check();
  await page.reload();
  await expect(draft.getByLabel("Subject")).toHaveValue("My saved subject");
  await expect(draft.getByRole("checkbox", { name: /Enable AI wording/ })).not.toBeChecked();
  await expect(page.getByRole("form", { name: "Email assistant dock" })).toBeVisible();
});

test("AI wording uses the edited draft, proposes rather than applies, and does not trap campus queries", async ({ page }) => {
  await page.unroute("**/api/agent");
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
    return route.fulfill({ json: { mode: "gemini", model: "gemini-2.5-flash", text: "Your class schedule is available.", cards: [] } });
  });
  await page.route("**/api/communication-review", async route => {
    const input = route.request().postDataJSON();
    expect(input.instruction).toBe("Rewrite in a more natural style");
    expect(input.body).toContain("CST1101");
    expect(input.subject).toBe("My current subject");
    await route.fulfill({ json: { source: "ai", issues: [], questions: [], suggestion: { subject: input.subject, body: input.body.replace("Thank you for your help.", "Thank you for considering my request.") } } });
  });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await openHomeChat(page);
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  await input.press("Enter");
  await page.getByRole("button", { name: "Review email", exact: true }).click();
  const draft = page.getByRole("region", { name: "Email draft" });
  await draft.getByLabel("Subject").fill("My current subject");
  await draft.getByRole("checkbox", { name: /Enable AI wording/ }).check();
  const dock = page.getByRole("form", { name: "Email assistant dock" });
  await dock.getByRole("textbox").fill("Rewrite in a more natural style");
  await dock.getByRole("button", { name: "Send email editing request" }).click();
  await expect(page.getByText("I've prepared a suggested edit. Close the assistant to review and apply it in your email workspace. Nothing has been sent.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close assistant" }).click();
  const proposal = page.getByRole("region", { name: "Suggested email change" });
  await expect(proposal).toBeVisible();
  await expect(draft.getByLabel("Message")).not.toHaveValue(/Thank you for considering my request/);
  await proposal.getByRole("button", { name: "Apply changes" }).click();
  await expect(draft.getByLabel("Message")).toHaveValue(/Thank you for considering my request/);
  await dock.getByRole("textbox").fill("Show my classes today");
  await dock.getByRole("button", { name: "Send email editing request" }).click();
  await expect(page.getByLabel("Compass assistant",{exact:true})).toContainText(/ENG1101.*16:00.*A3-601/);
});
