import { test, expect } from "@playwright/test";

for (const width of [1280, 390]) test("mail preview and one-time disclosure " + width, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 844 });
  const sent: unknown[] = [];
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({json:{configured:true, provider:"gemini"}});
    sent.push(route.request().postDataJSON());
    return route.fulfill({json:{available:true, summaries:["Club on Friday"]}});
  });
  await page.addInitScript(() => localStorage.setItem("compass:custom-mail:v1", JSON.stringify([
    {id:"custom-1-abc", date:"2026-11-23T13:45:00+08:00", from:"Demo lecturer", subject:"Club session",body:"Friday at 15:00. person@example.invalid"},
    {id:"custom-2-xyz", date:"2026-11-23T12:45:00+08:00", from:"Demo office", subject:"Other",body:"Unrelated message"}
  ])));
  await page.goto("/demo/mail");
  await page.getByRole("option", { name: /Club session/ }).click();
  const preview = page.getByRole("button", { name: "Preview for AI" });
  await preview.click();
  const allow = page.getByRole("button", { name: "Allow one AI analysis" });
  await expect(allow).toBeVisible();
  await expect(page.getByText("Friday at 15:00. [email]",{exact:false})).toBeVisible();
  await page.getByRole("button", {name: "Cancel",exact:true}).click();
  expect(sent).toHaveLength(0);
  await preview.click();
  await allow.scrollIntoViewIfNeeded();
  await page.screenshot({path: info.outputPath("preview.png")});
  await allow.click();
  await expect(page.getByText(/Unverified AI notes/)).toBeVisible();
  expect(sent).toEqual([{kind:"mail-preview",provider:"gemini",consent:true,subject:"Club session",body:"Friday at 15:00. [email]"}]);
  await expect(allow).toHaveCount(0);
});
