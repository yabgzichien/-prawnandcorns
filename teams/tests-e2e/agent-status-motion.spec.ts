import { expect, test, type Page } from "@playwright/test";

async function installControlledAgentStream(page: Page) {
  await page.addInitScript(() => {
    const origFetch = window.fetch.bind(window);
    let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;
    const encoder = new TextEncoder();

    const win = window as unknown as {
      __pushAgentEvent?: (payload: Record<string, unknown>) => void;
      __endAgentStream?: () => void;
    };

    win.__pushAgentEvent = (payload) => {
      if (!controllerRef) throw new Error("Agent stream has not started");
      controllerRef.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
    };

    win.__endAgentStream = () => {
      if (!controllerRef) return;
      controllerRef.close();
      controllerRef = null;
    };

    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (url.endsWith("/api/agent") && method === "GET") {
        return new Response(
          JSON.stringify({ configured: true, model: "gemini-2.5-flash", data: "fictional_demo" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.endsWith("/api/agent") && method === "POST") {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controllerRef = controller;
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-type": "application/x-ndjson" },
        });
      }
      if (url.endsWith("/api/briefing")) {
        return new Response(
          JSON.stringify({ configured: false, mode: "offline" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return origFetch(input, init);
    };
  });
}

async function openAssistantAndSend(page: Page, prompt: string) {
  const inline = page.getByRole("complementary", { name: "Compass assistant" });
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  const assistant = inline.or(dialog);
  if (!(await assistant.isVisible())) {
    const askButton = page.getByRole("button", { name: /Ask Compass|Ask/i }).first();
    if (await askButton.isVisible()) await askButton.click();
    else await page.keyboard.press("ControlOrMeta+k");
  }
  await expect(assistant).toBeVisible();
  const composer = assistant.getByRole("textbox", { name: "Message Compass" });
  await composer.fill(prompt);
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  return assistant;
}

async function exerciseRealPhaseTransitions(
  page: Page,
  label: string,
  options: { captureScreenshots: boolean },
) {
  await page.goto("/", { waitUntil: "networkidle" });
  const assistant = await openAssistantAndSend(page, "Plan my week around my classes");

  const processingRegion = assistant.locator("[data-agent-processing]");
  const orbCanvas = processingRegion.locator("canvas[aria-hidden='true']");
  const beamWrapper = assistant.locator("[data-beam]");

  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await expect(processingRegion).toHaveAttribute("data-agent-processing", "thinking");
  await expect(processingRegion).toContainText("Thinking");
  await expect(processingRegion).toHaveAttribute("data-border-beam", "off");

  // 1. Searching phase (lookup tool running)
  await page.evaluate(() => {
    const push = (window as unknown as { __pushAgentEvent: (p: Record<string, unknown>) => void }).__pushAgentEvent;
    push({
      type: "tool",
      id: "t-search",
      tool: "get_demo_timetable",
      input: "Week 10 fictional timetable",
      status: "running",
    });
  });

  await expect(processingRegion).toHaveAttribute("data-agent-processing", "searching");
  await expect(processingRegion).toHaveAttribute("data-border-beam", reduced ? "off" : "on");
  if (reduced) await expect(beamWrapper).not.toHaveAttribute("data-active", "");
  else await expect(beamWrapper).toHaveAttribute("data-active", "");
  await expect(orbCanvas).toBeVisible();
  await expect(processingRegion).toContainText("Checking information");

  if (options.captureScreenshots) {
    await page.screenshot({ path: test.info().outputPath(`${label}-1-searching.png`) });
  }

  // 2. Planning / weaving phase (study plan tool running)
  await page.evaluate(() => {
    const push = (window as unknown as { __pushAgentEvent: (p: Record<string, unknown>) => void }).__pushAgentEvent;
    push({
      type: "tool",
      id: "t-search",
      tool: "get_demo_timetable",
      input: "Week 10 fictional timetable",
      status: "done",
      output: "11 classes read",
      elapsedMs: 18,
    });
    push({
      type: "tool",
      id: "t-plan",
      tool: "propose_study_plan",
      input: "Assignments and classes",
      status: "running",
    });
  });

  await expect(processingRegion).toHaveAttribute("data-agent-processing", "planning");
  await expect(processingRegion).toHaveAttribute("data-border-beam", reduced ? "off" : "on");
  if (reduced) await expect(beamWrapper).not.toHaveAttribute("data-active", "");
  else await expect(beamWrapper).toHaveAttribute("data-active", "");
  await expect(orbCanvas).toBeVisible();
  await expect(processingRegion).toContainText("Preparing");

  if (options.captureScreenshots) {
    await page.screenshot({ path: test.info().outputPath(`${label}-2-weaving.png`) });
  }

  // 3. Composing phase (text streaming, beam turns off, orb stays in composing)
  await page.evaluate(() => {
    const push = (window as unknown as { __pushAgentEvent: (p: Record<string, unknown>) => void }).__pushAgentEvent;
    push({
      type: "tool",
      id: "t-plan",
      tool: "propose_study_plan",
      input: "Assignments and classes",
      status: "done",
      output: "2 study sessions proposed",
      elapsedMs: 24,
    });
    push({
      type: "text",
      text: "I checked your Week 10 classes and drafted two study blocks below.",
    });
  });

  await expect(processingRegion).toHaveAttribute("data-agent-processing", "composing");
  await expect(processingRegion).toHaveAttribute("data-border-beam", "off");
  await expect(beamWrapper).not.toHaveAttribute("data-active", "");
  await expect(orbCanvas).toBeVisible();
  await expect(processingRegion).toContainText("Responding");

  if (options.captureScreenshots) {
    await page.screenshot({ path: test.info().outputPath(`${label}-3-composing.png`) });
  }

  // 4. Waiting for user confirmation (done + card: both orb and beam are off)
  await page.evaluate(() => {
    const win = window as unknown as {
      __pushAgentEvent: (p: Record<string, unknown>) => void;
      __endAgentStream: () => void;
    };
    win.__pushAgentEvent({
      type: "card",
      card: {
        kind: "study-plan",
        proposal: {
          sessions: [
            {
              id: "s-1",
              taskId: "a2",
              title: "Quiz 3: Boolean Algebra",
              start: "2026-11-24T11:30:00+08:00",
              end: "2026-11-24T13:00:00+08:00",
            },
          ],
          blocked: [],
          assumptions: [],
          skipped: [],
        },
      },
    });
    win.__pushAgentEvent({ type: "final", model: "gemini-2.5-flash" });
    win.__pushAgentEvent({ type: "done" });
    win.__endAgentStream();
  });

  await expect(assistant.getByRole("button", { name: /Execution trace:/ })).toBeVisible();
  await expect(assistant.getByText("Quiz 3: Boolean Algebra")).toBeVisible();
  await expect(processingRegion).toHaveCount(0);
  await expect(beamWrapper).toHaveCount(0);

  if (options.captureScreenshots) {
    await page.screenshot({ path: test.info().outputPath(`${label}-4-awaiting-confirm.png`) });
  }

  // Verify no horizontal overflow
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasOverflow).toBe(false);
}

test.describe("Agent status motion (normal motion)", () => {
  test.use({ reducedMotion: "no-preference" });

  test("desktop light mode transitions searching -> weaving -> composing -> off", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await installControlledAgentStream(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await exerciseRealPhaseTransitions(page, "desktop-light", { captureScreenshots: true });
    expect(errors).toEqual([]);
  });

  test("mobile 390px light mode fits without overflow", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await installControlledAgentStream(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await exerciseRealPhaseTransitions(page, "mobile-light", { captureScreenshots: true });
    expect(errors).toEqual([]);
  });

  test("iPad 768px dark mode respects dark theme tokens and transitions cleanly", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ colorScheme: "dark" });
    await installControlledAgentStream(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await exerciseRealPhaseTransitions(page, "ipad-dark", { captureScreenshots: true });
    expect(errors).toEqual([]);
  });
});

test.describe("Agent status motion (reduced motion)", () => {
  test.use({ reducedMotion: "reduce" });

  test("desktop dark mode under prefers-reduced-motion keeps status clear and never hangs", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ colorScheme: "dark" });
    await installControlledAgentStream(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await exerciseRealPhaseTransitions(page, "desktop-dark-reduced", { captureScreenshots: true });
    expect(errors).toEqual([]);
  });
});

