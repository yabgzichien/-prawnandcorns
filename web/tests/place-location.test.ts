import { test } from "node:test";
import assert from "node:assert/strict";
import { placeLocation } from "../src/lib/place-location.ts";

test("building directions preserve the requested destination and optional room", () => {
  for (const question of ["how to go to a3", "Where is Block A3?", "How can I walk to A3?", "怎么去A3？", "A3怎么走"]) {
    const result = placeLocation(question);
    assert.ok(result?.card.kind === "destination");
    assert.equal(result.card.place.id, "A3");
    assert.equal(result.card.room, undefined);
    assert.equal(result.card.walk, true);
    assert.doesNotMatch(result.text, /floor/i);
  }
  assert.equal(placeLocation("how to go to a3-601")?.card.room?.code, "A3-601");
  assert.equal(placeLocation("how to go to d6")?.card.place.id, "CANTEEN");
  assert.equal(placeLocation("Where can I have lunch?")?.card.place.id, "CANTEEN");
  for (const q of ["How to go to A3 from D6?", "Where is my next class?", "Where is A3-999?"]) assert.equal(placeLocation(q), undefined);
});
