import { expect, test } from "@playwright/test";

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
  // Desktop Today opens chat on request.
  await expect(page.getByRole("heading",{name:"Daily briefing"})).toBeVisible();
  await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Compass assistant"}).getByRole("textbox",{name:"Message Compass"})).toBeInViewport();
  await page.goto("/mail",{waitUntil:"networkidle"});
  await page.getByRole("textbox",{name:"What do you need?"}).fill("I can't log in to Moodle");
  await expect(page.getByRole("region",{name:"Email draft"})).toHaveCount(0);
  await page.getByRole("button",{name:"Review draft"}).click();
  await expect(page.getByRole("region",{name:"Email draft"}).getByLabel("Subject")).toBeVisible();
  await expect(page.locator(".mail-compose")).toHaveCount(0);
});
