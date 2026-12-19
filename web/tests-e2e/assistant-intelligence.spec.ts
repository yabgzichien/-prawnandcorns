import { expect, test } from "@playwright/test";

test("Ripple shows connected impacts and tracks an assignment without silently saving plans", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  const original = { id:"ripple-study", taskId:"a1", title:"Lab 6: Loops & Arrays", start:"2026-11-23T14:00:00+08:00", end:"2026-11-23T15:00:00+08:00" };
  await page.addInitScript(session => {
    if (!localStorage.getItem("xmum-compass:v1")) localStorage.setItem("xmum-compass:v1", JSON.stringify({ studySessions:[session], personalEvents:[{id:"ripple-meeting",title:"Group meeting",start:session.start,end:session.end}] }));
  }, original);
  await page.goto("/connections");
  for (const name of ["Moodle", "Academic Centre"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  const chat = page.getByRole("dialog", { name: "Compass assistant" });
  await page.evaluate(() => {
    localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["recovery-monday-makeup"]));
    window.dispatchEvent(new Event("compass:scenario-changed"));
  });
  await page.getByRole("button", {name: "Open Compass", exact: true}).click();
  const ripple = chat.getByRole("region",{name:"Ripple impact"});
  await expect(ripple).toBeVisible({timeout:20000});
  await expect(ripple).toContainText("Lab 6");
  await ripple.getByText(/See .* more impact/).click();
  await expect(ripple.getByText("Group meeting",{exact:true})).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions)).toEqual([original]);
  await chat.getByRole("button",{name:"Follow until done"}).click();
  await expect(chat.getByText("Following through",{exact:true})).toBeVisible();
  await page.reload();
  await expect(chat.getByText("Following through",{exact:true})).toBeVisible();
  await chat.getByRole("button",{name:"Stop",exact:true}).click();
  await expect(chat.getByRole("button",{name:"Follow until done"})).toBeVisible();
});

test("What if compares options interactively, with details collapsed and no save", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open assistant" }).click();
  const chat = page.getByRole("dialog", { name: "Compass assistant" });
  await chat.getByRole("textbox",{name:"Message Compass"}).fill("What if I join the hackathon committee? 5 hours a week");
  await chat.getByRole("button",{name:"Send",exact:true}).click();
  const card = chat.getByRole("region",{name:"Commitment advice"});
  await expect(card).toBeVisible({timeout:15000});
  await expect(card.getByText("Compare your options",{exact:true})).toBeVisible();
  await expect(card.getByText("Keep current commitments",{exact:true})).toBeVisible();
  const options = card.locator('[aria-label="Compare your options"]');
  const before = await options.innerText();
  await card.getByRole("button",{name:"Half an hour more a week"}).click();
  await expect.poll(() => options.innerText()).not.toBe(before);
  const hours = card.getByRole("spinbutton", { name: "Hours per week" });
  await hours.fill("12");
  await hours.press("Enter");
  await expect(hours).toHaveValue("12");
  await expect(options).toContainText("+12 h/week");
  const details = card.locator("details").first();
  await expect(details).not.toHaveAttribute("open","");
  await card.getByText("See weekly breakdown",{exact:true}).click();
  await expect(details).toHaveAttribute("open","");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").personalEvents ?? [])).toEqual([]);
});

test("What if remains readable at 320 pixels in dark mode", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/");
  const field = page.getByRole("textbox", {name:"Message Compass"});
  if (!await field.first().isVisible()) await page.keyboard.press("ControlOrMeta+k");
  await field.last().fill("What if I join the hackathon committee? 5 hours a week");
  await page.getByRole("button", { name: "Send", exact:true }).last().click();
  const card = page.getByRole("region",{name:"Commitment advice"});
  await expect(card).toBeVisible({timeout:20000});
  await expect(card.getByText("Keep current commitments",{exact:true})).toBeVisible();
  expect(await card.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  const hours = card.getByRole("spinbutton",{name:"Hours per week"});
  await hours.fill("1");
  await hours.press("Enter");
  await expect(hours).toHaveValue("1");
  await expect(card.getByText("See weekly breakdown",{exact:true})).toBeVisible();
  await card.getByText("See weekly breakdown",{exact:true}).click();
  expect(await card.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});
