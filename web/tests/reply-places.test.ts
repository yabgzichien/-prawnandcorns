import {test} from "node:test";
import assert from "node:assert/strict";
import {replyPlaces} from "../src/lib/reply-places.ts";
import {PLACE_BY_ID,ROOM_BY_CODE} from "../src/lib/data/campus.ts";
import type {AgentCard} from "../src/lib/agent.ts";

const ids = (text:string,cards:AgentCard[]=[]) => replyPlaces({text,cards,done:true})
  .map(hit=>hit.kind==="photo"?hit.label:hit.room?.code??hit.place.id);
test("answers match campus names in order, once each, without a prompt",()=>{
  assert.deepEqual(ids("Read in **Block A3**, grab food at d6, then walk past D6 Cafeteria to Furong Lake."),["A3","CANTEEN","Furong Lake"]);
  assert.deepEqual(ids("从芙蓉桥到音乐岛，再去LY3食堂或者田径场。"),["Furong Bridge","Music Island","LY3","TRACK"]);
  assert.deepEqual(ids("A3-601, Block A3. Then A2‑203 and A3-601."),["A3-601","A2-203"]);
  assert.deepEqual(ids("The library entrance and A3 Library."),["A3-LIB"]);
  assert.deepEqual(ids("B1-HALL, A3-103"),["B1-HALL","A3-103"]);
  assert.deepEqual(ids("A30 AA3 A3-999 A3 909 D61 LY30 [link](https://example.org/D6)"),[]);
  assert.deepEqual(ids("Print on A3 paper. Track your plan. Open the gate. Nothing confirmed."),[]);
});
test("existing cards and incomplete messages do not produce duplicate actions",()=>{
  const card:AgentCard={kind:"room",place:PLACE_BY_ID.CANTEEN,room:ROOM_BY_CODE.CANTEEN};
  assert.deepEqual(ids("D6 Cafeteria or LY3", [card]),["LY3"]);
  const m={text:"A3",cards:[],done:false};
  assert.deepEqual(replyPlaces(m),[]);
  assert.deepEqual(replyPlaces({...m,done:true,status:"stopped"}),[]);
  const list=replyPlaces({...m,done:true,segments:[{text:"B1"},{text:"And B1, or 芙蓉湖"}]});
  assert.equal(list.length,2);
  assert.ok(list[0].kind==="destination"&&list[0].place.id==="B1"&&list[0].walk);
  assert.ok(list[1].kind==="photo"&&list[1].scene===37);
});

test("smart-gap activity locations survive replacement of model prose", async () => {
  const {smartGap} = await import("../src/lib/intelligence.ts");
  const {CLASSES, ASSIGNMENTS} = await import("../src/lib/data/academics.ts");
  const {DEMO_NOW} = await import("../src/lib/time.ts");
  const plan = (place:string):AgentCard => ({kind:"smart-gap",result:smartGap("Lunch at "+place, {
    classes: CLASSES, assignments: ASSIGNMENTS, studySessions: [], personalEvents: [],
    bookings: [], submitted: [], now: DEMO_NOW,
  })});
  const card = plan("D6");
  const matched = ids("Here is the gap check.",[card,plan("LY3"),card]);
  assert.ok(matched.includes("CANTEEN"));
  assert.ok(matched.includes("LY3"));
  assert.equal(matched.length,new Set(matched).size);
});
test("translated names use the same directory as the local viewer", async () => {
  const {directoryAlias} = await import("../src/lib/reply-places.ts");
  assert.equal(directoryAlias("A3 图书馆"),"A3-LIB");
  assert.equal(directoryAlias("Furong Lake"),"scene-37");
  assert.equal(directoryAlias("音乐岛"),"scene-36");
  assert.equal(directoryAlias("A3-999"),undefined);
});

test("local planner keeps landmarks from the backup answer without unsupported timing", async t => {
  const {presentGeminiAnswer} = await import("../src/lib/agent-presentation.ts");
  const previous = process.env.NEXT_PUBLIC_LOCAL_TOUR;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_LOCAL_TOUR;
    else process.env.NEXT_PUBLIC_LOCAL_TOUR = previous;
  });
  process.env.NEXT_PUBLIC_LOCAL_TOUR = "yes";
  const {smartGap} = await import("../src/lib/intelligence.ts");
  const {CLASSES, ASSIGNMENTS} = await import("../src/lib/data/academics.ts");
  const {DEMO_NOW} = await import("../src/lib/time.ts");
  const card:AgentCard = {kind:"smart-gap",result:smartGap("Lunch at D6", {
    classes:CLASSES, assignments:ASSIGNMENTS, studySessions:[], personalEvents:[],
    bookings:[], submitted:[], now:DEMO_NOW,
  })};
  const text = presentGeminiAnswer("D6 to 芙蓉桥 in 99 minutes", [card], "backup", "primary");
  assert.doesNotMatch(text,/99 minutes/);
  assert.ok(ids(text,[card]).includes("Furong Bridge"));
});
