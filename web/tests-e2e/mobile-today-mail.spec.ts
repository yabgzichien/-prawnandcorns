import { expect, test } from "@playwright/test";

for (const width of [320,390,744]) {
  test(`Today prioritises briefing and has direct settings at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto("/", {waitUntil:"networkidle"});
    const briefing = page.getByRole("region",{name:"Daily briefing"});
    const ask = page.getByRole("region",{name:"Ask about your day"});
    expect((await ask.boundingBox())!.y).toBeGreaterThanOrEqual((await briefing.boundingBox())!.y + (await briefing.boundingBox())!.height - 1);
    const trigger = page.getByRole("button",{name:"Today settings"});
    await trigger.click();
    const settings = page.getByRole("region",{name:"Today settings"});
    await expect(settings.getByRole("button",{name:"Customise"})).toBeVisible();
    await settings.getByRole("button",{name:"Dark",exact:true}).click();
    await expect(page.locator("html")).toHaveCSS("color-scheme","dark");
    await expect(settings.getByRole("button",{name:"Dark",exact:true})).toHaveAttribute("aria-pressed","true");
    await page.keyboard.press("Escape");
    await expect(settings).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await page.getByRole("heading",{level:1}).click();
    await expect(settings).toHaveCount(0);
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

test("desktop preserves search-first and parallel mail workspace",async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/",{waitUntil:"networkidle"});
  expect((await page.getByRole("region",{name:"Ask about your day"}).boundingBox())!.y).toBeLessThan((await page.getByRole("region",{name:"Daily briefing"}).boundingBox())!.y);
  await page.goto("/mail",{waitUntil:"networkidle"});
  await page.getByRole("textbox",{name:"What do you need?"}).fill("I can't log in to Moodle");
  await expect(page.getByRole("region",{name:"Email draft"}).getByLabel("Subject")).toBeVisible();
  expect((await page.locator(".mail-draft").boundingBox())!.x).toBeGreaterThan((await page.locator(".mail-compose").boundingBox())!.x);
});
