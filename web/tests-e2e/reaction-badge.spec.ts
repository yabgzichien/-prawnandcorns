import { expect, test } from "@playwright/test";

for (const mobile of [false, true]) {
  test.describe(mobile ? "touch" : "desktop", () => {
    test.use({ viewport: mobile ? { width: 320, height: 780 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile });
    test("reaction sits on the AI reply and can be changed or removed", async ({ page }) => {
      const text = "These 4 fictional campus events are coming up as of the demo date, 23 November 2026:\n\n- **Club Fair**: 27 Nov, 15:00 to 18:00, Lakeside Walk\n- **Sunrise Lake Run**: 28 Nov, 07:00 to 09:00, Lakeside Walk\n- **Hack-day: Build in 6 hours**: 28 Nov, 09:00 to 15:00, A4-301\n- **Open-mic night**: 4 Dec, 19:30 to 22:00, B1 Hall";
      await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
      await page.route("**/api/agent", async route => {
        if (route.request().method() === "GET") {
          await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
          return;
        }
        await route.fulfill({ contentType: "application/x-ndjson", body: [
          { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
        ].map(event => JSON.stringify(event)).join("\n") + "\n" });
      });
      const ready = page.waitForResponse(r => r.url().endsWith("/api/agent") && r.request().method() === "GET");
      await page.goto("/");
      await ready;
      await page.keyboard.press("ControlOrMeta+k");
      const assistant = page.getByRole("complementary", { name: "Compass assistant" })
        .or(page.getByRole("dialog", { name: "Compass assistant" }));
      await assistant.getByTitle("Assistant settings", { exact: true }).click();
      await assistant.getByRole("button", { name: "AI", exact: true }).click();
      await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What is happening around the university this weekend?");
      await assistant.getByRole("button", { name: "Send", exact: true }).click();
      const response = assistant.locator("[data-agent-response]").last();
      const react = response.getByRole("button", { name: "React to response" });
      if (mobile) await react.tap();
      else { await react.focus(); await page.keyboard.press("Enter"); }
      const picker = response.getByRole("group", { name: "Choose reaction" });
      await picker.getByRole("button", { name: "React: Thumbs up" }).click();
      const change = response.getByRole("button", { name: "Change reaction: Thumbs up" });
      await expect(change).toBeVisible();
      if (!mobile) {
        await expect(change).toBeFocused();
        await change.blur();
        await page.mouse.move(1, 1);
        await expect(response.getByRole("button", { name: "Reply to message" })).toHaveCSS("opacity", "0");
      }
      await expect(change).toHaveCSS("opacity", "1");
      if (process.env.COMPASS_REACTION_SCREENSHOT_DIR) {
        await response.screenshot({ path: `${process.env.COMPASS_REACTION_SCREENSHOT_DIR}/${mobile ? "mobile" : "desktop"}.png` });
      }
      const bubble = (await response.locator(".compass-agent-bubble").boundingBox())!;
      const badge = (await change.locator(".compass-reaction-chip").boundingBox())!;
      const target = (await change.boundingBox())!;
      expect(badge.x).toBeGreaterThanOrEqual(bubble.x);
      expect(badge.x - bubble.x).toBeLessThanOrEqual(16);
      expect(badge.y).toBeLessThan(bubble.y + bubble.height);
      expect(badge.y + badge.height).toBeGreaterThan(bubble.y + bubble.height);
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
      if (mobile) await change.tap();
      else await change.click();
      await picker.getByRole("button", { name: "React: Heart" }).click();
      await response.getByRole("button", { name: "Change reaction: Heart" }).click();
      await picker.getByRole("button", { name: "Remove Heart reaction" }).click();
      await expect(react).toBeFocused();
      await expect(picker).toHaveCount(0);
    });
  });
}

test("reaction sits only on the selected AI reply segment", async ({ page }) => {
  const messageSegments = ["The Club Fair is at Lakeside Walk.", "The Open-mic night is in B1 Hall."];
  const text = messageSegments.join("\n\n");
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, messageSegments, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  const ready = page.waitForResponse(r => r.url().endsWith("/api/agent") && r.request().method() === "GET");
  await page.goto("/");
  await ready;
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("complementary", { name: "Compass assistant" })
    .or(page.getByRole("dialog", { name: "Compass assistant" }));
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "AI", exact: true }).click();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What is happening around the university this weekend?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const segments = assistant.locator("[data-chat-segment-id]");
  await expect(segments).toHaveCount(2);
  await segments.last().getByRole("button", { name: "React to response" }).click();
  await segments.last().getByRole("button", { name: "React: Thumbs up" }).click();
  await expect(segments.first().getByRole("button", { name: "Change reaction: Thumbs up" })).toHaveCount(0);
  const badge = await segments.last().getByRole("button", { name: "Change reaction: Thumbs up" }).locator(".compass-reaction-chip").boundingBox();
  const bubble = await segments.last().locator(":scope > div").first().boundingBox();
  expect(badge!.y).toBeLessThan(bubble!.y + bubble!.height);
  expect(badge!.y + badge!.height).toBeGreaterThan(bubble!.y + bubble!.height);
});
