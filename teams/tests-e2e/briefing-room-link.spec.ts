import { expect, test } from "@playwright/test";

test("Daily briefing opens the campus map at the next room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today");
  const commitment = page.getByRole("region", { name: "Next Class" });
  const room = commitment.getByRole("link", { name: "Find room A3-601 on campus map", exact: true });
  await expect(room.first()).toBeVisible();
  const href = await room.first().getAttribute("href");
  const target = new URL(href!, page.url());
  expect(target.searchParams.get("section")).toBe("map");
  expect(target.searchParams.get("focus")).toBeTruthy();
  await room.first().click();
  await expect(page).toHaveURL(target.href);
});
