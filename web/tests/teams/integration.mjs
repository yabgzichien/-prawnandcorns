import {chromium} from "@playwright/test";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const hosted=process.argv.includes("--hosted");
const base=hosted?process.env.TEAMS_URL:"http://127.0.0.1:3788";
const dir="evidence/match-"+(hosted?"hosted":"local");
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
let failures=0;
try {
for(const width of [1440,1280,390]){
 const viewport={width,height:width===390?844:900};
 const page=await browser.newPage({viewport,hasTouch:width===390,serviceWorkers:"block",reducedMotion:"reduce",recordVideo:{dir,size:viewport}});
 const errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(9500);
 await page.addInitScript(()=>localStorage.setItem("compass:onboarding:v1","done"));
 const buttonVisible=name=>page.getByRole("button",{name,exact:true}).first().waitFor();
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
 await ask.waitFor();
 assert.equal(await page.getByRole("button",{name:"Teams",exact:true}).count(),0);
 await click("New chat");
 if(width===1280 && await page.getByRole("button",{name:"Return to side panel"}).count())await click("Return to side panel");
 await ask.fill("Personal draft");
 await shot("ask");
 await click("Toggle conversation history");
 await shot("new-group");
 await click("New group chat");
 await page.getByLabel("Chat name").fill("Final pitch");
 for(const name of ["Alex","Maya"])await click("Select "+name);
 await click("Create group");
 await click("Toggle conversation history");
 await click("Pin Final pitch");
 await click("Final pitch");
 const composer=page.getByLabel("Message",{exact:true});
 const press=(x,y)=>width===390?page.touchscreen.tap(x,y):page.mouse.click(x,y);
 const dismiss=async dialog=>{
   const box=await dialog.boundingBox();
   assert(box && box.x>3);
   await press(box.x+8,box.y+box.height/2);
   assert(await dialog.isVisible());
   await press(3,box.y+box.height/2);
   await dialog.waitFor({state:"hidden"});
 };
 await click("Chat details");
 const details=page.getByRole("dialog",{name:"Chat details"});
 await details.getByLabel("Chat name").fill("Unsaved title");
 await dismiss(details);
 await click("Chat details");
 assert.equal(await details.getByLabel("Chat name").inputValue(),"Final pitch");
 await click("Close details");
 await click("Manage agents");
 await click("Edit Alex");
 const editor=page.getByRole("dialog",{name:"Edit agent"});
 await editor.getByLabel("Identity").fill("Unsaved role");
 await dismiss(editor);
 await composer.fill("Draft @");
 const choices=page.locator(".teams-root .choices");
 await choices.waitFor();
 await shot("mentions");
 const box=await composer.boundingBox();
 await press(box.x+15,box.y+10);
 await choices.waitFor({state:"hidden"});
 assert.equal(await composer.inputValue(),"Draft @");
 await shot("dismissed");
 await click("Mention agent");
 await choices.waitFor();
 await page.keyboard.press("Escape");
 await choices.waitFor({state:"hidden"});
 await click("Mention agent");
 await choices.getByRole("button",{name:/@Alex/}).click();
 assert.equal(await composer.inputValue(),"Draft @Alex ");
 await composer.fill("@Alex Check our timing");
 await click("Send");
 await page.locator("article").getByText("Test reply for Alex",{exact:true}).first().waitFor();
 assert.equal(turns.length,1);
 assert(!JSON.stringify(turns).includes("Personal draft"));
 await composer.fill("Team draft");
 await shot("team");
 assert.equal(await page.getByText("OpenRouter",{exact:true}).count(),0);
 assert.equal(await page.getByText("Compass Teams",{exact:true}).count(),0);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click("Back to Ask Compass");
 await ask.waitFor();
 assert.equal(await ask.inputValue(),"Personal draft");
 await click("Toggle conversation history");
 assert.equal(await page.getByText(/Saved in this browser|History stays in this browser|Personal chats stay/).filter({visible:true}).count(),0);
 await shot("history");
 await click("Final pitch");
 await composer.waitFor();
 assert.equal(await composer.inputValue(),"Team draft");
 assert.equal(page.url(),base+"/");
 await click("Manage agents");
 await buttonVisible("Add agent");
 await click("Close chats");
 await click("Back to Ask Compass");
 assert.equal(await ask.inputValue(),"Personal draft");
 await click("Temporary chat");
 const temporary=page.getByRole("button",{name:"Temporary chat",exact:true}).first();
 assert.equal(await temporary.getAttribute("aria-pressed"),"true");
 await click("Toggle conversation history");
 const today=page.getByRole("region",{name:"Today",exact:true}).filter({has:page.getByRole("button",{name:"New chat with Compass"})});
 const shortcut=today.getByRole("button",{name:"New chat with Compass"});
 await shortcut.waitFor();
 const title=await today.getByRole("heading",{name:"Today",exact:true}).boundingBox();
 const action=await shortcut.boundingBox();
 assert(action.x>title.x+title.width && Math.abs(action.y+action.height/2-title.y-title.height/2)<3);
 await shortcut.click();
 if(width===390)await shortcut.waitFor({state:"hidden"});
 await ask.waitFor();
 assert.equal(await temporary.getAttribute("aria-pressed"),"false");
 assert.equal(await ask.inputValue(),"Personal draft");
 assert.deepEqual(errors,[]);
 console.log("PASS",width,base);
 } catch(e){failures++;await shot("failed");console.log(width,errors,String(e).slice(0,700), (await page.locator("body").innerText()).slice(-370))}
 finally{await page.close()}
}
} finally{await browser.close()}
process.exitCode=failures?1:0;
