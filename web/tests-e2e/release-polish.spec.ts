import { expect, test } from "@playwright/test";

for (const width of [320,390]) {
  test(`settings icons and study plan fit ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto('/more');
    const settings=page.getByRole('region',{name:'Settings',exact:true});
    const connections=settings.getByRole('link',{name:'Connections'}).locator('svg').first();
    const appearance=settings.locator('[data-appearance-row] svg').first();
    await expect(appearance).toBeVisible();
    await expect.poll(async()=>Math.abs((await appearance.boundingBox())!.x-(await connections.boundingBox())!.x)).toBeLessThan(1);
    const select=settings.getByRole('combobox',{name:'Appearance'});
    await select.selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.goto('/');
    await page.getByRole('button',{name:'Ask Compass',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Compass assistant'});
    await dialog.getByText('Assistant settings',{exact:true}).click();
    await dialog.getByRole('button',{name:'Demo',exact:true}).click();
    await dialog.getByRole('textbox',{name:'Message Compass'}).fill('Help me plan my week');
    await dialog.getByRole('button',{name:'Send',exact:true}).click();
    const card=dialog.getByRole('region',{name:'Review proposed study plan'});
    await expect(card).toBeVisible();
    await expect(card.getByText('Not saved yet. Confirm to save in this browser.',{exact:true})).toBeVisible();
    await expect(card.getByText('Not saved',{exact:true})).toHaveCount(0);
    expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await card.getByRole('button',{name:'Confirm & save'}).click();
    await expect(dialog.getByText(/Study sessions confirmed and saved/)).toBeVisible();
  });
}
