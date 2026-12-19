import { expect, test } from "@playwright/test";

test("three-dot menu actions stay visible when the pointer leaves the message", async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    const text = "The library opens at 9 AM.";
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("complementary", { name: "Compass assistant" })
    .or(page.getByRole("dialog", { name: "Compass assistant" }));
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("When does the library open?");
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  const first = assistant.locator("[data-agent-response]").first();
  const more = first.getByRole("button", { name: "More actions for this response" });
  await more.click();
  const moreMenu = first.getByRole("group", { name: "More message actions" });
  const menuReply = moreMenu.getByRole("button", { name: "Reply", exact: true });
  await expect(moreMenu).toBeVisible();
  // Moving from a message to its top-layer popover must not depend on row hover or focus.
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.mouse.move(2, 2);
  await expect(menuReply).toHaveCSS("opacity", "1");
  await menuReply.hover();
  await expect(menuReply).toHaveCSS("opacity", "1");
  await menuReply.click();
  await expect(moreMenu).toHaveCount(0);
  await expect(assistant.getByText("Replying to Compass", { exact: true })).toBeVisible();
  await assistant.getByRole("button", { name: "Cancel reply" }).click();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(moreMenu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(moreMenu).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("reply to an older answer, react without a request, preserve the quote and reaction after reload", async ({ page }) => {
  const requests: { prompt: string; interactions?: { reply?: { messageId: number; text: string }; reactions: { messageId: number; emoji: string }[] } }[] = [];
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    requests.push(route.request().postDataJSON());
    const text = requests.length === 1 ? "The SWE204 assignment is due on Monday." :
      requests.length === 2 ? "The library opens at 9 AM." : "Monday is the assignment deadline.";
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", {exact:true});
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  const send = async (text: string) => {
    await composer.fill(text);
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("Tell me about my assignment");
  const first = assistant.locator("[data-agent-response]").first();
  await expect(first.getByRole("button", { name: "React to response" })).toBeEnabled();
  await send("When does the library open?");
  await expect(assistant.locator("[data-agent-response]").last().getByRole("button", { name: "React to response" })).toBeEnabled();
  await first.getByRole("button", { name: "React to response" }).click();
  await first.getByRole("button", { name: "React: Thinking" }).click();
  await expect(first.getByRole("button", { name: "Change reaction: Thinking" })).toBeVisible();
  expect(requests).toHaveLength(2);
  await first.getByRole("button", { name: "Reply to message" }).click();
  await expect(assistant.getByText("Replying to Compass", { exact: true })).toBeVisible();
  await assistant.getByRole("button", { name: "Cancel reply" }).click();
  await expect(assistant.getByText("Replying to Compass", { exact: true })).toHaveCount(0);
  await first.getByRole("button", { name: "Reply to message" }).click();
  await send("When is this due?");
  await expect(assistant.getByText("Monday is the assignment deadline.", { exact: true })).toBeVisible();
  expect(requests[2].prompt).toBe("When is this due?");
  expect(requests[2].interactions?.reply?.text).toContain("SWE204 assignment");
  expect(requests[2].interactions?.reactions[0].emoji).toBe("🤔");
  const quote = assistant.getByRole("button", { name: "Jump to quoted message" });
  await expect(quote).toBeVisible();
  await quote.click();
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS("outline-style", "none");
  await page.reload({ waitUntil: "networkidle" });
  if (!await assistant.isVisible()) await page.keyboard.press("ControlOrMeta+k");
  await expect(first.getByRole("button", { name: "Change reaction: Thinking" })).toBeVisible();
  await expect(quote).toBeVisible();
  await first.getByRole("button", { name: "Change reaction: Thinking" }).click();
  await first.getByRole("button", { name: "Remove Thinking reaction" }).click();
  await expect(first.getByRole("button", { name: "React to response" })).toBeVisible();
  expect(requests).toHaveLength(3);
  await first.locator("[data-message-gesture]").click({ button: "right" });
  const menu = first.getByRole("group", { name: "Message actions", exact: true });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("button", { name: "Copy text" })).toBeVisible();
  await menu.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(assistant.getByText("Replying to Compass", { exact: true })).toBeVisible();
});

test.describe("touch message actions", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("swipe replies instead of opening history; long press opens message actions", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "CDP touch input requires Chromium");
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.route("**/api/agent", async route => {
      if (route.request().method() === "GET") {
        await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
        return;
      }
      const text = "The assignment is due on Monday. Review the requirements before submitting.";
      await route.fulfill({ contentType: "application/x-ndjson", body: [
        { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [] }, { type: "done" },
      ].map(event => JSON.stringify(event)).join("\n") + "\n" });
    });
    await page.goto("/courses", { waitUntil: "networkidle" });
    await page.keyboard.press("ControlOrMeta+k");
    const assistant = page.getByRole("dialog", { name: "Compass assistant" });
    const composer = assistant.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("Tell me about my assignment");
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
    const answer = assistant.locator("[data-agent-response]").last();
    await expect(answer.getByRole("button", { name: "Reply to message" })).toBeEnabled();
    const bubble = answer.locator("[data-message-gesture]");
    await bubble.scrollIntoViewIfNeeded();
    const box = (await bubble.boundingBox())!;
    const x = Math.max(32, box.x + 20);
    const y = box.y + 16;
    const cdp = await context.newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", px = 0, py = 0) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x: px, y: py, id: 0 }] });
    await touch("touchStart", x, y);
    await touch("touchMove", x + 90, y);
    await touch("touchEnd");
    await expect(assistant.getByText("Replying to Compass", { exact: true })).toBeVisible();
    await expect(assistant.getByRole("button", { name: "Toggle conversation history" })).toHaveAttribute("aria-expanded", "false");
    await assistant.getByRole("button", { name: "Cancel reply" }).click();
    await bubble.scrollIntoViewIfNeeded();
    const b = (await bubble.boundingBox())!;
    await touch("touchStart", Math.max(32, b.x + 20), b.y + 16);
    await page.waitForTimeout(600);
    await touch("touchEnd");
    const menu = answer.getByRole("group", { name: "Message actions", exact: true });
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "React: Heart" }).click();
    await expect(answer.getByRole("button", { name: "Change reaction: Heart" })).toBeVisible();
    await expect(menu).toHaveCount(0);
  });
});

