import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const hosted = process.argv.includes("--hosted");
const base = hosted ? process.env.TEAMS_URL : "http://127.0.0.1:3788";
const output = "evidence/match-" + (hosted ? "hosted" : "local");
mkdirSync(output, {recursive:true});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: {width:1440, height:900}, serviceWorkers:"block", reducedMotion:"reduce" });
  await page.addInitScript(() => localStorage.setItem("compass:onboarding:v1", "done"));
  let offline = true;
  await page.route("**/api/**", route => {
    const req = route.request();
    if (req.method() !== "GET") return route.abort();
    if (req.url() === base + "/api/teams" && offline) return route.fulfill({status:503, json:{}});
    return route.continue();
  });
  const button = name => page.getByRole("button",{name,exact:true}).first();
  await page.goto(base + "/",{waitUntil:"domcontentloaded"});
  await button("Ask Compass").click();
  const personal = page.getByRole("textbox",{name:"Message Compass"}).first();
  await personal.fill("Personal draft");
  await button("Toggle conversation history").click();
  await button("Running Club").click();
  await button("Reconnect").waitFor();
  await page.waitForTimeout(450);
  await page.screenshot({path:output+"/offline.png"});
  assert(await button("Send").isDisabled());
  offline = false;
  await button("Reconnect").click();
  await page.getByText("Connecting…",{exact:true}).waitFor({state:"hidden"});
  await button("Prepare team message").click();
  assert(await button("Send").isEnabled());
  await button("Back to Ask Compass").click();
  assert.equal(await personal.inputValue(),"Personal draft");
  console.log("PASS Teams unavailable, reconnect and personal draft recovery");
} finally { await browser.close(); }
