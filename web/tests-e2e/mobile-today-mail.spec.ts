import { expect, test } from "@playwright/test";

for (const width of [320,390,744]) {
  test(`Today prioritises briefing and has direct settings at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto("/", {waitUntil:"networkidle"});
    const briefing = page.getByRole("region",{name:"Daily briefing"});
    const ask = page.getByRole("region",{name:"Ask about your day"});
    expect((await ask.boundingBox())!.y).toBeGreaterThanOrEqual((await briefing.boundingBox())!.y + (await briefing.boundingBox())!.height - 1);
    const customise = page.getByRole("button", { name: "Customise", exact: true });
    await expect(customise).toBeVisible();
    const headerBox = await page.locator(".home-header").boundingBox();
    const customiseBox = await customise.boundingBox();
    expect(customiseBox!.x + customiseBox!.width).toBeGreaterThan(headerBox!.x + headerBox!.width - 24);
    await customise.click();
    const sheet = page.getByRole("dialog", { name: "Customise dashboard" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(customise).toBeFocused();
    await ask.locator(".home-search").scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const form = document.querySelector(".home-search");
      if (form) form.scrollIntoView({block:"center",behavior:"instant"});
    });
    await expect(ask.locator(".home-search")).toHaveAttribute("data-inline-ask-visible","true");
    await expect(page.locator(".compass-ask-fab")).toBeHidden();
    await expect(ask.getByRole("button",{name:"Ask Compass"})).toBeVisible();
    await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"}));
    await expect(page.locator(".compass-ask-fab")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const width of [320,390,834]) {
  test(`mail request and draft review preserve data at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto("/mail",{waitUntil:"networkidle"});
    const compose = page.locator(".mail-compose");
    const draft = page.getByRole("region",{name:"Email draft"});
    await expect(draft).toBeHidden();
    await expect(compose.getByRole("button",{name:"Review draft"})).toBeDisabled();
    await compose.getByRole("button",{name:"Moodle access"}).click();
    await expect(compose.getByText("Suggested office")).toBeVisible();
    await compose.getByRole("button",{name:"Change office"}).click();
    await compose.getByRole("textbox",{name:"Search offices"}).fill("finance");
    await compose.getByRole("button",{name:/Finance/}).click();
    await expect(compose.getByText("Selected office")).toBeVisible();
    await compose.getByRole("button",{name:"Review draft"}).click();
    await expect(draft).toBeVisible();
    await expect(compose).toBeHidden();
    await expect(draft.getByRole("heading",{name:"Review draft"})).toBeFocused();
    await draft.getByLabel("Subject").fill("My revised subject");
    await draft.getByLabel("Message").fill("My revised email body.");
    await draft.getByText("More options", {exact:true}).click();
    const href = await draft.getByRole("link",{name:"Open in mail app"}).getAttribute("href");
    expect(href).toMatch(/^mailto:/);
    expect(decodeURIComponent(href!)).toContain("My revised subject");
    expect(decodeURIComponent(href!)).toContain("My revised email body.");
    await draft.getByRole("button",{name:"Edit request"}).click();
    await expect(compose.getByLabel("What do you need?")).toHaveValue("I can't log in to Moodle");
    await compose.getByRole("button",{name:"Review draft"}).click();
    await expect(draft.getByLabel("Subject")).toHaveValue("My revised subject");
    await expect(draft.getByLabel("Message")).toHaveValue("My revised email body.");
    await page.addStyleTag({content:"html{font-size:200%!important}"});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("desktop preserves search-first and uses a focused mail workspace",async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/",{waitUntil:"networkidle"});
  expect((await page.getByRole("region",{name:"Ask about your day"}).boundingBox())!.y).toBeLessThan((await page.getByRole("region",{name:"Daily briefing"}).boundingBox())!.y);
  await page.goto("/mail",{waitUntil:"networkidle"});
  await page.getByRole("textbox",{name:"What do you need?"}).fill("I can't log in to Moodle");
  await expect(page.getByRole("region",{name:"Email draft"})).toHaveCount(0);
  await page.getByRole("button",{name:"Review draft"}).click();
  await expect(page.getByRole("region",{name:"Email draft"}).getByLabel("Subject")).toBeVisible();
  await expect(page.locator(".mail-compose")).toHaveCount(0);
});
