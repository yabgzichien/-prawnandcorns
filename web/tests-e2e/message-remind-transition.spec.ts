import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(reducedMotion, () => {
    test.use({ reducedMotion, viewport: { width: 1120, height: 740 } });
    test("reminder choices keep the same open popover and save only after confirmation", async ({ page }) => {
      await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
      await page.route("**/api/agent", route => {
        if (route.request().method() === "GET") {
          return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
        }
        const text = "The library opens at 9 AM.";
        return route.fulfill({ contentType: "application/x-ndjson", body: [
          { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
        ].map(event => JSON.stringify(event)).join("\n") + "\n" });
      });
      await page.goto("/");
      await page.keyboard.press("ControlOrMeta+k");
      const chat = page.getByLabel("Compass assistant", { exact: true });
      await chat.getByRole("textbox", { name: "Message Compass" }).fill("When does the library open?");
      await chat.getByRole("button", { name: "Send", exact: true }).click();
      const answer = chat.locator("[data-agent-response]").last();
      const more = answer.getByRole("button", { name: "More actions for this response" });
      const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").reminders ?? []).length as number);
      const before = await saved();
      await more.focus();
      await page.keyboard.press("Enter");
      const panel = answer.locator("[data-message-more-menu]");
      await expect(panel).toBeVisible();
      const anchor = await panel.evaluate(node => {
        node.setAttribute("data-original-popover", "");
        node.addEventListener("beforetoggle", () => node.setAttribute("data-retoggled", ""), { once: true });
        const box = node as HTMLElement;
        return [box.style.top, box.style.bottom, box.style.left];
      });
      await panel.getByRole("button", { name: "Remind me", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(panel).toHaveAttribute("data-message-more-menu", "remind");
      await expect(panel).toHaveAttribute("data-original-popover", "");
      await expect(panel).not.toHaveAttribute("data-retoggled");
      expect(await panel.evaluate((node: HTMLElement) => [node.style.top, node.style.bottom, node.style.left])).toEqual(anchor);
      expect(await saved()).toBe(before);
      await expect(panel.getByRole("button", { name: "Remind me about this" })).toBeFocused();
      if (reducedMotion === "reduce") expect(await panel.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
      await page.keyboard.press("Escape");
      await expect(panel.getByRole("button", { name: "Remind me", exact: true })).toBeFocused();
      await expect(panel).not.toHaveAttribute("data-retoggled");
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(more).toBeFocused();

      await page.keyboard.press("Enter");
      await panel.getByRole("button", { name: "Remind me", exact: true }).click();
      await panel.getByRole("button", { name: "Tomorrow at 9 AM" }).click();
      await expect.poll(saved).toBe(before + 1);
      await expect(panel).toHaveCount(0);
    });
  });
}
