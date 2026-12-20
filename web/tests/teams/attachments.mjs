import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
const browser = await chromium.launch();
const base = process.env.TEAMS_URL || "http://127.0.0.1:3788";
const marker = "fictional_token_42";
try {
  const sample = await browser.newPage();
  await sample.setContent("<p>" + marker + "</p>");
  const pdf = await sample.pdf();
  await sample.close();
  const docx = Buffer.from(zipSync({"word/document.xml":strToU8('<w:document xmlns:w="urn:test"><w:p><w:r><w:t>'+marker+'</w:t></w:r></w:p></w:document>')}));
  for (const width of [1440, 390]) {
    const viewport = {width,height:width===390?844:900};
    const page = await browser.newPage({viewport,hasTouch:width===390, serviceWorkers:"block",recordVideo:{dir:".",size:viewport}});
    const requests=[], errors=[];
    page.setDefaultTimeout(8000);
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.setItem("compass:onboarding:v1","done"));
    await page.route("**/api/**",route=>{
      const req=route.request();
      if(req.method()!=="POST")return route.continue();
      if(req.url()===base+"/api/agent" && req.postDataJSON().kind==="document"){
        requests.push(req.postDataJSON());
        return route.fulfill({json:{text:"Document answer "+requests.length,saved:false}});
      }
      return route.fulfill({status:503,json:{}});
    });
    const button=name=>page.getByRole("button",{name,exact:true}).first();
    const click=name=>button(name).click();
    const add="Add attachments or tools";
    const menu=page.locator(".composer-menu-popover:popover-open");
    const shot=name=>page.screenshot({path:width+"-"+name+".png"});
    async function choose(name,buffer,photo=false){
      await click(add);
      const picker=page.waitForEvent("filechooser");
      await click(photo?"Attach an event poster or screenshot":"Add file");
      await (await picker).setFiles({name,mimeType:photo?"image/png":"application/octet-stream",buffer});
    }
    try {
      await page.goto(base+"/");
      if(width>400)await click("Ask Compass");
      await click("Toggle conversation history");
      await click("Running Club");
      await click("Back to Ask Compass");
      await click("Temporary chat");
      if(width>400)await click("Toggle conversation history");
      await click(add);
      await menu.waitFor();
      await page.waitForTimeout(450);
      const box=await menu.boundingBox(), trigger=await button(add).boundingBox();
      console.log(width,box,trigger);
      await shot("menu");
      assert(Math.abs(box.x-trigger.x)<12 && box.y>0 && box.y+box.height<trigger.y && box.x+box.width<=width);
      await page.keyboard.press("Escape");
      await menu.waitFor({state:"hidden"});
      await choose("poster.png",Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=","base64"),true);
      await click("Remove picture");
      await choose("bad.pdf",Buffer.from("broken"));
      await page.getByText(/No readable text/).waitFor();
      await choose("long.txt",Buffer.from("t".repeat(11000)));
      await page.getByText(/Only the first 10,000/).waitFor();
      await click("Remove file");
      for(const [ext,contents] of [["pdf",pdf],["docx",docx],["txt",Buffer.from(marker)],["csv",Buffer.from(marker)],["md",Buffer.from(marker)]]){
        if(ext==="docx")await click("Temporary chat");
        const before=requests.length;
        await choose("Run-notes."+ext,contents);
        await page.getByText(/Extracted text will go/).waitFor();
        const input=page.getByRole("textbox",{name:"Message Compass"}).first();
        await input.fill("Summarize these notes");
        if(ext==="pdf")await shot("preview");
        assert.equal(requests.length,before);
        await click("Send");
        await page.locator("[data-chat-scroll]:visible").getByText("Document answer "+(before+1),{exact:true}).first().waitFor();
        assert(requests.at(-1).text.includes(marker),JSON.stringify(requests.at(-1).text.slice(0,80)));
        assert.equal(requests.at(-1).prompt,"Summarize these notes");
        assert(!await page.evaluate(s=>JSON.stringify(localStorage).includes(s),marker));
        console.log("PASS",width,ext);
      }
      assert.deepEqual(errors,[]);
    } catch(e){await shot("failed");throw e;}
    finally {await page.close();}
  }
} finally {await browser.close()}
