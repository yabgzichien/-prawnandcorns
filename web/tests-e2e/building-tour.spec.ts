import { expect, test } from "@playwright/test";
test.skip(process.env.TEST_LOCAL_TOUR !== "1", "Local panorama dev server required");
test.use({ channel: "chromium" });
for (const mode of ["desktop", "touch", "room"]) {
  test.describe(mode, () => {
    const mobile = mode === "touch";
    test.use({viewport:mobile ? {width:390,height:844} : {width:1366,height:850},hasTouch:mobile,isMobile:mobile});
    test("A3 location coverage", async ({page}, info) => {
      test.setTimeout(90000);
      const requests:string[] = [];
      await page.route("**/api/agent", r => {
        if (r.request().method() === "POST") requests.push(r.request().url());
        return r.fulfill({json:{configured:false}});
      });
      await page.route("**/api/briefing", r => r.fulfill({json:{configured:false}}));
      await page.goto("/");
      const code = mode === "room" ? "A3-601" : "A3";
      const input = page.getByRole("textbox",{name:mobile?"Message Compass":"Ask Compass"}).first();
      await input.fill(mode === "room" ? "how to go to a3-601" : "how to go to a3");
      if (mobile) await page.getByRole("button",{name:"Send",exact:true}).tap(); else await input.press("Enter");
      const card = page.getByRole("region",{name:"Directions to "+code,exact:true});
      await expect(card).toBeVisible({timeout:15000});
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(550);
      await page.screenshot({path:info.outputPath("answer.png")});
      expect(requests).toEqual([]);
      if (mode === "room") {
        await expect(card.getByText(/360°|View inside/)).toHaveCount(0);
        await expect(card.getByText("Navigate")).toHaveAttribute("href",/walkTo=A3-601/);
        return;
      }
      await card.getByText("Preview in 360°").click();
      const viewer = page.locator('iframe[title="XMUM panoramic tour"]');
      await expect(viewer).toHaveAttribute("src","/local-tour/viewer.html#A3");
      await expect(viewer.contentFrame().locator("#status")).toHaveAttribute("hidden","");
      await page.waitForTimeout(500);
      await page.screenshot({path:info.outputPath("entrance.png")});
      await page.getByRole("button",{name:"Back to chat"}).click();
      if (mobile) {
        await card.getByText("View inside").tap();
        await expect(page.getByRole("button",{name:"Back to the campus map"})).toBeVisible({timeout:15000});
      } else {
        await card.getByText("Navigate").click();
        await expect(page.getByRole("region",{name:"Walking navigation"})).toContainText("A3",{timeout:15000});
      }
    });
  });
}
