import { expect, test } from "@playwright/test";

test("Daily briefing opens the campus map at the next room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today");
  const commitment = page.getByRole("group", { name: "Next commitment" });
  const room = commitment.getByRole("link", { name: /Find room .* on campus map/ });
  await expect(room).toBeVisible();
  const href = await room.getAttribute("href");
  const target = new URL(href!, page.url());
  expect(target.searchParams.get("section")).toBe("map");
  expect(target.searchParams.get("focus")).toBeTruthy();
  await room.click();
  await expect(page).toHaveURL(target.href);
});
