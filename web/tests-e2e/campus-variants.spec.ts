import { expect, test } from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.route("**/api/briefing", route => route.fulfill({json:{configured:false,mode:"offline"}}));
  await page.route("**/api/agent", route => {
    expect(route.request().method()).toBe("GET");
    return route.fulfill({json:{configured:true,model:"gemini-2.5-flash",data:"fictional_demo"}});
  });
});

test("deferring a connection stays effective in later questions", async ({page},info) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  const input = page.getByRole("textbox",{name:"Message Compass"});
  const response = page.locator("[data-agent-response]").last();
  await input.fill("连接学校的课表");
  await input.press("Enter");
  await response.getByRole("button",{name:"Not now"}).click();
  await expect(response).toContainText("Connect later");
  await input.fill("周一下午两点上什么课？");
  await input.press("Enter");
  await expect(response).toContainText("这个时段没有要上的课");
  await expect(response).toContainText("Connect later");
  await expect(response).not.toContainText("A1-210");
  await expect(response.getByRole("button",{name:"Connect Academic Centre"})).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("compass:connections:v1"))).toBeNull();
  await response.screenshot({path:info.outputPath("declined.png")});
  await input.fill("Don't connect to Moodle");
  await input.press("Enter");
  await expect(response).toContainText("Moodle (Connect later)");
  await input.fill("Lab 6 交了吗？");
  await input.press("Enter");
  await expect(response).toContainText("请手动到学校 Moodle 提交");
  await expect(response).toContainText("Moodle (Connect later)");
  await expect(response.getByRole("button",{name:"Connect Moodle"})).toHaveCount(0);
});

test("a second source snapshot changes answers in the same conversation", async ({page},info) => {
  await page.setViewportSize({width:1280,height:1200});
  await page.addInitScript(() => {
    localStorage.setItem("compass:connections:v1", JSON.stringify({ac:{token:"demo-test",connectedAt:"2026-11-23T13:20:00+08:00"}}));
  });
  await page.goto("/");
  const asOf = () => page.evaluate(() => JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").snapshot?.asOf?.ac);
  await expect.poll(asOf).toEqual([]);
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  const input = page.getByRole("textbox",{name:"Message Compass"});
  const response = page.locator("[data-agent-response]").last();
  for (const [index, events] of [[], ["recovery-monday-makeup"], []].entries()) {
    if (index) {
      await page.evaluate(ids => {
        localStorage.setItem("compass:scenario-events:v1",JSON.stringify(ids));
        window.dispatchEvent(new Event("compass:scenario-changed"));
      }, events);
      await expect.poll(asOf,{timeout:12000}).toEqual(events);
    }
    await input.fill(["Which class is on Mon at 2 pm?", "再查一下，你确定吗？", "What about now?"][index]);
    await input.press("Enter");
    const bubble = response.locator(".compass-agent-bubble");
    await expect(bubble).toContainText(events.length ? "应上：ENG1101" : "No active class");
    await expect(bubble).toContainText("A4-105");
    await expect(response.getByRole("listitem").filter({hasText:"A1-210"})).toHaveCount(events.length);
    await response.screenshot({path:info.outputPath("snapshot-" + index + ".png")});
  }
});
