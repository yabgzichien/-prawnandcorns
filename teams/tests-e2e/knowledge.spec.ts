import { test, expect, type Page } from "@playwright/test";

async function ask(page: Page, question: string) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await dialog.getByTitle("Assistant settings", { exact: true }).click();
  await dialog.getByRole("button", { name: "Demo", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill(question);
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  return dialog;
}

test.describe("campus knowledge search", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

  test("a university question is answered from a public page with a numbered source", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const dialog = await ask(page, "how much is tuition for software engineering");
    const card = dialog.getByRole("region", { name: "Sources from public XMUM pages" });
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByText(/Here is what .* says \[1\]/)).toBeVisible();
    await expect(card.getByText(/Source 1:/)).toHaveCount(1);
    await expect(card.getByRole("link", { name: "Open the page" }).first()).toHaveAttribute("href", /^https:\/\/(www|sece)\.xmu\.edu\.my\//);
    await expect(card.getByText(/From public XMUM pages fetched on/)).toBeVisible();
    // The student's own fictional fees card must not answer a question about the university.
    await expect(dialog.getByText(/fictional demo account/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("an unrelated question still gets the usual help reply, not a guess", async ({ page }) => {
    const dialog = await ask(page, "how do I cook rice");
    await expect(dialog.getByText(/not sure how to help with that yet/)).toBeVisible({ timeout: 15000 });
    await expect(dialog.getByRole("region", { name: "Sources from public XMUM pages" })).toHaveCount(0);
  });

  test("the search route answers without an AI key and keeps page text inside the markers", async ({ request }) => {
    const off = await request.post("/api/knowledge/search", { data: { query: "what is the capital of france" } });
    expect(off.ok()).toBe(true);
    expect(await off.json()).toMatchObject({ coverage: "none", results: [] });
    const on = await (await request.post("/api/knowledge/search", { data: { query: "how do I apply for on campus accommodation" } })).json();
    expect(on.coverage).not.toBe("none");
    for (const r of on.results) expect(r.text.startsWith("<<<OUTSIDE SENDER TEXT")).toBe(true);
    expect((await request.post("/api/knowledge/search", { data: { query: "" } })).status()).toBe(400);
  });
});

test.describe("campus knowledge search on a narrow phone", () => {
  test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });

  test("the sources card fits at 320px", async ({ page }) => {
    const dialog = await ask(page, "what are the entry requirements for foundation in science");
    const card = dialog.getByRole("region", { name: "Sources from public XMUM pages" });
    await expect(card).toBeVisible({ timeout: 15000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await card.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  });
});
