import { expect, test } from "@playwright/test";

const BUFFER_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: false, data: "fictional_demo" }),
      });
      return;
    }
    await route.continue();
  });
  await page.route("**/api/briefing", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, mode: "offline" }),
    }),
  );
});

test("Upcoming club events shortcut matches the On Campus event list in AI mode", async ({ page }) => {
  let aiRequests = 0;
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, model: "gemini-2.5-flash" }) });
    } else {
      aiRequests += 1;
      await route.fulfill({ status: 500, body: "Unexpected AI request" });
    }
  });
  await page.goto("/today");
  const card = page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: /^On Campus$/ }) });
  await card.click();
  const titles = await page.getByRole("dialog").locator(".brief-campus-event h3").allTextContents();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Upcoming club events" }).click();
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const list = assistant.getByRole("region", { name: "Upcoming campus events" });
  await expect(list).toContainText("Simulated events as of 23 November 2026.");
  await expect(list.getByRole("listitem")).toHaveCount(titles.length);
  for (const title of titles) await expect(list.getByRole("button", { name: `Does ${title} fit my timetable?` })).toBeVisible();
  expect(aiRequests).toBe(0);
});

test("Phase 1: multi-conversation history, search, date grouping, reload recovery, and context isolation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");

  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });

  // Conversation A: D6 + 30 min gap context
  await composer.fill("Can I go to D6 for lunch before my next class?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByLabel("Smart gap planner").last()).toBeVisible({ timeout: 15000 });

  await composer.fill("What if I only have 30 minutes?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByLabel("Smart gap planner").last()).toContainText("30 minutes free");
  await expect(assistant.getByLabel("Active conversation context")).toContainText("To D6");

  // Start Conversation B: Club query (must not leak D6/30 min context)
  await assistant.getByRole("button", { name: "New chat" }).click();
  await composer.fill("what are the clubs that I join");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible();
  await expect(assistant.getByLabel("Active conversation context").filter({ hasText: /To D6|30 min/ })).toHaveCount(0);

  // Reload browser and confirm active Conversation B restores cleanly
  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant).toBeVisible(); // A desktop reload restores the open chat in this tab.
  await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible();

  // Open History sidebar: Today bucket contains both chats
  await assistant.getByRole("button", { name: "Toggle conversation history" }).click();
  const history = assistant.getByRole("complementary", { name: "Conversation history" });
  await expect(history.getByRole("region", { name: "Today" })).toBeVisible();

  // Search by message content for D6 and reopen Conversation A
  await history.getByRole("searchbox", { name: "Search chats" }).fill("30 minutes");
  await expect(history).toContainText("D6");
  await history.locator("button").filter({ hasText: /D6/i }).first().click();

  // Restored card shows historical badge and preserved context + trace
  await expect(assistant.getByLabel("Smart gap planner").last()).toContainText("Historical estimate");
  await expect(assistant.getByLabel("Active conversation context")).toContainText("To D6");
  await expect(assistant.getByRole("button", { name: /^Used [0-9]+ tools?\. Show details$/ }).first()).toBeVisible();
});