test("AI reaction-only replies attach to user messages, restore and do not suppress a real question", async ({ page }) => {
  const requests: { prompt: string; allowSocialReaction?: boolean }[] = [];
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    const request = route.request().postDataJSON();
    requests.push(request);
    const thanks = request.prompt === "Thanks for helping me";
    const celebration = request.prompt === "I finally finished all my assignments";
    const text = thanks ? "" : celebration ? "Enjoy your weekend." : "The library opens at 9 AM.";
    const agentReaction = thanks ? "❤️" : celebration ? "🎉" : undefined;
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      ...(text ? [{ type: "text", text }] : []),
      { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [], agentReaction }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  if (!await assistant.isVisible()) await page.keyboard.press("ControlOrMeta+k");
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  const send = async (prompt: string) => {
    await composer.fill(prompt);
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("Thanks for helping me");
  await expect(assistant.getByRole("status", { name: "Compass reacted: Heart" })).toBeVisible();
  await expect(assistant.locator("[data-agent-response]")).toHaveCount(0);
  expect(requests[0].allowSocialReaction).toBe(true);
  expect(requests).toHaveLength(1);
  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant.getByRole("status", { name: "Compass reacted: Heart" })).toBeVisible();
  await expect(assistant.locator("[data-agent-response]")).toHaveCount(0);
  await expect(assistant.getByRole("button", { name: "Regenerate reaction" })).toHaveCount(0);
  expect(requests).toHaveLength(1);
  await send("I finally finished all my assignments");
  await expect(assistant.getByRole("status", { name: "Compass reacted: Celebrate" })).toBeVisible();
  await expect(assistant.getByText("Enjoy your weekend.", { exact: true })).toBeVisible();
  expect(requests[1].allowSocialReaction).toBe(true);
  await send("Thanks, when does the library open?");
  await expect(assistant.getByText("The library opens at 9 AM.", { exact: true })).toBeVisible();
  expect(requests[2].allowSocialReaction).toBe(false);
  await assistant.getByRole("button", { name: "New chat" }).click();
  await expect(assistant.getByRole("status", { name: /^Compass reacted:/ })).toHaveCount(0);
});

