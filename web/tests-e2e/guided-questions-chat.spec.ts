import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});

test("actual chat collects assignment extension details and creates an unsent email", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await openHomeChat(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Help me write an email to Academic Affairs asking for an assignment extension");
  await input.press("Enter");
  const card = chat.getByRole("region", { name: "Guided questions" });
  await expect(card.getByText("Which module or assignment is affected?")).toBeVisible();
  await expect(card.getByText("Why do you need an extension?")).toHaveCount(0);
  await card.getByRole("textbox", { name: "Other answer" }).fill("CST1101 Assignment 1");
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByText("Why do you need an extension?")).toBeVisible();
  await card.getByRole("radio", { name: "Overlapping deadlines" }).check();
  await card.getByRole("button", { name: "Back" }).click();
  await expect(card.getByRole("textbox", { name: "Other answer" })).toHaveValue("CST1101 Assignment 1");
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByRole("radio", { name: "Overlapping deadlines" })).toBeChecked();
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByText("When would you like the new deadline to be?")).toBeVisible();
  const dateInput = card.locator('input[type="date"]');
  await expect(dateInput).toBeVisible();
  await card.getByRole("radio", { name: "Ask what dates are possible" }).check();
  await dateInput.fill("2026-12-10");
  await expect(card.getByRole("radio", { name: "Ask what dates are possible" })).not.toBeChecked();
  await card.getByRole("button", { name: "Back" }).click();
  await card.getByRole("button", { name: "Next" }).click();
  await expect(dateInput).toHaveValue("2026-12-10");
  await card.getByRole("button", { name: "Review" }).click();
  await expect(card.getByText("CST1101 Assignment 1", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Continue" }).click();
  await expect(card).toHaveCount(0);
  await expect(chat.getByText("Here is your email draft", { exact: false })).toBeVisible();
  await expect(chat.locator("pre").filter({ hasText: "CST1101 Assignment 1" })).toContainText("December 10, 2026");
  await expect(chat.getByRole("button", { name: "Send email" })).toBeEnabled();
  await expect(chat.getByText("Not sent yet.", { exact: false })).toBeVisible();
});

test("actual mobile chat collects AskA details without submitting", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const inlineInput = page.getByRole("textbox", { name: "Message Compass" });
  if (!(await inlineInput.isVisible())) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Message Compass" });
  await input.fill("My air-conditioner is not working");
  await input.press("Enter");
  const card = page.getByRole("region", { name: "Guided questions" });
  await expect(card.getByText("Which block and room are you staying in?")).toBeVisible();
  await card.getByRole("textbox").fill("unknown");
  await expect(card.getByRole("button", { name: "Next" })).toBeDisabled();
  await card.getByRole("textbox").fill("D3-512");
  await card.getByRole("button", { name: "Hide questions" }).click();
  await page.getByRole("button", { name: /Resume questions/ }).click();
  await expect(card.getByRole("textbox")).toHaveValue("D3-512");
  await card.getByRole("button", { name: "Next" }).click();
  await card.getByRole("radio", { name: "Not cooling" }).check();
  await card.getByRole("button", { name: "Next" }).click();
  await card.getByRole("button", { name: "Skip" }).click();
  await expect(card.getByText("Not provided")).toBeVisible();
  await card.getByRole("button", { name: "Continue" }).click();
  const ticket = page.getByRole("region", { name: "AskA ticket ready to review" });
  await expect(ticket).toBeVisible();
  await expect(ticket.getByText("D3-512", { exact: true })).toBeVisible();
  await expect(ticket.locator("pre")).toContainText("Not cooling");
  await expect(ticket.getByText("Not submitted", { exact: true })).toBeVisible();
  await expect(ticket.getByRole("button", { name: "Review and submit" })).toBeVisible();
});

test("complete request and unrelated question do not open the card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await openHomeChat(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  await input.press("Enter");
  await expect(chat.getByRole("button", { name: "Send email" })).toBeVisible();
  await expect(chat.getByRole("region", { name: "Guided questions" })).toHaveCount(0);
  await chat.getByRole("button", { name: "New chat" }).click();
  await input.fill("Show my classes today");
  await input.press("Enter");
  await expect(chat.getByText(/ENG1101.*16:00.*A3-601/)).toBeVisible({ timeout: 15000 });
  await expect(chat.getByRole("region", { name: "Guided questions" })).toHaveCount(0);
});

