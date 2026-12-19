import {test} from "node:test";
import assert from "node:assert/strict";
import {fresh,members} from "../src/lib/conversations.ts";
import {withCommittee, proposal, kickoff, extraRunners, committeeId} from "../src/lib/run-committee.ts";
import {SEEDED_APPLICATIONS, SEEDED_DECISIONS} from "../src/lib/events/seed.ts";
import {validTeam} from "../src/lib/team.ts";
const plan=(text,answer,others=[])=>proposal(committeeId,[{from:"You",text},{from:"Mei",text:answer}],[...SEEDED_APPLICATIONS,...others],SEEDED_DECISIONS);
test("new committee preserves existing chats and custom names",()=>{
 const w=fresh([{name:"Mei",role:"Other",job:"Other"}]);
 const next=withCommittee(w);
 assert.equal(next.chats[0].pinned,true);
 assert.deepEqual(next.chats[1],w.chats[0]);
 assert(validTeam(members(next,next.chats[0])));
 assert(!next.chats[0].members.includes("Mei"));
 assert.equal(withCommittee(next),next);
});
test("briefing counts people from user, checks demo room availability and uses the answer",()=>{
 const initial=plan(kickoff,"Try B1-B08");
 assert.equal(initial.participants,120);
 assert.equal(initial.lines[0].venueId,"B1-B08");
 assert.equal(initial.date,"2027-01-08");
 assert.equal(initial.start,"16:00");
 assert.equal(initial.end,"17:00");
 assert.equal(plan(kickoff,"Choose B1-B06-2").lines[0].venueId,"B1-B06-2");
 const revised=plan(extraRunners("Mei"),"B1-B08 is too small.");
 assert.equal(revised.participants,130);
 assert.equal(revised.lines[0].venueId,"B1-B06-2");
 assert.match(revised.description,/Mei — B1-B08 is too small/);
 assert.equal(plan(kickoff.replace("110 runners","200 runners"),"Too many"),null);
 assert.equal(plan(extraRunners("Mei"),"Use B1-B06-2",[{...revised,id:"occupied"}]),null);
});
test("no stale draft on unrelated, stopped or failed turns",()=>{
 for(const issue of ["failed","stopped"])assert.equal(proposal(committeeId,[{from:"You",text:kickoff},{from:"Mei",text:"Oops",issue}],[],{}),null);
 assert.equal(plan("Hi","Hi"),null);
 assert.equal(proposal("project",[{from:"You",text:kickoff},{from:"Mei",text:"Yes"}],[],{}),null);
});