test("model-chosen bubbles keep independent reactions, exact quote targeting and reload identity", async ({ page }) => {
  const requests: { prompt: string; interactions?: { reply?: { segment?: number; text: string }; reactions: { segment?: number; emoji: string }[] } }[] = [];
  const segments = ["Your assignment is due on Monday.", "Your afternoon tutorial has been cancelled.", "Would you like to plan your afternoon?"];
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    requests.push(route.request().postDataJSON());
    const first = requests.length === 1;
    const text = first ? segments.join("\n\n") : "The mathematics tutorial.";
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [], messageSegments: first ? segments : undefined }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  if (!await assistant.isVisible()) await page.keyboard.press("ControlOrMeta+k");
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  const send = async (prompt: string) => {
    await composer.fill(prompt);
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("Give me a short update");
  const bubbles = assistant.locator("[data-chat-segment-id]");
  await expect(bubbles).toHaveCount(3);
  await bubbles.nth(0).getByRole("button", { name: "React to response" }).click();
  await bubbles.nth(0).getByRole("button", { name: "React: Thumbs up" }).click();
  await bubbles.nth(1).getByRole("button", { name: "React to response" }).click();
  await bubbles.nth(1).getByRole("button", { name: "React: Thinking" }).click();
  await expect(bubbles.nth(0).getByRole("button", { name: "Change reaction: Thumbs up" })).toBeVisible();
  await expect(bubbles.nth(1).getByRole("button", { name: "Change reaction: Thinking" })).toBeVisible();
  await bubbles.nth(1).getByRole("button", { name: "Reply to message" }).click();
  await expect(assistant.getByText("Replying to Compass", { exact: true })).toBeVisible();
  await send("Which tutorial?");
  await expect(assistant.getByText("The mathematics tutorial.", { exact: true })).toBeVisible();
  expect(requests[1].interactions?.reply).toMatchObject({ segment: 1, text: segments[1] });
  expect(requests[1].interactions?.reactions.map(r => [r.segment, r.emoji])).toEqual([[0, "👍"], [1, "🤔"]]);
  await assistant.getByRole("button", { name: "Jump to quoted message" }).click();
  await expect(bubbles.nth(1)).toBeFocused();
  await page.reload({ waitUntil: "networkidle" });
  await expect(bubbles).toHaveCount(3);
  await expect(bubbles.nth(0).getByRole("button", { name: "Change reaction: Thumbs up" })).toBeVisible();
  await expect(bubbles.nth(1).getByRole("button", { name: "Change reaction: Thinking" })).toBeVisible();
});

test("reaction feedback can proactively clarify, stay silent and yield to typed input", async ({ page }) => {
  let normalRequests = 0;
  let releaseDelayed: (() => void) | undefined;
  const delayed = new Promise<void>(resolve => { releaseDelayed = resolve; });
  const feedbackRequests: { target: { text: string; segment?: number }; emoji: string; originalQuestion: string }[] = [];
  const segments = ["Recursion solves a smaller problem.", "A base case ends the recursion."];
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    const body = route.request().postDataJSON();
    if (body.kind === "reaction-feedback") {
      feedbackRequests.push(body.feedback);
      if (feedbackRequests.length === 3) {
        await delayed;
        await route.fulfill({ json: { text: "Late follow-up must not appear.", saved: false } }).catch(() => {});
      } else await route.fulfill({ json: { text: feedbackRequests.length === 1 ? "The base case is the stopping condition." : "", saved: false } });
      return;
    }
    normalRequests++;
    const text = segments.join("\n\n");
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [], messageSegments: segments }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  if (!await assistant.isVisible()) await page.keyboard.press("ControlOrMeta+k");
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  const send = async (prompt: string) => {
    await composer.fill(prompt);
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
  };
  const react = async (index: number, emoji: string) => {
    const bubble = assistant.locator("[data-chat-segment-id]").nth(index);
    await bubble.getByRole("button", { name: /React to response|Change reaction:/ }).click();
    await bubble.getByRole("button", { name: emoji, exact: true }).click();
  };
  await send("Explain recursion");
  await expect(assistant.locator("[data-chat-segment-id]")).toHaveCount(2);
  await react(0, "React: Thumbs up");
  await page.waitForTimeout(1400);
  expect(feedbackRequests).toHaveLength(0);
  await react(1, "React: Thinking");
  await expect(assistant.getByText("The base case is the stopping condition.", { exact: true })).toBeVisible();
  expect(normalRequests).toBe(1);
  expect(feedbackRequests).toHaveLength(1);
  expect(feedbackRequests[0]).toMatchObject({ target: { segment: 1, text: segments[1] }, emoji: "🤔", originalQuestion: "Explain recursion" });
  await expect(assistant.getByText("Following up on your 🤔 reaction", { exact: true })).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(assistant.getByText("The base case is the stopping condition.", { exact: true })).toBeVisible();
  await expect(assistant.getByText("Following up on your 🤔 reaction", { exact: true })).toBeVisible();
  await assistant.getByRole("button", { name: "Jump to quoted message" }).click();
  await expect(assistant.locator("[data-chat-segment-id]").nth(1)).toBeFocused();
  await send("Another example please");
  await expect(assistant.locator("[data-chat-segment-id]")).toHaveCount(4);
  await react(3, "React: Thinking");
  await composer.fill("Wait, I have a different question");
  await page.waitForTimeout(1450);
  expect(feedbackRequests).toHaveLength(1);
  await composer.fill("");
  await react(3, "Remove Thinking reaction");
  await react(3, "React: Thinking");
  await expect.poll(() => feedbackRequests.length).toBe(2);
  await expect(assistant.getByText("Considering your reaction...", { exact: true })).toHaveCount(0);
  await expect(assistant.locator("[data-agent-response]")).toHaveCount(3);
  await react(3, "Remove Thinking reaction");
  await react(3, "React: Thinking");
  await page.waitForTimeout(1400);
  expect(feedbackRequests).toHaveLength(2);
  await send("Explain another concept");
  await expect(assistant.locator("[data-chat-segment-id]")).toHaveCount(6);
  await react(5, "React: Thinking");
  await expect.poll(() => feedbackRequests.length).toBe(3);
  await expect(assistant.getByRole("button", { name: "Cancel reaction follow-up" })).toBeVisible();
  await assistant.getByRole("button", { name: "New chat" }).click();
  releaseDelayed?.();
  await expect(assistant.locator("[data-agent-response]")).toHaveCount(0);
  await expect(assistant.getByRole("button", { name: "Cancel reaction follow-up" })).toHaveCount(0);
  await expect(assistant.getByText("Late follow-up must not appear.", { exact: true })).toHaveCount(0);
});

