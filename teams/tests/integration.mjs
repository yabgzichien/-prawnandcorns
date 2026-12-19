import {chromium} from "@playwright/test";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const hosted=process.argv.includes("--hosted");
const base=hosted?process.env.TEAMS_URL:"http://127.0.0.1:3788";
const dir="evidence/integration-"+(hosted?"hosted":"local");
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
let failures=0;
try {
for(const width of [1440,390]){
 const viewport={width,height:width===390?844:900};
 const page=await browser.newPage({viewport,serviceWorkers:"block",reducedMotion:"reduce",recordVideo:{dir,size:viewport}});
 const errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(9500);
 await page.addInitScript(()=>localStorage.setItem("compass:onboarding:v1","done"));
 const click=name=>page.getByRole("button",{name,exact:true}).first().click();
 const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:dir+"/"+width+"-"+name+".png"})};
 const turns=[];
 await page.route("**/api/**",route=>{
  const req=route.request();
  if(req.method()!=="POST")return route.continue();
  if(req.url()===base+"/api/teams"){
    const body=req.postDataJSON();
    turns.push(body);
    return route.fulfill({json:{text:"Test reply for "+body.task.name,reply:body.task.target,mention:"NONE"}});
  }
  return route.fulfill({status:503,json:{}});
 });
 try{
 await page.goto(base+"/",{waitUntil:"domcontentloaded"});

 if(width>400){await page.getByRole("button",{name:"Ask Compass",exact:true}).waitFor();await shot("home");await click("Ask Compass")}
 const ask=page.getByRole("textbox",{name:"Message Compass"}).first();
 await ask.fill("Personal draft");
 await shot("ask");
 await click("Teams");
 await page.locator(".teams-main").waitFor();
 if(width===390)await click("Open chats");
 await click("New chat");
 await page.getByLabel("Chat name").fill("Final pitch");
 for(const name of ["Alex","Maya"])await click("Select "+name);
 await click("Create group");
 if(width===390)await click("Open chats");
 await click("Pin Final pitch");
 if(width===390)await click("Open Final pitch");
 const composer=page.getByLabel("Message",{exact:true});
 await composer.fill("@Alex Check our timing");
 await click("Send");
 await page.locator("article").getByText("Test reply for Alex",{exact:true}).first().waitFor();
 assert.equal(turns.length,1);
 assert(!JSON.stringify(turns).includes("Personal draft"));
 await composer.fill("Team draft");
 await shot("team");
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click("Back to Ask Compass");
 await ask.waitFor();
 assert.equal(await ask.inputValue(),"Personal draft");
 await click("Toggle conversation history");
 await shot("history");
 await click("Final pitch");
 await composer.waitFor();
 assert.equal(await composer.inputValue(),"Team draft");
 assert.equal(page.url(),base+"/");
 assert.deepEqual(errors,[]);
 console.log("PASS",width,base);
 } catch(e){failures++;await shot("failed");console.log(width,errors,String(e).slice(0,700), (await page.locator("body").innerText()).slice(-370))}
 finally{await page.close()}
}
} finally{await browser.close()}
process.exitCode=failures?1:0;
