import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 834]) {
  test(`mobile navigation stays at the bottom at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.route("**/api/agent", r=>r.fulfill({json:{configured:false}}));
    await page.route("**/api/briefing", r=>r.fulfill({json:{configured:false,mode:"offline"}}));
    await page.goto("/");
    const nav=page.locator(".compass-bottom-nav");
    await expect(nav).toBeVisible();
    await expect(nav).toHaveCSS("position","fixed");
    const before=(await nav.boundingBox())!;
    expect(844-before.y-before.height).toBeCloseTo(4,0);
    expect(before.width).toBeLessThanOrEqual(366);
    await nav.getByRole("link",{name:"Today",exact:true}).click();
    await expect(page).toHaveURL(/\/today$/);
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
    expect((await nav.boundingBox())!.y).toBeCloseTo(before.y,0);
    await nav.getByRole("link",{name:"Mail assistant"}).click();
    await expect(page).toHaveURL(/\/mail$/);
    await expect(nav.getByRole("link",{name:"Mail assistant"})).toHaveAttribute("aria-current","page");
    await page.setViewportSize({width,height:650});
    await expect.poll(async()=>{const b=(await nav.boundingBox())!;return Math.round(650-b.y-b.height);}).toBe(4);
    const ask=page.getByRole("button",{name:"Ask Compass",exact:true});
    await expect(ask).toBeVisible();
    const b=(await ask.boundingBox())!;
    expect(b.y+b.height).toBeLessThan((await nav.boundingBox())!.y);
    await ask.click();
    const chat=page.getByRole("dialog",{name:"Compass assistant"});
    await expect(chat).toBeVisible();
    await chat.getByRole("button",{name:"Close assistant"}).click();
    await expect(nav.getByRole("link",{name:"Mail assistant"})).toBeVisible();
    await expect(nav.getByText("Demo data",{exact:true})).toHaveCount(0);
    await nav.getByRole("button",{name:"More",exact:true}).click();
    await expect(page.getByRole("dialog",{name:"More"}).getByText(/campus data is fictional/)).toBeVisible();
  });
}
