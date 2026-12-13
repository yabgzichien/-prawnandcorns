import { expect, test } from "@playwright/test";

test("an assignment shows a check before leaving Open and stays completed on reload", async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/hub?section=assignments");
  await expect(page.getByRole("heading", { name: "Assignments", exact: true })).toBeVisible();

  const task = page.getByRole("button", { name: /Problem Set 5/ });
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await task.focus();
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await expect(task.locator("svg.lucide-check")).toBeVisible();
  await expect(page.getByRole("heading", { name: /This week/ }).locator("..").getByRole("button", { name: /Problem Set 5/ })).toBeVisible();

  await page.clock.runFor(250);
  await expect(task).toBeVisible();
  await page.clock.runFor(250);
  await expect(task).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Open" })).toBeFocused();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").submitted ?? [])).toContain("a3");
  await page.clock.resume();
  await page.reload();
  await expect(task).toHaveCount(0);
  await page.getByRole("tab", { name: "Done" }).click();
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await expect(task.getByText("Done here only")).toBeVisible();
  await expect(page.getByRole("button", { name: /Mini Project Proposal/ }).getByText("Submitted", { exact: true })).toBeVisible();
});

test("toggling an assignment back before it leaves cancels its removal", async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/hub?section=assignments");
  const task = page.getByRole("button", { name: /Group Presentation Slides/ });
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await task.focus();
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.runFor(600);
  await expect(task).toBeVisible();
});

test("following assignment slides into place after completion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/hub?section=assignments");
  const completed = page.getByRole("button", { name: /Problem Set 5/ });
  const following = page.getByRole("button", { name: /Reflective Essay/ });
  await expect(following).toBeVisible();
  await completed.scrollIntoViewIfNeeded();
  await completed.evaluate((button) => {
    const group = button.closest("ul")!;
    const next = [...group.querySelectorAll("button")].find(b => b.textContent?.includes("Reflective Essay"))!;
    const samples: number[] = [];
    const started = performance.now();
    const collect = () => {
      if (!button.isConnected) samples.push(next.getBoundingClientRect().top);
      if (performance.now() - started < 1200) requestAnimationFrame(collect);
      else group.setAttribute("data-test-reflow-positions", JSON.stringify(samples));
    };
    requestAnimationFrame(collect);
    if (!(button instanceof HTMLButtonElement)) throw new Error("Expected an assignment button");
    button.click();
  });
  await expect(completed).toHaveCount(0);
  const group = following.locator("xpath=ancestor::ul");
  await expect(group).toHaveAttribute("data-test-reflow-positions", /^\[/);
  const samples: number[] = JSON.parse((await group.getAttribute("data-test-reflow-positions"))!);
  expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(8);
  await expect(following).toBeVisible();
});
