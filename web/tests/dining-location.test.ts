import test from "node:test";
import assert from "node:assert/strict";
import { diningLocation } from "../src/lib/dining-location.ts";

test("simple dining lookups return directory destinations with photos", () => {
  for (const prompt of ["Where is D6 Cafeteria?", "Where can I have lunch?", "我可以在哪里吃午餐？", "D6食堂在哪？"]) {
    const answer = diningLocation(prompt);
    assert.equal(answer?.card.room.code, "CANTEEN");
    assert.equal(answer?.card.place.id, "CANTEEN");
  }
  assert.equal(diningLocation("Where is LY3 cafeteria?")?.card.room.code, "LY3");
});
test("location shortcut never answers travel, opening times or dietary requests", () => {
  for (const prompt of ["Can I go to D6 for lunch before my next class?", "Where can I have lunch before 2?", "Where is my next class?", "Is D6 open now?", "Where can I have halal lunch?"]) {
    assert.equal(diningLocation(prompt), undefined);
  }
});
