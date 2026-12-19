import { expect, test, type Page } from "@playwright/test";

async function ask(page: Page, prompt: string) {
  const input = page.getByRole("textbox",{name:"Message Compass"});
  await input.fill(prompt);
  await input.press("Enter");
}
const latest = (page:Page) => page.locator("[data-agent-response]").last();

test.beforeEach(async ({page}) => {
  await page.route("**/api/briefing", route => route.fulfill({json:{configured:false,mode:"offline"}}));
  await page.route("**/api/agent", route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({json:{configured:true, model:"gemini-2.5-flash", data:"fictional_demo"}});
  });
});

test("decline, reopen, resume a bilingual follow-up and show one correction", async ({page},info) => {
  await page.setViewportSize({width:1280,height:980});
  await page.addInitScript(() => localStorage.setItem("compass:scenario-events:v1",JSON.stringify(["recovery-monday-makeup"])));
  await page.goto("/");
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  await ask(page,"What classes do I have today?");
  const response = latest(page);
  await expect(response).toContainText("A4-105");
  await response.locator("summary").first().click();
  await response.getByRole("button",{name:"Not now"}).click();
  await ask(page,"那下午两点呢？");
  await expect(response).toContainText("这个时段没有要上的课");
  await expect(response).toContainText("Connect later");
  await expect(page.getByRole("dialog",{name:/Connect/})).toHaveCount(0);
  await response.locator("summary").first().click();
  await response.getByRole("button",{name:"查看同步选项"}).click();
  const sheet = page.getByRole("dialog",{name:"Connect Academic Centre"});
  await expect(sheet).toContainText("simulated campus records");
  await sheet.screenshot({path:info.outputPath("consent.png")});
  await sheet.getByRole("button",{name:"Continue"}).click();
  await expect(response).toContainText("已更新");
  await expect(response).toContainText("应上：ENG1101");
  await expect(response).toContainText("已取消：MAT1101");
  await expect(response.getByRole("listitem").filter({hasText:"A1-210"})).toHaveCount(1);
  await response.screenshot({path:info.outputPath("resumed.png")});
  await ask(page,"Are you sure?");
  await expect(response).toContainText("Attend ENG1101");
  await expect(page.locator(".compass-agent-bubble").filter({hasText:"已更新"})).toHaveCount(1);
});

test("automatic retry keeps saved coursework and updates only the changed answer", async ({page},info) => {
  await page.addInitScript(() => localStorage.setItem("compass:connections:v1", JSON.stringify({moodle:{token:"demo-test",connectedAt:"2026-11-23T13:20:00+08:00"}})));
  await page.goto("/");
  const sync = () => page.evaluate(() => JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").snapshot?.asOf?.moodle);
  await expect.poll(sync).toEqual([]);
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  await ask(page,"When is Lab 6 due?");
  const response = latest(page);
  await expect(response).toContainText("23 Nov");
  await page.evaluate(() => {
    localStorage.setItem("compass:scenario-events:v1",JSON.stringify(["moodle-outage","extend-lab6-deadline"]));
    window.dispatchEvent(new Event("compass:scenario-changed"));
  });
  await expect(response).toContainText("Saved records");
  await expect(response).toContainText("23 Nov");
  await expect(response.getByRole("button",{name:"Retry now"})).toBeVisible();
  await response.screenshot({path:info.outputPath("retry.png")});
  await expect.poll(sync,{timeout:16000}).toContain("extend-lab6-deadline");
  const update = page.locator("[data-agent-response]").filter({hasText:"Records updated"});
  await expect(update).toHaveCount(1);
  await expect(update).toContainText("27 Nov");
  await page.setViewportSize({width:1280,height:1400});
  await update.screenshot({path:info.outputPath("recovered.png")});
  await ask(page,"再确认一下？");
  await expect(latest(page)).toContainText("截止于 27 Nov");
});

test("unchanged records recover quietly without resending the question", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("compass:connections:v1", JSON.stringify({moodle:{token:"demo-test",connectedAt:"2026-11-23T13:20:00+08:00"}})));
  await page.goto("/");
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  await ask(page,"Lab 6 哪天交？");
  const response = latest(page);
  await expect(response).toContainText("23 Nov");
  await page.evaluate(() => {
    localStorage.setItem("compass:scenario-events:v1",JSON.stringify(["moodle-outage"]));
    window.dispatchEvent(new Event("compass:scenario-changed"));
  });
  await expect(response.getByRole("button",{name:"Retry now"})).toBeVisible();
  await response.getByRole("button",{name:"Retry now"}).click();
  await expect(response).toContainText("Sync active");
  await expect(page.locator("[data-agent-response]")).toHaveCount(1);
});

test("a local submission reminder survives reload and reaches Notifications once", async ({page},info) => {
  await page.setViewportSize({width:390,height:844});
  const start = new Date("2026-11-23T13:20:00+08:00");
  await page.clock.setFixedTime(start);
  await page.goto("/assignments");
  await page.getByRole("button",{name:/Lab 6/}).click();
  await page.getByRole("button",{name:"Remind me to submit"}).click();
  const sheet = page.getByRole("dialog",{name:"Submission reminder"});
  await expect(sheet).toContainText("Malaysia time");
  await expect(sheet.getByRole("button",{name:"In 30 minutes"})).toBeInViewport();
  await sheet.screenshot({path:info.outputPath("picker.png")});
  await sheet.getByRole("button",{name:"In 30 minutes"}).click();
  const reminder = page.getByRole("button",{name:/Reminder: .*MYT/});
  await expect(reminder).toBeVisible();
  await page.reload();
  await page.getByRole("tab",{name:"Done"}).click();
  await expect(reminder).toBeVisible();
  await reminder.click();
  await sheet.getByRole("button",{name:"In 30 minutes"}).click();
  await expect(sheet).toHaveCount(0);
  await page.clock.setFixedTime(new Date(start.getTime() + 32*60000));
  await page.reload();
  await page.getByRole("tab",{name:"Done"}).click();
  await page.getByRole("button",{name:"More",exact:true}).click();
  await page.getByRole("button",{name:/^Notifications/}).first().click();
  const tray = page.getByRole("dialog",{name:"Notifications"});
  await expect(tray.getByText(/Submit Lab 6.*on Moodle/)).toHaveCount(1);
  await expect(tray.getByText(/Submit Lab 6.*on Moodle/)).toBeInViewport();
  await tray.screenshot({path:info.outputPath("notification.png")});
  await tray.getByRole("button",{name:"Close notifications"}).click();
  await reminder.click();
  await sheet.getByRole("button",{name:"Remove reminder"}).click();
  await expect(reminder).toHaveCount(0);
});
