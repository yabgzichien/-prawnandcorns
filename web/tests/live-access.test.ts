import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedLiveOrigin, reserveLiveCall, resolveLiveAccess } from "../src/lib/live-access.ts";

const origin = "https://xmum-compass.vercel.app";
const env = { NODE_ENV: "production", VERCEL_ENV: "production", GEMINI_LIVE_ENABLE_REMOTE: "true", GEMINI_LIVE_ALLOWED_ORIGIN: origin, GEMINI_LIVE_API_KEY: "live-key", UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "redis-token" };
const request = (url = origin, source = origin) => new Request(url + "/api/live-token", { headers: source ? { origin: source } : {} });

test("production is opt-in and fails closed without a dedicated credential or durable budget", () => {
  assert.deepEqual(resolveLiveAccess(request(), { ...env, GEMINI_LIVE_ENABLE_REMOTE: "false" }), { mode: "disabled", reason: "deployment_disabled" });
  assert.deepEqual(resolveLiveAccess(request(), { ...env, VERCEL_ENV: "preview" }), { mode: "disabled", reason: "deployment_disabled" });
  assert.deepEqual(resolveLiveAccess(request(), { ...env, GEMINI_LIVE_API_KEY: "", GEMINI_API_KEY: "text" }), { mode: "disabled", reason: "missing_key" });
  for (const missing of [{ UPSTASH_REDIS_REST_URL: "" }, { UPSTASH_REDIS_REST_TOKEN: "" }, { GEMINI_LIVE_ALLOWED_ORIGIN: "" }, { UPSTASH_REDIS_REST_URL: "http://example.upstash.io" }, { UPSTASH_REDIS_REST_URL: "https://upstash.io.evil.test" }]) {
    assert.deepEqual(resolveLiveAccess(request(), { ...env, ...missing }), { mode: "disabled", reason: "missing_protection" });
  }
});

test("production remains remote even when a proxy normalizes the request URL", () => {
  const req = request("http://localhost:3000");
  const access = resolveLiveAccess(req, env);
  assert.equal(access.mode, "remote");
  if (access.mode !== "remote") return assert.fail("Expected remote access");
  assert.equal(allowedLiveOrigin(req, access), true);
  assert.equal(allowedLiveOrigin(request(origin, "https://evil.test"), access), false);
  assert.equal(allowedLiveOrigin(request(origin, ""), access), false);
  assert.equal(allowedLiveOrigin(request(origin, origin + "/"), access), false);
});

test("localhost development retains its original credential fallback and origin checks", () => {
  const req = request("http://localhost:3000", "http://127.0.0.1:3000");
  const access = resolveLiveAccess(req, { NODE_ENV: "development", GEMINI_API_KEY: "local" });
  assert.deepEqual(access, { mode: "local", key: "local" });
  if (access.mode !== "local") return assert.fail("Expected local access");
  assert.equal(allowedLiveOrigin(req, access), true);
  assert.equal(allowedLiveOrigin(request("http://localhost:3000", "http://127.0.0.1:3001"), access), false);
});

test("budget uses an atomic shared reservation and fails closed on invalid responses", async () => {
  const access = resolveLiveAccess(request(), env);
  if (access.mode !== "remote") return assert.fail("Expected remote access");
  const signal = new AbortController().signal;
  const mock = (result: number): typeof fetch => async (url, init) => {
    assert.equal(url, env.UPSTASH_REDIS_REST_URL);
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer redis-token");
    assert.equal(init?.redirect, "error");
    const [cmd, lua, count, minute, day] = JSON.parse(String(init?.body));
    assert.equal(cmd, "EVAL");
    assert.equal(count, 2);
    assert.match(lua, /minute >= 8 or day >= 120/);
    assert.equal(minute, "{compass-live}:minute");
    assert.equal(day, "{compass-live}:day");
    return Response.json({ result });
  };
  assert.equal(await reserveLiveCall(access, signal, mock(1)), true);
  assert.equal(await reserveLiveCall(access, signal, mock(0)), false);
  await assert.rejects(reserveLiveCall(access, signal, mock(2)));
  await assert.rejects(reserveLiveCall(access, signal, async () => new Response("", { status: 503 })));
});

test("running without Redis needs an explicit opt-in and keeps a per-instance cap", async () => {
  const noRedis = { ...env, UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined };
  assert.deepEqual(resolveLiveAccess(request(), noRedis), { mode: "disabled", reason: "missing_protection" });
  const optIn = { ...noRedis, GEMINI_LIVE_ALLOW_UNMETERED: "true" };
  assert.deepEqual(resolveLiveAccess(request(), { ...optIn, UPSTASH_REDIS_REST_URL: "https://example.upstash.io" }), { mode: "disabled", reason: "missing_protection" });
  assert.deepEqual(resolveLiveAccess(request(), { ...optIn, GEMINI_LIVE_ALLOWED_ORIGIN: "" }), { mode: "disabled", reason: "missing_protection" });
  const access = resolveLiveAccess(request(), optIn);
  assert.deepEqual(access, { mode: "remote", origin, key: "live-key" });
  if (access.mode !== "remote") return assert.fail("Expected remote access");
  const signal = new AbortController().signal;
  const noFetch: typeof fetch = async () => assert.fail("Redis must not be called");
  const start = 10_000_000_000;
  for (let i = 0; i < 8; i++) assert.equal(await reserveLiveCall(access, signal, noFetch, start + i), true);
  assert.equal(await reserveLiveCall(access, signal, noFetch, start + 9), false);
  assert.equal(await reserveLiveCall(access, signal, noFetch, start + 61_000), true);
});
