import { expect, test } from "@playwright/test";

test.beforeEach(async ({page}) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("official access remains unavailable after refusing or enabling demo records", async ({page}, info) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  const input = page.getByRole("textbox", { name: "Message Compass" });
  for (const [service, query] of [["Academic Centre","Check my real timetable"],["Moodle","Connect my Moodle"],["Finance Office","Check my official fees"],["University email","Check my real inbox"]]) {
    await input.fill(query);
    await input.press("Enter");
    const response = page.locator("[data-agent-response]").last();
    const source = response.getByLabel("Campus data sources");
    await expect(source).toContainText(service + " (Not connected)");
    await expect(source).toContainText("read access");
    await expect(source).toContainText("Official access is unavailable");
    await source.getByRole("button", { name: "Connect " + service }).click();
    const dialog = page.getByRole("dialog", { name: "Connect " + service });
    await expect(dialog.locator("input")).toHaveCount(0);
    if (service === "Moodle") {
      await dialog.getByRole("button", { name:"Continue" }).click();
      await expect(source).toContainText("Sync active");
      await expect(source).toContainText("Submit manually");
    } else {
      await dialog.getByRole("button", { name:"Not now" }).click();
      await expect(source).toContainText("Connect later");
      await expect(source).toContainText("Keep using examples");
    }
    if (service === "Academic Centre") {
      const actions = response.locator(".compass-message-actions").first();
      await page.mouse.move(1,1);
      await expect(actions).toHaveCSS("height","24px");
      const reply = actions.getByRole("button", {name:"Reply to message"});
      await expect(reply).toHaveCSS("opacity","0");
      await reply.focus();
      await expect(reply).toHaveCSS("opacity","1");
      await response.screenshot({path:info.outputPath("source.png")});
    }
  }
});

test("local completion and fictional submission stay distinct", async ({page},info) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/assignments");
  const status = page.getByLabel("Moodle status");
  await expect(status).toContainText("cannot upload assignments");
  await expect(status).toContainText("Submit manually");
  await page.getByRole("tab", {name:"All"}).click();
  for (const name of [/Vocabulary Quiz 4/, /Lab 6/]) await page.getByRole("button", {name}).click();
  await page.getByRole("tab", {name:"Done"}).click();
  await expect(page.getByText("Done here only")).toHaveCount(2);
  await expect(page.getByText("Submitted (sample)").first()).toBeVisible();
  await expect(page.locator("[data-stagger] > div > div").filter({hasText:"Lab 6"}).first()).toHaveCSS("opacity","1");
  await page.screenshot({path:info.outputPath("assignments.png")});
});

test("after reload, chat distinguishes two local completions from a simulated submission", async ({page}, info) => {
  await page.goto("/assignments");
  await page.getByRole("tab", { name: "All" }).click();
  for (const name of [/Vocabulary Quiz 4/, /Lab 6/]) {
    const item = page.getByRole("button", { name });
    await item.click();
    await expect(item).toHaveAttribute("aria-pressed","true");
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Compass" });
  for (const [index, question] of ["Did I submit Vocabulary Quiz 4 and Lab 6 to Moodle?", "Are you sure?"].entries()) {
    await input.fill(question);
    await input.press("Enter");
    const bubbles = page.locator(".compass-agent-bubble").filter({hasText:"Vocabulary Quiz 4: done here only"});
    await expect(bubbles).toHaveCount(index + 1, {timeout:10000});
    await expect(bubbles.last()).toContainText("Lab 6: Loops & Arrays: done here only");
    await expect(bubbles.last()).toContainText("Submit manually");
  }
  await page.locator("[data-agent-response]").last().screenshot({path:info.outputPath("coursework.png")});
});

test("demo chat uses the current Academic Centre snapshot for attendance and corrections", async ({page},info) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass:connections:v1",JSON.stringify({ac:{token:"demo-test",connectedAt:"2026-11-23T13:20:00+08:00"}}));
    localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["recovery-monday-makeup"]));
  });
  await page.setViewportSize({width:1280,height:1200});
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").snapshot?.asOf?.ac)).toContain("recovery-monday-makeup");
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  const input = page.getByRole("textbox",{name:"Message Compass"});
  for (const [index, prompt] of ["On Monday 23 Nov at 14:00, which class should I attend, and are any classes at that time cancelled?", "But the card says ENG1101. Are you sure?"].entries()) {
    await input.fill(prompt);
    await input.press("Enter");
    await expect(page.locator(".compass-agent-bubble").filter({hasText:"Attend ENG1101 Academic English"})).toHaveCount(index + 1, {timeout:10000});
    const response = page.locator("[data-agent-response]").last();
    await expect(response).toContainText("Cancelled: MAT1101");
    await expect(response).toContainText("Thursday 26 Nov");
    await expect(response.getByRole("listitem").filter({hasText:"A1-210"})).toContainText("ENG1101");
    await response.screenshot({path:info.outputPath("attendance-" + index + ".png")});
  }
});

for (const cancel of ["button", "message"]) test("room questions reject zero and close the pending trace via " + cancel, async ({page},info) => {
  let calls = 0;
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({json:{configured:true, model:"gemini-2.5-flash",data:"fictional_demo"}});
    calls++;
    const questions = [{prompt:"How many people?",inputType:"number"},{prompt:"When?",inputType:"time"}];
    return route.fulfill({json:{mode:"gemini",model:"gemini-2.5-flash",text:"Please clarify.", tools:[{id:"t",tool:"ask_guided_questions",input:"Details",status:"done",output:"Waiting for the student's answers"}], cards:[{kind:"model-questions",request:{original:"Find a study room",flow:{id:"model",questions}}}]}});
  });
  const ready = page.waitForResponse(r => r.url().endsWith("/api/agent") && r.request().method() === "GET");
  await page.goto("/");
  await ready;
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  await page.getByTitle("Assistant settings", { exact:true }).click();
  await page.getByRole("button", {name:"AI",exact:true}).click();
  const input = page.getByRole("textbox", {name:"Message Compass"});
  await input.fill("Find a study room");
  await input.press("Enter");
  const card = page.getByRole("region",{name:"Guided questions"});
  const number = card.getByRole("spinbutton");
  for (const v of ["0","-1","1.5","11"]) {
    await number.fill(v);
    await expect(card.getByRole("button",{name:"Next"})).toBeDisabled();
    await number.press("Enter");
    await expect(number).toBeVisible();
  }
  await number.fill("2");
  await card.getByRole("button",{name:"Next"}).click();
  await expect(card.getByText("When?")).toBeVisible();
  if (cancel === "button") await card.getByRole("button",{name:"Cancel questions"}).click();
  else {
    await input.fill("Cancel");
    await input.press("Enter");
  }
  await expect(page.getByText(/Questions cancelled/)).toBeVisible();
  await expect(card).toHaveCount(0);
  const trace = page.locator("[data-agent-response]").filter({hasText:"Please clarify."});
  await trace.getByRole("button",{name:/Show details/}).click();
  await expect(trace.getByText("Asked for details. Cancelled.")).toBeVisible();
  expect(calls).toBe(1);
  await page.screenshot({path:info.outputPath("cancelled.png")});
});
