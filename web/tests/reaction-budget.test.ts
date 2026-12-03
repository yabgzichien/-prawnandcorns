import test from "node:test";
import assert from "node:assert/strict";
import { createReactionBudget } from "../src/lib/reaction-budget.ts";

test("optional reaction requests have a rolling budget and bounded concurrency", () => {
  let clock = 0;
  const budget = createReactionBudget({ limit: 3, windowMs: 1000, concurrency: 2, now: () => clock });
  const first = budget.acquire();
  const second = budget.acquire();
  assert.ok(first && second);
  assert.equal(budget.acquire(), undefined);
  first();
  first();
  const third = budget.acquire();
  assert.ok(third);
  second();
  third();
  assert.equal(budget.acquire(), undefined);
  clock = 999;
  assert.equal(budget.acquire(), undefined);
  clock = 1000;
  assert.ok(budget.acquire());
});