test("Card safety: restored saved actions do not duplicate and live booking cards track real state", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });

  // Book a study room via the assistant card
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });

  await composer.fill("Book a study room for 2 tomorrow at 3pm");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const roomsCard = assistant.getByRole("region", { name: "Library rooms you can book" }).last();
  await expect(roomsCard).toBeVisible({ timeout: 15000 });
  await roomsCard.getByRole("button", { name: "Book" }).first().click();
  await expect(roomsCard.getByText("Booked", { exact: true })).toBeVisible();

  // Thread 1: ask about library bookings
  await composer.fill("What rooms have I booked?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const bookingsCard = assistant.getByRole("region", { name: "Your library room bookings" }).last();
  await expect(bookingsCard).toContainText("1 active");

  // Thread 2: save a personal calendar entry
  await assistant.getByRole("button", { name: "New chat" }).click();
  await composer.fill("I need to go to swimming later");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await assistant.getByLabel("Starts").fill("17:00");
  await assistant.getByRole("button", { name: "Add to calendar" }).click();
  await expect(assistant).toContainText("Added to your calendar: Go to swimming");

  // Reload page and confirm Thread 2's PlanEntryCard stays locked in saved state
  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant).toBeVisible(); // A desktop reload restores the open chat in this tab.
  await expect(assistant).toContainText("Previously saved:");
  await expect(assistant.getByRole("button", { name: "Add to calendar" })).toHaveCount(0);

  // Switch back to Thread 1, cancel the booking, reload, and verify live state updates
  await assistant.getByRole("button", { name: "Toggle conversation history" }).click();
  const history = assistant.getByRole("complementary", { name: "Conversation history" });
  await history.locator("button").filter({ hasText: /study room|booking/i }).first().click();

  const restoredBookings = assistant.getByRole("region", { name: "Your library room bookings" }).last();
  await expect(restoredBookings).toContainText("Live browser state");
  await expect(restoredBookings).toContainText("1 active");
  await restoredBookings.getByRole("button", { name: "Cancel booking" }).first().click();
  await restoredBookings.getByRole("button", { name: "Confirm cancel" }).first().click();

  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant).toBeVisible(); // A desktop reload restores the open chat in this tab.
  const afterCancel = assistant.getByRole("region", { name: "Your library room bookings" }).last();
  await expect(afterCancel).toContainText("Live browser state");
  await expect(afterCancel).toContainText("0 active, 1 cancelled");
});

test("Phase 2: rename, pin, archive, delete confirmation, simplified actions, prompt versions on edit, and expand", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Exercise the side sheet on a non-Today route; Today embeds its chat.
  await page.goto("/mail", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");

  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });

  await composer.fill("Help me plan my week");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("region", { name: "Review proposed study plan" })).toBeVisible({ timeout: 15000 });

  // Ordinary response actions are intentionally removed.
  await expect(assistant.getByRole("button", { name: "Copy response" })).toHaveCount(0);
  await expect(assistant.getByRole("button", { name: "Regenerate response" })).toHaveCount(0);

  // Edit the prompt and keep both versions in one conversation.
  await assistant.getByRole("button", { name: "Edit prompt" }).first().click();
  const editBox = assistant.getByRole("textbox", { name: "Edit prompt text" });
  await editBox.fill("What are my upcoming deadlines?");
  await assistant.getByRole("group", { name: "Edit message" }).getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("button", { name: "Previous version" })).toBeEnabled({ timeout: 15000 });
  await expect(assistant.getByRole("group", { name: "Prompt versions" })).toContainText("2/2");
  await assistant.getByRole("button", { name: "Previous version" }).click();
  await expect(assistant.getByRole("region", { name: "Review proposed study plan" })).toBeVisible();
  await assistant.getByRole("button", { name: "Next version" }).click();
  await expect(assistant.getByText("What are my upcoming deadlines?", { exact: true })).toBeVisible();

  // Full screen auto-opens history sidebar; Return to side panel collapses it cleanly
  await assistant.getByRole("button", { name: "Full screen" }).click();
  await expect(assistant.getByRole("button", { name: "Return to side panel" })).toHaveAttribute("aria-pressed", "true");
  await expect(assistant.getByRole("complementary", { name: "Conversation history" })).toBeVisible();
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(assistant.getByRole("button", { name: "Full screen" })).toHaveAttribute("aria-pressed", "false");

  // History management: Rename, Pin, Archive/Unarchive, Delete with Cancel then Confirm
  await assistant.getByRole("button", { name: "Toggle conversation history" }).click();
  const history = assistant.getByRole("complementary", { name: "Conversation history" });
  // The conversation title now sits in the header beside the agent name, so read it from the history list.
  const renameLabel = await history.getByRole("button", { name: /^Rename / }).first().getAttribute("aria-label");
  const safeName = renameLabel?.replace(/^Rename /, "").trim() || "New chat";

  await history.getByRole("button", { name: `Rename ${safeName}` }).click();
  const renameInput = history.getByRole("textbox", { name: "Rename conversation" });
  await renameInput.fill("Deadlines check");
  await renameInput.press("Enter");
  await expect(history.getByRole("button", { name: "Pin Deadlines check" })).toBeVisible();

  await history.getByRole("button", { name: "Pin Deadlines check" }).click();
  await expect(history.getByRole("region", { name: "Pinned" })).toContainText("Deadlines check");

  await history.getByRole("button", { name: "Archive Deadlines check" }).click();
  await history.getByRole("tab", { name: /Archived \(1\)/ }).click();
  await expect(history).toContainText("Deadlines check");
  await history.getByRole("button", { name: "Unarchive Deadlines check" }).click();
  await history.getByRole("tab", { name: /Active/ }).click();

  // Delete confirmation: Cancel preserves, Confirm removes
  await history.getByRole("button", { name: "Delete Deadlines check" }).click();
  const confirmDialog = page.getByRole("dialog", { name: "Delete this chat?" });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(history).toContainText("Deadlines check");

  await history.getByRole("button", { name: "Delete Deadlines check" }).click();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Delete chat" }).click();
  await expect(history).not.toContainText("Deadlines check");
  await expect(history).not.toContainText(/plan my week/i);
});

