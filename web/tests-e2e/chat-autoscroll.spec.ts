import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test("opening campus tools keeps the fullscreen header in place", async ({ page }) => {
  await page.setViewportSize({ width: 1568, height: 930 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/");
  await openHomeChat(page);
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const main = assistant.locator("[data-chat-main]");
  for (const section of ["Timetable", "Assignments"]) {
    const tools = assistant.getByRole("navigation", { name: "Campus tools" });
    if (await tools.getByRole("button",{name:"Campus tools"}).isVisible()) await tools.getByRole("button",{name:"Campus tools"}).click();
    await tools.getByRole("button", { name: section, exact: true }).click();
    const tool = assistant.getByRole("region", { name: `${section} page` });
    await expect(tool).toBeVisible();
    await expect(tool.getByRole("button", { name: "Back to Ask Compass" })).toBeInViewport({ratio:1});
    await expect(main.getByRole("button", {name:"New chat"})).toBeInViewport({ratio:1});
    expect(await main.evaluate(el => el.scrollTop)).toBe(0);
  }
  await assistant.getByRole("button", {name:"Back to Ask Compass"}).click();
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(assistant.getByRole("button", { name: "Full screen" })).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`study plan reply stops at its start and Latest reaches the end at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    const scroller = chat.locator("[data-chat-scroll]");
    await input.fill("Plan my week");
    await input.press("Enter");
    await expect(chat.getByRole("button", { name: "Confirm & save" })).toBeVisible({ timeout: 15000 });
    await expect(chat.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    // The plan is taller than the chat, so following stops with its start at the top.
    const reply = scroller.locator("[data-agent-response]").last();
    const replyOffset = () => reply.evaluate(el => el.getBoundingClientRect().top - el.closest("[data-chat-scroll]")!.getBoundingClientRect().top);
    await expect.poll(replyOffset).toBeGreaterThanOrEqual(0);
    expect(await replyOffset()).toBeLessThan(40);
    await scroller.evaluate(el => { el.scrollTop = 0; });
    const latest = chat.getByRole("button", { name: "Jump to latest message" });
    await expect(latest).toBeVisible();
    await latest.click();
    await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(4);
    await expect(latest).toBeHidden();
  });
}

// HANDOFF 5 Dec: following a long answer to its end pushed the start of the gap card above the chat.
for (const [width, height] of [[390, 700], [1280, 720]] as const) {
  test(`a long gap planner reply keeps its start in view at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await openHomeChat(page);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    const scroller = chat.locator("[data-chat-scroll]");
    await input.fill("Can I go to D6 for lunch before my next class?");
    await input.press("Enter");
    const reply = scroller.locator("[data-agent-response]").last();
    await expect(reply.getByLabel("Smart gap planner")).toBeVisible({ timeout: 15000 });
    await expect(chat.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    // The reply must be taller than the chat, or there is nothing to cap.
    const replyHeight = await reply.evaluate(el => el.getBoundingClientRect().height);
    expect(replyHeight).toBeGreaterThan(await scroller.evaluate(el => el.clientHeight));
    const replyOffset = () => reply.evaluate(el => el.getBoundingClientRect().top - el.closest("[data-chat-scroll]")!.getBoundingClientRect().top);
    await expect.poll(replyOffset).toBeGreaterThanOrEqual(0);
    // Late layout (card reveal, fonts, resize observer) must not carry the start away again.
    await page.waitForTimeout(600);
    const settled = await replyOffset();
    expect(settled).toBeGreaterThanOrEqual(0);
    expect(settled).toBeLessThan(40);
    const latest = chat.getByRole("button", { name: "Jump to latest message" });
    await expect(latest).toBeVisible();
    await latest.click();
    await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(4);
    await expect(latest).toBeHidden();
  });
}

test("reopening the assistant sheet returns to the start of a long reply", async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/timetable");
  const ask = page.getByRole("button", { name: "Ask Compass", exact: true });
  await ask.click();
  const chat = page.getByRole("dialog", { name: "Compass assistant" });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Can I go to D6 for lunch before my next class?");
  await input.press("Enter");
  const scroller = chat.locator("[data-chat-scroll]");
  const reply = scroller.locator("[data-agent-response]").last();
  await expect(reply.getByLabel("Smart gap planner")).toBeVisible({ timeout: 15000 });
  await expect(chat.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
  const replyOffset = () => reply.evaluate(el => el.getBoundingClientRect().top - el.closest("[data-chat-scroll]")!.getBoundingClientRect().top);
  await expect.poll(replyOffset).toBeGreaterThanOrEqual(0);
  // The sheet mounts a new scroller when it opens again.
  await chat.getByRole("button", { name: "Close assistant" }).click();
  await expect(chat).toHaveCount(0);
  await ask.click();
  await expect(reply.getByLabel("Smart gap planner")).toBeVisible();
  await expect.poll(replyOffset).toBeGreaterThanOrEqual(0);
  expect(await replyOffset()).toBeLessThan(40);
});
