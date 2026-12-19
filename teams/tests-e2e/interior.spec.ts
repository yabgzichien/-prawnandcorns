import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

/**
 * The building interiors (UX-ADR-003): opened from a room on the campus map, with the floor's rooms listed, floors and buildings switchable, a flat plan, and Escape back to the map.
 */
test("view a room inside its block from the map, switch floor and building, then go back with Escape", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/hub?section=map", { waitUntil: "networkidle" });

  await page.getByRole("textbox", { name: "Search campus" }).fill("A4-G05");
  await page.getByRole("button", { name: /A4-G05/ }).first().click();
  const open = page.getByRole("button", { name: "View A4-G05 inside" });
  await open.click();

  const viewer = page.getByRole("region", { name: "Inside Block A4" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Back to the campus map" })).toBeFocused();
  await expect(viewer.getByText("A4-G05, Classroom G05")).toBeVisible();

  // Floor details start hidden on desktop so the 3D interior gets full width, and open on demand.
  await expect(viewer.getByRole("list", { name: "Rooms on this floor" })).toBeHidden();
  await viewer.getByRole("button", { name: "Show floor details" }).click();

  const rooms = viewer.getByRole("list", { name: "Rooms on this floor" });
  await expect(rooms.getByRole("listitem")).toHaveCount(15);
  for (const code of ["A4-G05", "A4-G10"]) await expect(rooms.getByRole("button", { name: new RegExp(code) })).toBeVisible();

  const a4FirstFloor = viewer.getByRole("button", { name: /^Floor 1:/ });
  await a4FirstFloor.click();
  await expect(a4FirstFloor).toHaveAttribute("aria-pressed", "true");
  await expect(rooms.getByRole("button").first()).toContainText("Toilets");
  await expect(viewer.getByText(/Not confirmed|not confirmed/).first()).toBeVisible();

  await viewer.getByRole("button", { name: "Block A3" }).click();
  const a3 = page.getByRole("region", { name: "Inside Block A3" });
  await a3.getByRole("button", { name: "Show floor details" }).click();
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
  await d6.getByRole("button", { name: "Show floor details" }).click();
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
  await ly3.getByRole("button", { name: "Show floor details" }).click();
  await ly3.getByRole("button", { name: /^Level 1/ }).click();
  await expect(ly3.getByRole("list", { name: "Rooms on this floor" }).getByRole("listitem")).toHaveCount(9);
  expect(errors).toEqual([]);
});

test("the D6 map entry opens the detailed model and surveyed views", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hub?section=map&inside=CANTEEN");
  const interior = page.getByRole("region", { name: "Inside D6 Cafeteria" });
  const link = interior.getByRole("link", { name: "Open detailed D6 3D model in a new tab" });
  await expect(link).toBeVisible();
  const [model] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  await expect(model).toHaveURL(/\/d6\/model\.html$/);
  await expect(model.getByRole("heading", { name: "D6 Cafeteria" })).toBeVisible();
  await expect(model.getByRole("status")).toBeHidden({ timeout: 20_000 });
  await model.getByRole("button", { name: "2F", exact: true }).click();
  await expect(model.getByText("UNIQ 201", { exact: true })).toBeVisible();
  await model.getByRole("button", { name: "Front terrace", exact: true }).click();
  await expect(model.getByText(/timber tables sit beneath the curved white canopy/i)).toBeVisible();
  await model.getByRole("button", { name: "Left stairs", exact: true }).click();
  await model.getByRole("button", { name: "1F landing", exact: true }).click();
  await expect(model.getByText(/first-floor landing has a red brick wall/i)).toBeVisible();
  await expect(interior.getByRole("button", { name: "Back to the campus map" })).toBeVisible();
});

test("D6 inspection camera pans, zooms locally, focuses small features and resets", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/hub?section=map&inside=CANTEEN", { waitUntil: "networkidle" });
  const d6 = page.getByRole("region", { name: /^Inside D6/ });
  const canvas = d6.locator("canvas");
  await expect(canvas).toBeVisible({ timeout: 20000 });
  const nav = d6.getByRole("group", { name: "3D navigation" });
  const front = d6.getByText("Front", { exact: true });
  const position = () => front.evaluate(el => (el as HTMLElement).style.transform);
  await expect.poll(position).not.toContain("-9999px");
  await page.waitForTimeout(500);
  const initial = await position();
  await nav.getByRole("button", { name: "Pan", exact: true }).click();
  await expect(nav.getByRole("button", { name: "Pan", exact: true })).toHaveAttribute("aria-pressed", "true");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x+box.width*0.50, y = box.y+box.height*0.50;
  expect(await canvas.evaluate((el, point) => document.elementFromPoint(point.x,point.y) === el, {x,y})).toBe(true);
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+95,y+35, { steps: 3 });
  await page.mouse.up();
  await expect.poll(position, {timeout: 15000}).not.toEqual(initial);
  await page.waitForTimeout(500);
  const panned = await position();
  await page.mouse.move(box.x+box.width*0.65, box.y+box.height*0.55);
  await page.mouse.wheel(0, -350);
  await expect.poll(position, {timeout: 15000}).not.toEqual(panned);
  await nav.getByRole("button", { name: "Rotate", exact: true }).click();
  await expect(nav.getByRole("button", { name: "Rotate", exact: true })).toHaveAttribute("aria-pressed", "true");
  await d6.getByRole("button", { name: "Show floor details" }).click();
  await d6.getByRole("button", { name: "ATM", exact: true }).click();
  await expect(d6.getByText(/far-right glass corner/)).toBeVisible();
  await d6.getByRole("button", { name: "Close floor details" }).click();
  await expect(d6.getByRole("list", { name: "Rooms on this floor" })).toBeHidden();
  await d6.getByRole("button", { name: "Reset 3D view" }).click();
  await expect(d6.getByRole("button", { name: /^Ground floor/ })).toHaveAttribute("aria-pressed", "true");
  await expect(canvas).toBeVisible();
});
