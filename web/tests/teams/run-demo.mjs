import {chromium} from "@playwright/test";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const remote=process.argv.includes("--hosted");
const base=remote?process.env.TEAMS_URL:"http://127.0.0.1:3788";
const dir="evidence/matched-"+(remote?"hosted":"local");
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
let failed=0;
try {
for(const [width,path] of [[1440,"/"],[390,"/"],[1280,"/teams"]]){
 const viewport={width,height:width===390?844:850};
 const page=await browser.newPage({viewport,serviceWorkers:"block",reducedMotion:"reduce",recordVideo:{dir,size:viewport}});
 const errors=[], turns=[], reads=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(remote?22000:9500);
 await page.addInitScript(()=>localStorage.setItem("compass:onboarding:v1","done"));
 const button=name=>page.getByRole("button",{name,exact:true}).first();
 const click=name=>button(name).click();
 const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:dir+"/"+width+"-"+name+".png"})};
 await page.route("**/api/**",async route=>{
  const req=route.request();
  if(req.url().includes("/api/mock/") && req.method()==="GET")reads.push(req.url());
  if(req.method()!=="POST")return route.continue();
  if(req.url()===base+"/api/teams"){
    const body=req.postDataJSON();
    turns.push(body);
    const replies=[["Let's keep everyone in one room for the route briefing. @Ben, how many seats do we need?","Ben"],["110 runners + 8 marshals + 2 staff = 120. B1-B08 fits exactly. @Mei, any concerns?","Mei"],["No spare seats. @Aisha, can we keep registration at 110 runners?","Aisha"],["Use B1-B08 for 120 people. If another runner joins, switch rooms.","NONE"],["B1-B08 falls short by 10. B1-B06-2 seats 140, leaving 10 places for a group of 130.","NONE"]];
    const [text,mention]=replies[turns.length-1]||["Unexpected","NONE"];
    await new Promise(r=>setTimeout(r,320));
    return route.fulfill({json:{text,reply:body.task.target,mention}});
  }
  return route.fulfill({status:503,json:{}});
 });
 try{
 await page.goto(base+path,{waitUntil:"domcontentloaded"});

 if(path==="/"){if(width>400)await click("Ask Compass");await click("Toggle conversation history");await click("Running Club")}
 await button("Prepare team message").waitFor();
 assert.equal(await page.locator("input[type=password]").count(),0);
 assert.equal(await page.getByText("OpenRouter", {exact:true}).count(),0);
 assert.equal(await page.locator(".sourceNote button[aria-label='Leave demo']").count(),0);
 await shot("start");
 await click("Prepare team message");
 assert.equal(turns.length,0);
 await click("Send");
 await button("Add 10 runners").waitFor();
 const plan=page.getByRole("region",{name:"Compass event draft"});
 assert.match(await plan.innerText(),/120 people, B1-B08/);
 assert(reads.some(u=>u.includes("/ac/timetable")));
 assert(reads.some(u=>u.includes("mod_assign_get_assignments")));
 assert.match(turns[0].checks[0].detail,/unconfirmed.*CST1101/);
 assert.match(turns[1].checks[0].detail,/B1-B08 seats 120/);
 assert.match(turns[2].checks[0].detail,/GEN1201/);
 await shot("initial");
 assert(await button("Add 10 runners").evaluate(el=>el.getBoundingClientRect().bottom<=el.closest(".log").getBoundingClientRect().bottom+1));
 const ac=page.locator(".campusChecks").first();
 await ac.locator("summary").click();
 await ac.evaluate(el=>el.scrollIntoView({block:"center"}));
 assert.match(await ac.innerText(),/2027-01-08 unconfirmed/);
 await shot("timetable");
 await ac.locator("summary").click();
 await click("Add 10 runners");
 assert.equal(turns.length,4);
 await click("Send");
 await plan.getByText(/130 people/).waitFor();
 assert.match(await plan.innerText(),/130 people, B1-B06-2/);
 assert.deepEqual(turns.map(t=>t.task.name),["Aisha","Ben","Mei","Aisha","Mei"]);
 assert.deepEqual(turns.map(t=>t.task.target),[1,2,3,4,6]);
 assert.match(turns[4].checks[1].detail,/130 people.*B1-B06-2 seats 140.*10 spare/);
 await shot("handoff");
 assert(await button("Send to Compass").evaluate(el=>el.getBoundingClientRect().bottom<=el.closest(".log").getBoundingClientRect().bottom+1));
 const details=page.locator(".campusChecks").last();
 await details.locator("summary").click();
 await details.evaluate(el=>el.scrollIntoView({block:"center"}));
 await shot("sources");
 await details.locator("summary").click();
 await click("Send to Compass");
 const sheet=page.getByRole("dialog",{name:"Club event application"});
 await sheet.waitFor();
 for(const [id,value] of Object.entries({name:"Sunrise Lake Run briefing",org:"Running Club",pax:"130",date:"2027-01-08",start:"16:00",end:"17:00"}))assert.equal(await sheet.locator("#ev-"+id).inputValue(),value);
 assert.match(await sheet.locator("#ev-desc").inputValue(),/Mei, B1-B08 falls short/);
 await shot("form");
 await sheet.getByRole("button",{name:/2. Rooms/}).click();
 assert.equal(await sheet.locator("select").first().inputValue(),"B1-B06-2");
 await shot("room");
 await sheet.getByRole("button",{name:/5. Review/}).click();
 await shot("review");
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await sheet.getByRole("button",{name:"Close",exact:true}).click();
 await sheet.waitFor({state:"hidden"});
 if(path==="/"&&width>400)await click("Ask Compass");
 await plan.waitFor();
 assert.equal(turns.length,5);
 assert.deepEqual(errors,[]);
 console.log("PASS",base+path,width,"5 intercepted turns, form and return to group");
 }catch(e){failed++;await shot("failure");console.log(width,errors,String(e).slice(0,480),(await page.locator("body").innerText()).slice(-280))}
 finally{await page.close()}
}
}finally{await browser.close()}
process.exitCode=failed?1:0;
