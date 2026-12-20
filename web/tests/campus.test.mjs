import {test} from "node:test";
import assert from "node:assert/strict";
import {campusChecks} from "../src/lib/team-campus.ts";
import {kickoff, extraRunners} from "../src/lib/run-committee.ts";
import {makePrompt} from "../src/lib/team.ts";
import {mockRespond} from "../src/lib/world/mock-http.ts";
import * as fixture from "../src/lib/world/payloads.ts";
import {SEEDED_APPLICATIONS, SEEDED_DECISIONS} from "../src/lib/events/seed.ts";
process.env.COMPASS_MOCK_DELAY_MS="0";
const moodle={core_enrol_get_users_courses:fixture.moodleCourses,mod_assign_get_assignments:fixture.moodleAssignments,core_calendar_get_action_events_by_timesort:fixture.moodleActionEvents,mod_forum_get_forum_discussions:fixture.moodleAnnouncements};
function setup(role){
 return {role,text:kickoff,running:true,direct:false,all:SEEDED_APPLICATIONS,decisions:SEEDED_DECISIONS,submitted:[],
 env:{events:[],custom:[],outageSeen:[],now:()=>"2026-12-20T03:00:00+08:00",fetcher:(url,init)=>{
 const req=new Request("https://example.invalid"+url,init);
 const fn=new URL(req.url).searchParams.get("wsfunction");
 return fn?mockRespond(req,"moodle",moodle[fn]):mockRespond(req,"ac",url.endsWith("timetable")?fixture.acTimetable:fixture.acNotices);
 }}};
}
test("preset has no campus answers and AC is limited to sample week",async()=>{
 assert.doesNotMatch(kickoff+extraRunners("Mei"),/B1-|GEN1201|CST1101/);
 const input=setup("Run director");
 const checks=await campusChecks(input);
 assert.match(checks[0].detail,/unconfirmed.*CST1101/);
 const msg=makePrompt([{name:"Aisha",role:input.role,job:"Lead"}],[{id:1,from:"You",text:kickoff}],{name:"Aisha",target:1},false,checks);
 assert.match(msg.prompt,/unconfirmed.*CST1101/);
 assert.doesNotMatch(msg.instructions,/CST1101/);
 assert.deepEqual(await campusChecks({...input,text:"hi"}),[]);
 assert.deepEqual(await campusChecks({...input,running:false,text:"Hello"}),[]);
});
test("venue checks use current chat headcount and live demo decisions",async()=>{
 const input=setup("Venue coordinator");
 assert.match((await campusChecks(input))[0].detail,/15:00-17:00.*120 people.*B1-B08 seats 120/);
 const changed=await campusChecks({...input,previous:[extraRunners("Mei")],text:"@Ben check the room again"});
 assert.match(changed[0].detail,/130 people.*B1-B06-2 seats 140.*10 spare/);
});
test("one-time Moodle outage does not hide room lookup and can recover",async()=>{
 const input=setup("Marshal lead");
 input.env.events=["moodle-outage"];
 const failed=await campusChecks(input);
 assert.match(failed[0].detail,/Unavailable/);
 assert.match(failed[1].detail,/120 people/);
 const ok=await campusChecks(input);
 assert.match(ok[0].detail,/GEN1201/);
 input.text="@Mei check Moodle for 17 December 2026";
 input.env.events=["new-moodle-assignment"];
 assert.match((await campusChecks(input))[0].detail,/Lab 4/);
});
