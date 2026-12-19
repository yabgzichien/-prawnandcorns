import { test, expect } from "@playwright/test";

test("local check works without a model and does not change the draft", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/mail?dept=finance&need=Please%20confirm%20my%20fee%20payment", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  const draft = page.getByRole("region", { name: "Email draft" });
  const review = draft.getByRole("region", { name: "Communication review" });
  await draft.getByLabel("Message").fill("Please respond ASAP. I have attached the receipt.");
  await review.getByRole("button", { name: "Check wording", exact: true }).click();
  await expect(review.getByRole("button", { name: "Review with AI" })).toBeDisabled();
  await review.getByRole("button", { name: "Check wording locally" }).click();
  await expect(review.getByText(/Check vague references/)).toBeVisible();
  await expect(review.getByText(/actually included/)).toBeVisible();
  await expect(draft.getByLabel("Message")).toHaveValue("Please respond ASAP. I have attached the receipt.");
});

test("AI questions and rewrite require review; edits invalidate the old result", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  let calls = 0;
  await page.route("**/api/communication-review", async route => {
    calls++;
    const input = route.request().postDataJSON();
    expect(input.consent).toBe(true);
    if (calls === 1) {
      await route.fulfill({ json: { source: "ai", issues: [], questions: [{ id: "review-0", prompt: "Which payment?", required: false }], suggestion: null } });
    } else {
      expect(input.answers[0].answer).toBe("Tuition payment");
      await route.fulfill({ json: { source: "ai", issues: [], questions: [], suggestion: { subject: "Tuition payment confirmation", body: "Could you please confirm my tuition payment?" } } });
    }
  });
  await page.goto("/mail?dept=finance&need=Please%20confirm%20my%20fee%20payment", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  const draft = page.getByRole("region", { name: "Email draft" });
  const review = draft.getByRole("region", { name: "Communication review" });
  await review.getByRole("button", { name: "Check wording", exact: true }).click();
  await review.getByRole("checkbox").check();
  await review.getByRole("button", { name: "Review with AI" }).click();
  await review.getByRole("textbox", { name: "Which payment?" }).fill("Tuition payment");
  await review.getByRole("button", { name: "Review", exact: true }).click();
  await review.getByRole("button", { name: "Continue" }).click();
  await expect(review.getByText("Suggested wording", { exact: true })).toBeVisible();
  await expect(draft.getByLabel("Message")).not.toHaveValue("Could you please confirm my tuition payment?");
  await review.getByRole("button", { name: "Use suggested wording" }).click();
  await expect(draft.getByLabel("Message")).toHaveValue("Could you please confirm my tuition payment?");
  await expect(review.getByText("Suggested wording", { exact: true })).toHaveCount(0);
  expect(calls).toBe(2);
});

test("review endpoint rejects absent consent and cross-origin requests without calling a provider", async ({ request }) => {
  const missingConsent = await request.post("/api/communication-review", { data: { kind: "email" } });
  expect(missingConsent.status()).toBe(400);
  const crossOrigin = await request.post("/api/communication-review", { headers: { origin: "https://example.com" }, data: {} });
  expect(crossOrigin.status()).toBe(403);
});

test("the panel says why AI review failed and still offers the local check", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const replies = [
    { status: 403, body: { error: "x", code: "deployment_disabled" }, text: /turned off on this site/ },
    { status: 429, body: { error: "x", code: "rate_limited" }, text: /usage limit/ },
    { status: 502, body: { error: "x", code: "provider_error" }, text: /could not review this draft/ },
    { status: 500, body: { error: "unexpected <b>text</b>" }, text: /^AI review is unavailable\. Your draft is unchanged\.$/ },
  ];
  let call = 0;
  await page.route("**/api/communication-review", route => route.fulfill({ status: replies[call++ % replies.length].status, json: replies[(call - 1) % replies.length].body }));
  await page.goto("/mail?dept=finance&need=Please%20confirm%20my%20fee%20payment", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  const draft = page.getByRole("region", { name: "Email draft" });
  const review = draft.getByRole("region", { name: "Communication review" });
  await review.getByRole("button", { name: "Check wording", exact: true }).click();
  await review.getByRole("checkbox").check();
  for (const reply of replies) {
    await review.getByRole("button", { name: "Review with AI" }).click();
    await expect(review.getByRole("status")).toHaveText(reply.text);
    await expect(review.getByText("Local wording check", { exact: true })).toBeVisible();
    await expect(draft.getByLabel("Message")).not.toHaveValue("");
  }
});