test("directed quotes use real historical user messages and automatic reaction follow-ups can be disabled", async ({ page }) => {
  let feedbackCount = 0;
  const requests: { prompt: string; interactions?: { replyCandidates?: { messageId: number; role: string; text: string }[] } }[] = [];
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
      return;
    }
    const body = route.request().postDataJSON();
    if (body.kind === "reaction-feedback") {
      feedbackCount++;
      await route.fulfill({ json: { text: "Optional clarification.", saved: false } });
      return;
    }
    requests.push(body);
    const text = requests.length === 1 ? "The library is one option." : "Understood. We can consider another location.";
    const candidate = body.interactions?.replyCandidates?.find((r: { text: string }) => r.text === "I prefer studying in the library.");
    await route.fulfill({ contentType: "application/x-ndjson", body: [
      { type: "text", text }, { type: "final", text, model: "gemini-2.5-flash", tools: [], cards: [], directedReply: candidate }, { type: "done" },
    ].map(event => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  if (!await assistant.isVisible()) await page.keyboard.press("ControlOrMeta+k");
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  const send = async (prompt: string) => {
    await composer.fill(prompt);
    await assistant.getByRole("button", { name: "Send", exact: true }).click();
  };
  await send("I prefer studying in the library.");
  await expect(assistant.getByText("The library is one option.", { exact: true })).toBeVisible();
  await send("Actually not the library");
  const answer = assistant.locator("[data-agent-response]").last();
  await expect(answer.getByRole("button", { name: "Jump to quoted message" })).toBeVisible();
  expect(requests[1].interactions?.replyCandidates?.[0].text).toBe("I prefer studying in the library.");
  await answer.getByRole("button", { name: "Jump to quoted message" }).click();
  await expect(assistant.locator("[data-chat-message-id]").first()).toBeFocused();
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await assistant.getByRole("checkbox", { name: /Automatic reaction follow-ups/ }).uncheck();
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await answer.getByRole("button", { name: "React to response" }).click();
  await answer.getByRole("button", { name: "React: Thinking", exact: true }).click();
  await page.waitForTimeout(1400);
  expect(feedbackCount).toBe(0);
  await page.reload({ waitUntil: "networkidle" });
  await expect(answer.getByRole("button", { name: "Jump to quoted message" })).toBeVisible();
  await expect(answer.getByRole("button", { name: "Change reaction: Thinking" })).toBeVisible();
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await expect(assistant.getByRole("checkbox", { name: /Automatic reaction follow-ups/ })).not.toBeChecked();
  await assistant.getByRole("button", { name: "Clear memory" }).click();
  await assistant.getByTitle("Assistant settings", { exact: true }).click();
  await send("What else can we do?");
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2].interactions?.replyCandidates ?? []).toHaveLength(0);
});
