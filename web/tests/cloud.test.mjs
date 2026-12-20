import test from "node:test";
import assert from "node:assert/strict";
import { connection, authorize, cloudTurn } from "../src/lib/cloud.ts";
const demo = {
  TEAMS_HOST: "demo.example",
  OPENROUTER_API_KEY: "test-key",
  VERCEL: "1",
};
const h = {
  "content-type": "application/json",
  origin: "https://demo.example",
  host: "demo.example",
};
const auth = (headers, state = connection(demo)) =>
  authorize(
    new Request("https://demo.example/api/teams", {
      headers: { ...h, ...headers },
    }),
    state,
  );
test("code-free Teams checks origin, deployment host, and model readiness", () => {
  assert.equal(auth({}), 200);
  assert.equal(auth({origin:"https://other.example"}), 403);
  assert.equal(auth({origin:"https://other.example",host:"other.example"}), 403);
  assert.equal(auth({"sec-fetch-site":"cross-site"}), 403);
  assert.equal(auth({}, connection({ VERCEL: "1", TEAMS_HOST: "demo.example" })), 503);
  assert.equal(auth({}, connection({})), 403);
});
test("public cloud rate limits one client without blocking another", () => {
  const headers = {"x-vercel-forwarded-for":"192.0.2.1"};
  for (let i=0;i<24;i++) assert.equal(auth(headers),200);
  assert.equal(auth(headers),429);
  assert.equal(auth({"x-vercel-forwarded-for":"192.0.2.2"}),200);
});
const turn = { reply: 1, text: "Hello!", mention: "NONE" };
const input = {
  instructions: "You are Ryan",
  prompt: "What would you change?",
};
test("OpenRouter falls back once on busy, never on rejected key", async () => {
  const models = [];
  const result = await cloudTurn(
    input,
    connection(demo).config,
    new AbortController().signal,
    async (url, init) => {
      assert.equal(init.headers.get("Authorization"), "Bearer test-key");
      models.push(JSON.parse(init.body).model);
      return models.length === 1
        ? new Response(null, { status: 429 })
        : Response.json({
            choices: [{ message: { content: JSON.stringify(turn) } }],
          });
    },
  );
  assert.equal(new Set(models).size, 2);
  assert.deepEqual(result, turn);
  let n = 0;
  await assert.rejects(
    cloudTurn(
      input,
      connection(demo).config,
      new AbortController().signal,
      async () => {
        n++;
        return new Response(null, { status: 401 });
      },
    ),
  );
  assert.equal(n, 1);
});
test("direct Gemini keeps key in headers and skips thought parts", async () => {
  const result = await cloudTurn(
    input,
    connection({ GEMINI_API_KEY: "test-key" }).config,
    new AbortController().signal,
    async (url, init) => {
      assert(!url.includes("test-key"));
      assert.equal(init.headers.get("x-goog-api-key"), "test-key");
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, text: "exclude" },
                { text: JSON.stringify(turn) },
              ],
            },
          },
        ],
      });
    },
  );
  assert.deepEqual(result, turn);
});