test("Phase 3: streaming Stop and Retry recovery, Shift+Enter newlines, attachment metadata, and shortcuts", async ({ page }) => {
  await page.unroute("**/api/agent");
  let streamAttempts = 0;
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
      });
      return;
    }
    streamAttempts++;
    if (streamAttempts === 1) {
      const partial =
        JSON.stringify({ type: "tool", id: "t-1", tool: "get_my_clubs", input: "Live state", status: "running" }) + "\n" +
        JSON.stringify({ type: "tool", id: "t-1", tool: "get_my_clubs", input: "Live state", status: "done", output: "Checked clubs", elapsedMs: 5 }) + "\n" +
        JSON.stringify({ type: "text", text: "Partial streamed club summary before stop" }) + "\n";
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        await route.fulfill({
          status: 200,
          contentType: "application/x-ndjson; charset=utf-8",
          body: partial,
        });
      } catch {}
      return;
    }
    const full =
      JSON.stringify({ type: "text", text: "Recovered streamed answer after retry." }) + "\n" +
      JSON.stringify({ type: "final", text: "Recovered streamed answer after retry.", model: "gemini-2.5-flash", tools: [], cards: [] }) + "\n" +
      JSON.stringify({ type: "done" }) + "\n";
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: full,
    });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");

  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });

  // Shift+Enter inserts newline without sending
  await composer.click();
  await composer.type("Line one");
  await page.keyboard.press("Shift+Enter");
  await composer.type("Line two");
  await expect(composer).toHaveValue("Line one\nLine two");

  // Attachment preview displays size and privacy note; raw image is never persisted
  // Attaching a picture moved from Explore tools to the composer's Add attachments or tools menu.
  await assistant.getByRole("button", { name: "Add attachments or tools" }).click();
  const fileChooserPromise = page.waitForEvent("filechooser");
  await assistant.getByRole("button", { name: "Attach an event poster or screenshot" }).click();
  const chooser = await fileChooserPromise;
  await chooser.setFiles({ name: "poster.png", mimeType: "image/png", buffer: BUFFER_PNG });
  await expect(assistant.getByLabel("Attached picture")).toContainText("poster.png");
  await expect(assistant.getByLabel("Attached picture")).toContainText("Raw image is never saved");
  await assistant.getByRole("button", { name: "Remove picture" }).click();

  // Trigger streamed request and stop immediately, or retry
  await composer.fill("Tell me about clubs");
  await composer.press("Enter");
  const stopBtn = assistant.getByRole("button", { name: "Stop", exact: true });
  await expect(stopBtn).toBeVisible();
  await stopBtn.click();
  await expect(assistant).toContainText("Generation stopped");

  // Retry completes cleanly via NDJSON final chunk
  await assistant.getByRole("button", { name: "Retry" }).click();
  await expect(assistant).toContainText("Recovered streamed answer after retry.");

  // Keyboard shortcuts toggle History and start New chat. The inline Today chat
  // only takes them while focus is inside it, so the page keeps its own keys.
  await assistant.getByRole("textbox", { name: "Message Compass" }).focus();
  await page.keyboard.press("ControlOrMeta+Shift+h");
  await expect(assistant.getByRole("complementary", { name: "Conversation history" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+o");
  await expect(assistant.getByRole("heading", { name: /What's next/ })).toBeVisible();
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("Phase 4 & resilience: Clear memory, Temporary chat, corrupted storage recovery, Reset demo, mobile, and dark mode", async ({ page }) => {
  // Seed corrupted localStorage backup before first load (with clean IndexedDB)
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded-corrupt-once")) {
      localStorage.setItem("xmum-compass:chats:v1", "{corrupted-json");
      sessionStorage.setItem("seeded-corrupt-once", "1");
    }
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");

  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });

  // Corrupted storage recovery notice appeared cleanly without blocking usage
  await expect(assistant).toContainText("Recovered from unreadable chat data");

  // Send a saved conversation with active memory
  await composer.fill("Can I go to D6 for lunch before my next class?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByLabel("Active conversation context")).toContainText("To D6");

  // Clear memory wipes context chips while keeping visible messages
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Clear memory" }).click();
  await expect(assistant).toContainText("Session memory cleared. Previous messages stay visible.");
  await expect(assistant.getByLabel("Smart gap planner")).toBeVisible();

  // Temporary chat on mobile drawer
  await assistant.getByRole("button", { name: "Toggle conversation history" }).click();
  const mobileHistory = assistant.getByRole("complementary", { name: "Conversation history" });
  await expect(mobileHistory).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await mobileHistory.getByRole("button", { name: "Close conversation history" }).click();
  await assistant.getByRole("button", { name: "Temporary chat" }).click();
  await expect(assistant).toContainText("Not saved");
  await composer.fill("what are the clubs that I join");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible();

  // Reload: temporary chat must NOT be persisted; previous saved chat remains
  await page.reload({ waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(assistant.getByLabel("Smart gap planner")).toBeVisible();
  await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toHaveCount(0);

  // Reset demo clears saved conversation history
  // On phones the root is the chat itself and More is a sheet, so reset from the Settings page.
  await page.locator(".compass-bottom-nav").getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "More" }).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/more$/);
  await page.locator("main").getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Confirm reset" }).click();

  // Reset demo brings back the first-run welcome on the next page. Skip it before opening Compass.
  await page.goto("/", { waitUntil: "networkidle" });
  const skipOnboarding = page.getByRole("button", { name: "Skip for now" });
  await expect(skipOnboarding).toBeVisible();
  await skipOnboarding.click();
  await expect(skipOnboarding).toBeHidden();
  await page.getByRole("link", { name: "Compass", exact: true }).click();
  await assistant.getByRole("button", { name: "Toggle conversation history" }).click();
  // The reset removes the earlier chats. Skipping the welcome leaves only Compass's own greeting.
  const history = assistant.getByRole("complementary", { name: "Conversation history" });
  await expect(history).toContainText("Welcome to Compass");
  await expect(history).not.toContainText("D6");
});

test("Side Panel <-> Full-screen mode switching preserves campus page, live stream, cards, draft, and attachments", async ({ page }) => {
  await page.unroute("**/api/agent");
  let postCount = 0;
  await page.route("**/api/agent", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
      });
      return;
    }
    postCount++;
    const stream =
      JSON.stringify({ type: "tool", id: "live-1", tool: "get_demo_assignments", input: "Demo", status: "running" }) + "\n" +
      JSON.stringify({ type: "tool", id: "live-1", tool: "get_demo_assignments", input: "Demo", status: "done", output: "2 urgent tasks", elapsedMs: 6 }) + "\n" +
      JSON.stringify({ type: "text", text: "Streamed deadlines overview preserved across mode switch." }) + "\n" +
      JSON.stringify({ type: "final", text: "Streamed deadlines overview preserved across mode switch.", model: "gemini-2.5-flash", tools: [], cards: [] }) + "\n" +
      JSON.stringify({ type: "done" }) + "\n";
    await new Promise((resolve) => setTimeout(resolve, 450));
    try {
      await route.fulfill({
        status: 200,
        contentType: "application/x-ndjson; charset=utf-8",
        body: stream,
      });
    } catch {}
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/hub?section=map", { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/hub\?section=map/);

  // Open in Side Panel Mode (non-modal beside Map page) and interact in offline Demo mode first
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const workspace = assistant.locator("[data-assistant-mode]");
  await expect(workspace).toHaveAttribute("data-assistant-mode", "side");
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "Demo", exact: true }).click();

  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  await composer.fill("What if I attend the club event tonight?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const simCard = assistant.getByLabel("What-if simulation").last();
  await expect(simCard).toBeVisible({ timeout: 15000 });
  await simCard.getByRole("button", { name: "30 min", exact: true }).click();
  await expect(simCard).toContainText("310 min free");

  // Type an unsent draft and attach a picture before switching modes
  await composer.fill("Draft follow-up before mode switch");
  await assistant.locator('input[type="file"]').setInputFiles({ name: "poster.png", mimeType: "image/png", buffer: BUFFER_PNG });
  await expect(assistant.getByLabel("Attached picture")).toContainText("poster.png");

  // Switch to Full-screen Mode: card state, draft, attachment, and session memory stay intact with 0 API calls
  await assistant.getByRole("button", { name: "Full screen" }).click();
  await expect(workspace).toHaveAttribute("data-assistant-mode", "fullscreen");
  await expect(assistant.getByRole("complementary", { name: "Conversation history" })).toBeVisible();
  await expect(assistant.getByLabel("What-if simulation").last()).toContainText("310 min free");
  await expect(composer).toHaveValue("Draft follow-up before mode switch");
  await expect(assistant.getByLabel("Attached picture")).toContainText("poster.png");
  expect(postCount).toBe(0);

  // Switch back to Side Panel Mode and confirm underlying Map route is preserved
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(workspace).toHaveAttribute("data-assistant-mode", "side");
  await expect(page).toHaveURL(/\/hub\?section=map/);
  await expect(composer).toHaveValue("Draft follow-up before mode switch");
  await expect(assistant.getByLabel("Attached picture")).toContainText("poster.png");
  await assistant.getByRole("button", { name: "Remove picture" }).click();

  // Trigger live NDJSON stream and switch to Full-screen mid-stream without duplicating requests
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("button", { name: "AI", exact: true }).click();
  await composer.fill("Check my streamed deadlines");
  await composer.press("Enter");
  await expect(assistant.getByRole("button", { name: "Stop", exact: true })).toBeVisible();

  await assistant.getByRole("button", { name: "Full screen" }).click();
  await expect(workspace).toHaveAttribute("data-assistant-mode", "fullscreen");
  await expect(assistant).toContainText("Streamed deadlines overview preserved across mode switch.", { timeout: 10000 });
  expect(postCount).toBe(1);

  // Return to Side Panel Mode after stream finishes: response stays intact
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(workspace).toHaveAttribute("data-assistant-mode", "side");
  await expect(assistant).toContainText("Streamed deadlines overview preserved across mode switch.");
  await expect(page).toHaveURL(/\/hub\?section=map/);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("Full-screen mode restores across reload and mobile keeps the product light palette with a dark OS preference", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Use the side sheet on a non-Today route; Today embeds its chat inline.
  await page.goto("/mail", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");

  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await assistant.getByRole("button", { name: "Full screen" }).click();

  // The current empty state shows direct campus shortcuts beside four quick tasks.
  const desktopQuickTasks = assistant.getByRole("group", { name: "Quick tasks" });
  await expect(desktopQuickTasks.getByRole("button")).toHaveCount(4);
  const tools = assistant.getByRole("navigation", { name: "Campus tools" });
  for (const name of ["Timetable", "Assignments", "Bookings", "Clubs & events"]) {
    await expect(tools.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await tools.getByRole("button", { name: "Bookings" }).click();
  await expect(page.locator('[data-tool-page="bookings"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-tool-page="bookings"]')).toBeHidden();
  await expect(assistant).toBeVisible();

  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What are my upcoming deadlines?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByText("Open Assignments")).toBeVisible({ timeout: 15000 });
  await expect(desktopQuickTasks).toHaveCount(0);

  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant).toBeVisible(); // A desktop reload restores the open chat in this tab.
  await expect(assistant.locator("[data-assistant-mode]")).toHaveAttribute("data-assistant-mode", "fullscreen");
  await expect(assistant.getByRole("complementary", { name: "Conversation history" })).toBeVisible();
  await expect(assistant.getByText("Open Assignments")).toBeVisible();
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(assistant.locator("[data-assistant-mode]")).toHaveAttribute("data-assistant-mode", "side");
  await assistant.getByRole("button", { name: "Close assistant" }).click();

  // Mobile edge-to-edge layout, dark mode tokens, and Campus tools navigation
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Ask Compass" }).click();
  await expect(assistant).toBeVisible();
  await expect(assistant.locator("[data-assistant-mode]")).toHaveAttribute("data-assistant-mode", "mobile-fullscreen");

  const geometry = await assistant.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { width: Math.round(r.width), height: Math.round(r.height), bg: cs.backgroundColor, color: cs.color };
  });
  expect(geometry.width).toBe(375);
  expect(geometry.height).toBe(812);
  expect(geometry.bg).not.toBe("rgb(255, 255, 255)");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(255, 255, 255)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await assistant.getByRole("button", { name: "New chat" }).click();
  await tools.getByRole("button", { name: "Clubs & events" }).click();
  const screen = page.getByRole("dialog", { name: "Campus tool" });
  await expect(screen.locator('[data-tool-page="clubs"]')).toBeVisible();
  expect(Math.round((await screen.boundingBox())!.width)).toBe(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(screen).toBeHidden();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("What clubs have I joined?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible({ timeout: 15000 });
});

test("Empty state adapts to current page, prefills complex prompts safely, and scopes follow-ups to the latest turn", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  // Library page recommends room actions first
  await page.goto("/library", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  const quickTasks = assistant.getByRole("group", { name: "Quick tasks" });
  await expect(quickTasks.getByRole("button", { name: "Book study room" })).toBeVisible();
  await expect(quickTasks.getByRole("button", { name: "My room bookings" })).toBeVisible();

  // Selecting a user-specific action prefills the composer cleanly without auto-submitting
  await quickTasks.getByRole("button", { name: "Book study room" }).click();
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  await expect(composer).toHaveValue("Book a study room for 2 people on ");
  await expect(assistant.getByLabel("Prompt completion tip")).toContainText("Add the day, time and group size");
  await expect(quickTasks).toBeVisible();
  await assistant.getByLabel("Prompt completion tip").getByRole("button", { name: "Clear" }).click();
  await expect(composer).toHaveValue("");

  // Assignments page (via /hub?section=assignments) adapts recommendations automatically
  await assistant.getByRole("button", { name: "Close assistant" }).click();
  await page.goto("/assignments", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(quickTasks.getByRole("button", { name: "Upcoming deadlines" })).toBeVisible();
  await expect(quickTasks.getByRole("button", { name: "Plan my week" })).toBeVisible();
  await expect(quickTasks.getByRole("button", { name: "Test a plan change" })).toBeVisible();

  // Read-only quick action runs immediately, hides empty state, and shows concise contextual follow-ups on latest turn only
  await quickTasks.getByRole("button", { name: "Upcoming deadlines" }).click();
  await expect(assistant.getByText("Open Assignments")).toBeVisible({ timeout: 15000 });
  await expect(quickTasks).toHaveCount(0);
  const followUps = assistant.getByLabel("Suggested follow-ups");
  await expect(followUps).toHaveCount(1);
  await expect(followUps.getByRole("button", { name: "Plan my week" })).toBeVisible();

  // Trigger a second turn: older turn's follow-up bar is hidden so only latest turn displays follow-ups
  await followUps.getByRole("button", { name: "Plan my week" }).click();
  await expect(assistant.getByRole("heading", { name: "Proposed study plan" })).toBeVisible({ timeout: 15000 });
  await expect(assistant.getByLabel("Suggested follow-ups")).toHaveCount(1);
  await expect(followUps.getByRole("button", { name: "Find study time today" })).toBeVisible();
  await expect(followUps.getByRole("button", { name: "Upcoming deadlines" })).toBeVisible();
  await expect(followUps.getByRole("button", { name: "Plan my week" })).toHaveCount(0);
});
