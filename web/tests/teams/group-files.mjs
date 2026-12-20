import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
const base=process.env.TEAMS_URL || "http://127.0.0.1:3788";
const browser=await chromium.launch();
try {
  const sample=await browser.newPage();
  await sample.setContent("<h1>Run plan 42</h1><p>15 marshals, 120 runners</p>");
  const photo=await sample.screenshot();
  const pdf=await sample.pdf();
  await sample.close();
  for(const width of [1440,390]){
    const viewport={width,height:width===390?844:900};
    const page=await browser.newPage({viewport,hasTouch:width===390,serviceWorkers:"block",recordVideo:{dir:".",size:viewport}});
    page.setDefaultTimeout(12000);
    const requests=[], errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.setItem("compass:onboarding:v1","done"));
    await page.route("**/api/**",async route=>{
      const req=route.request();
      if(req.method()!=="POST")return route.continue();
      if(req.url()!==base+"/api/teams")return route.fulfill({status:503,json:{}});
      const data=req.postDataJSON();
      requests.push(data);
      if(requests.length===5)return route.fulfill({status:502,json:{}});
      const text=["Review the plan. @Ben","I agree on the route. @Mei","We need another marshal."][requests.length-1] || "Checked "+requests.length;
      return route.fulfill({json:{reply:data.task.target,text}});
    });
    const button=name=>page.getByRole("button",{name,exact:true}).first();
    const click=name=>button(name).click();
    const input=page.getByLabel("Message",{exact:true});
    const snap=async name=>{await page.waitForTimeout(300);await page.screenshot({path:width+"-"+name+".png"})};
    const choose=async image=>{
      await click("Add attachments or tools");
      const menu=page.locator(".teams-root .composer-menu-popover:popover-open");
      await menu.waitFor();
      await snap("menu");
      const rect=await menu.boundingBox();
      assert(rect.y>0 && rect.x>0 && rect.x+rect.width<=width);
      const picker=page.waitForEvent("filechooser");
      await click(image?"Attach an event poster or screenshot":"Add file");
      await (await picker).setFiles(image?{name:"route.png",mimeType:"image/png",buffer:photo}:{name:"plan.pdf",mimeType:"application/pdf",buffer:pdf});
      await page.getByText(/will go to each responding agent/).waitFor();
    };
    try {
      await page.goto(base+"/");
      if(width>400)await click("Ask Compass");
      await click("Toggle conversation history");
      await click("Running Club");
      await choose(false);
      await input.fill("Review the briefing together");
      await snap("preview");
      assert.equal(requests.length,0);
      await click("Send");
      await page.locator("#msg4").waitFor();
      assert.deepEqual(requests.map(r=>r.task.name),["Aisha","Ben","Mei"]);
      assert(requests.every(r=>r.source.text.includes("Run plan 42") && r.source.text===requests[0].source.text));
      assert.equal(requests[2].history.at(-1).from,"Ben");
      assert.equal(requests[2].task.target,3);
      await snap("discussion");
      await choose(true);
      await input.fill("@Mei @Ben Check this image");
      await snap("photo");
      await click("Send");
      await button("Retry Ben").waitFor();
      await click("Retry Ben");
      await button("Retry Ben").waitFor({state:"hidden"});
      assert.deepEqual(requests.slice(3).map(r=>r.task.name),["Mei","Ben","Ben"]);
      assert(requests.slice(3).every(r=>r.source.url.startsWith("data:image/jpeg;base64,") && r.source.url===requests[3].source.url));
      await click("Reply to You message 1");
      await button("Remove attachment").waitFor();
      await input.fill("@Aisha Review this again");
      await click("Send");
      await page.locator("#msg9").waitFor();
      assert.equal(requests[6].task.name,"Aisha");
      assert.deepEqual(requests[6].source,requests[0].source);
      await input.fill("@Ben Next question");
      await click("Send");
      await page.locator("#msg11").waitFor();
      assert.equal(requests.length,8);
      assert(!requests[7].source);
      assert(requests.every(r=>!JSON.stringify(r.history).includes("Run plan 42")&&!JSON.stringify(r.history).includes("data:image/")));
      await choose(true);
      await click("Remove attachment");
      await click("Toggle conversation history");
      await click("Project group");
      await input.fill("@Alex hello");
      await click("Send");
      await page.locator("#msg2").waitFor();
      assert.equal(requests.length,9);
      assert(!requests[8].source && !JSON.stringify(requests[8]).includes("plan.pdf"));
      assert(!await page.evaluate(()=>JSON.stringify(localStorage).includes("Run plan 42")));
      assert.deepEqual(errors,[]);
      console.log("PASS",width,requests.length,"intercepted turns");
    } catch(e){await snap("failed");throw e;}
    finally {await page.close()}
  }
} finally {await browser.close()}
