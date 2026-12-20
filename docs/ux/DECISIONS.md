# XMUM Compass UX decisions

## UX-ADR-001: Natural copy and ongoing checks

**Date:** 23 November 2026
**Status:** Accepted for current feature branch, pending team review

**Problem:** Repeated decorative separators made parts of the prototype look formulaic and some automatically substituted commas were grammatically awkward.

**Options reviewed:**

- Remove separators manually once. Minimal change, but later agents or generated text can reintroduce them.
- Replace them with one punctuation mark everywhere. Fast, but produces unnatural UI labels and email headings.
- Review meaning per location and add a codebase check plus a model-output boundary. More work initially, but easier to maintain.

**Decision:** Use the third option. Preserve intentional punctuation and replace visual dividers with ordinary sentences or labels. Scan first-party code and documentation before release. Normalize untrusted model copy as a final display safeguard.

**Acceptance:** No disallowed glyphs in checked project-owned files, no changed academic identifiers or scheduling behavior, and no malformed date or email labels.

## UX-ADR-002: Adopt the UX Engineering Kit as process, not theme

**Date:** 23 November 2026
**Status:** Accepted for current feature branch, pending team review

**Problem:** The project needs clearer interaction contracts and consistent quality checks, while keeping the frontend work already contributed by teammates.

**Options reviewed:**

- Add a private Git submodule. It keeps a direct revision pin, but creates access and setup issues for contributors.
- Copy a complete external design system. It is convenient initially, but risks overriding the team's visual language.
- Keep compact, project-owned guidelines, an explicit brief, acceptance tests and a decision log. It is accessible to all contributors without new dependencies.

**Decision:** Use project-owned documentation and agent rules. Preserve the existing visual tokens, component library, motion and team ownership. Revisit an actual kit dependency only if the team has access and wants it.

**Acceptance:** A new contributor can understand the planning flow, its limitations, the allowed copy style and the test commands from the repository itself.

## UX-ADR-003: Building interiors in their own 3D viewer

**Date:** 25 November 2026
**Status:** Accepted for current feature branch, pending team review

**Problem:** Students need to find a room inside a building (which floor, which corner, which wing), not only the building itself. The campus 3D map shows the outside of the A blocks, D6 and LY3 but nothing inside.

**Options reviewed:**

- Cut the roof off inside the campus scene and draw the floors there. It keeps one continuous view, but the campus scene works at about 6.7 m per world unit, so a 55 m block is about 8 units wide and room labels become unreadable. The campus scene is also memoized, merged into few draw calls and guarded by a frame-rate probe that steps phones down to lite mode, so adding hundreds of rooms there risks the whole map.
- A separate interior viewer per building, loaded only when asked for: one floor at a time at true metre scale, a floor picker, rooms you can tap, and labels only for the floor on screen. It costs one extra step (a "View inside" button), but it keeps the campus scene untouched and keeps phones fast.
- A flat 2D floor plan per building. Lightest, but it does not show the courtyards, the library's oval atrium or stacked floors, which is what the team asked to model.

**Decision:** Use the separate viewer. The layout lives in a pure data module (`web/src/lib/data/interiors.ts`) so tests can check it and a later in-scene cutaway can reuse it. Sources: the XMUM virtual tour (vt.xmu.edu.my) scene list and descriptions, the official campus map (September 2025), and the team's note that A1, A2, A4 and A5 have ground floor classrooms 01 to 12, three in each corner. Room positions are approximate and labelled as such in the viewer. Panoramas from the tour are used as reference only and are not copied into the app.

**Acceptance:**

- A1, A2, A4 and A5 each show ground floor rooms G01 to G12, three per corner, around the open courtyard.
- The library's 43 bookable rooms appear on the level and wing given in `web/src/lib/library/rooms.ts`.
- D6 shows three levels with 4 GF stalls and a convenience store, 4 Level 1 stalls, and 6 adjoining Level 2 stalls plus a separate restaurant; LY3 shows the unmanned mart and a 9-stall cafeteria.
- Every room lies inside its building and no two rooms on a floor overlap (unit tests).
- The viewer opens from the place panel of the campus map, works with mouse, touch and keyboard (floor picker and room list are real buttons), and says the layout is approximate.
- The campus 3D map's frame rate and lite mode are unaffected because the viewer is a separate, lazily loaded canvas.
- Opening the viewer moves keyboard focus to its Back button; Escape closes it and returns focus to the "View inside" button.

**Evidence (25 Nov 2026):** `web/tests/interiors.test.ts` and `web/tests/interior-layout.test.ts` check the layout data. `web/tests-e2e/interior.spec.ts` opens A2-G05 from the map, checks G01 to G12, switches floor and building, checks the Book N205 link goes to the library, shows the plan and closes with Escape; a second test opens D6 straight from a link (no hydration errors) and counts the stalls; it ran in Playwright's headless Chromium with WebGL drawing the 3D view. Checked by hand in the in-app browser at 1366 x 900 (light and dark) and 375 x 812. Not checked on a real phone or in Safari or Firefox.

## UX-ADR-004: One club event application, answered line by line from one staff desk

**Date:** 25 November 2026
**Status:** Accepted for current feature branch, pending team review

**Problem:** A club committee that needs rooms, chairs, speakers and a multimedia card today files separate applications (venues in one, items in another) and each office answers its own lines on its own day. The booking slips the team supplied show the result: one event with a line for each room and item, each with its own status (Approved, Approve With Condition, Rejected), remark and update time, spread over weeks. ECA staff receive one email for each application, so a club with five requests fills their inbox five times. Rooms are sometimes swapped ("you asked for one room and were given the next"), items have a collect window and a return window per office, and some items have a maximum per request.

**Options reviewed:**

- A simple form that sends one email per line. Familiar, but it keeps the inbox problem and the weeks of waiting.
- One approval for the whole event, all or nothing. Quick for staff, but it hides what the slips show: a rejected walkie-talkie line should not hold up approved rooms.
- One application per event with line-level decisions, deterministic pre-checks shown to staff as suggestions, and one decision message back. More data to model, but it matches the slips and removes the repeat emails.

**Decision:** Use the third option. The student describes the event to the agent in plain words (or fills the multi-step form). Code reads the request, prepares a draft and checks it. The student reviews every step and submits once. The ECA desk in the console shows one card per event, the checks as "Suggested", per-line decisions with condition chips, a room swap when a room is taken, and one Send. Lines owned by other offices (PAMO, IT, the venue office) are labelled and can be answered from the same desk by the presenter, or left Pending so the student sees "Waiting for PAMO", as on the real slip. The model never writes a decision and never submits. Pre-checks are plain code (`web/src/lib/events/checks.ts`).

**Rules and data:** The lead time (14 days) and the semester window (to 31 December 2026) are demo policy, not XMUM policy. The room catalogue uses public room codes and capacities. Applicant, adviser, clubs, events and application numbers are invented (`DEMO-EVT-...`). No slip, name, number or email from the supplied documents is copied into the repository.

**Acceptance:**

- One submission creates one application with every venue, item and maintenance line. The student sees a single page with each line's status, remark and any room swap ("you asked for X, you were given Y").
- Nothing is saved before the student presses Submit on the review step. Submit says where the application is saved (this browser) and that nothing is sent to a real office.
- The desk writes only to `compass:eca-decisions:v1`. Compass writes only to `xmum-compass:v1` and `compass:eca-seen:v1`. Reset scenario and Reset demo clear the decisions.
- A line the desk has not answered stays Pending. A decision can be revised and the student sees the latest one.
- Checks cover: past or out of window dates, end before start, participants, venue capacity against participants, a room another club already holds or has asked for, item maximum per request, stock, collect and return on a Sunday, return before the event ends.
- Offline: the whole flow works with no key and no network. The Gemini tool only passes the student's own words to the same parser.
- Works at 320 CSS px and on desktop, with keyboard focus kept inside the form, problems listed in words on the step where they can be fixed (each with a label such as Fix this or Still needed, not only an icon or colour) and statuses that do not rely on colour alone. Field level `aria-describedby` links are not built.

**Evidence (25 Nov 2026):** `web/tests/events.test.ts` covers the request parser, drafts, every check, decisions, sanitisers, the PDF slip, desk storage and the Gemini tool. `web/tests-e2e/events.spec.ts` ran in Playwright's headless Chromium: agent to form to submit, a taken room caught before submit, a library request unchanged, the desk answering one application and Compass showing the banner, the room swap and a slip download, Undo on the desk, and 320 px with no sideways scroll on every step. Checked by hand in the in-app browser at 1440 x 900 (desk, two columns) and 1024 x 768 (desk stacked, form), dark theme for the student side. The booking slip was rendered to an image and read. Not checked on a real phone, in Safari or Firefox, with a screen reader, or in light theme for the student pages.

## UX-ADR-005: Replacement classes planned from the students' timetables

**Date:** 25 November 2026
**Status:** Accepted for current work, pending team review

**Problem:** When a class is lost to a public holiday or the lecturer's leave, the lecturer has to find a replacement time. A course often mixes students from several programmes with different timetables, so today the lecturer asks each student or posts a poll in a group chat and waits. Students then hear about the new time in a chat message that never reaches their timetable.

**Options reviewed:**

- A poll only (lecturer offers times, students vote). Familiar, but the lecturer still guesses which times to offer, and silent students look like a yes.
- Computed availability only (the timetables say who is free). Instant, but timetables miss part-time work, travel and other commitments.
- Computed availability first, then an optional poll on a shortlist of at most three times, then one published decision. Slightly more to build, but the lecturer offers only times that already suit most students, and the poll covers what a timetable cannot know.

**Decision:** Use the third option, as a lecturer desk in the presenter console (`/demo/lecturer`), next to the other staff desks. The desk shows a week heatmap where every cell is a button that names its time and how many students are free, in words as well as colour. Selecting a time explains who cannot come by course ("4 students have CST1103 Lab"), checks the lecturer's own classes and leave day, the notice period and a free room with enough seats, and lists the best three times. The lecturer can set the time at once or ask students first. Publishing needs a confirmation and is checked again by code.

**Privacy:** The lecturer sees counts and the course that causes each clash, never a named list, and never a student's personal study sessions, bookings or calendar. A student's poll answer shares only "works" or "does not work" for each time. Compass tells the student about a clash with their own study session or library booking privately.

**Rules and data:** Demo policy, not XMUM policy: at least 24 hours' notice, Tuesday to Friday of the current teaching week, 08:00 to 20:00, no weekends. The week limit keeps every replacement inside the week the student timetable shows. The cohort of 36 students, their programmes and sections, the lecturer's other teaching and room occupancy are invented and generated deterministically. Alex Tan's own timetable is the demo timetable, including scenario changes.

**Acceptance:**

- The desk writes only `compass:replacements:v1`. Compass writes only `compass:replacement-answers:v1` and `compass:replacement-seen:v1`. Reset scenario clears the desk's key and Reset demo clears all three.
- A published replacement cancels the original session and adds the new one in the student's timetable (day and week views), Up next, Class changes, the calendar export, the study planner's busy times and the assistant's class answers.
- The student sees a banner when a lecturer asks or publishes, answers a poll in Compass, and is warned about an overlap with their own study session or library booking.
- A time that breaks a rule cannot be published, whatever the desk shows.
- Works at 320 CSS px and on desktop, keyboard reachable, with no status shown by colour alone.