test("stream stays detached while reading and composer keeps its primary button", async ({ page }) => {
  await installControlledAgentStream(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const assistant = page.getByRole("complementary", { name: "Compass assistant" }).or(page.getByLabel("Compass assistant", { exact: true }));
  const input = assistant.getByRole("textbox", { name: "Message Compass" });
  const primary = assistant.locator("[data-composer-action]");
  await expect(primary).toHaveAttribute("data-composer-action", "live");
  await primary.evaluate(el => el.setAttribute("data-original-button", "yes"));
  await input.fill("Tell me more about my classes");
  await expect(primary).toHaveAttribute("data-composer-action", "send");
  await primary.click();
  await expect(primary).toHaveAttribute("data-composer-action", "stop");
  await expect(primary).toHaveAttribute("data-original-button", "yes");
  await expect(assistant.locator("[data-agent-processing]")).toContainText("Thinking");

  const first = Array.from({ length: 28 }, (_, i) => "Section " + (i + 1) + ": Review the fictional campus timetable and plan the next session.").join("\n\n");
  await page.evaluate(text => {
    const push = (window as unknown as { __pushAgentEvent: (event: object) => void }).__pushAgentEvent;
    push({ type: "text", text });
  }, first);
  const scroller = assistant.locator("[data-chat-scroll]");
  // A reply taller than the chat stops following at its own start instead of running to the end.
  const replyOffset = () => scroller.locator("[data-agent-response]").last().evaluate(el => el.getBoundingClientRect().top - el.closest("[data-chat-scroll]")!.getBoundingClientRect().top);
  await expect.poll(replyOffset).toBeGreaterThanOrEqual(0);
  expect(await replyOffset()).toBeLessThan(40);
  await scroller.evaluate(el => { el.scrollTop = 0; });
  const latest = assistant.getByRole("button", { name: "Jump to latest message" });
  await expect(latest).toBeVisible();
  const oldHeight = await scroller.evaluate(el => el.clientHeight);
  const lastText = first + "\n\nA final update arrives while you read.";
  await page.evaluate(text => {
    const push = (window as unknown as { __pushAgentEvent: (event: object) => void }).__pushAgentEvent;
    for (let n = 1; n <= 12; n++) push({ type: "text", text: text.slice(0, text.length - 12 + n) });
  }, lastText);
  await expect(assistant.getByText("A final update arrives while you read.", { exact: true })).toBeVisible();
  expect(await scroller.evaluate(el => el.scrollTop)).toBeLessThanOrEqual(4);
  expect(await scroller.evaluate(el => el.clientHeight)).toBe(oldHeight);
  await latest.click();
  await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(4);
  await page.evaluate(text => {
    const win = window as unknown as { __pushAgentEvent: (event: object) => void; __endAgentStream: () => void };
    win.__pushAgentEvent({ type: "final", text, model: "gemini-2.5-flash" });
    win.__pushAgentEvent({ type: "done" });
    win.__endAgentStream();
  }, lastText);
  await expect(primary).toHaveAttribute("data-composer-action", "live");
  await expect(primary).toHaveAttribute("data-original-button", "yes");
  await expect(assistant.getByText("A final update arrives while you read.", { exact: true })).toBeVisible();
});
