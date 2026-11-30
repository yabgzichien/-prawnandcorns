import test from "node:test";
import assert from "node:assert/strict";
import { inspectionDistance } from "../src/components/inside/inspection.ts";
test("small fixtures get a closer camera than large rooms, within sensible limits", () => {
  assert.equal(inspectionDistance([[0,0],[1,1]]),4.5);
  assert.equal(inspectionDistance([[0,0],[10,5]]),27);
  assert.equal(inspectionDistance([[0,0],[500,500]]),90);
  assert.equal(inspectionDistance([]),12);
});
