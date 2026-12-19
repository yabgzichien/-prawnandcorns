import { expect, test } from "@playwright/test";

test.skip(process.env.TEST_LOCAL_TOUR !== "1", "Local panoramic tour required");
test.use({ channel: "chromium" });
for (const [question, touch] of [["Where is D6 Cafeteria?", false], ["Where can I have lunch?", true]] as const) {
  test.describe(question, () => {
    test.use({ hasTouch:touch, isMobile:touch, viewport:touch ? {width:390,height:844} : {width:1366,height:850} });
    test("previews the cafeteria, enters GF and returns to the same response", async ({page}, info) => {
      test.setTimeout(90000);
      const requests: string[] = [];
      await page.route("**/api/agent", route => {
        if (route.request().method() === "POST") requests.push(route.request().url());
        return route.fulfill({json:{configured:false}});
      });
      await page.route("**/api/briefing", route => route.fulfill({json:{configured:false}}));
      await page.goto("/");
      const input = page.getByRole("textbox",{name:touch ? "Message Compass" : "Ask Compass"}).first();
      await input.fill(question);
      if (touch) await page.getByRole("button",{name:"Send",exact:true}).tap(); else await input.press("Enter");
      const preview = page.getByRole("button",{name:"Preview in 360°", exact:true});
      await expect(preview).toBeVisible({timeout:12000});
      await preview.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await page.screenshot({path:info.outputPath("answer.png")});
      if (touch) await preview.tap(); else await preview.click();
      const viewer = page.locator('iframe[title="XMUM panoramic tour"]');
      await expect(viewer).toHaveAttribute("src","/local-tour/viewer.html#CANTEEN");
      const front = viewer.contentFrame().locator('[data-to="1"]');
      await expect(front).toBeVisible();
      await page.waitForTimeout(500);
      await page.screenshot({path:info.outputPath("front.png")});
      await front.click();
      await expect(viewer.contentFrame().locator('[data-to="2"]')).toBeAttached();
      await page.getByRole("button",{name:"Back to chat"}).click();
      await expect(preview).toBeVisible();
      expect(requests).toEqual([]);
      await page.getByRole("button",{name:"Show on map",exact:true}).first().click();
      await expect(page.getByText("Destination: CANTEEN")).toBeVisible({timeout:15000});
    });
  });
}
