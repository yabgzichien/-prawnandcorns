import { expect, test } from "@playwright/test";

test.skip(process.env.TEST_LOCAL_TOUR !== "1", "Local tour dev server required");
test.use({ channel: "chromium", viewport: {width: 1366, height: 850} });
test.beforeEach(async ({page}) => {
  await page.route("**/api/agent", r => r.fulfill({json:{configured:false}}));
  await page.route("**/api/briefing", r => r.fulfill({json:{configured:false}}));
});
for (const prompt of ["Where is my next class?", "我的下一堂课在哪里？"]) {
  test(prompt,async ({page}, info) => {
    await page.goto("/");
    const input = page.getByRole("textbox",{name:"Ask Compass"}).first();
    await input.fill(prompt);
    await input.press("Enter");
    const actions = page.getByRole("group",{name:"Directions for A3-601"}).last();
    await expect(actions).toBeVisible({timeout:12000});
    await actions.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({path:info.outputPath("chat.png")});
    await expect(actions.getByText(/Preview in 360°|View inside/)).toHaveCount(0);
    if (prompt.startsWith("Where")) {
      await page.getByRole("button",{name:"Show on map",exact:true}).first().click();
      await expect(page.getByText("Destination: A3-601")).toBeVisible({timeout:12000});
      await expect(page.getByRole("button",{name:/360°|View .*inside/i})).toHaveCount(0);
    } else {
      await actions.getByText("Navigate").click();
      await expect(page.getByRole("region",{name:"Walking navigation"})).toContainText("A3-601",{timeout:12000});
    }
  });
}
test.describe("Timetable",()=>{
  test.use({viewport:{width:360,height:800}, isMobile:true, hasTouch:true});
  test("day and week", async ({page},info)=>{
    await page.goto("/hub?section=timetable");
    const actions = page.getByRole("group",{name:"Directions for A3-601"});
    await actions.scrollIntoViewIfNeeded();
    await expect(page.getByLabel("Directions for A4-105")).toHaveCount(0);
    await page.waitForTimeout(600);
    await page.screenshot({path:info.outputPath("day.png")});
    await expect(actions.getByText("Navigate")).toBeVisible();
    await expect(actions.getByText(/Preview in 360°|View inside/)).toHaveCount(0);
    await page.getByRole("tab",{name:"Week",exact:true}).tap();
    await page.getByRole("button",{name:/A2-203/}).first().tap();
    const sheet = page.getByRole("dialog",{name:"Class location"});
    await expect(sheet.getByText("Preview in 360°")).toHaveCount(0);
    await sheet.getByText("View inside").tap();
    await expect(page.getByRole("button",{name:/^A2-203 Floor 2, Classroom 203/})).toBeVisible({timeout:12000});
  });
});
