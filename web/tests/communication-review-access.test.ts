import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedReviewOrigin, reserveReviewCall, resolveReviewAccess, reviewFailureMessage } from "../src/lib/communication-review-access.ts";

const origin = "https://xmum-compass.vercel.app";
const env = {
  NODE_ENV: "production", VERCEL_ENV: "production",
  COMMUNICATION_REVIEW_ENABLE_REMOTE: "true", COMMUNICATION_REVIEW_ALLOWED_ORIGIN: origin,
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "redis-token",
};
const request = (url = origin, source: string | null = origin) => new Request(url + "/api/communication-review", { headers: source ? { origin: source } : {} });

test("loopback hosts keep the original local-only behavior without any flag", () => {
  assert.deepEqual(resolveReviewAccess(request("http://localhost:3000", null), { NODE_ENV: "development" }), { mode: "local" });
  assert.deepEqual(resolveReviewAccess(request("http://127.0.0.1:3000", null), { NODE_ENV: "production" }), { mode: "local" });
});

test("a public host stays blocked unless the remote flag is exactly true", () => {
  const blocked = { mode: "disabled", reason: "deployment_disabled" };
  assert.deepEqual(resolveReviewAccess(request(), { NODE_ENV: "production" }), blocked);
  assert.deepEqual(resolveReviewAccess(request(), { ...env, COMMUNICATION_REVIEW_ENABLE_REMOTE: "false" }), blocked);
  assert.deepEqual(resolveReviewAccess(request(), { ...env, COMMUNICATION_REVIEW_ENABLE_REMOTE: "1" }), blocked);
  assert.deepEqual(resolveReviewAccess(request(), { ...env, VERCEL_ENV: "preview" }), blocked);
  assert.deepEqual(resolveReviewAccess(request("http://10.0.0.5:3000"), { NODE_ENV: "development" }), blocked);
});

test("remote mode fails closed without an allowed origin or a durable usage budget", () => {
  for (const missing of [
    { COMMUNICATION_REVIEW_ALLOWED_ORIGIN: "" }, { COMMUNICATION_REVIEW_ALLOWED_ORIGIN: "http://xmum-compass.vercel.app" },
    { COMMUNICATION_REVIEW_ALLOWED_ORIGIN: origin + "/" }, { UPSTASH_REDIS_REST_URL: "" }, { UPSTASH_REDIS_REST_TOKEN: "" },
    { UPSTASH_REDIS_REST_URL: "http://example.upstash.io" }, { UPSTASH_REDIS_REST_URL: "https://upstash.io.evil.test" },
  ]) {
    assert.deepEqual(resolveReviewAccess(request(), { ...env, ...missing }), { mode: "disabled", reason: "missing_protection" });
  }
  assert.equal(resolveReviewAccess(request(), env).mode, "remote");
});

test("a deployed proxy that reports a loopback URL is still treated as remote", () => {
  assert.equal(resolveReviewAccess(request("http://localhost:3000", origin), env).mode, "remote");
});

test("remote requests need the exact configured Origin; local keeps its loopback alias rule", () => {
  const remote = resolveReviewAccess(request(), env);
  assert.equal(allowedReviewOrigin(request(), remote), true);
  assert.equal(allowedReviewOrigin(request(origin, null), remote), false);
  assert.equal(allowedReviewOrigin(request(origin, "https://evil.test"), remote), false);
  assert.equal(allowedReviewOrigin(request(origin, origin + "/"), remote), false);
  const local = resolveReviewAccess(request("http://localhost:3000", null), { NODE_ENV: "development" });
  assert.equal(allowedReviewOrigin(request("http://localhost:3000", null), local), true);
  assert.equal(allowedReviewOrigin(request("http://localhost:3000", "http://127.0.0.1:3000"), local), true);
  assert.equal(allowedReviewOrigin(request("http://localhost:3000", "https://example.com"), local), false);
  assert.equal(allowedReviewOrigin(request(), { mode: "disabled", reason: "deployment_disabled" }), false);
});

test("budget reservation is atomic, shared and fails closed on bad responses", async () => {
  const access = resolveReviewAccess(request(), env);
  if (access.mode !== "remote") return assert.fail("Expected remote access");
  let seen: { url: string; init: RequestInit } | null = null;
  const reply = (result: unknown, ok = true) => (async (url: string | URL | Request, init?: RequestInit) => { seen = { url: String(url), init: init ?? {} }; return { ok, json: async () => ({ result }) } as Response; }) as typeof fetch;
  assert.equal(await reserveReviewCall(access, AbortSignal.timeout(1000), reply(1)), true);
  assert.equal(seen!.url, "https://example.upstash.io");
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, "Bearer redis-token");
  const body = JSON.parse(String(seen!.init.body));
  assert.equal(body[0], "EVAL");
  assert.deepEqual(body.slice(2), [2, "{compass-review}:minute", "{compass-review}:day"]);
  assert.equal(await reserveReviewCall(access, AbortSignal.timeout(1000), reply(0)), false);
  await assert.rejects(reserveReviewCall(access, AbortSignal.timeout(1000), reply(2)));
  await assert.rejects(reserveReviewCall(access, AbortSignal.timeout(1000), reply(1, false)));
});

test("the panel explains why AI review failed and never claims the draft changed", () => {
  const cases: [number, string | undefined, RegExp][] = [
    [403, "deployment_disabled", /turned off on this site/],
    [503, "not_configured", /not set up on this site/],
    [429, "rate_limited", /usage limit/],
    [503, "protection_unavailable", /usage protection/],
    [502, "provider_error", /could not review/],
    [400, "invalid_request", /fictional/],
    [500, undefined, /^AI review is unavailable\. Your draft is unchanged\.$/],
    [0, undefined, /^AI review is unavailable\. Your draft is unchanged\.$/],
  ];
  for (const [status, code, pattern] of cases) assert.match(reviewFailureMessage({ code }), pattern, `${status} ${code}`);
  assert.match(reviewFailureMessage(null), /^AI review is unavailable/);
  assert.match(reviewFailureMessage({ code: "<script>" }), /^AI review is unavailable/);
});
