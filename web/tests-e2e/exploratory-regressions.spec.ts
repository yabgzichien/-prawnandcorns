import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, data: "fictional_demo" }),
    }),
  );
  await page.route("**/api/briefing", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, mode: "offline" }),
    }),
  );
});

test("P0.1 and P2: reading joined clubs vs waitlists and singular tool call grammar", async ({ page }) => {
  await page.goto("/hub?section=clubs", { waitUntil: "networkidle" });
  const roboticsCard = page.locator("article", { hasText: "Robotics & AI Society" });
  await roboticsCard.locator("summary").click();
  await roboticsCard.getByRole("button", { name: "Join" }).click();
  await expect(roboticsCard.getByRole("button", { name: "Interest saved" })).toBeVisible();

  const badmintonCard = page.locator("article", { hasText: "Badminton Club" });
  await badmintonCard.locator("summary").click();
  await badmintonCard.getByRole("button", { name: "Join waitlist" }).click();
  await expect(badmintonCard.getByRole("button", { name: "Waitlisted" })).toBeVisible();

  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await expect(assistant).toBeVisible();
  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("what are the clubs that I join");
  await assistant.getByRole("button", { name: "Send" }).click();

  const clubsCard = assistant.getByRole("region", { name: "Your saved clubs and waitlists" });
  await expect(clubsCard).toBeVisible();
  await expect(clubsCard).toContainText("1 saved interest, 1 waitlisted, 0 confirmed");
  await expect(clubsCard).toContainText("Robotics & AI Society");
  await expect(clubsCard).toContainText("Interest saved");
  await expect(clubsCard).toContainText("Badminton Club");
  await expect(clubsCard).toContainText("Waitlisted");
  await expect(clubsCard).toContainText("does not connect to an official XMUM club membership registry");

  // P2: singular/plural tool count grammar
  await expect(assistant.getByRole("button", { name: /Execution trace: 1 tool call completed/ })).toBeVisible();
  await expect(assistant).not.toContainText("1 tool calls completed");
});

test("P0.2: relative date 'later' uses demo date 2026-11-23 and requires missing time before saving", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await expect(assistant).toBeVisible();

  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("I need to go to swimming later");
  await assistant.getByRole("button", { name: "Send" }).click();

  const dateInput = assistant.getByLabel("Date");
  const startsInput = assistant.getByLabel("Starts");
  await expect(dateInput).toHaveValue("2026-11-23");
  await expect(startsInput).toHaveValue("");

  await assistant.getByRole("button", { name: "Add to calendar" }).click();
  await expect(assistant.getByRole("alert")).toContainText("Choose a start time.");

  await startsInput.fill("17:00");
  await assistant.getByRole("button", { name: "Add to calendar" }).click();
  await expect(assistant).toContainText("Added to your calendar: Go to swimming, Mon 23 Nov 17:00");
});

test("P0.3: user-reported lecturer absence asks for clarification, keeps official timetable untouched, and offers hypothetical simulation", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByLabel("Compass assistant", { exact: true });
  await expect(assistant).toBeVisible();

  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("my lecturer will absent this week");
  await assistant.getByRole("button", { name: "Send" }).click();

  await expect(assistant).toContainText("newly reported information");
  await expect(assistant).toContainText("nothing in your official timetable or saved plans was cancelled or changed");
  await expect(assistant).toContainText("Which course or lecturer is affected this week?");

  await assistant.getByRole("textbox", { name: "Message Compass" }).fill("CST1101");
  await assistant.getByRole("button", { name: "Send" }).click();

  const simCard = assistant.getByRole("region", { name: "What-if simulation" });
  await expect(simCard).toBeVisible();
  await expect(simCard).toContainText("CST1101 reported lecturer absence");
  await expect(simCard).toContainText("+120 min");
  await expect(simCard).toContainText("official timetable entries remain unchanged");
});

test("P1: Daily Briefing clearly separates the next class, what is due soon and cancellations", async ({ page }) => {
  await page.addInitScript(() => {
    const seeded = {
      widgets: [
        { id: "calendar", hidden: false },
        { id: "attention", hidden: false },
        { id: "alerts", hidden: false },
        { id: "fees", hidden: false },
        { id: "clubs", hidden: false },
        { id: "find", hidden: false },
        { id: "progress", hidden: false },
      ],
      joined: [],
      submitted: [],
      studySessions: [
        {
          id: "st-lab6",
          taskId: "a1",
          title: "Lab 6: Loops & Arrays",
          start: "2026-11-23T13:30:00+08:00",
          end: "2026-11-23T14:30:00+08:00",
        },
      ],
      reminders: [],
      personalEvents: [],
      todos: [],
      bookings: [],
      cancelledBookings: [],
      tickets: [],
      eventApplications: [],
      electives: null,
    };
    window.localStorage.setItem("xmum-compass:v1", JSON.stringify(seeded));
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const briefing = page.getByRole("region", { name: "Daily briefing" });
  await expect(briefing).toBeVisible();
  // The briefing now shows the next class, what is due soon and today's cancellations in separate parts.
  const nextClass = briefing.getByRole("region", { name: "Next Class" });
  await expect(nextClass).toContainText("ENG1101 Lecture");
  await expect(nextClass).toContainText("16:00");
  await expect(nextClass).toContainText("Leave by");
  await expect(briefing.getByRole("heading", { name: "Due Soon" })).toBeVisible();
  await expect(briefing.getByRole("listitem").filter({ hasText: "Lab 6: Loops & Arrays" })).toContainText("23:59");
  await expect(briefing).toContainText("Cancelled class:");
  await expect(briefing).toContainText("MAT1101 Tutorial");
});
