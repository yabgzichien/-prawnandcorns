import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
});
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: "evidence", size: { width: 1280, height: 800 } },
  });
  p.on("pageerror", (e) => console.log(e.message));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const shot = (name) => p.screenshot({ path: "evidence/" + name + ".png" });
  await p.goto("http://127.0.0.1:3788/teams");
  await p.getByText("Apple on-device").waitFor({ timeout: 10000 });
  await shot("start");
  await click("Add agent");
  await p.getByLabel("Name", { exact: true }).fill("Kai");
  await p.getByLabel("Identity").fill("Pitch coach");
  await p
    .getByLabel("Work instructions")
    .fill("Suggest a short opening question and ask Alex to refine it.");
  await shot("edit");
  await click("Save agent");
  await click("Edit Kai");
  await p.getByLabel("Identity").fill("Presentation coach");
  await click("Save agent");
  await p.reload();
  await p.getByText("Presentation coach").waitFor();
  await click("Chat details");
  await click("Select Kai");
  await click("Save changes");
  await click("Mention Kai");
  const box = p.getByLabel("Message", { exact: true });
  await box.pressSequentially(
    "How can we pitch a campus map in 90 seconds? Ask Alex to refine the opening.",
    { delay: 25 },
  );
  await click("Send");
  await p.locator("article").nth(1).waitFor({ timeout: 95000 });
  await shot("discussion");
  console.log(await p.locator("article").allTextContents());
  await p
    .getByRole("button", { name: "Stop Kai", exact: true })
    .waitFor({ state: "hidden", timeout: 180000 });
  await shot("result");
  await p.locator("#msg2 .bubble").hover();
  await click("Tag Kai from message 2");
  assert.equal(await box.inputValue(), "@Kai ");
  await box.fill("@");
  await shot("mentions");
  await p.locator(".choices button").nth(1).click();
  assert.equal(await box.inputValue(), "@Alex ");
  await box.fill("");
  await p.emulateMedia({ colorScheme: "dark" });
  await shot("dark");
  await p.emulateMedia({ colorScheme: "light" });
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Open chats");
  await shot("agents");
  await click("Mention Alex");
  await box.fill("");
  await click("Reply to Kai message 2");
  await box.fill("Can you make it shorter?");
  await click("Send");
  await p.getByText("Kai is typing…").waitFor();
  await click("Stop Kai");
  await p.waitForTimeout(1000);
  assert.equal(
    await p
      .locator("article")
      .nth(-2)
      .innerText()
      .then((t) => t.includes("shorter?")),
    true,
  );
  await p.reload();
  await p.getByText("Can you make it shorter?", { exact: true }).waitFor();
  await p.close();
  console.log("PASS", await p.video().path());
} finally {
  await browser.close();
}