test("model-selected questions use the same composer and send all answers once", async ({ page }) => {
  await page.unroute("**/api/agent");
  const prompts: string[] = [];
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
    const { prompt } = route.request().postDataJSON();
    prompts.push(prompt);
    const questions = [{ id: "q1", prompt: "What day works for you?", options: ["Monday", "Tuesday"], required: true }, { id: "q2", prompt: "How much time can you spend?", options: ["30 minutes", "1 hour"], required: true }];
    return route.fulfill({ json: { mode: "gemini", model: "gemini-2.5-flash", text: prompts.length === 1 ? "I need a few details before continuing." : "Thanks. I can plan around Tuesday for 30 minutes.", cards: prompts.length === 1 ? [{ kind: "model-questions", request: { original: prompt, flow: { id: "model", questions } } }] : [] } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  const ready = page.waitForResponse(r => r.url().endsWith("/api/agent") && r.request().method() === "GET");
  await page.goto("/");
  await openHomeChat(page);
  await ready;
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Help me plan a revision routine");
  await input.press("Enter");
  const card = chat.getByRole("region", { name: "Guided questions" });
  await expect(card.getByText("What day works for you?")).toBeVisible();
  await card.getByRole("radio", { name: "Tuesday" }).check();
  await card.getByRole("button", { name: "Next" }).click();
  await expect(card.getByText("How much time can you spend?")).toBeVisible();
  expect(prompts).toHaveLength(1);
  await card.getByRole("radio", { name: "30 minutes" }).check();
  await card.getByRole("button", { name: "Review" }).click();
  expect(prompts).toHaveLength(1);
  await card.getByRole("button", { name: "Continue" }).click();
  await expect(chat.getByText("Thanks. I can plan around Tuesday for 30 minutes.", { exact: true })).toBeVisible();
  expect(prompts).toHaveLength(2);
  expect(prompts[1]).toContain("Help me plan a revision routine");
  expect(prompts[1]).toContain("What day works for you?: Tuesday");
  expect(prompts[1]).toContain("How much time can you spend?: 30 minutes");
});


test("AI can choose a single calendar question, then a time question on a follow-up", async ({ page }) => {
  await page.unroute("**/api/agent");
  const prompts: string[] = [];
  await page.route("**/api/agent", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, model: "gemini-2.5-flash", data: "fictional_demo" } });
    const { prompt } = route.request().postDataJSON();
    prompts.push(prompt);
    const q = prompts.length === 1
      ? { id: "q1", prompt: "Which date would you prefer?", inputType: "date", required: true }
      : { id: "q1", prompt: "What time should it start?", inputType: "time", required: true };
    return route.fulfill({ json: { mode: "gemini", model: "gemini-2.5-flash", text: prompts.length < 3 ? "Please confirm the detail below." : "Here is your proposed meeting time.", cards: prompts.length < 3 ? [{ kind: "model-questions", request: { original: prompt, flow: { id: "model", questions: [q] } } }] : [] } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  const ready = page.waitForResponse(r => r.url().endsWith("/api/agent") && r.request().method() === "GET");
  await page.goto("/");
  await openHomeChat(page);
  await ready;
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Help arrange a meeting");
  await input.press("Enter");
  const card = chat.getByRole("region", { name: "Guided questions" });
  await expect(card.getByText("Question 1 of 1")).toBeVisible();
  const date = card.locator('input[type="date"]');
  await expect(date).toBeVisible();
  // Native picker rendering belongs to the browser; verify the activation and actual field value.
  await date.evaluate(el => { (el as HTMLInputElement).showPicker = () => { el.setAttribute("data-picker-opened", "yes"); }; });
  await date.click();
  await expect(date).toHaveAttribute("data-picker-opened", "yes");
  await date.fill("2026-12-11");
  await card.getByRole("button", { name: "Review" }).click();
  await expect(card.getByText("December 11, 2026", { exact: true })).toBeVisible();
  expect(prompts).toHaveLength(1);
  await card.getByRole("button", { name: "Continue" }).click();
  const time = card.locator('input[type="time"]');
  await expect(time).toBeVisible();
  await time.fill("14:30");
  await card.getByRole("button", { name: "Review" }).click();
  await card.getByRole("button", { name: "Continue" }).click();
  await expect(chat.getByText("Here is your proposed meeting time.")).toBeVisible();
  expect(prompts).toHaveLength(3);
  expect(prompts[2]).toContain("2026-12-11");
  expect(prompts[2]).toContain("14:30");
});
