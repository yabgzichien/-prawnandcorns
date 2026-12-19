import { expect, test } from "@playwright/test";

test.skip(process.env.TEST_LOCAL_TOUR !== "1", "Local viewer required");
test.use({channel:"chromium"});
for (const mobile of [false,true]) test.describe(mobile ? "touch" : "desktop",()=>{
  test.use({viewport:mobile ? {width:390,height:844} : {width:1366,height:850},hasTouch:mobile,isMobile:mobile});
  test("actions follow the answer, independent of the question",async ({page},info)=>{
    test.setTimeout(45000);
    const text = mobile ? "先去芙蓉湖散步，再到 LY3 食堂吃饭。回程经过音乐岛。" :
      "You could study at **Block A3**, have lunch at D6 Cafeteria, then take a walk around Furong Lake. D6 has indoor seating.";
    let calls = 0;
    await page.route("**/api/agent", r=>{
      if (r.request().method() === "GET") return r.fulfill({json:{configured:true,model:"gemini-2.5-flash"}});
      calls++;
      const frames = [{type:"final",mode:"gemini",model:"gemini-2.5-flash",text,cards:[],tools:[]},{type:"done"}];
      return r.fulfill({contentType:"application/x-ndjson",body:frames.map(f=>JSON.stringify(f)).join("\n")+"\n"});
    });
    await page.route("**/api/briefing",r=>r.fulfill({json:{configured:false}}));
    await page.goto("/");
    if (!mobile) await page.getByRole("button",{name:"Open assistant"}).click();
    const input = page.getByRole("textbox",{name:"Message Compass"}).first();
    await input.fill("I have a visitor for two hours. What would make a good first impression?");
    await page.getByTitle("Assistant settings",{exact:true}).first().click();
    await page.getByRole("button",{name:"AI",exact:true}).first().click();
    await page.getByRole("button",{name:"Send",exact:true}).first().click();
    const locations=page.locator("[data-reply-places]").last();
    await expect(locations.getByText("Preview in 360°",{exact:true})).toHaveCount(3,{timeout:12000});
    expect(calls).toBe(1);
    await expect(locations.getByText("Navigate",{exact:true})).toHaveCount(mobile?1:2);
    await page.waitForTimeout(600);
    await page.screenshot({path:info.outputPath("reply.png")});
    const lake=locations.getByRole("region",{name:"Furong Lake"});
    await expect(lake.getByText("Navigate")).toHaveCount(0);
    await lake.getByText("Preview in 360°").click();
    const viewer=page.locator('iframe[title="XMUM panoramic tour"]');
    await expect(viewer).toHaveAttribute("src","/local-tour/viewer.html#scene-37");
    await expect(viewer.contentFrame().locator("#status")).toHaveAttribute("hidden","");
    await expect(viewer.contentFrame().locator("#title")).toHaveText("Furong Lake");
    await page.getByRole("button",{name:"Back to chat",exact:true}).click();
    await expect(lake).toBeVisible();
    await locations.getByRole("region",{name:mobile?"Directions to LY3":"Directions to CANTEEN"}).getByText("Preview in 360°").click();
    await expect(viewer).toHaveAttribute("src","/local-tour/viewer.html#"+(mobile?"LY3":"CANTEEN"));
    await page.getByRole("button",{name:"Back to chat",exact:true}).click();
    await page.reload();
    await expect(locations.getByText("Preview in 360°",{exact:true})).toHaveCount(3,{timeout:10000});
    expect(calls).toBe(1);
  });
});
