import { test, expect } from "@playwright/test";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools";

const questions = ["Help me plan my week", "Show my timetable for tomorrow", "Where is A1-210?"];
const tools = ["propose_study_plan", "get_demo_timetable", "find_demo_room"];

for (const live of [false, true]) test(`study repair and map in ${live ? "AI with scripted transport" : "Demo"}`, async ({ context, page }) => {
  test.setTimeout(90000);
  let calls = 0;
  await context.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: live, model: "gemini-2.5-flash" } });
    const body = route.request().postDataJSON();
    // The timetable reads the same snapshot as the UI without a provider round trip.
    const i = [0, 2][calls++];
    expect(live).toBe(true);
    expect(body.prompt).toBe(questions[i]);
    const run = createDemoExecutor({ prompt: body.prompt, context: sanitizeDemoContext(body.context), apiKey: "", model: "test" });
    const { card } = await run(tools[i], i === 2 ? { query: "A1-210" } : {});
    expect(card).toBeDefined();
    // Test both streamed and final-only cards. A repeated card should appear once.
    const frames = [
      ...(i === 2 ? [{ type: "card", card }, { type: "reset" }] : []),
      ...(i !== 1 ? [{ type: "card", card }] : []),
      { type: "final", mode: "gemini", model: "gemini-2.5-flash", text: "Here is the result.", cards: [card], tools: [] },
      { type: "done" },
    ];
    await route.fulfill({ contentType: "application/x-ndjson", body: frames.map(x => JSON.stringify(x)).join("\n") + "\n" });
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
  const last = page.locator("[data-agent-response]").last();
  const send = async (i: number) => {
    await page.getByRole("textbox", { name: "Message Compass" }).fill(questions[i]);
    await button("Send").click();
  };
  await page.goto("/connections");
  for (let i = 1; i <= 4; i++) {
    await button("Connect").click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/Last read at/)).toHaveCount(i);
  }
  await page.goto("/today", { waitUntil: "networkidle" });
  const demo = await context.newPage();
  await demo.goto("/demo", { waitUntil: "networkidle" });
  const trigger = async (title: string) => {
    await page.keyboard.press("Escape");
    await demo.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Trigger", exact: true }).click();
    await page.bringToFront();
    await button("Open Compass").click();
  };
  const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []).map((s: {start: string}) => s.start.slice(11,16)).sort());
  await page.bringToFront();
  await button("Ask Compass").click();
  await page.getByTitle("Assistant settings", {exact:true}).click();
  await button(live ? "AI" : "Demo").click();
  await send(0);
  await expect(button("Confirm & save")).toBeVisible();
  expect(await saved()).toEqual([]);
  await button("Confirm & save").click();
  await expect.poll(saved).toEqual(expect.arrayContaining(["13:30", "14:30"]));
  const before = await saved();
  await trigger("Add a Monday make-up");
  await expect(button("Approve 2 changes")).toBeVisible();
  expect(await saved()).toEqual(before);
  await button("Approve 2 changes").click();
  await expect.poll(saved).toEqual(expect.arrayContaining(["15:00", "18:00"]));
  await trigger("Move Tuesday");
  await expect(last).toContainText(/CST1103.*A1-210/);
  await send(1);
  await expect(last).toContainText("A1-210 (was A4-301)");
  await expect(last.getByText("Open timetable", { exact: true })).toHaveCount(1);
  await send(2);
  const open = last.getByText("Show on map", { exact: true });
  await expect(open).toHaveCount(1);
  await open.click();
  await expect(page.getByText("Destination: A1-210", { exact: true })).toBeVisible();
  expect(calls).toBe(live ? 2 : 0);
});
