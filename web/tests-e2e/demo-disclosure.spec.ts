import { test, expect } from "@playwright/test";
for (const width of [320, 390, 1440]) {
  test(`navigation stays clean and long agent names truncate at ${width}px`, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.addInitScript(()=>localStorage.setItem("compass:agent-profile:v1",JSON.stringify({name:"CompassVeryLongAssistantName1234"})));
    await page.goto("/");
    await expect(page.getByRole("navigation",{name:"Primary"}).filter({visible:true}).getByText("Simulated data",{exact:true})).toHaveCount(0);
    await expect(page.getByText("Simulated campus data",{exact:true}).filter({visible:true})).toBeVisible();
    if (width >= 1024) await page.getByRole("button",{name:"Ask Compass",exact:true}).click();
    const name=page.locator(".agent-identity-name-text");
    await expect(name).toBeVisible();
    await expect(name).toHaveCSS("white-space","nowrap");
    await expect(name).toHaveCSS("text-overflow","ellipsis");
    expect(await name.evaluate(e=>e.getBoundingClientRect().height)).toBeLessThan(36); // one line of the display face, not two
    await page.getByRole("button",{name:"Customize agent",exact:true}).click();
    await expect(page.getByRole("dialog",{name:"Customize agent"}).getByLabel("Agent name")).toHaveValue("CompassVeryLongAssistantName1234");
    await page.getByRole("button",{name:"Close agent settings"}).click();
    await page.getByTitle("Assistant settings", { exact: true }).click();
    await expect(page.getByText(/Campus records are fictional/)).toBeVisible();
    await page.goto("/more");
    await expect(page.getByText(/not connected to real Moodle/)).toBeVisible();
  });
}