**Evidence (26 Nov 2026):** `web/tests/replacement.test.ts` (12 tests) covers the invented cohort, every rule (notice, week, hours, holidays, the lecturer's own teaching), free counts, rooms, suggestions, the re-check before publishing, the timetable overlay, polls that ignore answers to an earlier request, and storage. `web/tests-e2e/replacement.spec.ts` ran in Playwright's headless Chromium: publish from the desk, the Compass banner, the timetable card, the calendar file, Undo; asking about two times, the student's answer reaching the desk, and setting the time from it; a new request ignoring the old answer; and 320 px, also at 200% text size, for the desk and the student card. Writing these tests found a real bug: the selected time panel kept the previous time's buttons on screen during its exit animation, so a fast click could shortlist the wrong time. The panel now has no exit phase. Light theme screenshots at 1440 px and 390 px are in `docs/ux/evidence/2026-11-replacement-and-ge/` (01 to 08, 14, 15). Checked by hand in the in-app browser at 1440 px (light and dark) and 320 px. Not checked on a real phone, in Safari or Firefox, or with a screen reader.

## UX-ADR-006: A general elective planner that reads the AC's time text

**Date:** 25 November 2026
**Status:** Accepted for current work, pending team review

**Problem:** The Academic Centre lists each general elective's schedule as text ("Tue 2:00 PM to 4:00 PM, Weeks 1 to 7"). Nothing checks that text against the student's core classes or against other electives, so clashes are found after registration. Students also have to work out which electives they may take (a science student may take only business and arts electives, a business student only arts and science, an arts student only science and business) and how many credits they need that semester, which varies.

**Options reviewed:**

- Annotate the existing list with clash warnings. Small change, but the student still assembles a set by trial and error.
- A suggestion engine only. Fast, but a student who wants a specific course loses control.
- A planner with both: the catalogue with every course's parsed times and an explanation of why it fits or not, a week preview, and suggested sets that meet the credit target, which the student can apply and then edit.

**Decision:** Use the third option in a new hub section (`/hub?section=electives`). Code parses the time text into weekly meetings with week ranges and specific dates, so two courses at the same time in different weeks do not clash. Text the parser cannot read is shown as "Time not readable" with "Compass could not read this time. Check it on the AC." and is never treated as free. Courses outside the student's allowed streams stay visible but disabled, with the rule in words. The suggester enumerates sets that meet the credit target, avoid clashes and full sections, and ranks them by the student's interests and time preferences, with reasons. Saving a shortlist is a deliberate action, saved in this browser only, and says that the student must still register in the AC system. This replaces the earlier four-group GE model (Language and Culture, and so on), which did not match the stream rule.

**Rules and data:** The catalogue, the Semester 2 core timetable (built from the existing programme outlook), seats and dates are invented. Week 1 of Semester 2 starts on Monday 1 March 2027 (demo date). The stream rule is the one the team described. The default credit target and the 20 credit semester limit are demo values the student can change.

**Acceptance:**

- Every course shows the original AC text next to the parsed times.
- A clash names both sides ("Clashes with CST1204 Lecture, Tue 14:00").
- Suggested sets meet the target exactly when that is possible and say so when it is not.
- The saved shortlist is checked again by code: a clash, a full course, an unreadable time or a course outside the student's streams blocks saving.
- The assistant answers elective questions from the same engine and links to the planner. Nothing is registered anywhere.
- Works at 320 CSS px and on desktop, keyboard reachable, with no status shown by colour alone.

**Evidence (26 Nov 2026):** `web/tests/electives.test.ts` (14 tests) covers number words for credits, the Gemini tool, the AC text shapes (am and pm, "&", week ranges, dates, TBA, a room on its own, two times in one part), unreadable text never counted as free, week-aware clashes, the stream rule, suggested sets for 1 to 8 credits, re-checks before saving, the saved shortlist, and plain-word questions with a list of phrases that must keep their old routes. `web/tests-e2e/electives.spec.ts` ran in Playwright's headless Chromium: use a suggested set, save, reload, see it on Courses; a weeks 8 to 14 clash blocking Save; a core clash that cannot be added; the stream rule and the demo stream switch; credits and interests from a link; the assistant's answer and link; 320 px at normal and 200% text size. The summary bar is sticky from 640 px up and scrolls with the page on phones, where it would otherwise cover the cards. Light theme screenshots are in `docs/ux/evidence/2026-11-replacement-and-ge/` (09 to 13, 16). Not checked on a real phone, in Safari or Firefox, with a screen reader. Gemini mode has a `suggest_general_electives` tool backed by the same engine; it is tested with the demo executor only, not with a live model.

## UX-ADR-007: "Can I go?" checks for events, and heads-up for deadlines and exams

**Date:** 26 November 2026
**Status:** Accepted for current work, pending team review

**Problem:** A student sees an event as a link or a poster and has to work out by hand whether it clashes with a class, a study session or a room booking, and whether a big deadline or an exam is the next morning. Deadlines and exams are scattered across course pages, and nothing tells the student that revision or exam weeks are coming.

**Options reviewed:**

- Let the assistant read the event and answer "yes, you are free". Quick, but the model would decide the answer and a poster could carry instructions.
- Open every pasted link on the server and read the page. It would read real sites (SSRF risk, untrusted text, privacy), which this prototype must not do.
- Read the event into a few fields (title, date, start, end, place) that the student sees and can edit, then let plain code decide. Links are matched only against the fictional demo events list. Pictures are read by Gemini only when the student chose Gemini mode, and in Demo mode Compass says plainly that it cannot read pictures and asks for the date and time.

For alerts:

- Put deadline alerts in the floating updates banner. It is loud, and it already covers page content, so a constant deadline line would cover it all day.
- A heads-up card on Home with the semester status, deadlines and exams, and assistant answers from the same rules. Quiet, always there, and each line can be dismissed for its current tier.

**Decision:** Use the third event option and the Home heads-up card.

- One shared demo calendar for Semester 1 (`web/src/lib/calendar/semester.ts`): week 1 starts Monday 21 September 2026, so 23 November is week 10. There are 14 teaching weeks, revision week is 28 December to 3 January, and the exam weeks are 4 to 15 January 2027. Semester 2 starts on 1 March 2027, as the GE planner already says.
- An invented exam timetable that follows each course's assessment: the Calculus I midterm on Thursday 3 December and finals in January. Academic English has no final.
- The event check (`web/src/lib/eventfit/`) projects the normal weekly classes onto any teaching week. This week's cancellations, room changes and replacement classes count only for this week. Revision and exam weeks have no classes but do have exams.
- The check reports:
  - **clashes:** classes, exams, saved study sessions, saved plans and library bookings;
  - **warnings:** something right before or after, an open assignment due within 24 hours after the event, a major one within 48 hours, an exam within 48 hours, and revision or exam weeks.
- Without an end time it assumes 2 hours and says so.
- "Add to my plans" saves the event only when pressed, with Undo.
- Alerts are rules:
  - any open item due within 24 or 72 hours;
  - a major item (10% or more) within 14 days;
  - an overdue item that still takes late work;
  - an item marked done here but still not submitted on Moodle;
  - an exam within 14 days, 3 days or 1 day;
  - the last teaching week, revision week and exam weeks.
- Dismissing hides a line until its next tier.

**Safety:** Text on a poster or page is data. A pasted instruction changes nothing, because the model only fills the fields and the check is code. Screenshots are shrunk in the browser, sent only in Gemini mode through a separate bounded route with no tools, and never stored. Compass says so before anything is sent. Nothing here is real, and Compass never claims real Moodle or exam-office access.

**Acceptance:**

- The organiser example still opens the event application, while "can I go to this", a link or a picture opens the fit check.
- A clash names both sides and the time. Editing the date or time re-checks at once.
- Unknown links are not opened, and the student is asked for the text or a screenshot.
- Demo mode never pretends to read a picture.
- Home shows the semester week and the alerts in order of urgency. Dismissed lines come back at the next tier.
- Works at 320 CSS px and on desktop, keyboard reachable, with no status shown by colour alone.

**Evidence (26 Nov 2026):**

- `web/tests/timewatch.test.ts` (15 tests) covers:
  - the calendar and phases;
  - the exam timetable;
  - alert tiers, including "ticked here but not submitted";
  - projecting classes onto other weeks;
  - clashes, near warnings, deadlines, exams and revision week;
  - pasted text, demo and outside links;
  - sanitising model fields, including an injected "it fits" line;
  - routing that keeps the organiser example apart;
  - the Gemini tools;
  - the picture reader with a fake fetch.
- `web/tests-e2e/timewatch.spec.ts` (9) ran in Playwright's headless Chromium. It also checks that the banner never covers the GE planner's Save button, using `elementFromPoint`.
- Light theme screenshots are in `docs/ux/evidence/2026-11-events-and-alerts/` (17 to 23).
- Not checked on a real phone, in Safari or Firefox, with a screen reader, or with a live Gemini model.

## UX-ADR-008: First-run connection step as a sheet over Today

**Date:** 27 November 2026
**Status:** Implemented 27 November 2026 on the working branch, pending team review. Checked in headless Chromium and the built-in browser only.

**Problem:** The demo script starts with "connect all four systems", but today that happens on the Connections page, which a first-time viewer may never open. Without connected systems, Compass shows only its built-in sample data, so the headline feature (noticing changes in the campus systems) cannot be seen. The first minute of a run also does not state that every system is invented and read only.

**What the step must not do:**

- Ask for a student ID, password, course list or any typed credential. The invented connectors supply the student and the courses. Fake credential fields would look like real access, which `AGENTS.md` forbids.
- Claim access to Moodle, the academic system, payments or email.
- Block the app. A student who skips must still reach every screen.

**Options reviewed:**

- A full-screen route such as `/welcome`, with a redirect on first visit. Clear and spacious, but it breaks deep links and the presenter's shortcuts, and needs redirect handling in tests.
- A sheet over Today on first run, reusing the existing `Sheet` and `connect` logic. Keeps URLs working, small change, matches the existing consent pattern.
- A banner on Today that links to Connections. Least intrusive, but easy to miss, which is the problem we already have.

**Decision:** Use the sheet. It opens only on Today (`/`), when the app has hydrated, no system is connected and the student has not already finished or skipped it. Other routes never show it, so deep links keep working. It is mounted in `AppShell` after the `/demo` early return, so the presenter console never shows it.

**Content, in one sheet with two states:**

1. Ask: a heading ("Connect your campus systems"), the line "Signed in as {STUDENT.name} (demo student)", then one row per system with its icon, name and a one-line summary of what it reads. All four are selected by default and each can be switched off. A paragraph states that the systems are invented, read only, stored in this browser and can be disconnected. Buttons: **Allow and connect** and **Skip for now**.
2. Result: for each selected system, "Connected" or the reason it failed, with a **Try again** for failures. Primary action **Plan my week with Compass**, which opens the assistant and sends that request, secondary **Done**.

**State:**

- One localStorage key, for example `compass.onboarding.v1`, holding `done` or `skipped`. Reads and writes are wrapped in try and catch, and the sheet still works for the session if storage is blocked.
- `resetDemo` and `resetAll` clear the key so Reset scenario brings the step back for the next run.
- Connecting uses a new `connectMany` in `CampusProvider`: one storage write and one sync for all selected systems, instead of four `connect` calls that each start a sync.

**Accessibility and layout:**

- Focus moves into the dialog and returns on close. Escape behaves like **Skip for now** on the first state and like **Done** on the result.
- Connection progress and results use `role="status"` so they are announced without moving focus.
- Touch targets are at least 44px. The sheet works at 320 CSS px and at large text sizes, scrolling instead of shrinking labels.
- Motion follows the existing reduced-motion handling in `Sheet`.

**Acceptance checks:**

- First visit with empty storage shows the sheet. A visit after **Skip for now** or after connecting does not, including after reload.
- **Allow and connect** connects the selected systems and the Connections page then lists them as connected. Switching a row off leaves that system disconnected.
- A forced storage failure shows a message and keeps the sheet open with **Try again**. It never reports success.
- **Reset scenario** in the app shows the step again. `/demo` never shows it.
- No text field, password field or student ID input exists in the sheet.
- Existing end-to-end tests still pass. `playwright.config.ts` presets the onboarding key for every spec, so the sheet does not cover the screens they test. Result on 27 November 2026: all 85 specs pass in headless Chromium, including 11 new ones for this sheet.
- After Plan my week, keyboard focus is in the assistant, not on a control behind it.
- `check:copy`, tests, lint and build pass. Keyboard use, 320 px and dark theme are reported as observed or unverified, separately from code checks.

**Left for later:**

- A quiet reminder on Today for students who skipped.
- A persona or course picker in this sheet, if the team adds more than one invented student.
- Plain-language triggers in the presenter console, which is a separate decision.

## UX-ADR-009: A master calendar as the default Today

**Date:** 27 November 2026
**Status:** Implemented 27 November 2026 on the working branch, pending team review. Checked in headless Chromium and the built-in browser only.

**Problem:** Today is a grid of separate cards (Up next, Class changes, Due soon, Clubs, Find a room). To answer "what is coming up for me?" a student has to read five cards and merge them in their head: a quiz, a fee instalment, a club event and a midterm all live in different places. Several of those things are time-based and belong on one line of time.

**Options reviewed:**

- A month grid. Familiar, but at phone width the cells are too small to read a title, and it hides the order of a busy day.
- A week grid like the Timetable page. Good for classes, but it cannot hold a fee date or an exam in January without paging.
- A day-grouped agenda (a vertical timeline) with a "Now" marker. Reads in order, works at 320 px, scrolls naturally, and each row can link to the page that owns it.

**Decision:** Add a `calendar` widget, the master calendar, as a day-grouped agenda. It is the only card shown by default. Every older card stays available and is switched on from Customise. The calendar can be switched off like any other card.

**What it merges (all from existing data, no new source):**

- Classes this week, including cancelled, room changed and replacement classes. The demo timetable covers one week, so classes are not repeated into later weeks, and the card says so.
- Assignment deadlines that are not submitted (overdue ones sit in their own group at the top), fee instalments that are not paid, campus events, exams and the revision and exam weeks.
- What the student saved in this browser: confirmed study sessions, reminders, library bookings and calendar entries. These are labelled "Saved in this browser".

**Behaviour:**

- Groups by day with "Today" and "Tomorrow" labels, a "Now" line at the demo time, and earlier items today dimmed.
- A range control: Next 7 days, Next 30 days (default), Whole semester.
- Every row names its kind in text as well as by colour and icon, and links to the page that owns it.
- Reduced motion turns off the entrance slide. Nothing is gesture driven, so there is no drag or momentum.

**State and migration:**

- Saved layouts that were never changed (exactly the old default) move to the new default, so a returning browser also sees only the calendar. A layout the student did customise keeps its choices and gains the calendar at the top.
- The reference layout (the Today overview and the five curated cards) is kept for when exactly the old six cards are switched on, with or without the calendar.
- The assistant understands "master calendar" and "timeline". The word "calendar" alone now means the master calendar, not My plans.

**Acceptance checks:**

- A fresh visit shows the master calendar and none of the other cards.
- Customise lists the master calendar first. Switching it off removes it and nothing else changes.
- Unconfirmed items never appear. Submitted assignments and paid fees do not appear.
- Cancelled classes are labelled as cancelled in text.
- No horizontal scroll at 320 px.
- Existing end-to-end tests that need the old cards still pass because they switch those cards on explicitly.

### UX-ADR-009 amendment: the master calendar opens as a week grid, like Google Calendar

**Date:** 27 November 2026. The first version (a day-grouped agenda only) was rejected on review: the team wants the master calendar in timetable form, with a choice of range, like Google Calendar.

**Decision:** The calendar has three views in one control: **Week** (default), **Month** and **Agenda**.

- **Week:** hours down the side (08:00 to 20:00, growing to fit anything later), days across, a red Now line on today. Classes, exams, events, study sessions and library bookings are blocks sized by their duration. Overlapping blocks sit side by side, never underneath. Deadlines, fee dates and semester dates have no duration, so they sit in an "all day" strip above the grid, with the due time written on deadlines. Previous, Next and Today buttons move the window. On a phone the grid shows 3 days, because 7 columns cannot hold a readable title at 320 px.
- **Month:** a Monday-first month grid. Each day shows up to three entries and "+N more". Choosing a day opens the week that contains it. On a phone the cells show coloured dots and a count, because titles cannot fit.
- **Agenda:** the earlier list grouped by day, with 7 days, 30 days and Semester. It stays as the reading-order view and the one that suits a screen reader best.

**Options reviewed:** a month grid only (hides the hours of a busy day), a week grid only (cannot show a fee date or a January exam without paging), a horizontal scroll of 7 columns on a phone (hides most of the week), or the three-view control above, which keeps each view honest about what it is good at.

**Acceptance checks:** Week opens on the demo week with the Now line at 13:20; the cancelled tutorial is struck through and says Cancelled; two overlapping blocks do not cover each other; Next and Previous change the label; Month shows January exams after moving forward; choosing a month day opens its week; Agenda still lists Overdue first; no horizontal scroll at 320 px in any view; every block is a link to the page that owns it.

## UX-ADR-010: Adding and editing calendar entries and to-dos, by words or by hand

**Date:** 27 November 2026
**Status:** Implemented 27 November 2026 on the working branch, pending team review. Checked in headless Chromium and the built-in browser only.

**Problem:** The master calendar could show what the student had saved, but the student could not write into it. Saying "I have a dentist appointment this Friday at 3pm" produced no entry, and there was no to-do list at all. A calendar the student cannot edit is a poster.

**Rules that do not move:** nothing is saved until the student presses a button (AGENTS.md: confirm before saving plans). The assistant proposes, code validates, the student decides. Everything is saved in this browser only, and the interface says so. A failed storage write is reported and never shown as saved. Every add, edit and delete has an Undo.

**Options reviewed:**

- Assistant only. Smooth for a sentence, but a student cannot fix a typo or add a to-do without retyping.
- Forms only. Reliable, but slow, and it wastes the agent.
- One shared editor reached three ways. Chosen: the assistant fills the same form the student uses by hand, so what the assistant read is always visible and editable before saving.

**Decision:**

- **By words:** a sentence such as "I have a dentist appointment this Friday at 3pm", "add team meeting on 4 Dec from 2 to 4pm in B1 Hall" or "remind me to print my lab report tomorrow" is read by plain code (`lib/plans/parse.ts`) into a title, a date, a time range and a place. Questions ("Do I have a class on Friday?") and every older request type keep their old routes. With a Gemini key, a new tool `prepare_calendar_entry` returns the same card from the model's fields, which code checks and falls back to the student's words for anything malformed. A missing date or time is asked for, never invented. An unspecified end becomes one hour and says so. A date that has passed this year moves to next year and says so. The reply is a card with the editor; **Add to calendar** or **Add to-do** saves, **Cancel** discards.
- **By hand:** an **Add** button (event or to-do, one segmented control), a click on an empty hour in the week grid (prefilled with that day and time, rounded down to 30 minutes), a quick add line in the to-do list (Enter adds an undated to-do), and a tap on anything the student wrote opens the same editor with Delete.
- **What is editable:** the student's own events, reminders and to-dos. Classes, deadlines, exams, fees, library bookings and study sessions are not, because another page owns them. They keep opening that page.
- **To-dos:** a title, an optional due date, and an optional time that needs a date. They sit in the all-day strip of their day with a tick, in the agenda, and in a list under the calendar with Completed collapsed. Overdue to-dos turn red and join the overdue line.
- **Feedback:** an event that overlaps a class, exam or saved item shows which one before saving, as a warning that does not block. Cancelled classes do not count. Errors are one plain sentence in a role alert, and the typed values stay. Ticks respond on press. Toasts say what changed and offer Undo.
- **Sheet:** the editor is a bottom sheet on a phone and a side panel on a desktop, rendered in a portal so no card can cover it, with its buttons pinned in view. Inputs are 16 px so a phone does not zoom, and targets are at least 44 px.

**Limits:** 100 events, 100 reminders and 200 to-dos in this browser. Reset demo clears all of them.

**Acceptance checks:** a sentence becomes a card with the right fields and saves only on Add; a question does not become an entry; a missing title or an end before the start is refused in words and saves nothing; edit, delete and Undo work; a to-do ticks, moves to Completed and survives a reload; a click on an empty hour opens the sheet at that day and time; at 320 px the sheet, the grid and the list do not scroll sideways and the buttons stay reachable.
### Today dashboard consolidation, 27 November 2026

A daily list inside the full-width calendar keeps classes and saved commitments together. Separate daily cards repeated the same classes. Keep Week as the initial view and retain its date navigation. Show enabled cards below in two equal columns, stacking on mobile. Check for one row per assignment, four initial attention items, independent completion and dismissal, and migration of existing visibility settings.

## UX-ADR-011: D6 Cafeteria exterior and interior corrections from the public virtual tour

**Date:** 27 November 2026
**Status:** Implemented on branch `feat/d6-cafeteria-map`, pending team review.

**Problem:** The initial D6 model gave the building a terracotta double-cone roof, spire and red pillars, set the place summary to two floors, placed an unconfirmed convenience-store pin on the south side of GF, and furnished every D6 floor identically with teal chairs.

**Evidence and limits:** Inspecting the public XMUM virtual tour scenes (`vt.xmu.edu.my`) supports a three-storey circular white-columned pavilion with a low white roofline, curved 1F glazing and greenery along the upper terrace and roof edge; three cafeteria levels with 4 (GF), 4 (1F, corrected from the supplied photo and on-site account) and 7 (2F, six stalls and a restaurant) food outlets; GF light wood-tone chairs and grouped serving counters; 1F orange bench-table rows flanking an aisle toward the counters with white round columns among the tables; and 2F wood-tone chairs set behind an open strip in front of a long counter frontage. The tour overview mentions 17 tenant lots including a convenience store without confirming which floor or bay holds it, and does not provide surveyed dimensions for the north-facing stall arc, east/west stair positions, aisle widths or floor heights. Tour panoramas remain visual references only; embedding tour media requires official source exports and reuse permission.

**Options reviewed:**

- Keep the assumed GF south-side convenience-store pin with an "assumed" warning after selection. It looks more complete on GF, but puts an unverified pin in a place students may treat as confirmed.
- Remove the selectable floor pin and state the convenience store in D6's building summary until an official floor plan or permitted on-site check confirms its floor and location. Chosen: honest about what the public tour supports while keeping the 17-lot overview accurate.

**Decision:**

- Update `buildRound` and `DORM_H.round` in `web/src/components/map3d/dorms3d.tsx` to model the three-storey white-columned pavilion (`16 m` height for labels and fly-to camera) instead of the terracotta double-cone roof and red pillars.
- Keep `CANTEEN` at 3 floors in `web/src/lib/data/campus.ts`, remove `D6-G-store` in `web/src/lib/data/interiors.ts`, keep stall labels generic, add floor-specific public tour links (`D6_TOUR_GF`, `D6_TOUR_1F`, `D6_TOUR_2F`) surfaced in `InteriorView.tsx`, and give D6 distinct furnishings (`dining-wood` on GF and 2F, `dining-benches` with central aisle and white round columns on 1F, and a shifted dining zone on 2F leaving an open strip before the counters).
- Update `docs/3D_INTERIOR_PHOTO_GUIDE.md` from two floors to three floors and list the unverified dimensions and store check.

**Acceptance:**

- Unit and layout checks verify 3 levels (`G`, `1`, `2`), `[4, 4, 7]` food outlets, the GF convenience store, floor tour links, 1F orange benches with aisle and round columns, and 2F open strip with wood-tone chairs.
- `npm run check:copy`, `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass, plus `interior.spec.ts` if Chromium is available.

### UX-ADR-011 amendment: Ground floor rebuilt from on-site walkthrough reference (27 November 2026)

On-site walkthrough videos (`IMG_6199.MOV`, `IMG_6200.MOV`, `IMG_6201.MOV`, kept outside the repo) showed that D6 Ground Floor is not a simple enclosed oval behind a perimeter ring: it has a straight 4-stall counter bank facing joined light-wood dining table rows, beverage chillers at the west end, red-brick dining side walls with frameless glass doors, curved floor-to-ceiling south glazing, a covered perimeter colonnade with white round columns and low green hedge planters, west restrooms, mirrored east and west staircases with long stainless-steel wash basins underneath, and an east foyer housing the lift and **3E Convenience Store** with outdoor black-metal café tables in front.

- `interiors.ts` now models those confirmed GF spaces, replaces the generic `Convenience store` summary placeholder with the confirmed `D6-G-store` (`3E Convenience Store`, not marked `assumed`), and adds typed `wallRuns` (`brick`, `glass`, `redFascia`, `planter`) and `openPerimeter`.
- `layout.ts`, `InteriorScene.tsx`, and `FloorPlan2D.tsx` render the joined table rows, chillers, interior and perimeter columns, outdoor café seating, stainless-steel wash basins, brick walls, glazing, planters, and 3E red fascia. Exact dimensions remain approximate until measured on site; 1F and 2F stay unchanged from the virtual tour.

### Student hub: open a section beside its tile, 28 November 2026

**Problem:** the open section sat after all ten tiles, so choosing Timetable put its content far down the page and the link between tile and content was lost.

**Alternatives compared:**

- Keep the panel after the grid and scroll to it. Small change, but the chosen tile leaves the screen.
- Move the panel above the grid. Content is always at the top, but choosing a lower tile makes the page jump away from it.
- Open the panel full width directly under the row of the chosen tile. Chosen: it reads as a dropdown, and keyboard order still follows the screen order.

**Limit:** tiles in later rows sit below the open panel until it is collapsed.

**Acceptance checks:** at three, two and one columns the panel starts directly under the chosen tile's row; the chosen tile is on screen after selecting it or following a section link; selecting it again collapses the panel; switching sections keeps what was typed in a section that stays mounted.

**Revision, 28 November 2026:** opening the panel under its row pushed the other tiles below it, so switching sections meant a long scroll. Once a section is open, the tiles now become a navigation bar above the content that stays at the top while scrolling: five columns on desktop, one sideways-scrolling row below 900 px. The full tile grid still shows when nothing is open. This replaces the choice and the first and third acceptance checks above. New checks: the bar stays at the top while scrolling; choosing another section from it starts that section from the top; choosing the current one returns to the grid.

## UX-ADR-012: Compass Intelligence on the existing assistant

30 November 2026, competition MVP. Keep the existing chat and cards rather than adding another dashboard or a second AI agent. A shared deterministic engine serves both Demo and Gemini tools. The gap card exposes estimated travel on both legs, activity time, buffer and assumptions. Recovery reuses the existing review/approve/reject/undo pattern and moves only eligible study sessions. It flags other conflicts instead of changing university records. The trace distinguishes planned steps from completed tool invocations, with measured tool runtime and plain input/result summaries. No model thought text, external private data, or additional dependencies are needed.

Acceptance: available time follows commitments rather than the requested duration alone; no confident fit with missing location; actual make-up class creates conflicts; approved moves remain deadline-safe and conflict-free, with Undo; the trace shows executed tool results; the card fits a 375 px viewport. See docs/COMPASS_INTELLIGENCE_TEST_GUIDE.md. Estimated walking times are not validated campus routing.

## UX-ADR-013: Answer-first, interactive assistant

30 November 2026. User feedback: excessive reading makes even the demo tiring. Alternatives: shorten all prose (still static); replace the UI with an unrelated chat clone (loses campus identity); retain existing surfaces, reveal only the next relevant action, and use structured tool results as interactive controls. Choose the third. Start with four short task shortcuts, keep remaining prompts behind More, use a wider desktop assistant and default-collapsed evidence. Gap card uses selectable time budgets constrained by the actual demo gap and a comparison chart with selectable activities; show assumptions on demand but never hide estimated status or location uncertainty. Recovery reuses approval and Undo with before/after times instead of duplicating paragraphs. Keep existing calendar and hub structure; reduce noise in the home search and presenter console. No new dependencies, arbitrary generated HTML, or changes to the safety boundary.

Acceptance: four primary prompts visible initially, more available; tool evidence collapsed and accessible; selecting a time budget changes computed fits without saving or calling an AI; selected option reveals travel breakdown and map action; recovery confirmation still revalidates and Undo works; narrow widths retain accessible controls. Test with fictional data.

## UX-ADR-014: Discoverable quick actions and stable desktop navigation

30 November 2026. The 166px desktop sidebar forces multi-word labels to wrap. Alternatives: truncate labels (less readable), enlarge the navigation substantially (reduces workspace), or use a 208px rail with compact single-line labels and fixed icon widths. Choose the last, preserving the existing accessible names and collapse behavior. Move the four Home task shortcuts outside the focus-only search popover into an always-visible row. Keep Gemini and offline demo visibly distinguished, restore only the project's ignored local Gemini configuration, and test with invented data. Acceptance: labels never wrap at 1280px, shortcuts are visible without focus, selected provider is clear, and the real Gemini response can drive the same structured interactive card without bypassing approval.

## UX-ADR-015: Stable sidebar hit target and campus trip preview

30 November 2026. Reproduced an unsuccessful pointer click on the top of the sidebar toggle: shared press:active transform replaces translateY(-50%), moving the hit target about 23px on pointer-down. Use a fixed top offset without transform and animate only the icon. Keep the 44px target and keyboard semantics. For campus links, a destination-only focus loses the start and onward classroom. Alternatives were an invented straight-line navigation path, graph routing on incomplete OSM geometry, or an honest three-stop trip overview. Choose the overview until paths and entrances are validated: the map shows all known stops and estimated segment times, not directions, with an explicit label. A graph probe on existing paths/roads shows disconnected components and implausible detours, so do not present them as reliable routes. Acceptance: clicks on upper/lower edges, rapid repeated toggles and keyboard activation work; opening a gap trip shows all stops and times; invalid URL values do not produce a route; existing building search and 3D controls remain accessible.

## UX-ADR-016: Explore indoor models beyond a fixed orbit

30 November 2026. A single orbit is insufficient for inspecting distant corners or small fixtures. Compare first-person navigation (requires collision geometry and controls not yet justified), gesture-only orbit/pan (hard to discover), and explicit Rotate/Pan modes with cursor zoom and reset. Choose the last, preserving the existing view and selection behavior. Enable screen-space pan, allow close inspection, keep two-finger pinch/pan, and focus selected rooms using their actual dimensions. Reset restores the full floor and starting angle. The campus-wide 3D map already uses pan-first MapControls; enable cursor zoom there as well. This is an inspection camera, not a collision-aware walk-through. Acceptance: users can pan, zoom at the pointer, inspect small places, rotate around the shifted target, and reset without changing floors or model data. Preserve the flat plan fallback and accessible controls.


## D6 geometry refresh integration

30 November 2026. Reuse the latest native D6 source instead of embedding an independent HTML or loading a separate GLB so selectable locations, 2D plans and 3D geometry remain consistent. Preserve A-block outlines and inspection camera behavior when resolving overlapping changes. Verify geometric constraints, floor switching and location selection; model dimensions are approximate.

### Student Hub dropdown spring, 30 Nov 2026

Animate the bordered frame with measured height keyframes. Scaling the workspace would stretch its text, and animating a wrapper around a stationary border would hide the overshoot. Check that the border peaks about 8 px past its resting height and settles once in 300 ms on open and switch. Interrupted switches should continue from the displayed height. Reduced motion should jump directly to the measured height.

### Student Hub reveal from the header, 30 Nov 2026

This replaces the bottom-edge overshoot above. Clip the incoming and outgoing surfaces at the section bar and translate them independently, so the same reveal works between equal-height sections. Keep the bar stationary. Check 12 px of downward travel, a 20 ms first-row delay, overlapping exits, replay on return visits and immediate reduced-motion selection.

### Today workspace and site navigation, 30 Nov 2026

Use the existing assistant inline on Today so the dashboard stays interactive while reading a reply. Keep its sheet on other pages. Put navigation in normal document flow and keep the compact mobile menu. Use the saved non-calendar card order, with the default summary trio before the calendar. Check equal summary dimensions, calendar navigation and width, saved preferences, chat replies and destination links at desktop and phone sizes.

### 30 Nov 2026, adjustable Today columns

A bounded separator gives students continuous control over chat width while reading calendar events. Fixed width presets would limit that adjustment. Keep the existing phone stack and use the dashboard's measured width for card and calendar layout. Acceptance checks cover pointer capture during dragging, arrow keys, reset, equal summary tracks, calendar event fit and the existing chat and customization flows.

## UX-ADR-017: Bounded contextual memory for multi-turn follow-ups

30 November 2026, P0.1 upgrade.

**Problem:** Multi-turn questions ("What if I go to LY3 instead?", "What if I only have 30 minutes?", "What about the second option?") previously failed because each assistant turn ran independently without structured session context. Sending an unbounded transcript to Gemini risks hitting the 40 KB request cap, leaking stale constraints across unrelated topics, or letting untrusted notice text act as instructions.

**Options reviewed:**
- Forward the entire raw message history to Gemini. Simple, but inflates tokens, misses deterministic offline Demo mode follow-ups, and blurs confirmed facts vs AI assumptions.
- Maintain a bounded structured session memory (`AgentSessionMemory`) alongside a short recent-turn summary (max 6 turns), scoped to the active student profile and current conversation session. Chosen: serves both offline deterministic resolution and Gemini tool-calling, separates confirmed constraints from assumptions, clears cleanly on "New chat" or demo reset, and detects schedule-state changes to recalculate stale results.

**Assumptions and dependencies:** Conversation memory lives in React session state (cleared on New chat or resetDemo; no permanent storage of student chat logs). Server validation (`sanitizeAgentMemory`) strips oversized or malformed fields and treats prior notice/tool summaries strictly as data. Reuses `smartGap`, `estimateWalk`, `checkEventFit`, and `simulateScenario`.

**Acceptance:** Follow-ups modifying destination (D6 to LY3), time budget (30 minutes), origin, ordinal selection ("second option"), or active simulation ("leave earlier") preserve relevant constraints while resetting cleanly on topic switches, contradictions, or "New chat"; stale schedule stamps trigger recalculation.

## UX-ADR-018: Intelligent Daily Briefing on the Home dashboard

30 November 2026, P0.2 upgrade.

**Problem:** Students still have to inspect the calendar, assignments, notices, and conflicts separately to answer "what matters today and why?".

**Options reviewed:**
- Add another `.home-widget` card hidden behind Customise. Keeps Home untouched, but hides the daily briefing from first-time users and conflicts with the single-widget calendar default.
- Render a compact, expandable Daily Briefing dashboard card (`DailyBriefing`) directly above the Home calendar grid, backed by a deterministic prioritisation engine (`buildDailyBriefing`) and optional fingerprint-cached Gemini interpretation (`/api/briefing`). Chosen: preserves `.home-widget` calendar expectations, works offline deterministically, explains why each recommendation is shown, and avoids repeated Gemini calls unless relevant student data changes.

**Assumptions and dependencies:** Uses only existing fictional student data (timetable, assignments, exams, study sessions, personal events, library bookings, campus travel estimates, sync changes) and respects `DEMO_NOW` (Asia/Kuala_Lumpur UTC+8). Never auto-modifies the student's schedule. Recommends departure times only when both origin and destination campus places are known.

**Acceptance:** Compact metrics (classes, urgent deadlines, free slot, conflicts), next commitment with estimated departure time when known, urgent task explanation, actionable quick buttons (View today's plan, Find a study slot, Resolve conflict, Ask Compass), graceful empty/completed/holiday/overdue states, and live refresh when plans or sync data change.

## UX-ADR-019: Isolated What-if Simulation and explicit confirmation

30 November 2026, P0.3 upgrade.

**Problem:** Students want to test hypothetical trade-offs ("What if I attend the club event tonight?", "What if I leave earlier?", "What if I postpone my study session until tomorrow?", "What if I spend one hour at D6?") before committing changes.

**Options reviewed:**
- Let Gemini estimate outcomes in prose. Fast, but prone to arithmetic errors, fabricated deadlines, and unsupported numeric risk scores.
- Provide an isolated deterministic simulation engine (`simulateScenario`) paired with an interactive comparison card (`SimulationCard`) and a Gemini tool (`simulate_what_if`). Chosen: evaluates conflicts, remaining study time, deadline status in plain words, travel impact, and valid alternatives without mutating saved state. Adjusting toggles or durations in the card recalculates locally with zero API calls. Applying changes re-validates against current live plans, requires explicit confirmation, and reuses `applyUpdates` with single-step Undo.

**Assumptions and dependencies:** Adds internal `add_study_session` fix support to `applyFixes` / `checkFix` (validated via `validateStudySessions`) while keeping sync-review `propose_updates` strictly bounded to its existing fix types. Reuses `checkEventFit`, `proposeStudyPlan`, `estimateWalk`, and `UpdatesCard`/`applyUpdates` Undo patterns.

**Acceptance:** Simulation never mutates saved state until confirmed; direct controls (include toggle, duration chips, time/day adjustments, alternative session toggle) update comparisons without Gemini API calls; confirmation re-validates live plans, blocks invalid/conflicting study moves, and supports Undo.

## UX-ADR-020: Persistent conversation history and 3-layer state separation

30 November 2026, Conversation Experience Upgrade (Phase 1).

**Problem:** All Compass conversations lived strictly in ephemeral React state inside `AgentPanel`. Refreshing the browser, closing the tab, or starting a new topic erased messages, interactive cards, execution traces, and per-thread session memory.

**Verified product references:** On 30 November 2026, Mobbin reference flows were inspected for interaction structure without copying third-party visual styling:
- ChatGPT web (`https://mobbin.com/screens/169c1c0e-8ed0-486e-ac7b-ba18036558d8`): collapsible history sidebar, New chat, and search with highlighted snippet matches.
- Grok web (`https://mobbin.com/screens/f061623a-7466-4dcc-8a5f-e90f7af63007`): inline action bar beneath responses (copy, regenerate, timing badge) and contextual follow-up suggestions above the composer.
- ChatGPT iOS (`https://mobbin.com/screens/ab1d0c55-4180-4ad4-b9b6-5a21242092f1`) and Muse iOS (`https://mobbin.com/screens/0e886be3-795f-4da8-bc4e-be5cd794f1be`): pinned conversations at the top of Recents, mobile drawer overlay with search and new chat affordance.

**Options reviewed (IndexedDB vs localStorage):**
- Store all conversations directly in `localStorage`. Simple, but shares the 5 MB synchronous storage quota with `xmum-compass:v1` (calendar, bookings, tickets, electives) and risks blocking the main thread or causing quota exhaustion on live student saves.
- Use IndexedDB (`xmum-compass-chats` v1) as the primary conversation store with automatic bounded fallback to `localStorage` (`xmum-compass:chats:v1`, capped at 15 chats / 600 KB) when IndexedDB is unavailable, plus in-memory fallback with a visible status warning if both fail. Chosen: keeps main-thread saves for student plans fast and reliable, handles larger multi-turn traces and cards cleanly, and survives browser restarts while isolating each `profileId` and sanitizing corrupted entries on load.

**Architecture (strict 3-layer separation):**
1. Conversation history (`ConversationRecord[]`): messages, cards, execution traces, titles, pins, archive flags. Never executed automatically.
2. Per-conversation session memory (`AgentSessionMemory`): entities, confirmed constraints, assumptions, and active topic isolated per conversation ID. Restoring or switching conversations switches memory atomically.
3. Live application state (`AppProvider` / `xmum-compass:v1`): current bookings, submitted assignments, study sessions, personal events, clubs, widgets.

**Upstream branch audit:** `origin/main` commits `49c81eb` and `ee9c670` were fetched and inspected; `ee9c670` touches 57 files overlapping our P0 features and is intentionally not merged into this feature branch without explicit team review.

**Acceptance checks:** Conversations auto-title, search by title and message content with snippets, group into Pinned / Today / Yesterday / Previous 7 days / Older, survive page refresh, isolate memory per thread, prune oldest unpinned chats beyond 40, strip raw attachment blobs, and recover gracefully from corrupted storage.

## UX-ADR-021: Safe interactive card restoration and revalidation

30 November 2026, Conversation Experience Upgrade (Phase 1 card lifecycle).

**Problem:** Restoring interactive assistant cards after reload or when reopening an earlier thread creates two failure modes: stale read-only snapshots look current when underlying plans changed, and previously confirmed mutation cards could allow accidental duplicate saves or auto-apply layout changes.

**Decision:** Pass explicit `CardLifecycleProps` (`historical`, `cardState`, `onCardStateChange`, `scheduleChanged`, `onRecheck`) to interactive cards:
- Live-state cards (`BookingsCard`, `MyClubsCard`, `deadlines`, `RoomsCard`, `EventFitCard`) always read current `AppProvider` state and label historical snapshots as live-updated or rechecked when restored.
- Proposal and mutation cards (`StudyPlanCard`, `UpdatesCard`, `SimulationCard`, `PlanEntryCard`) persist per-card resolution state (`cardStates` keyed by card index on the agent message). Approved cards restore in their locked confirmation state with no duplicate Confirm/Add button; pending historical proposals revalidate live conflicts and duplicate entries before allowing approval.
- `layout` cards never re-apply `setWidgets` during history restoration and hide stale Undo buttons.

**Acceptance checks:** Reloading after saving a plan or calendar entry never re-executes or duplicates the mutation; cancelling a booking on the Hub updates an open or restored `BookingsCard`; pending historical proposals detect newly added conflicts before saving.

## UX-ADR-022: Conversation management, streaming, and privacy controls

30 November 2026, Conversation Experience Upgrade (Phases 2, 3, and 4).

**Decision:**
- **Conversation management:** Collapsible desktop history sidebar, mobile history sheet inside Compass, native `<dialog>` confirmation before deleting a conversation (cancels cleanly without altering saved campus plans), inline rename, pin/unpin, archive/restore, full-screen desktop expand toggle, response Copy (`role="status"` live feedback), Regenerate on the latest response, and Edit user prompt with safe conversation branching that preserves the original thread and rebuilds `AgentSessionMemory` solely from turns before the branch point.
- **Streaming and recovery:** Enable real NDJSON streaming (`POST /api/agent` with `stream: true`) backed by Gemini `:streamGenerateContent?alt=sse`, emitting live running/done tool rows, cards, and text chunks, with JSON fallback preserved for mocked routes and non-streaming clients. Stop aborts the in-flight request while preserving partial text, completed tools, and cards alongside Retry.
- **Memory and privacy clarity:** Explicitly distinguish New chat (fresh saved thread), Temporary chat (excluded from storage), Clear memory (clears `AgentSessionMemory` while keeping visible messages), Delete chat (removes conversation record only), and Reset demo (clears both app state and conversation history). Raw image attachments stay in volatile memory only.

**Acceptance checks:** Rename, pin, archive, delete-with-confirmation, copy, regenerate, safe branch-on-edit, expand view, NDJSON streaming, Stop/Retry recovery, keyboard shortcuts (`Cmd/Ctrl+Shift+O`, `Cmd/Ctrl+Shift+H`), Temporary chat non-persistence, Clear memory, and dark/light readability pass automated tests without breaking existing `p0-intelligence` or `exploratory-regressions` selectors.

## UX-ADR-023: Full-screen Chat Mode promoted to P0 as a shared workspace

30 November 2026, Full-screen Chat Mode P0 upgrade.

**Problem:** Students want two distinct ways to use Compass without losing context: (1) a docked contextual Side Panel Mode alongside Calendar, Map, and Student Hub, and (2) a dedicated ChatGPT/Claude-inspired Full-screen Mode with an open collapsible history sidebar, wider cards/tables/traces, and a centered composer. Expanding width alone was not enough if mode switching felt secondary, failed to manage sidebar state cleanly, or risked remounting active state.

**Options reviewed:**
- Separate `/chat` Next.js route with duplicated state synced through `localStorage`. Clean URL, but navigating routes would unmount in-flight NDJSON streams, drop volatile attachments and unsaved drafts, and risk losing scroll or campus page state.
- Keep one mounted `<AgentPanel />` instance inside `AppShell`'s `<Sheet>` container and swap layout geometry and workspace framing cleanly between `"side"` and `"fullscreen"` modes (`ChatHistoryStore` persists the `layoutMode` preference). Chosen: zero component remounts when toggling modes, preserving active Gemini streams, partial text, live tool calls, interactive card state (`SimulationCard`, `PlanEntryCard`), session memory, typed drafts, image attachments, and the underlying campus page.

**Responsive and accessible behavior:**
- **Side Panel Mode (desktop >= 900px):** Non-modal right-hand glass drawer (`showScrim = false`) keeping Calendar, Map, and Hub interactive; obvious `"Full screen"` action button in header; history sidebar starts collapsed unless toggled (`Cmd/Ctrl+Shift+H`).
- **Full-screen Mode (desktop >= 900px):** Modal full-viewport overlay (`inset-2 sm:inset-3`, `aria-modal="true"`) with a wider reading column (`max-w-4xl`), centered bottom composer, auto-opened collapsible history sidebar (`284px`) with New chat, Search, date groups, and previews, plus an obvious `"Side panel"` return button (`aria-label="Return to side panel"`). Switching back to Side Panel collapses the history rail cleanly and keeps the previous campus page untouched.
- **Mobile (< 900px):** True edge-to-edge full-screen workspace (`inset-0 h-[100dvh] rounded-none`, drag disabled so scrolling never conflicts) with overlay History drawer (`Toggle conversation history`).
- **Dark mode & motion:** Scoped `.compass-assistant-surface` dark tokens (`@media (prefers-color-scheme: dark)`) keep WCAG AA contrast across cards, controls, inputs, and native `<dialog>` confirmations while preserving the main campus pages' established palette. Layout transitions respect `prefers-reduced-motion`.

**Acceptance checks:** Mode toggles preserve in-flight NDJSON streams (no duplicate `/api/agent` calls), active `SimulationCard` edits, typed drafts, and attached files; returning to Side Panel preserves the underlying `/hub` route; `layoutMode` restores across page refresh and resets on Reset demo; mobile renders edge-to-edge (`375x812`) with zero horizontal overflow in light and dark modes.

## UX-ADR-024: Compact More Tasks Categorized Chip Tray

30 November 2026, Compact More Tasks redesign.

**Problem:** Expanding `"More tasks"` in the empty assistant state rendered 16 full-width stacked buttons (`col-span-2`), including long raw sentences, sample URLs, and multi-line poster text dumps, pushing the composer below the fold on both Side Panel and mobile viewports.

**Decision:** Keep the 4 primary quick task cards visible by default inside `role="group" aria-label="Quick tasks"` (`4` columns in desktop Full-screen Mode, `2` columns in Side Panel and mobile), and render the expanded `"More tasks"` actions inside the same `Quick tasks` container as a compact rounded tray grouped into 3 concise categories (`Schedule & planning`, `Campus & rooms`, `Clubs, study & admin`) using short-labeled pill buttons (`title` carries the full prompt sent on click). Use plain ASCII punctuation only (no middle dots, bullets, or em/en dashes).

**Acceptance checks:** Collapsed `Quick tasks` shows 4 primary buttons; clicking `"More tasks"` expands compact categorized pills keeping height compact (`< 420px`) on desktop, collapses cleanly with `"Fewer tasks"`, fits `375px` and `320px` mobile screens with zero horizontal overflow, executes real prompts on click, and passes `npm run check:copy`.

## UX-ADR-025: Progressive Disclosure Empty State, Context-Aware Quick Actions and Explore Tools

30 November 2026, Empty-State & Suggested Prompts redesign.

**Problem:** Showing all 16 demo task pills inside the empty-state canvas added visual clutter, mixed read-only lookups with incomplete booking/calendar actions that submitted invented demo details, and did not adapt to the student's current page or upcoming commitments.

**Decision:**
- Move full capability discovery behind an understated `"Explore tools"` native `popover="auto"` menu (desktop anchored via `@supports (position-area: block-end)`, mobile bottom sheet `< 900px`) organized into four categories (`Plan & organise`, `Academic`, `Campus services`, `Explore possibilities`), with keyboard arrow-key stepping and `Escape` dismissal guarded in `Sheet.tsx` so dismissing the popover keeps the assistant open.
- Display 4 concise, Lucide-iconed quick actions (`web/src/lib/agent-actions.ts`) chosen deterministically from the current route (`/library`, `/assignments`, `/clubs`, `/timetable`, `/map`, `/finance`, `/mail`, `/helpdesk`), saved bookings/clubs, and schedule state with zero Gemini API calls.
- Separate display labels from underlying prompts, run read-only actions immediately, and prefill the composer (with a clear prompt completion tip) for actions needing user-specific details (`Book study room`, `Add to calendar`, `Report hostel issue`, `Draft Finance email`, `Find electives`, `Lecturer absent`, `Find a room`).
- Hide empty-state quick actions once a conversation starts, provide an icon-only `Explore tools` trigger in the active composer, and show short-labeled contextual follow-ups on the latest completed turn only.

**Acceptance checks:** Default empty state displays 4 concise quick actions and `"Explore tools"`; category filters narrow visible tools; `Escape` closes the popover without closing `Compass assistant`; prefill actions populate the composer with zero `/api/agent` requests; route changes on `/library` and `/assignments` update recommended quick actions; active conversations show short-labeled follow-ups on the latest turn only; mobile `375x812` dark mode opens Explore tools as a bottom sheet with zero horizontal overflow.

### Today workspace integration, 30 Nov 2026

Use one conversation component in the existing Today panel and in the assistant sheet. A sheet-only layout would remove the resizable workspace, and maintaining two chat implementations would split conversation behavior. Keep the full-screen control, history, Explore tools and Daily Briefing. Keep calendar details available within the width-aware grid, and put both booking views in the animated Hub section while preserving existing links.

Acceptance checks cover the Today split and chat, full-screen return and history, light and dark themes, calendar detail openings, and both booking links.

### Suggested study time in the local briefing, 2 Dec 2026

Keep the taped notepad and its deadline banner. Place main's actionable metrics and suggested timeline inside it. A separate briefing would duplicate the same timetable and deadlines. Check that preview opens, closing it leaves the calendar alone, confirmation saves only the study segment, and the card fits beside the adjustable chat.

## UX-ADR-026: Today focus and compact daily briefing

30 November 2026. Treat Today as a student daily workspace rather than a report.

**Evidence:** The current 1440x900 desktop briefing was about 309px tall, with calendar beginning at y=620; the 390x844 mobile briefing was about 677px tall, with calendar beginning at y=1058. The visible fallback text repeats dates, next commitments and deadlines already represented in structured fields. Reference patterns: [Tiimo](https://mobbin.com/screens/ba0d1fd1-f9dd-4d60-8ad2-5b475604091a) groups short tasks by time, [Amie](https://mobbin.com/screens/7314f0f2-23dd-47d0-938f-ead2b2505b1b) uses calendar time blocks and separate action controls. CCC Connect's DashboardScreen at local origin/main 7b382ea places next serving first, shortcuts second, and context in separate sections. Adapt the hierarchy, not its brand or religious content.

**Decision:** Compared shrinking existing copy (poor readability) and removing the briefing (loses agent value), choose a compact next-commitment focus row, numeric metrics, concise deadline and change lines, and optional expanded explanation. Keep the existing default week calendar, editor, widget preferences, approval gates and all detailed information. Remove artwork behind the calendar and reduce header decoration on narrow screens. Generate AI prose only when details are requested, preserving the deterministic default and cached results.

**Acceptance:** The calendar appears materially earlier on a phone; all priority information is available without reading prose; conflicts and cancellations remain visible; details and all existing actions remain discoverable; no new dependencies or data changes. Test 320px, 390px, tablet, desktop, dark mode and keyboard activation. Do not use the existing fixture text as a reason to preserve paragraph-heavy presentation.

## UX-ADR-027: A visual, approval-gated focus suggestion on Today

**Decision:** Present one deterministic study suggestion as a segmented time strip rather than another narrative report. Use current commitments, routine protections, study hours and deadline buffer. Allocate a default 60-minute focus block within the student's preferred limits, leave other time unallocated, and reserve a transition allowance before the next commitment. Do not infer a lunch appointment or assignment completion time.

**Acceptance:** The suggested block never overlaps the current schedule. Preview and dismissal do not write anything. The approval sheet revalidates against current data and saves only the study session through the existing confirmation gate. Saved status survives reload and prevents repeated suggestions. Animation respects reduced motion. The review sheet renders in a body portal so navigation cannot intercept its buttons.

## UX-ADR-028: Today V3 clarity and focus

30 November 2026. Prefer quiet semantic surfaces to background illustration; preserve the Compass brand and user widget preferences. Theme preference is independent of demo reset, with System as default and explicit Light/Dark overrides. Use one global resolved theme rather than per-component overrides. Default to a daily agenda; keep Week and Month as accessible alternate views. Keep prior saved custom layout order instead of silently changing it. Separate schedule updates from explanation: compact rows show outcomes, individual disclosures retain original details, and AI prose is available on explicit request. Keep the calculated suggestion and approval gate. Group deadline urgency without hiding late-submission or Moodle status warnings. No new dependencies or remote data.

Acceptance: theme persists across navigation and reload; System responds to OS changes; no widget art behind text; agenda, week and month keep all editor/detail actions; update details remain individually accessible; plan confirmation is unchanged; verify mobile, tablet, desktop, dark and light, keyboard controls and regression.

### ADR-028 follow-up: selective campus illustrations

1 December 2026. User approved restoring existing campus artwork only for secondary widgets. Use right-bottom placement and a gradient mask, with light-mode opacity 7% for Fees and Degree progress, 12% for Clubs, and 6% for Find a room. Dark mode halves these values; explicit appearance selection overrides system preference. Keep calendar, briefing, changes, upcoming and plans free of artwork. Decorative spans are hidden from assistive technology and cannot intercept clicks. Supersedes the earlier blanket artwork removal decision.

### ADR-028 follow-up: quiet widget editing and compact calendar forms

1 December 2026. Use a brief outline entrance instead of perpetual iOS-style wobbling for large, text-rich widgets. Keep the dashboard geometry stable, show dashed edit outlines and explicit drag handles, support Up and Down keys for ordering non-calendar widgets, and respect reduced motion. The existing calendar-first ordering and stored widget preferences remain unchanged. For calendar entry editing, opt into a content-sized centered desktop modal and compact mobile sheet; preserve the full-height default for other Sheet consumers. Inline title validation and explicit non-submit tab buttons keep the form predictable.

### ADR-028 follow-up: mobile-first navigation and conversation controls

1 December 2026. Reference the ChatGPT conversation screenshots on Mobbin (fa707eb9-8ecd-48e1-b94d-647c03a08bc6, fc303bbc-5d5f-4ffc-b3ce-065abc9693bc) and Claude (f5b26318-4345-4c49-a0bd-a031edacb3a8), adapting quiet controls rather than copying their appearance. Keep Temporary Chat alongside view controls, preserve history actions, unify picture attachment and campus actions in the existing native tools popover, keep microphone and send independent, and use full-width text input above controls. No new file formats or voice capabilities. On narrow screens, consolidate appearance/customise in Today settings and collapse quick actions by default. Move floating Ask into the existing mobile navigation to prevent covering content. Retain semantic navigation labels. Desktop layout and data approval behavior remain intact.

### ADR-028 follow-up: adaptive PWA foundation

1 December 2026. Reference CCC Connect origin/main b9b4c8a (manifest, wideNavigation.ts, useNavigationStyle.ts and pwaInstallation.ts). Reuse Compass's own mascot artwork, not CCC's logo. Generate regular, maskable and Apple touch icons, use a standalone manifest and a non-intrusive install entry. Align shell, assistant and Sheet navigation breakpoint at 1024px; default to icon rail from 1024 to 1279px and expanded sidebar from 1280px, with manual override. Mobile/tablet use existing bottom navigation; do not assume device identity from user agent. Keep content-specific breakpoints separate where appropriate. Safe-area spacing protects navigation. The service worker caches only public offline fallback assets and never caches chat, API, campus records or app HTML/JS. Full offline functionality and push notifications are not in this scope.

### ADR-028 follow-up: shared design foundations and compact hub

1 December 2026. Adopt a documented shared scale and a compact workspace header instead of styling each feature independently. Preserve existing colors and accessible semantics. Compact hub rows keep the section names and descriptions, using less height than promotional tiles. Larger screens retain the grid. Do not change data or task behavior. First audit geometry at five widths, then validate section access and selected navigation after the layout change. Geometry is not usability certification.

### ADR-028 follow-up: compact briefing and goal review

1 December 2026. Keep deadlines and conflicts visible, but move secondary briefing actions behind a disclosure on narrow screens, with the schedule and conflict resolution always available. Compress repeated spacing and the suggested-plan summary. For goal review, display time rows first and expose editable fields on demand; preserve deadline assumptions, rationale, validation and explicit approval. A static low-contrast campus pattern replaces continuously animated decoration across routes. Acceptance: measurable height reduction at 390px, no hidden confirmation or conflict, editable goal sessions and saved state still work, and no background animation.

### ADR-028 follow-up: CCC-style anchored navigation and goal review states

1 December 2026. User requested CCC Connect bottom navigation as reference. Inspected origin/main b9b4c8a BottomNav.tsx, BottomNav.css, scroll-collapse hook and main content padding. Ported fixed bottom geometry, safe-area offset, capsule material, selected indicator, 44px minimum targets and 96px content clearance. Adapted four tabs to five Compass destinations and retained Compass palette. Deliberately omit scroll-collapse and landscape right-side relocation so compact navigation stays at the bottom; desktop rail/sidebar remains unchanged. Native browser chrome and physical PWA safe areas require hardware validation.

Goal review separates initial required input from review. After a plan is available, duration and deadline fields are collapsed behind Change duration or deadline. Show actual planned time, session count and any remaining effort; retain individual editing, deadline source/adjustment disclosure, default window summary, full assumptions, validation and approval. No planner or persistence behavior changed.

### ADR-028 follow-up: route-only bottom navigation and main integration

1 December 2026. User requested closer adherence to CCC Connect and separate Ask/More behaviors. Port CCC four-slot capsule, explicit light/dark glass RGBA, outline, selection, icon and label geometry. Today, Hub, Mail and More are links; Ask opens the existing assistant from a 52px floating button above the mobile nav. More is a page with connections, appearance, installation and explicit demo-reset confirmation. Keep fixed bottom positioning rather than CCC scroll collapse or right-side landscape relocation. Reserve bottom content clearance; intermediate scroll positions may still pass underneath the FAB.

Integrate origin/main 316a3ac by fast-forwarding this worktree's branch and replaying the backed-up working changes. Preserve the explicitly reviewed sidebar, mobile navigation, Today-first agenda and independent assistant rather than upstream top navigation and embedded resizable Today chat. Retain compatible upstream default widget visibility, adaptive calendar row heights, Bookings consolidation and Hub workspace behavior. Tests asserting superseded layouts were revised to assert the approved behaviors, not deleted silently. Retain the integration stash for review. No push or merge to main.

### ADR-028 follow-up: mobile Today controls and mail draft review

1 December 2026. For compact Today, choose briefing-first reading order rather than a fixed second composer or another floating search control. Keep the global Ask FAB; place the inline Ask and shortcuts immediately below the briefing, with desktop retaining its existing search-first order. Use an anchored single-level settings disclosure with direct theme choices and Customise; outside click, Escape and keyboard access close or operate it without a nested selector. Mail is a departmental draft assistant, not the presenter mailbox. Keep the same deterministic routing and editable draft state; on narrow screens use a deliberate review step, with office directory collapsed by default and no large empty draft pane. Desktop retains parallel editing and preview when a draft exists. Never send from Compass, preserve AskA routing and keep recipient/source visible. Verify theme, dismissal, focus, reading order, edit preservation, mailto contents and narrow/large-text layout.

## Campus AR prototype: native tabletop viewer

**Date:** 1 December 2026
**Status:** Local prototype, pending team and physical device review

**Decision:** Use one shared AR action in the existing 2D and 3D map toolbar. Compare native Quick Look/Scene Viewer against a new WebXR renderer: native viewing avoids a second rendering engine and new dependencies, while WebXR would be needed for live interactive content. Export a simplified, daytime exterior model from Compass geographic data rather than copying Orientation event assets. Unsupported browsers retain the existing map; Android needs publicly readable HTTPS assets.

**Acceptance:** Both toolbar modes expose the same action when supported; ordinary desktop and unsupported browsers keep working; no change to trip, floor or map state. Models cover the campus and dorm footprints, including D6 and the lake bridge. Native placement, scaling, rotation, launch/return and real-device performance require device QA. No live routes, room interiors, time-of-day changes or student data are exported. Map data: OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright. Regenerate with `cd web && node scripts/export-campus-ar.mjs`.

**Detailed export follow-up:** The local development lab captures the same `CampusGeometry` used by the main map. It uses the daytime scene with reduced vegetation and ground texture density; export files are 29.8 MB GLB and 69.3 MB USDZ, so the production default remains the simplified model. The optional `ar=detail` development query enables local QA. Real-device validation and optimization are required before shipping the detailed model.

**Binary USDZ optimization:** The 69.25 MB text-based USDZ is now a 24.47 MB binary USDC-based package. Use `python3 web/scripts/optimize-campus-usdz.py INPUT.usdz OUTPUT.usdz` on macOS after detailed export. The script requires successful ARKit validation and unchanged geometry-property and texture-payload signatures before installing the smaller output. This avoids geometry decimation and keeps production assets unchanged. Native-device QA is still required.

**Native scene and ground follow-up:** Detailed AR assets now match the existing day, sunset and night map modes, including manual override, with one static snapshot per scene. Move the native AR entry outside the scrolling filter rail. Bake the transformed basin mask into the original ground texture alpha, retain the visible slab groups, and use Orientation building-role compensation on detached USDZ materials. User-reported iPhone color and ground defects need a second device QA pass; ARKit validation is not visual validation.

**Mobile map and night lighting follow-up:** Keep primary map mode controls outside scrolling category filters, refit the canvas when its container changes, and keep zoom away from the global Ask button. Night AR uses a higher residence-window illumination ratio and a baked Track & Field floodlight texture. These are visual demo choices, not observed occupancy data or live physical lighting. Day and sunset assets unchanged.

**Compact map toolbar:** Separate the map controls from the canvas; use equal primary 2D/3D/AR action sizes and keep secondary filters, class pins, scene choice and building labels in an on-demand options menu. Preserve fullscreen and details access. The Student Hub collapse action uses an accessible icon rather than a standalone pill. Night AR uses a larger phased dorm atlas and baked sports court illumination; these are illustrative design choices, not actual occupancy or operating schedules.

**Route disclosure and shared lighting:** Keep the phone route panel in normal layout below the map, with a short summary and bounded scrolling details; unlike an overlay this preserves a visible map and avoids offscreen zoom controls. Desktop retains its side panel. Reuse the AR sports lighting texture and varied dorm atlas in interactive 3D night mode rather than adding numerous real-time lights. Validate icon-only native launch, route expansion and map viewport geometry, and day/night rendering.

**Selected place compact state:** A mobile place selection is not a route list. Replace the route summary and automatically expanded directory with a single compact place card, room identification and direct interior action. Keep room browsing and building details behind an explicit disclosure; preserve the desktop side panel and the map camera. This is preferred over a larger overlay or shrinking the map to fit all the details. Verify selection, room switching, interior access and return to route.

**Map motion continuity:** Prefer persistent 2D/3D layers and a first-render handoff over remounting the outgoing map or fading into a loading screen. Keep the AR action slot stable while probing another scene. Animate disclosure height with one owner rather than cascading Hub and map animations. Respect reduced motion and keep map controls interruptible. Verify rapid reversals, camera persistence, view readiness, and stable footer geometry.

**Indoor mobile follow-up:** Move building selection into a compact selector, keep floors and view controls separate from the canvas, and reveal the room directory only on demand. Preserve selected-room access and desktop controls. Use the same short transition timing as Campus Map. The additional screenshot was unavailable, so this was a scoped assumption, not screenshot-specific acceptance.

## Notification center: a bell and a kept list

**Date:** 2 December 2026
**Status:** Implemented locally, pending team review

**Problem:** The floating banner's X marked help desk, club event and replacement class updates as seen, so after dismissing it the student had no list of what had happened or what still needed them.

**Decision:** Add a bell (sidebar on wide screens, a small floating button above Ask Compass on phones) that opens the existing Sheet. The list is derived from the stores that already hold the facts (help desk tickets and updates, replacement classes and answers, ECA decisions, sync changes), so there is no second copy that can drift. Only a small per-browser map of first-seen time and read state is new. Rows have an icon, source, detail, relative time, an unread dot and a link to the page. "Needs your action" (an unanswered replacement poll, an unreviewed campus change) stays until the student deals with it; "Updates" is everything else. The banner is unchanged and its X never removes anything from the list. Opening and closing the sheet clears the unread count, not the rows.

**Alternatives compared:** a full notifications page (another destination to remember), a Today widget (only visible on one page), an append-only event log (drifts from the real stores and needs its own reset).

**Acceptance:** The bell keeps an update after the banner is dismissed; the badge clears on closing the sheet and rows stay; the list survives reload; Reset demo clears it; the bell fits at 320px without horizontal scroll and has a count in its accessible name; copy passes `check:copy`.

### Main briefing content inside the local notepad, 2 Dec 2026

Replace the local facts list with main's next-class panel, metric tiles, deadline, updates and reviewable timeline. A second briefing would repeat the same information. Keep the local paper surface and let its available width determine when the columns stack. Check the details, updates and plan preview controls and the layout at desktop and phone widths.

### Mobile conversation history over the current Today workspace, 2 Dec 2026

Keep the team's current Today notepad, inline chat and desktop history layout. Below the existing 900px assistant breakpoint, use a translated history drawer over a stationary chat rather than shifting or replacing the content. Support both the inline surface and the full assistant sheet. Use a single motion value, no live blur, reduced-motion settling, an outside scrim, and nested Escape handling. Compared with shifting the chat, this keeps the draft and layout stable; previous synthetic performance measurements did not establish a frame-rate improvement.

Acceptance: button and touch opening/closing, proportional swipe and reversal, vertical scrolling and system edge gesture protection, draft retention, inert background while open, keyboard focus restoration and no-microphone message submission. Test at 320, 390 and 744px and confirm desktop Today remains unchanged. Browser and physical-device verification is outstanding.

### Briefing room shortcut and calendar hydration, 2 Dec 2026

Keep the current Today paper layout; make its existing room label a direct map link instead of adding another card or requiring manual search. Use an initially visible calendar with a hydration-safe reduced-motion preference. Chromium verified the room deep link URL, desktop layout and resizing, plan confirmation and mobile drawer interaction. Physical device and actual map camera focus checks remain open.

### Campus tools live in the assistant, 3 December 2026

**Problem:** the Student hub was a second front door. Students could reach every feature without the assistant, which the team wants used more.

**Alternatives compared:** keep the hub and add a link from the chat (two places to look); list the tools in the assistant and open each on its own page with a way back (tried first; leaving the chat felt like the old hub); open each tool inside the chat as a card. Chosen: the third, at the user's request.

**Decision:** the Student hub page and its navigation item are removed. The assistant's empty chat shows the nine campus tools, and Explore tools lists them too. Choosing one adds "Open <tool>" to the conversation and a card with the live workspace (timetable, map and so on), with no model call, so the student can ask about it straight away. `/hub?section=...` still opens a tool on its own page for existing links and agent cards; `/hub` alone returns to Today.

**Acceptance checks:** no "Student hub" link anywhere; all nine tools open inside the chat at 390 px and desktop without leaving Today or overflowing sideways; old links such as `/library` and `/hub?section=events` still open their workspace.

### 3 Dec 2026: adaptive interactive questions in Compass AI

The existing composer renders one question at a time. Choose native date/time controls instead of requiring typed dates, and use validated choices, quantities, yes/no preferences or text where helpful. Let the model choose one to four questions for any relevant request, not a fixed business form. Deterministic Email and AskA preflight remains available without a model. Do not ask for known facts or use question answers as action approval. The model pauses for answers and resumes with confirmed facts; existing review cards remain the execution boundary.

### 3 Dec 2026: Live conversation

Keep existing OpenRouter chat. Use dedicated server-only Gemini Live key and short-lived session token, explicit mic consent, five-minute local-only calls and transcript return. No campus tools or raw audio persistence.

### 3 Dec 2026: Chat interaction polish

Use shared motion states, only genuine tool feedback, minimal provider labels, no new dependency. Preserve reader scroll position and keyboard controls, and avoid layout changes for Latest.

## UX-ADR-029: First-run welcome tells the visitor who they are in the demo

**Date:** 3 December 2026
**Status:** Implemented locally, pending team review. Extends UX-ADR-008 (the connect step is kept as the last step).

**Problem:** A judge opening the demo for the first time did not know whose campus life they were looking at. The connection sheet said "Signed in as Alex Tan" and nothing else, so the timetable, deadlines and club items on Today had no story behind them. The team asked for a sign-in where the visitor types a name, followed by a short introduction to the student they play: programme, year, courses, a club committee role and what is happening this week.

**What it must still not do (from UX-ADR-008):** ask for a student ID, password or any credential; claim real XMUM access; block the app (Skip is on the first screen and Escape skips at any step).

**Options reviewed:**

- Extend the existing side sheet with more states. Smallest change, but a side sheet on desktop reads as a secondary task and leaves little room for a story.
- A full-screen first-run layer on `/` only (chosen). Immersive, still keeps deep links and the presenter console free of it, as UX-ADR-008 required of any first-run step.
- A separate `/welcome` route. Rejected again for the reasons in UX-ADR-008 (redirects, deep links, tests).

**Decision:** A native modal `<dialog>` over Today with seven steps: welcome ("Connect to XMUM"), demo sign-in (one name field), the issued demo student card (with the campus building), the five subjects (18 credit hours, which is also 18 hours of class a week in the timetable), extracurricular activities on their own step (the invented Event planner role in the Running Club, which runs Saturday's Sunrise Lake Run, with an animated lakeside route illustration), this week (a Monday to Sunday strip and four items taken from the demo data), then the existing connect and result states. A corn mascot narrates one short line on the story steps. The name is a display name only: it is cleaned (no control characters or angle brackets, at most 40 characters), saved under `compass:student-name:v1` and cleared by Reset demo. It replaces "Alex Tan" everywhere the app prints the student's name, including drafts made by the Gemini route, which receives it as a sanitised field. The demo student ID is `CYS2404000`, invented in the style of a real ID and shown only on the card. Programme stays Computer Science Year 1 because every course, timetable entry and the electives planner are built for it.

**Motion:** steps slide in the direction of travel on a critically damped spring, rows rise in sequence, and the mascots, card stamp and success burst land with a small overshoot. The primary button glows twice once a step settles, and an empty name field breathes, to show what to press or type. Under reduced motion all of this becomes short cross-fades with no hints.

**Acceptance:** first visit shows the welcome with no text field; sign-in has one textbox and no password field; the typed name appears on the card, in "Signed in as", on Today and after reload; the demo name option keeps Alex; Skip and Escape save `skipped`; Allow, partial Allow, blocked storage and the result states behave as in UX-ADR-008; Reset demo brings the flow back and forgets the name; Plan my week leaves focus in the assistant; at 320 px every step's buttons are on screen with no horizontal scroll; copy passes `check:copy`.

**Not done yet:** the guided spotlight tour of Today, the assistant and the map is deferred until the final UI is confirmed. The agent does not know about the committee role.

### 3 Dec 2026: message-level replies and reactions (Phase 1)

Keep the current text, card and streaming presentation. Compared with splitting every paragraph into messages or introducing an event store now, attach optional interaction metadata to existing stable message IDs. A reply preview in the composer and a quote in the sent message make the selected target explicit; a single compact reaction picker reuses existing message actions. A user reaction is mutable feedback, not approval, and sends no network request on its own. Carry the selected quote and a small set of recent reactions as validated, bounded conversation data in the next model turn, not as system instructions or a tool prompt. Missing targets, temporary chats, branching, and regeneration must not leak another conversation's data. The initial version defers model-generated reactions and multi-bubble protocol changes until the core path is verified.

Acceptance: reply to a historical message, cancel, jump to the original, toggle or replace reactions, preserve history on reload, keep quoted text out of the visible user prompt, reject invalid metadata, and keep confirmation requirements. Avoid changing the team-owned design tokens. Phase 1 may disable interaction mutations during streaming rather than risk overwriting the active turn.

### 3 Dec 2026: agent-initiated social replies (Phase 2)

Use a bounded terminal model tool instead of parsing emoji from streamed prose or making a second classification API call. The model selects an emoji and may include a short text response. Offer the capability only for clearly social acknowledgements or narrowly recognized celebrations, not task requests, quoted questions, attachments or guided continuations. The server must independently check eligibility and accept only a single first-turn call with no campus tools. Keep a completed agent turn in storage even when it contains no text; render its reaction on the immediately preceding user message and omit the empty response bubble. This preserves stable turn pairing for history and regeneration. No reaction is emitted before successful completion. Preserve task memory rather than treating social acknowledgement as a new task. Model-generated arbitrary message targets and independent multi-bubble answers are deferred.

### 3 Dec 2026: independently addressable message bubbles (Phase 3)

Keep the existing persisted turn pairing and use optional ordered segments with composite turn/segment identity, rather than allocating extra top-level message IDs that would break regeneration, social reactions and memory rebuilding. The model can choose a terminal presentation tool to return two or three semantically distinct short messages, not arbitrary paragraph splits. Preserve the normal streaming path for ordinary replies; structured messages become addressable when the final response completes. Card-bearing answers and fallback responses stay on the existing path. Segment feedback is stored separately and sent with the exact selected segment, not the whole turn. No additional model request or campus tool dispatch is needed.

### 3 Dec 2026: reaction-driven clarification (Phase 5a)

A reaction is a signal, not a user prompt. Only a newly applied Thinking or Thumbs down reaction to the latest completed, text-only answer is eligible for proactive clarification. Debounce for 1.2 seconds, cancel on typing, selection of a reply, chat change, another reaction, new request or close. The same originating turn can attempt one follow-up; persist that marker before dispatch and never react automatically to an automatic follow-up. Use a single bounded provider call with no tools, no campus context or saved preferences, and a strict reply-or-silent result. Display any answer as a separate Compass message quoting the source. Never invent a user message, update task memory, or infer permission. Explicit user questions always take precedence. Positive/ambiguous feedback and older messages remain passive, as do temporary chats and answers containing cards. This is a deliberately conservative local prototype; cross-device rate limiting and user controls need review before production.

### 3 Dec 2026: directed replies and user control (Phase 4 and 5b)

Offer the model a bounded list of recent, actual user-message IDs and excerpts as untrusted user content. A terminal presentation tool may select one older user message and provide a complete answer, with no tool dispatch. Resolve the selected ID to the supplied excerpt, not model-generated quote text; revalidate against the active conversation before display and on hydration. Explicit latest requests remain authoritative over earlier context; corrections and rejections are turn-local unless the student explicitly requests a preference change via the existing approval flow. Do not introduce a classifier API call. Keep card-bearing and fallback responses on their existing path. Add a browser-local Assistant settings toggle for automatic reaction follow-ups, with immediate cancellation and passive feedback still available.

### 3 Dec 2026: conversation interaction review polish

Preserve long-form answers and live tool cards, while using compact message bubbles only for model-selected segments. Keep keyboard-accessible reply and reaction actions, but reduce the contrast of inactive action rows on fine-pointer devices and leave touch targets discoverable on mobile. Selected reactions remain visible. Use a top-layer, viewport-clamped picker, an explicit swipe indicator, and short transform/opacity motion respecting reduced motion. Do not replace the team-owned typography, colors, or status indicator. Cancel passive follow-up work when opening a campus tool or live voice. Bound the optional reaction-only server workload using a per-process budget; the existing local-only guard stays in place. A private, credential-free preview uses fictional fixture responses to exercise the protocol; it is not a live-model evaluation.

### 3 Dec 2026: lighter inline reply quotes

Owner selected the minimal quote-line treatment over a nested filled card after reviewing the private preview. Use the outgoing bubble's existing foreground token, a thin inset quote rule, two-line excerpt, smaller type and minimal padding. Assistant quotes use the neutral foreground token. Preserve the full clickable quote area, focus indication and exact historical target; do not change message data, model behavior or brand colors. Align edit and reply action dimensions without reducing touch targets.

## UX-ADR-030: Trigger the demo from a phone through a shared room

**Date:** 3 December 2026
**Status:** Proposed, design only, pending team review

**Problem:** The console and Compass only stay in step inside one browser on one computer, so the presenter has to switch tabs on stage to trigger each event. That breaks the moment where Compass notices a change by itself.

**Options reviewed:** a Supabase table with Realtime, Supabase Broadcast without storage, Neon or Upstash with polling through a Vercel route, a Vercel route in front of Supabase with a server-side key, and a LAN-only link. The full comparison is in `docs/superpowers/specs/2026-12-03-remote-demo-control-design.md`.

**Decision:** Use a Supabase table with Realtime. Each device mirrors only the keys its role owns into the room and copies the other role's keys into local storage, so existing readers do not change. There is a phone cue list at `/demo/remote`. With no room, the app runs locally exactly as today, and the two-tab flow remains the pitch fallback.

**Acceptance:** see section 7 of the spec, in particular a two-context Playwright test, reset from either device, no overwrite of the laptop's student state by the phone, the typed student name never leaving the device, and a status label that never claims a link it does not have.
### 3 Dec 2026: progressive questions in the actual assistant

Use a structured pending question card in the existing conversation rather than a standalone page or a modal. A local communication preflight identifies missing facts before a draft is prepared, in both model modes. Continue produces the existing draft card and retains explicit confirmation. A new request supersedes the previous pending question card. Use the same composer and design tokens; no extra model round trip for known fields. Acceptance: normal chat triggers Email and AskA questions, back/skip/review preserves answers, completed facts reach the draft, complete requests and read-only queries avoid unnecessary questions, and no action is submitted automatically.

### 3 Dec 2026: Live Conversation foundation

Keep OpenRouter text and dictation unchanged. Use Gemini native live audio with a separate server-only key and short-lived single-session token. Direct browser WebSocket and AudioWorklet avoid recording/upload latency. Start only after explicit microphone consent; local-only, five-minute session cap, mute, end, interruption and visible errors. No action tools in this first phase; tell students to use Chat for campus data and actions. Save completed text turns to the active conversation, never raw audio; temporary chat stays temporary. Test protocol and lifecycle using fakes before enabling real provider.

### 3 Dec 2026: AI-first mail workspace pilot

Keep simple review and send in chat; a deliberate Review email action opens a prefilled workspace. Compared with an automatic route change, this preserves control and avoids interrupting reading. Compared with a permanent side panel, a bottom composer leaves the document unobstructed and reuses the existing conversation when expanded. Preserve the current navigation and manual mail route until equivalent entry and recovery exist for the remaining campus services. The pilot uses transient, conversation-bound task state, not draft text in a URL or a new persistence system. A contextual edit creates a suggestion against the current draft revision and requires explicit application. No chat command sends mail. Acceptance: exact recipient, subject and body survive handoff; user edits remain when reopening chat; proposals cannot overwrite later edits or another conversation's draft; browser back retains the chat; missing task state has a recoverable manual entry; dock remains reachable at narrow widths.

### 3 Dec 2026: Live Conversation visual feedback

Prefer an adaptive call surface over a small growing modal or an imitation of a telephone keypad. Mobile uses a full-height surface; desktop keeps a calm, contained window. A single responsive orb reflects measured microphone or played audio amplitude, with explicit listening, speaking, connecting and muted states. Stable captions area and labeled controls preserve spatial memory. Use short state transitions, no decorative perpetual motion, and a static reduced-motion alternative. Keep the existing consent, provider and call duration boundaries.

### 3 Dec 2026: voice ring and sticky workspace

Use Libraries.dev VoiceRing 0.2.0 (MIT, React peer dependencies only) with the existing Live audio level getter rather than acquiring a second microphone. The ring is intentionally open and fluid, and is paused when muted, ended or reduced motion is requested. Use the current workspace top and viewport bottom to determine sticky chat and divider height. Retain keyboard resizing but remove the oversized native title tooltip.

### 3 Dec 2026: email task continuity

Keep approved drafts in tab-scoped session storage rather than a permanent server-side store. Do not restore model consent or unapproved proposals after reload. Route explicit editing requests to the task and independent campus requests to the normal assistant. Reuse the existing consent-gated review endpoint instead of a separate provider integration; retain conservative numeric validation and manual approval.

### 3 Dec 2026: shared task workspace pilot

Use a shared dock and route-aware task lookup rather than separate assistants or a rewrite of the proven email store. AskA receives the exact prepared ticket and continues in a focused editable page, with the existing deterministic submit gate. Finance opens the existing fictional account view as a read-only task with the same dock, not a simulated bank checkout. Keep legacy routes and navigation until parity. Acceptance: confirmed repair details survive handoff and reload, conflicting rooms block submission, assistant proposals require approval, independent campus requests still work, payment guidance does not create a transaction.

### 3 Dec 2026: academic and map task handoff

Extend the existing workspace route with read-only academic references and map destination context instead of copying academic records or rebuilding the map. A timetable card opens its known day, a deadline card opens the referenced assignment set, and a room card opens the existing map focused on the verified room or building. Reuse the dock and current campus store; no automatic assignment submission, schedule change, location permission, or AR activation. Existing manual routes remain available. Acceptance: context survives reload, missing data is not invented, unknown map destinations are rejected, and the previous communication workspaces still pass.

### 3 Dec 2026: shared AI motion and concise interface copy

Use existing Thinking Orbs and Voice Ring with a consistent restrained blue palette. Show Thinking before an actual tool starts, then the relevant execution state. Avoid prominent provider branding, redundant hints and permanent animations. Retain model configuration and explicit external-audio disclosures in settings or accessible details. No new animation dependencies.

### 3 Dec 2026: keep streaming chat spatially stable

Coalesce cumulative text snapshots on both mobile and desktop rather than animate each token or invent a typing delay. Follow the latest message at DOM commit and coalesce delayed card growth per animation frame, unless the reader scrolls backwards. Show a floating Latest control without resizing the message viewport. Keep one primary composer button across voice, send and stop; animate only the icon. Reveal new cards once with opacity only, not restored cards or reduced-motion sessions. Preserve existing agent events, Stop behavior and action approvals.

### 3 Dec 2026: inline prompt and response versions

Keep one conversation ID when editing a previous prompt. Archive the displaced suffix and its memory, regenerate from the shared prefix, and show compact previous/next controls below the edited prompt. Selecting a version restores that version's own continuation and memory, without executing a model or replaying actions. Retain older branch records for compatibility. Bound stored alternatives and refuse another version at the limit rather than silently discarding one. Restored cards use the existing historical safety gate. The Today viewport correction remains separate from this behavior change.

### 3 Dec 2026: library workspace

Keep quick Book in the chat and add a focused Review room action for students who need to inspect the room. Carry only the verified room/date/slot, not cached availability. Confirming a reservation must recheck the current demo availability and existing booking policy; a chat followup cannot book or cancel. Reuse LibraryView for browsing and personal bookings. Keep the original library route available.

### 3 Dec 2026: unified task recovery

Use one versioned tab-local repository for email and workspace tasks, retaining their typed action adapters and routes. Migrate both previous keys without changing IDs; discard unapproved proposals and model consent on reload. A compact recovery control in the owning conversation opens saved tasks, never replays actions. Temporary chat tasks remain in memory; deleting a conversation removes its task drafts, not confirmed campus records. Limit the store to 24 recent tasks to preserve the previous combined capacity. Keep Student Hub changes separate from this migration.

### 3 Dec 2026: live workspace context

Persist explicit user selections through typed context updates rather than reading rendered DOM or adding another chat memory store. The current timetable day/week, assignment scope/filter, campus destination and library selection are shared with deterministic contextual replies. A cleared selection must not reuse a previous room. Library slot selection opens the existing focused confirmation view; browsing remains non-mutating. Existing navigation and AR are not changed. Context updates do not authorize any campus action, and independent prompts continue through the main agent.
### 3 Dec 2026, two blocks on Today

Keep the existing daily briefing and Master calendar in their original designs, alongside the existing chat. A fixed dashboard removes the need to manage cards. Keeping optional widgets would still make the layout depend on saved preferences.

Check both dashboard blocks and their order on desktop and phone, including after reloading with legacy preferences that hide the calendar. Verify the existing greeting, inline chat and calendar navigation remain accessible.

### 3 Dec 2026, Master Calendar Today

Use the calendar width to switch between equal columns and a stacked schedule followed by tasks. A page-wide breakpoint could squeeze the calendar when the sidebar is open. Use the existing segmented control and task store so each category keeps its completion states. Check the selected map room, category isolation after refresh and mobile stacking.

### 3 Dec 2026, to-dos across the Master Calendar

Expand the categorized Today list to the full card width and put optional date and time fields in its add form. The calendar editor could collect those fields in a separate step, but that would interrupt quick entry in the chosen category. Keep the shared task record as the source for each view. A second list below each grid would repeat dated tasks and put undated tasks on calendar views. Use the existing Week all-day strip and timed layout, and make task titles and selected times visible in Month at every width. Selecting a Month day still opens its week. After adding a dated task, open the corresponding period the next time a grid is selected. The briefing's plan shortcut opens Week so it still shows scheduled commitments.

Check the Today form at desktop and phone widths, including time without a date, and confirm dated tasks appear once in each grid regardless of category. Check date-only and timed placement, rescheduling, completion, undated tasks and older saved tasks after reload. Check that existing events still work.

### 8 December 2026, Today layout
Use the approved single-surface layout in place of the desktop split view. Keep the dedicated Compass tab on phones. Check that prompts open the assistant, tool tiles open their workspaces, cards settle on a shared baseline, and calendar controls remain reachable.

### 8 December 2026, Today briefing controls and sizing

Use three outlined pastel shortcut buttons beneath the larger composer, and a square highlight behind Daily briefing. Increase card heights while retaining their staggered baseline and colours. Use a rounded anchored Customise disclosure with a pointer and five styled native checkboxes, rather than an inline fieldset that shifts the cards. Keep the existing visibility preferences and assistant actions.

Acceptance checks: shortcuts retain their actions, the dropdown opens with keyboard input, all five visibility choices remain available, cards have more content space, and narrow layouts wrap without horizontal overflow.
### 8 December 2026, Briefing detail popups

Use focused modal lists instead of chat prompts or inline expansion. Inline expansion would shift the dashboard; a modal keeps the selected list readable with the page blurred behind it. Reuse the cream surface, dark outline and offset shadow of the main panel. Cards grow with their content within a bounded grey container. Use existing user and campus data, the three existing to-do categories, date-only deadline labels and map destination links. Study suggestions remain read-only and explicitly unsaved.

Acceptance checks: each of the five cards opens its own list without opening chat; Escape, close and backdrop dismissal restore focus; only today's schedule appears; urgent names match the count; all outstanding deadlines and all three to-do categories are available; map links select the destination; small screens and long content remain scrollable within their containers.
### 8 December 2026, Briefing popup motion

Use a short transform and opacity animation from the selected card, with a narrow stretched midpoint. On dismissal, shrink directly back to the card without skew or overshoot; reversing the stretched opening felt wobbly in user review. A plain fade would lose the requested genie feel; a mesh distortion would add unnecessary complexity. Keep the native modal, existing styling and focus restoration. Reduced motion opens and closes immediately.

Acceptance checks: all five popups animate from their own card, close button, Escape and backdrop use a steady shrink, dismissal during opening works, focus returns to the card, and reduced motion skips the stretch.

### 8 December 2026, Explore tile hover expansion

Use animated flex growth on the desktop tile row so a hovered tile widens and gently shifts its neighbours. Scaling alone would overlap adjacent tiles. Keep the existing compact grid on narrower screens and disable this movement for reduced motion and touch input. No new interaction state or dependencies.

Acceptance checks: each desktop tile expands smoothly, neighbours move without overlap, the row returns on pointer exit, actions and keyboard focus remain available, and narrow layouts retain their grid.
### 8 December 2026, Schedule cancellation notice and room placement

Show today's cancelled classes in a compact notice above the active schedule rather than hiding them or mixing them with classes to attend. Enlarge schedule titles and place each room and existing map link beside its class, wrapping on narrow screens. Reuse the current timeline and destination links without new state.

Acceptance checks: the cancelled class and original time are visible in words, cancelled classes have no map action and never become Next Class, active rooms link to the correct map destination, and the layout fits desktop and phone widths.

### 8 December 2026, Deadline urgency badges

Place due dates in rounded badges to the right of assignment names instead of above them. Use red for Overdue, amber for Urgent and teal for Upcoming, always with visible words so colour is not the only signal. Reuse the existing urgent assignment IDs and compare due times with the demo clock for overdue items. This outstanding-deadlines list does not invent completion progress.

Acceptance checks: the three labels and distinct colours match the existing demo deadlines, dates remain visible beside names on desktop, and badges wrap without overflowing on phones.

### 8 December 2026, Visual Smart Breaks summary

Replace the repeated time sentence with a labelled free-window timeline, a prominent duration, and a separate suggested task using the briefing's structured urgentTask. A decorative illustration would not clarify when the window starts or ends. A segmented study and rest chart would imply a plan that this free-window calculation has not produced. Keep the graphic as one uninterrupted window, with endpoint labels and an explanation beneath. Preserve the cream, sage and outlined Compass style. Suggestions stay read-only and explicitly not saved.

Acceptance checks: start, end and duration match the computed gap; the task title appears without repeating the timing sentence; the reason remains visible; no save action is implied; no-gap and no-task states remain understandable; the dialog fits 320 px, desktop and enlarged text; Escape restores focus.

## UX-ADR-031: A 2D campus map drawn in the 3D campus's materials

**Date:** 7 December 2026
**Status:** Accepted for the current branch, pending team review

**Problem:** The 2D map was flat pastel shapes. Students who had seen the 3D map, or the campus itself, could not match its blocks to what they saw: every building was the same tinted box, the track and courts had no markings, and nothing told them which way was north or how far a place was.

**Options reviewed:**

- Render the 3D scene from straight above as the 2D map. Most faithful, but it loads three.js for every map visit and loses the crisp vector labels, routes and fast pan the 2D map exists for.
- Use satellite tiles. Real, but needs a remote tile service and licence, shows no labels or demo data boundaries, and would not work offline.
- Keep the SVG map and redraw it in the 3D campus's materials, from the same OpenStreetMap geometry. Cheap to render, no new dependency, and keeps every interaction.

**Decision:** The third option. A pure geometry module (`web/src/lib/campus-map-2d.ts`) gives each footprint a roof style taken from `components/map3d` (red tiled corners round a courtyard on A1, A2, A4 and A5, A3's two-tier roof, the Lingyun crowns, the D blocks' brick, B1's ribbed hall roof, the canteen's white ring with greenery) and a sun shadow whose length comes from the place's storeys and whose direction comes from the 3D day sun. The ground gets roads with kerbs and centre lines, terracotta walkways, a wooden footbridge, a shore round a lake that deepens, an eight-lane track and marked courts, shaded trees, and a palm plantation pattern outside the boundary. Labels become small pills with the kind's colour dot, because the roofs now carry material colour instead of kind colour. The full map gains a north arrow, which turns with travel-up walking, and a scale bar. Smaller embedded maps (room locator, journey lab) leave both out.

**Acceptance:** Tapping any building, the track, the courts, the statue and the gate still selects it. Filters still fade hidden kinds. Walking routes, the location dot and pins stay on top and readable, with a light casing under the route. Light and dark themes both have tokens. Heights and roof styles are approximate and the attribution line is unchanged. Checked in Chromium at 1280 and 390 px, light and dark. Not checked: Safari, Firefox, real phones, screen readers.


### 8 December 2026, Campus information in the daily briefing

Replace the Study Planner briefing card with On Campus. Use existing demo events ordered by date and start time, excluding ended events against the app demo clock. Preview two event names and the upcoming count; the popup shows all upcoming events with stored dates, times and locations, followed by administrative notices from the campus provider. Reusing class notices here would repeat the schedule; adding a feed would require information the app does not have. Keep the current card style, modal and demo disclosure.

Acceptance checks: previews and details match existing records, no invented events or registration links appear, demo data is labelled, the popup fits 320 px and desktop widths, and Escape returns focus.


### 9 December 2026, Next Class information hierarchy

Replace the two preview bullets with a single class summary. Keep the prominent start time, place an icon-labelled room beside it, and give the class name its own semibold line below. Keeping both details as bullets suggests separate items; leading with the class name would weaken the existing at-a-glance time cue. Allow the time and room to wrap independently when the card is narrow or text is enlarged. Retain the paper styling and existing details action without adding a second click target.

Acceptance checks: the existing time, class and room remain visible; time and room share a row when space permits; the class name appears below without bullets; no card content overflows at 320, 390, 768, 1024 or 1440 px or enlarged text; keyboard activation still opens today's schedule and Escape restores focus. Keep the no-more-classes fallback understandable.

### 8 December 2026, Compact campus event presentation

Use a vertical event list with large calendar date tiles, a pastel accent for the next event, and compact time and location lines. This retains the Compass visual identity while making dates easier to scan. A photo carousel would introduce unsupported imagery and hide events. Remove the nested section boxes; keep notice titles visible with native expandable details for source and full text. No new data or dependencies.

Acceptance checks: event names, dates, times and venues still match existing data; notices expand with keyboard input; full notice text remains available; layouts fit 320 px and enlarged text; existing modal dismissal and focus restoration remain.

## UX-ADR-032: Campus tools open as a page beside the chat on wide screens

**Date:** 8 December 2026
**Status:** Local change requested by a team member, pending team review

**Problem:** A campus tool opened as a card inside the conversation, in a narrow column between wide margins. The page and the chat competed for the same scroll area.

**Options reviewed:**

- Keep the card in the chat and widen it. Smallest change, but the tool still scrolls away as the conversation grows.
- Go to the `/hub` route with the assistant as a side panel. A real page, but it changes route and needs a second layout that keeps the panel open across navigation.
- Split the assistant window: the tool page on the left, the conversation in a narrow column on the right. Keeps the conversation and its task context with no route change.

**Decision:** The third option, from 1024 px wide. The page takes the remaining width and the chat column is about a fifth of the window (between 380 and 440 px). The nine tool buttons move to the top of the page to switch tools. Opening a tool adds no messages. Below 1024 px there is no room for two columns, so tools still open as cards in the chat.

**Acceptance:** Each of the nine tools opens on the left. The chat stays usable on the right and questions about the open timetable, assignments, map or booking view keep their context. Back to chat and Escape close the page. Older tool cards in saved conversations still render.

## UX-ADR-033: A quieter chat, with a tool menu and short replies

**Date:** 8 December 2026
**Status:** Local change requested by a team member, pending team review

**Problem:** The row of nine tool buttons, long replies, a long first message and whole tool pages saved inside older chats made the conversation hard to scan, most of all on phones.

**Options reviewed:**

- Keep the scrolling button row. Every tool is one tap away, but phone users must scroll sideways to find one.
- Replace the row with one "Campus tools" menu. One extra tap, and all nine are visible together.
- Ask the AI model for shorter answers only. The prompt already asks for this and it does not affect demo mode answers.

**Decision:** The menu, plus display changes: finished replies over 240 characters show their opening lines with Show more, the first message is shortened while keeping its demo data label, and on wide screens a tool card from an older chat is a single Open button.

**Acceptance:** The menu lists all nine tools and marks the open one, and closes on selection, Escape or an outside tap. Show more reveals the whole reply and Show less folds it. No reply text is removed. Suggestion buttons on an empty chat are unchanged.

## UX-ADR-034: One header, one composer, and quieter replies

Context: after UX-ADR-033 the chat still had two rows between the header and the messages (Assistant settings and Campus tools), a repeated conversation title, a response timer, a tool call line above every reply, always visible reply and reaction icons, and deadline rows that repeated the status.

Alternatives:

- Remove settings, tool results and reactions. Rejected: the mode switch, the disclosure and the record of what Compass actually did are needed.
- Hide everything behind one overflow menu. Rejected: campus tools would be two taps away and hard to find.
- Move controls into rows that already exist, and show detail on demand. Chosen.

Acceptance: settings open from a gear button in the header with the same content; Campus tools sits in the composer row and its menu opens fully on screen; the trace opens from a short "N steps" button under the reply; reply and reaction buttons appear on hover or keyboard focus with a mouse and stay visible on touch; deadline rows state each fact once.

## UX-ADR-035: Mark overlapping scheduled blocks

Context: Week view places overlapping commitments side by side, but their shared time is easy to miss. The event editor already warns before saving an overlapping event.

Options: A new conflict panel would repeat the week grid. A warning on every due task would imply a due time occupies a study slot. Marking only scheduled blocks in the grid keeps the warning next to the affected items.

Decision: Add a small amber warning mark to scheduled blocks whose time intervals overlap. Keep the existing editor warning and saving behavior. Exclude cancelled items and to-do due times from the grid mark because they do not occupy a time interval.

Acceptance: Both sides of a real overlap are marked in Week view, including on a narrow screen. Adjacent times, cancelled classes and to-do due times are not marked. The mark has an accessible name and does not prevent opening the item.

## UX-ADR-036: Warn when a to-do is due during a commitment

Context: the Week grid mark covers overlapping scheduled blocks, but a to-do due time has no duration and is easy to miss in the to-do list.

Options: Treat each due time as a scheduled block, or show a contextual warning. A block would imply the task occupies time that the student did not set aside.

Decision: Show a short "Due during" warning while entering a timed to-do and beneath the saved to-do in its list. Mark its Week block with the same amber outline and warning icon used for scheduled clashes. Show the task title without repeating its time inside the Week block; the time scale already gives that context. In the daily briefing to-do popup, an Overlap button expands a small note naming the commitment. Keep saving available. Do not warn for undated tasks, tasks with a date only, completed tasks, cancelled classes or a commitment that ends exactly at the due time.

Acceptance: The warning updates with date and time edits, appears after saving and after reload, and disappears when the due time moves outside the commitment. The shared editor uses the same warning for to-dos. The Week view visibly marks a timed to-do due during a class. The briefing button reveals a short named conflict without leaving its popup.

## UX-ADR-037: Show the same upcoming events in briefing and chat

**Date:** 9 December 2026
**Status:** Accepted for the local prototype

**Problem:** On Campus listed dated demo events, while the Upcoming club events shortcut asked the assistant for clubs and received recruiting club recommendations.

**Options reviewed:** Open the Events page from the shortcut, or keep its chat interaction and answer from the same event list as On Campus. The page would show events but change what the shortcut does. A model-generated listing can drift from the fixed demo records.

**Decision:** Keep the chat interaction. Both surfaces call one upcoming-event filter using the fixed demo clock. Explicit upcoming club or campus event questions use a deterministic local answer even when AI mode is selected. General club recommendations still use the existing assistant route.

**Acceptance:** The shortcut names every event in the On Campus popup in the same order, with its stored date, time and venue. It sends no model request for that listing. Ended events are excluded against the demo clock, and the answer labels the records fictional.

## UX-ADR-038: Phones open each tool on its own screen

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** On phones a campus tool still opened as a card inside the conversation, so it did not match the separate page shown on wide screens.

**Options reviewed:**

- Keep the card in the chat. No change, but it is what was reported as wrong.
- Go to the `/hub` route. A real page, but it leaves the conversation and drops the open task context.
- Cover the chat with the same tool page used on wide screens, as a full screen dialog with Back to chat.

**Decision:** The third option, below 1024 px. This replaces the narrow screen part of the split view decision. Opening a tool from a button adds no messages; typing "open ..." adds the same short note as on wide screens. Tool cards in saved conversations still render.

**Acceptance:** Each tool opens full screen at 375 px without sideways scrolling, the tool bar switches tools, and Back to chat or Escape returns to the conversation.

## UX-ADR-039: Make the chat steps toggle say what ran and stay in view

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** The steps toggle read "N steps", could read "0 steps" with nothing inside, opened below the composer and bottom bar on phones so it looked broken, and mixed plain results with timings and input text meant for engineers.

**Options reviewed:**

- Open the steps in a bottom sheet on phones. Always visible, but it pulls attention away from the reply it explains.
- Keep the inline disclosure, name what ran, and scroll it into view when opened.
- Remove the steps. Rejected: they are the evidence that answers come from the demo data.

**Decision:** The second option. The toggle shows one line such as "Used 1 tool" and is not shown when no tool finished. Opened, each tool shows its name and short result. Input, runtime and the demo data note sit under a second Details control. While the reply is still running the planned steps still show.

**Acceptance:** No toggle on replies without a tool call. At 375 px the opened steps end above the composer. Results are readable without opening Details. The toggle and Details work by keyboard and keep 44 px targets.

## UX-ADR-040: Keep the chat's own controls off its primary actions

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** On a phone the centred "Latest" button covered "Confirm & save" on a study plan card, suggestion buttons were 40 px tall, and the empty chat offered the same tools twice (Explore tools and a row of tool chips).

**Options reviewed:**

- Hide Latest while a card with actions is on screen. Fragile, because every card type would need to say so.
- Move Latest to the right edge as an icon only button, 44 px.
- On phones, drop the tool chip row and keep Explore tools, which lists every tool with its description. Desktop keeps the chips.

**Decision:** The second and third options, plus 44 px minimum height for the suggestion buttons and Explore tools.

**Acceptance:** At 375 px with a study plan card showing, Confirm & save and Reject plan are fully visible and tappable while Latest is shown. The empty chat shows one route to the tools. Explore tools still opens every tool.

## UX-ADR-041: Follow-ups that fit the answer, a visible Reject plan, a labelled New chat

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** After a study plan the suggested follow-ups were "Today's classes" and "Next deadline", which do not follow from the plan. "Reject plan" looked like plain text beside the main button. On desktop the header held five icons with no words.

**Options reviewed:**

- Generate follow-ups with the model. More relevant, but slower and not deterministic for a demo.
- Keep the fixed follow-up table and pick entries per card type.
- For the icons, add visible labels everywhere, or only where there is room.

**Decision:** Fixed table, with plan cards now offering "Find study time today" and "Upcoming deadlines". Reject plan keeps its secondary weight but gets a border and normal text colour. New chat shows its label from 1024 px up; phones stay icon only, with the existing tooltip and accessible name. A visible "Not saved" tag for temporary chats was tried and removed: the active icon, subtitle and empty state already say it.

**Acceptance:** A plan card's follow-ups are about study time and deadlines. Reject plan reads as a button at 375 px and on desktop. New chat is labelled on desktop and the header does not grow in a temporary chat.

## UX-ADR-042: One motion language for the assistant

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** Parts of the assistant animated and parts jumped: tool pages, menus, the Latest button, notices, help, disclosures and results appeared and vanished instantly, and only buttons marked `.press` answered a press.

**Options reviewed:**

- Animate each component by hand with its own timings. Inconsistent and easy to miss one.
- Move everything to the motion library. Heavy, and menus built on the native popover would need rewriting.
- Shared CSS rules for menus, disclosures, button press and results, plus the motion library only where an element must stay mounted to leave (tool pages, notices, Latest).

**Decision:** The third option, using the existing tokens (`--motion-press` 120 ms, `--motion-disclosure` 180 ms, `--motion-layout` 300 ms) and one easing curve. Menus rise from their trigger, native disclosures open by height, every assistant button shrinks slightly while pressed, any status notice rises in, and tool pages slide in and out. All of it is off under reduced motion, which keeps instant state changes.

**Acceptance:** Opening or closing a tool page, a menu, a disclosure, a notice or the Latest button never changes the screen in a single frame. With the system set to reduce motion nothing moves. No animation delays a control by more than 300 ms.

## UX-ADR-043: Phone navigation at the top, and the screen stays put

**Date:** 10 December 2026
**Status:** Requested by a team member, local pending review

**Problem:** The team asked for the phone navigation bar above the chat. Zooming or resizing across 1024 px swapped the chat for the Today dashboard, and a refresh closed the assistant or the open tool.

**Options reviewed:**

- Move the bar only on the chat screen. It would jump between top and bottom when changing tabs.
- Move the bar on every phone screen.
- For resizing, keep one layout at all widths (a large redesign), or follow what the person was looking at when the width crosses 1024 px.
- For refresh, put the state in the address (shareable, but changes routes) or keep it for this browser tab.

**Decision:** The bar is at the top on every phone screen. Crossing to wide while in the chat opens the assistant panel; crossing to narrow from the dashboard with the assistant closed goes to Today. Whether the assistant is open, and which tool page it shows, are kept in sessionStorage for this tab.

**Acceptance:** The bar sits above the content without covering it; zooming in and out keeps chat as chat and Today as Today; refreshing keeps the route, the open assistant and the open tool.

## UX-ADR-044: Rehearse changes with chat closed and keep phone controls within reach

13 December 2026. Supersedes the top position in UX-ADR-043. Students moving between rooms need to spot a change and decide what to do with one hand. Keep the cream shell, teal actions and existing tab labels.

- Use a dismissible in-app status with a specific update and a route into Compass. A badge alone hides the event, while forcing chat open interrupts work. Keep library and outage messages distinct from a successful connector read. Show connection prerequisites at the console.
- Offer equal-length options from the existing calendar checker. A student can review a change to their own copy. A class or a club announcement remains fixed. Verify no write before confirmation, stale or removed entries, Undo and a no-slot fallback.
- Restore the bottom bar below 1024 CSS pixels. Reserve space for device insets, Ask and the composer. Test scrolling, resizing, More, chat, a short screen and desktop. Native keyboard and installed app need separate device checks.
- Exercise each console scenario and shortcut from a second tab with fictional data. Check both the closed state and subsequent chat, then rehearsal prompts and repeat delivery after a scenario reset.

## UX-ADR-045: Connect the mobile tab bar to the current page

13 December 2026. Students often switch between chat, Today and mail while holding their phone in one hand. The old floating pill left a white strip and two stacked outlines under the composer. Keep the four destinations in a full-width footer on the same cream surface as the conversation. Use a quiet separator on scrolling pages and no line beneath the composer. Keep the controls centered on tablets.

Check both edges, the bottom inset, composer clearance, keyboard and sheet behavior, large labels and phone-to-tablet resizing. Desktop stays on the header navigation.

## UX-ADR-046: Make a single new Moodle assignment easy to scan

13 December 2026. Reserve space below the navigation for the notice. Give the assignment title the most space. Show the Moodle source, course code and Malaysian due time. Review with Compass opens the full message with the publisher, weight and workload when available. Keep the study suggestion and its dismissal under a keyboard-accessible calendar control. Saving a session still requires confirmation.

Keep the existing detailed layout for quizzes, changed deadlines, multiple updates, follow-ups and failures. Check narrow screens, dismissal, the keyboard review path and repeat delivery after reset.

## Live room lookup and map handoff

13 December 2026. Use the existing room card for an exact directory match in live chat so students can open the map just as in Demo mode. A partial code or a building search may match many rooms. Keep the list for those searches and never select an arbitrary destination. Verify A1-210, a building and an unknown room without a provider call.

## Chat results in Demo and live text

13 December 2026. Show the same actionable cards for the same campus records in both modes. Keep a timetable lookup separate from a weekly study proposal. A calendar read used while planning should not attach a second timetable. Use the original room and current room from the academic record. Keep open-ended and compound requests available to the model. Check agreement on fresh and occupied schedules, room changes, exact locations, unknown rooms, and student approval before saving.

## Walking directions on the campus map

13 December 2026. Students checking a route need the destination, the time left and one clear next step. Keep full screen and recenter on the map so the panel does not repeat them. Use a speaker toggle, an expandable list of steps and a route overview. Show retry beside a failed location and offer indoor directions at arrival. A hidden action menu would add extra taps to reach the route. Limit camera guidance to touch layouts below 1024px. Check desktop and phone layouts, keyboard use, GPS loss, arrival, camera cleanup and 2D and 3D route continuity.

### 19 Dec 2026, local 360° campus preview

Use one contextual action beside the map modes. A separate page would lose the selected destination and duplicate map navigation. Keep the map mounted under a modal, with a named return button and Escape. Preview the A3 library entrance, D6 front, LY3 front, B1 cafeteria or track only for a matching place. Otherwise label the action as a campus overview. Never imply an exact classroom, a live camera or a verified walking route. Check desktop and touch widths, on-demand photo loading, aerial returns and map selection after dismissal. Keep the original single-file demo offline and the local photo set out of version control and production.

### 19 Dec 2026, local class location actions

Use the same three actions in the class answer and timetable, instead of routing every click through another destination picker. Open a photo over the current view so returning keeps the question or date. Keep the map shortcut and name the actual photo coverage. Match a posted room where available, otherwise use a known floor without a fabricated pin. Check English and Chinese next-class requests against current samples, cancellations, rescheduling, day and week controls, destination links and narrow screens.

### 19 Dec 2026, exact destination coverage

A campus panorama or library entrance cannot stand in for a classroom. Hide unsupported actions instead of adding fallback explanations. Keep campus exploration on the unfocused map, named building previews on supported buildings and room actions only for matching destinations. Check unmarked A3-601, mapped A2-203, and building and campus exploration separately.

### 19 Dec 2026, chat dining preview

Keep Show on map and add Preview in 360° to verified dining cards. A generic lunch lookup can suggest D6 without claiming open hours or a nearest venue. Use a local directory lookup for simple questions and leave time-sensitive or conditional requests with the existing planner. Exercise both example prompts, enter D6, return to chat and verify map access. A road notice also uses CANTEEN as a map anchor and must not acquire a cafeteria preview.

### 19 Dec 2026, building directions in chat

Use a building card for standalone directions instead of choosing an arbitrary room in the block. Name the actual photo coverage and only offer walking for a matched stop. Check "how to go to a3", its indoor and walking destinations, and absence of classroom preview for A3-601. Keep constrained route and meal questions on their existing paths.

### 19 Dec 2026, actions from answer content

Match the final assistant reply, including segmented and historical messages, against the campus directory and verified scene list. Prompt-based shortcuts alone miss arbitrary questions. Derive UI at render time without changing saved messages, card positions or model input. Keep original class actions, merge repeat mentions and avoid using a parent building for an unknown room. Validate with unrelated prompts and scripted local model responses, including multi-place, Chinese, missing coverage and history.

## A clash comes with a way out

13 December 2026. When a proposed study time lands on a class or an event, the card used to say only to fix or untick the row, which left the student to search the week alone. A blocked study row now lists the two nearest free times of the same length, each checked with the same rules as Approve. A calendar event that overlaps a saved study session offers to keep the event and move the session. The calendar editor and the event time check offer the nearest free times that day. Nothing is saved until the student approves or presses the button, and every move goes through the same checks and Undo.

Check that a blocked row offers at least one valid time when one exists within 7 days, and that course codes in clash messages match the timetable.

## Calendar conflicts and draft times

13 December 2026. Separate warning and suggestion banners split one decision across two surfaces. Group the busy item and available times in one panel. Keep the current time available, show the new draft time after selection and let the student undo before saving. Verify keyboard access, narrow and wide layouts, dark mode and the separate action that moves an existing study session.

### 19 Dec 2026, Spoken approval in calls

Use the last concrete proposal and the next spoken reply. Opening directions immediately or letting the model reconstruct a booking can act on the wrong choice. Read back one target, accept a short explicit confirmation, consume it once and report the browser result. Keep incomplete forms editable in chat. Check map timing, booking availability, refusal, replay, and saved cards after hangup.

### 19 Dec 2026, Library booking receipt in calls

Students need to check the room and time at a glance while talking. Use a compact receipt above the call controls after successful storage. A generic review button here would end the call and suggest another approval is needed. Retain the normal chat handoff on hangup. Verify the local demo disclosure, readable date and time, hidden captions, narrow phones and failure recovery.

### 19 Dec 2026, Rehearsing spoken and typed campus requests

Keep spoken approval before the map opens. Resolve named starts and destinations separately, and use the map path for spoken directions. Identify unavailable rooms before proposing one specific alternative. A keyword match about network setup cannot establish a password. Verify these cases against the actual handbook snapshot, room inventory and map, plus the submitted club quantities and unresolved quiz date.

### 19 Dec 2026, Desktop call readability

A larger avatar alone would squeeze captions on laptop screens. Keep the mascot and status beside the active transcript on desktop and reserve the lower area for one current proposal or outcome. Use a secondary exit to chat that names the hangup. Show the approval cue only when the live client accepts a reply. Verify desktop caption sizes, interruption and cancellation, controls with captions off, route handoff, booking, and compact screen recovery.

## 19 December 2026, Campus map controls

A student previewing a route from A1 to A3 can start GPS from the route panel. A second location button cannot recenter until a position exists. Show it only with a usable marker during navigation and keep it available when browsing. Keep north visible only when the map rotates. Use the available map width to combine toolbar rows, retaining larger targets on phones. Verify preview, live follow, zoom, reset, steps and full screen at phone and desktop sizes.
### 19 Dec 2026, live multi-place checks

A real provider response put the library in the wrong building, and a lunch comparison became a gap planner with no location controls. Use the same local directory for tool lookups and named landmarks. Keep comparisons separate from schedule feasibility. Read visible gap option destinations as well as answer text without altering the calculated plan. Check actual model ids, the opened panorama title, and the walking destination independently.

### 19 Dec 2026, Viewing campus tools during a call

This supersedes the earlier confirmation requirement for opening a map. An explicit viewing request opens the requested screen directly. For a named walking route, keep both endpoints in the first frame and defer individual turns until requested. A place lookup alone may still focus that place. Voice controls operate the same enabled viewing buttons as the student. Only the active tool exposes its controls. Never use arbitrary selectors or include permissions, submissions or saved changes. Booking, cancelling and saving still require confirmation.

### 19 Dec 2026, Live startup and spoken goodbye

Keep availability and microphone permission checks before token issuance to protect call quota. Bound the initial check and allow retry. Load capture code while opening the microphone. Let Live interpret the conversation and request end_call for a clear sign-off or hangup request across languages. Keyword matches would miss indirect requests and misread quotations. Require a student transcript and completed turn. Wait for the last playback buffer, cancel dismissal on interruption or further speech, then release the microphone and return the transcript to chat. Check with delayed audio setup, split captions, interrupted playback and ordinary schedule questions.

### 19 Dec 2026, Context across Live tasks

Use the Live conversation to interpret references, language changes and corrections. Give the model structured draft, search and selection tools so it does not have to invent a second natural-language command for a keyword parser. Offer earlier messages from the active conversation only on demand, as redacted data. Use exact requested venue times unless setup is requested. Preserve demo sources and all policy checks. Keep independent proposals available for review, but authorize only one identified proposal after a fresh spoken confirmation. Verify edits, unknown recipients, non-first room choice, cancellation, stale approvals, schedule scope and multiple pending actions.

### 2026-12-19 Live assignment planning

Use the current demo snapshot and the checked goal scheduler. Asking for hours first stalls students who have no estimate. A single starter block also hides any remaining workload. Prefer a revisable estimate with its basis, the verified due time, concrete blocks and any uncovered minutes. Accept a new assignment announcement alone, preserve explicit durations on follow-up, distinguish additions from due order, ask when identity is ambiguous and save only after confirmation.

## Voice Call campus panoramas, 20 Dec 2026

Keep the active Voice Call in a right column beside the rotating photo for students exploring campus on desktop. A full-screen replacement hides captions and booking proposals. The map's minimized pill alone would also remove captions. Reuse the call shell so microphone, captions and ending the call stay available. Stack controls below the photo on narrow screens. Verify every photo action, reduced motion, hand control, return to the same call and confirmation of the selected booking.

## Shared Voice Call workspace, 20 Dec 2026

The dedicated phone column hid the conversation and duplicated workspace layout. Use the map tool's split and narrow-screen cover with the existing Chat, transcript and minimized call controls. Keep the call mounted outside tool switches. Check a single socket and microphone across tour, timetable, map and Chat, retained mute state and history, and the selected booking after a photo preview.

## Calendar overdue reminders, 20 Dec 2026

A full red list crowded out the week just after saving a plan. A count alone would hide the task. Show one compact row with the assignment title and open its details directly. If several items are overdue, show the true count and let the student expand all items. Check keyboard access, long titles, phone widths and the empty state.

Record the demo student's four completed exercises in the fictional source so the calendar, Moodle demo and Live agree. Keep the original deadlines, the unfinished vocabulary quiz and the upcoming presentation. Do not modify browser submissions or hide later missed deadlines.

### 20 Dec 2026, Live rehearsal follow-ups

Use the verified Moodle estimate for conversational scheduling and return saved study times for room lookup. Prefer re-reading an interrupted offer over restarting the search. Require new consent after readback. Check a spoken revision, background chatter, fixed slots and replay. Ordinary voice interruptions should leave the transcript without a text generation failure.

## Walking close-up, 20 Dec 2026

Students following a call need to recognize both buildings and see each bend. A static overview hides turns. Keep it as the default, then follow a single marker north-up on Steps or Replay, yielding to gestures. Use dashed building links for orientation only. Check both building centers, unchanged path distance, readable moving steps, Overview and reduced motion. Keep the call audio clear without additional sounds.
