import { expect, test } from "@playwright/test";

for (const width of [320, 390, 834]) {
  test(`agent-first home preserves Today and keeps the composer reachable at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.route("**/api/agent", r=>r.fulfill({json:{configured:false}}));
    await page.route("**/api/briefing", r=>r.fulfill({json:{configured:false,mode:"offline"}}));
    await page.goto("/");
    const nav = page.getByRole("navigation",{name:"Primary"}).filter({visible:true});
    const chat = page.getByRole("complementary",{name:"Compass assistant"});
    await expect(nav.getByRole("link",{name:"Compass",exact:true})).toHaveAttribute("aria-current","page");
    await expect(page.locator(".today-dashboard")).toBeHidden();
    await expect(chat).toBeVisible();
    await expect(chat.getByRole("navigation",{name:"Campus tools"}).getByRole("button")).toHaveCount(3);
    await expect(chat.getByRole("navigation",{name:"Campus tools"}).getByRole("button",{name:"Campus map"})).toBeVisible();
    const input = chat.getByRole("textbox",{name:"Message Compass"});
    await expect(input).toBeVisible();
    const cb=(await chat.boundingBox())!, nb=(await nav.boundingBox())!, ib=(await input.boundingBox())!;
    expect(cb.height).toBeGreaterThan(680);
    expect(ib.y+ib.height).toBeLessThan(nb.y);
    expect(cb.y).toBeLessThan(80);
    expect(await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight)).toBeLessThanOrEqual(1);
    await input.fill("What are my upcoming deadlines?");
    await chat.getByRole("button",{name:"Send",exact:true}).click();
    await expect(chat.locator("[data-chat-scroll]").getByText("What are my upcoming deadlines?",{exact:true})).toBeVisible();
    await expect(chat.getByText("Open Assignments",{exact:true})).toBeVisible({timeout:15000});
    await nav.getByRole("link",{name:"Today",exact:true}).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.getByRole("heading",{name:/What.s next/})).toBeVisible();
    await expect(nav.getByRole("link",{name:"Today",exact:true})).toHaveAttribute("aria-current","page");
    await nav.getByRole("link",{name:"Compass",exact:true}).click();
    await expect(chat.locator("[data-chat-scroll]").getByText("What are my upcoming deadlines?",{exact:true})).toBeVisible();
    await page.setViewportSize({width,height:600});
    await expect.poll(async()=>{const i=(await input.boundingBox())!,n=(await nav.boundingBox())!;return i.y>=0&&i.y+i.height<n.y&&n.y+n.height<=600;}).toBe(true);
  });
}

test("desktop keeps Today and opens the assistant on request", async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/");
  await expect(page.getByRole("heading",{name:/What.s next/})).toBeVisible();
  await page.getByRole("button",{name:"Open assistant"}).click();
  await expect(page.getByRole("dialog",{name:"Compass assistant"})).toBeVisible();
  await expect(page.locator(".compass-bottom-nav")).toBeHidden();
});

test("mobile campus map handoff keeps the destination and returns to the conversation", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("**/api/agent",r=>r.fulfill({json:{configured:false}}));
  await page.route("**/api/briefing",r=>r.fulfill({json:{configured:false,mode:"offline"}}));
  await page.goto("/");
  const chat=page.getByRole("complementary",{name:"Compass assistant"});
  await chat.getByRole("textbox",{name:"Message Compass"}).fill("Where is A3-601?");
  await chat.getByRole("button",{name:"Send",exact:true}).click();
  await expect(chat.getByText("Show on map",{exact:true})).toBeVisible({timeout:15000});
  await chat.getByText("Show on map",{exact:true}).click();
  await expect(page).toHaveURL(/\/workspace\?task=/);
  await expect(page.getByText("Destination: A3-601",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Start navigation"}).first()).toBeVisible();
  await page.getByRole("link",{name:"Back to Compass"}).click();
  await expect(chat.locator("[data-chat-scroll]").getByText("Where is A3-601?",{exact:true})).toBeVisible();
});
