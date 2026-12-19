import { expect, test } from "@playwright/test";

for (const [width,height] of [[320,640],[390,844],[1440,900]]) {
  test("service access stays transparent at " + width, async ({page},info) => {
    await page.setViewportSize({width,height});
    await page.route("**/api/briefing",route => route.fulfill({json:{configured:false,mode:"offline"}}));
    await page.goto("/connections");
    const capture = async (step:string) => {
      expect(await page.locator("body").innerText()).not.toMatch(/sample sync|sync samples|preview mode|demo only/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (step === "active") await expect(page.getByRole("button",{name:"Refresh",exact:true})).toBeEnabled();
      // Wait for staggered entry animations before capturing the resting layout.
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("main *")].every(el =>
        el.getAnimations().every(a => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity)
      ))).toBe(true);
      await page.screenshot({path:info.outputPath(step+"-"+width+".png"),animations:"disabled"});
    };
    const service = page.getByRole("region",{name:"Moodle"});
    const button = service.getByRole("button",{name:"Connect",exact:true});
    const modal = page.getByRole("dialog",{name:"Connect Moodle"});
    await expect(page.getByText("Simulated data.",{exact:true})).toBeVisible();
    await expect(button).toBeEnabled();
    await capture("before");
    await button.click();
    await expect(modal).toContainText("Official university accounts cannot be linked yet.");
    await expect(modal.getByText(/Compass uses simulated/)).toBeInViewport({ratio:1});
    await expect(modal.locator("input")).toHaveCount(0);
    await expect(modal.getByRole("button",{name:"Continue"})).toBeInViewport({ratio:1});
    await expect(modal.getByRole("button",{name:"Not now"})).toBeInViewport({ratio:1});
    await capture("consent");
    await expect.poll(() => modal.getByRole("button",{name:"Continue"}).evaluate(button => {
      const rect = button.getBoundingClientRect();
      return [0.1,0.5,0.9].every(x => button.contains(document.elementFromPoint(rect.left + rect.width*x,rect.top + rect.height/2)));
    })).toBe(true);
    await modal.getByRole("button",{name:"Not now"}).click();
    await expect(modal).toHaveCount(0);
    await expect(service).toContainText("Not connected");
    await button.click();
    await modal.getByRole("button",{name:"Continue"}).click();
    await expect(modal).toHaveCount(0);
    await expect(service).toContainText("Sync active");
    await expect(service).toContainText("Last read at");
    await page.reload();
    await expect(service).toContainText("Sync active");
    await capture("active");
    await service.getByRole("button",{name:"Disconnect"}).click();
    await expect(service).toContainText("Not connected");
    await page.goto("/assignments");
    await expect(page.getByLabel("Moodle status")).toContainText("cannot upload assignments");
    await expect(page.getByRole("button",{name:"Connect Moodle"})).toBeVisible();
    await capture("assignments");
  });
}
