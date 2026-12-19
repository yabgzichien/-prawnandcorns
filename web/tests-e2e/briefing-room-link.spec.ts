import { expect, test } from "@playwright/test";

test("Daily briefing opens the campus map at the next room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today");
  await page.getByRole("button", {name: /Next Class.*A3-601/}).click();
  const room = page.getByRole("dialog", {name: "Today's schedule"})
    .getByRole("listitem").filter({hasText:"A3-601"}).getByRole("link", {name: "View on campus map"});
  await expect(room).toBeVisible();
  const href = await room.getAttribute("href");
  const target = new URL(href!, page.url());
  expect(target.searchParams.get("section")).toBe("map");
  expect(target.searchParams.get("focus")).toBe("A3-601");
  await room.click();
  await expect(page).toHaveURL(target.href);
});
