import test from "node:test";
import assert from "node:assert/strict";
import {campusTrip,tripExtent} from "../src/lib/campus-trip.ts";

test("trip uses known room and building coordinates, including aliases",()=>{
 const trip=campusTrip("A2-203","D6","A3-601","14","13");
 assert.ok(trip);
 assert.deepEqual(trip.stops.map(s=>s.place.id),["A2","CANTEEN","A3"]);
 const bounds=tripExtent(trip);
 assert.ok(trip.stops.every(s=>Math.hypot(s.at[0]-bounds.center[0],s.at[1]-bounds.center[1])<=bounds.radius));
});
test("unknown location, prototype keys and invalid minutes are rejected",()=>{
 assert.equal(campusTrip("unknown","D6","A3-601","14","13"),null);
 assert.equal(campusTrip("constructor","D6","A3-601","14","13"),null);
 assert.equal(campusTrip("A2","D6","A3","-1","13"),null);
 assert.equal(campusTrip("A2","D6","A3","181","13"),null);
});

test("the lake bridge uses the existing mapped footpath in both directions", async () => {
 const {LAKE_FOOTBRIDGE,isLakeBridgeSegment,lakeBridgeIsMapped}=await import("../src/lib/campus-trip.ts");
 assert.equal(lakeBridgeIsMapped(),true);
 assert.equal(isLakeBridgeSegment(...LAKE_FOOTBRIDGE),true);
 assert.equal(isLakeBridgeSegment(LAKE_FOOTBRIDGE[1],LAKE_FOOTBRIDGE[0]),true);
});
