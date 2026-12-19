import { expect, test } from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.route("**/api/briefing", route => route.fulfill({json:{configured:false,mode:"offline"}}));
  await page.route("**/api/agent", route => route.fulfill({json:{configured:false,mode:"offline"}}));
});

for (const [width,height] of [[1280,720],[1440,900],[1920,1080],[1024,600]]) {
  test("desktop consent and timetable " + width, async ({page},info) => {
    await page.setViewportSize({width,height});
    await page.addInitScript(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["recovery-monday-makeup"])));
    await page.goto("/");
    await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
    const input = page.getByRole("textbox",{name:"Message Compass"});
    await input.fill("周一下午两点上哪节课？");
    await input.press("Enter");
    const latest = page.locator("[data-agent-response]").last();
    await expect(latest).toContainText("A4-105");
    const source = latest.getByLabel("Campus data sources");
    await source.locator("summary").focus();
    await page.keyboard.press("Enter");
    const sync = source.getByRole("button",{name:"Connect Academic Centre"});
    await sync.click();
    const sheet = page.getByRole("dialog",{name:"Connect Academic Centre"});
    await sheet.getByText("How your data is handled").click();
    const cancel = sheet.getByRole("button",{name:"Not now"});
    await page.screenshot({path:info.outputPath("consent-"+width+".png")});
    await expect(cancel).toBeInViewport({ratio:1, timeout:1500});
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(sync).toBeFocused();
    await page.keyboard.press("Enter");
    await sheet.getByRole("button",{name:"Continue"}).click();
    await expect(latest).toContainText("应上：ENG1101");
    await expect(latest).toContainText("已取消：MAT1101");
    await expect(sheet).toHaveCount(0);
    await expect(latest.locator(".compass-agent-bubble")).toBeInViewport({ratio:1});
    await page.screenshot({path:info.outputPath("answer-"+width+".png")});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
test("desktop reminder", async ({page},info) => {
  await page.setViewportSize({width:1366,height:768});
  await page.goto("/assignments");
  await page.getByRole("button",{name:/Lab 6/}).click();
  const button = page.getByRole("button",{name:"Remind me to submit"});
  await button.click();
  const dialog = page.getByRole("dialog",{name:"Submission reminder"});
  await expect(dialog.getByText("In 30 minutes")).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath("reminder.png")});
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await button.click();
  await dialog.getByText("In 30 minutes").click();
  await expect(page.getByRole("button",{name:/Reminder: .*MYT/})).toBeVisible();
  const launcher = await page.getByRole("button",{name:"Ask Compass",exact:true}).boundingBox();
  const due = await page.getByRole("button",{name:/Quiz 3/}).locator(".tnum").boundingBox();
  expect(due!.x + due!.width).toBeLessThan(launcher!.x);
  await page.screenshot({path:info.outputPath("saved.png")});
});
