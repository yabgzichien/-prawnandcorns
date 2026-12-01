import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

/**
 * The building interiors (UX-ADR-003): opened from a room on the campus map, with the ground floor classrooms G01 to
 * G12 listed three to a corner, floors and buildings switchable, a flat plan, and Escape back to the map.
 */
test("view a room inside its block from the map, switch floor and building, then go back with Escape", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/hub?section=map", { waitUntil: "networkidle" });

  await page.getByRole("textbox", { name: "Search campus" }).fill("A2-G05");
  await page.getByRole("button", { name: /A2-G05/ }).first().click();
  const open = page.getByRole("button", { name: "View A2-G05 inside" });
  await open.click();

  const viewer = page.getByRole("region", { name: "Inside Block A2" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Back to the campus map" })).toBeFocused();
  await expect(viewer.getByText("A2-G05, Classroom G05")).toBeVisible();

  const rooms = viewer.getByRole("list", { name: "Rooms on this floor" });
  await expect(rooms.getByRole("listitem")).toHaveCount(12);
  const codes = await rooms.getByRole("button").evaluateAll((els) => els.map((el) => el.querySelector("span span")?.textContent));
  expect(codes).toEqual(Array.from({ length: 12 }, (_, i) => `A2-G${String(i + 1).padStart(2, "0")}`));

  await viewer.getByRole("button", { name: /^Level 1/ }).click();
  await expect(viewer.getByRole("button", { name: /^Level 1/ })).toHaveAttribute("aria-pressed", "true");
  await expect(rooms.getByRole("button").first()).toContainText("A2-101");
  await expect(viewer.getByText(/Not confirmed|not confirmed/).first()).toBeVisible();

  await viewer.getByRole("button", { name: "Block A3" }).click();
  const a3 = page.getByRole("region", { name: "Inside Block A3" });
  await a3.getByRole("button", { name: /^Level 2/ }).click();
  await a3.getByRole("button", { name: /^N205/ }).click();
  await expect(a3.getByRole("link", { name: "Book N205" })).toHaveAttribute("href", "/hub?section=library&room=N205");

  // the flat plan: one tap in a browser with WebGL, already showing in one without
  const plan = a3.getByRole("button", { name: "Plan", exact: true });
  if (await plan.count()) await plan.click();
  await expect(a3.getByRole("img", { name: "Floor plan of Block A3, Level 2" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(a3).toBeHidden();
  await expect(open).toBeFocused();
  expect(errors).toEqual([]);
});

test("the cafeterias, opened straight from a link: D6 has three levels of stalls, LY3 has nine on Level 1", async ({ page }) => {
  // opening from ?inside= renders the viewer on the server too, so this also guards against a hydration mismatch
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/hub?section=map&inside=CANTEEN", { waitUntil: "networkidle" });
  const d6 = page.getByRole("region", { name: /^Inside D6/ });
  await expect(d6).toBeVisible();
  const rooms = d6.getByRole("list", { name: "Rooms on this floor" });
  const tourUrls = [
    [/^Ground floor/, 5, "https://vt.xmu.edu.my/?scene=66c4648d8dd7123b4379356f", /3E Convenience Store/],
    [/^Level 1/, 4, "https://vt.xmu.edu.my/?scene=66c4648db0178beb625cd3d4", /Orange bench-table rows/],
    [/^Level 2/, 7, "https://vt.xmu.edu.my/?scene=66c4648d8dd712deea79356e", /loose dark wood tables and chairs/i],
  ] as const;
  for (const [floor, count, href, notePattern] of tourUrls) {
    await d6.getByRole("button", { name: floor }).click();
    await expect(rooms.getByRole("listitem")).toHaveCount(count);
    await expect(d6.getByText(notePattern).first()).toBeVisible();
    await expect(d6.getByRole("link", { name: /official virtual tour/i })).toHaveAttribute("href", href);
  }
  await expect(rooms.getByRole("button", { name: /Stall [1-6]/ })).toHaveCount(6);
  await expect(rooms.getByRole("button", { name: /Muslim-friendly restaurant/ })).toBeVisible();
  await expect(d6.getByRole("button", { name: "Restroom and kitchen passage" })).toBeVisible();
  await expect(d6.getByRole("button", { name: "Dish return" })).toBeVisible();
  await d6.screenshot({ path: "test-results/d6-level2-3d.png" });
  const level2PlanToggle = d6.getByRole("button", { name: "Plan", exact: true });
  await level2PlanToggle.click();
  const level2Plan = d6.getByRole("img", { name: "Floor plan of D6 Cafeteria, Level 2" });
  await expect(level2Plan).toBeVisible();
  expect(await level2Plan.locator("rect").count()).toBeGreaterThan(30);
  await d6.screenshot({ path: "test-results/d6-level2-plan.png" });
  await d6.getByRole("button", { name: "3D", exact: true }).click();
  await d6.getByRole("button", { name: /^Ground floor/ }).click();
  await expect(rooms.getByRole("button", { name: /3E Convenience Store/ })).toBeVisible();
  await expect(d6.getByRole("button", { name: "Restrooms", exact: true })).toBeVisible();
  await expect(d6.getByRole("button", { name: "Lift", exact: true })).toBeVisible();
  const planToggle = d6.getByRole("button", { name: "Plan", exact: true });
  if (await planToggle.count()) await planToggle.click();
  const plan = d6.getByRole("img", { name: "Floor plan of D6 Cafeteria, Ground floor" });
  await expect(plan).toBeVisible();
  await plan.getByText("Lift", { exact: true }).click({ force: true });
  await expect(d6.getByText(/Passenger lift facing the covered approach/)).toBeVisible();
  await expect(d6.getByText(/1F \(4 stalls\)/i)).toBeVisible();
  await d6.getByRole("button", { name: "Dish return" }).click();
  await expect(d6.getByText(/Return used dishes and empty trays/)).toBeVisible();
  await d6.getByRole("button", { name: "ATM", exact: true }).click();
  await expect(d6.getByText(/far-right glass corner/)).toBeVisible();
  await d6.getByRole("button", { name: "LY3 Cafeteria" }).click();
  const ly3 = page.getByRole("region", { name: "Inside LY3 Cafeteria" });
  await ly3.getByRole("button", { name: /^Level 1/ }).click();
  await expect(ly3.getByRole("list", { name: "Rooms on this floor" }).getByRole("listitem")).toHaveCount(9);
  expect(errors).toEqual([]);
});
