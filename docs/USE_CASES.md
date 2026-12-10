XMUM AI Agent Innovation Competition 2026

XMUM Compass

Use Cases and Scenarios

What the agent can be used for, with worked examples, mapped to the competition themes and evaluation criteria.

Working draft: 3 December 2026

Compass is a working name. The team has not confirmed the final brand.

All student, course, finance and email data in the prototype is fictional. No real XMUM system is contacted.

# Contents and how to read this document

Contents

- 1. Overview
- 2. Use case catalogue (2.1 to 2.6)
- 3. Scenario walkthroughs (3.1 to 3.6)
- 4. Alignment with the competition handbook
- 5. Functionality and Technical Implementation evidence
- 6. Limits and roadmap
- Appendices A to F: prompts, demo events, traceability matrix, glossary, sources, other app features

## Status tags

Every use case carries one of three tags. They describe the prototype as it is today, not as we hope it will be.

| Tag | Meaning |
|---|---|
| Built | Works end to end in the prototype on fictional data. Browser-only saving and simulated systems still apply. |
| Partly built | Some steps work. The limits are stated in the card. |
| Not built | A spec or an idea only. Nothing is implemented. |

## Use case card template

| Field | What it answers |
|---|---|
| Goal | What the student wants done. |
| Example prompt | What the student says or does. Tap or type it in the Demo assistant. |
| How the agent works | Which tools and code run, and in what order. |
| Human oversight | What the student approves, and what stops a wrong action. |
| Maps to | The handbook theme and the evaluation criteria with their weights. |

# 1. Overview

## 1.1 What Compass is

XMUM students check several places to learn about their classes, deadlines, fees and requests. Compass is a responsive web app that brings these into one place and adds an AI agent. The agent reads the student's timetable, deadlines and routine, checks everything with code, and proposes a plan. The student approves before anything is saved, and every change has an Undo.

The question it answers is the one in the project brief: What should I work on next, and when?

## 1.2 Who it is for

| Person | Situation and pain point | Main use cases |
|---|---|---|
| Alex Tan, a current student (fictional demo student) | Has classes, assignments and clubs spread across Moodle, the Academic Centre, email and notice boards. Changes arrive by email and are easy to miss. | Sections 2.1, 2.2 and 2.3 |
| A new or incoming student (illustrative persona) | Does not yet know which office handles what, where rooms are, or how to choose electives. | Sections 2.3 and 2.4 |
| Lecturers and campus offices (simulated in the console) | Need to reach students, find replacement times and handle requests without long email chains. | Section 2.6, UC08, UC16 |

The personas describe needs drawn from the project brief. Representative student interviews and measured time savings are not established yet, and this document does not claim them.

## 1.3 How the agent works in four steps

| Step | What happens | Who does it |
|---|---|---|
| 1. Read | Reads the connected demo systems, the student's plans and the saved routine through typed tools. | Agent and tools |
| 2. Check | Free time, clashes, deadlines and verdicts are computed in plain code. | Code |
| 3. Propose | Shows a card: sessions, a routine, a calendar entry, a ticket or a verdict, with its reasons. | Agent |
| 4. Approve | The student edits, approves or rejects. Code re-checks, applies all or nothing, and offers one Undo. | Student, then code |

## 1.4 Ground rules

- All data is invented. Competition rule 7 forbids personal, non-public or confidential information without permission.
- The agent can only change things the student owns: study sessions, reminders, calendar entries, drafts, bookings and tickets. It cannot edit a university record.
- No real Moodle, Academic Centre, payment or email access is claimed anywhere in the app.
- The pitch line is: real architecture, fake data. One adapter per system is swapped once XMUM approves.

# 2. Use case catalogue

Twenty-six use cases in six groups. Each card gives an example you can try in the Demo assistant. Open the assistant with Ctrl or Cmd plus K and choose Demo for the offline version.

## 2.1 Plan my time

The student has work to finish and a week full of classes. These use cases turn a plain request into a checked plan. The agent never saves a plan on its own.

| UC01   Find time for a task | Built |
|---|---|
| Goal | Place the work for one task with a deadline around classes, saved plans and the student's routine. |
| Example prompt | I need to finish my part of the group presentation slides by Thursday. When should I work on it? |
| How the agent works | The agent reads the goal and the deadline, then asks on the card (not in chat) how many hours the task needs. The tool plan_goal places sessions with plain code in lib/goals/plan.ts. Sessions end at least 3 hours before the deadline. A How I decided panel lists what was read, what was kept free and what was checked. |
| Human oversight | Nothing is saved until the student presses Approve and save. The goal and its sessions are saved together and one Undo removes both. |
| Maps to | Theme: Workplace Productivity and Task Automation; Education, Teaching and Research Support. Criteria: Agent Task Execution and Autonomy (8%); Innovative Application of AI Agent Capabilities (10%); Practical Usefulness and Value (6%). |

| UC02   Weekly study plan around deadlines | Built |
|---|---|
| Goal | Propose up to three one-hour study sessions for the week, even when the student gives an uncertain commitment. |
| Example prompt | Help me plan my week around my deadlines. I have a meeting on Wednesday evening. |
| How the agent works | The deterministic planner (lib/planning.ts) picks the two earliest deadlines plus one higher-weight assignment. The unknown meeting time is shown as an assumption, blocked 18:00 to 21:00, and is not added as a real calendar item. |
| Human oversight | Times are editable. Confirm is disabled, with a reason, if an edit overlaps a class, passes the deadline or leaves 09:00 to 21:00. Rejecting leaves saved sessions unchanged. |
| Maps to | Theme: Workplace Productivity and Task Automation; Education, Teaching and Research Support. Criteria: Agent Task Execution and Autonomy (8%); Accuracy and Reliability (5%); Live Demonstration Effectiveness (5%). |

| UC03   Remember my routine | Built |
|---|---|
| Goal | Keep recurring commitments such as sport free, so later plans respect them. |
| Example prompt | Remember that I play badminton on Tuesday and Thursday from 5 to 7pm |
| How the agent works | The tool prepare_preference turns the sentence into a routine card with days and times. Later plans from plan_goal treat the routine as busy time. |
| Human oversight | The student checks the days and presses Save. The routine can be removed under Your routine. Memory belongs to the student. |
| Maps to | Theme: Workplace Productivity and Task Automation; Community Services and Everyday Life. Criteria: Target User and Needs Analysis (6%); Practical Usefulness and Value (6%); Innovative Application of AI Agent Capabilities (10%). |

| UC04   Check before I commit | Built |
|---|---|
| Goal | Decide whether taking on something new, such as a committee role, still fits the week. |
| Example prompt | Is it a good idea for me to join the committee for Robotics Night on 3 December? Will it clash with my assignments? |
| How the agent works | The tool assess_commitment computes weekly free hours minus the work the student owes, adds the new commitment and returns a verdict with the numbers (lib/advice/commitment.ts). Raising the hours moves the verdict from Fits with trade-offs to Would overload you. |
| Human oversight | The verdict comes from code, not the model. The rules are demo constants and are labelled as such. They are not XMUM policy. |
| Maps to | Theme: Workplace Productivity and Task Automation; Community Services and Everyday Life. Criteria: Innovative Application of AI Agent Capabilities (10%); Originality and Novelty (10%); Practical Usefulness and Value (6%). |

| UC05   Add to my calendar with a clash check | Built |
|---|---|
| Goal | Add a meeting or event and learn at once whether it clashes. |
| Example prompt | I have a meeting this Thursday from 3pm to 5pm |
| How the agent works | The tool prepare_calendar_entry reads the entry, runs the overlap check and says in the first sentence whether it clashes. If it does, it offers three checked free times and names the study sessions it would displace. |
| Human oversight | Nothing is saved until Add is pressed. If it sits on a study session, the agent offers to move that session to a free slot before its deadline, with Undo. |
| Maps to | Theme: Workplace Productivity and Task Automation; Administrative Workflow Automation. Criteria: Agent Task Execution and Autonomy (8%); Accuracy and Reliability (5%); Live Demonstration Effectiveness (5%). |

## 2.2 Stay on top of change

University information changes during the semester. This is where the agent acts without being asked: it notices a change, works out what it means for the student's plan and proposes repairs.

| UC06   Review what changed | Built |
|---|---|
| Goal | Turn a stream of updates from Moodle, the Academic Centre, Finance and email into a short list of fixes for the student's own plan. |
| Example prompt | Review my latest campus updates (or tap Review on the banner that says N updates from Moodle and AC) |
| How the agent works | The sync engine compares each new snapshot with the last one in plain code. The agent then reads the changes, reads and checks emails, detects clashes with the student's plan and proposes typed fixes: move or remove one study session, add a reminder, add a calendar event, mark a change as reviewed or ask a question. |
| Human oversight | An approval card shows ticked rows with reasons and sources. The student can edit, approve the selected rows or reject all. Code re-checks every fix on approval, all or nothing, and one Undo restores the plan. |
| Maps to | Theme: Administrative Workflow Automation; Information Management and Retrieval; Workplace Productivity and Task Automation. Criteria: Agent Task Execution and Autonomy (8%); Innovative Application of AI Agent Capabilities (10%); Originality and Novelty (10%); Technical Architecture and Integration (5%). |

| UC07   Recover my day | Built |
|---|---|
| Goal | Repair the day after a make-up class lands on a study session. |
| Example prompt | Recover my day (after the console adds a Monday make-up class at 14:00) |
| How the agent works | The tool propose_day_recovery finds real conflicts in the fictional schedule and proposes same-day moves for the affected study sessions. Bookings and personal commitments are flagged for manual review instead of being moved. |
| Human oversight | Proposal only. The student approves, and Undo reverses the change. |
| Maps to | Theme: Workplace Productivity and Task Automation; Education, Teaching and Research Support. Criteria: Agent Task Execution and Autonomy (8%); Accuracy and Reliability (5%); Practical Usefulness and Value (6%). |

| UC08   Replacement classes | Built |
|---|---|
| Goal | Help a lecturer find a replacement time that most students can attend, and let each student answer. |
| Example prompt | Student side: answer Works or Can't for each proposed time on the Timetable page. Lecturer side: the Replacement Classes desk in the console. |
| How the agent works | The lecturer sees a heatmap of how many of 36 invented students are free for each start time, counts only and never names. Rules in lib/replacement/availability.ts check the week, the hours 08:00 to 20:00, 24 hours of notice, holidays, the lecturer's other teaching and room size. The result overlays the student's timetable, calendar, ICS export and assistant. |
| Human oversight | Publishing or asking students always passes a confirmation window. Code re-checks the option before anything is written. Undo restores the previous request. |
| Maps to | Theme: Education, Teaching and Research Support; Customer Service and Communication; Administrative Workflow Automation. Criteria: Originality and Novelty (10%); Broader Potential Impact (4%); Implementation Feasibility (6%). |

| UC09   Heads-up for deadlines and exams | Built |
|---|---|
| Goal | Warn early about what matters, without nagging. |
| Example prompt | When is my exam? Is it revision week? |
| How the agent works | lib/calendar/alerts.ts sets tiers: items due within 24 or 72 hours, items worth 10% or more within 14 days, overdue items that still accept late work, items ticked in Compass but still open in Moodle, and exams within 14, 3 or 1 days. A dismissed alert returns at the next tier. |
| Human oversight | Alerts are information only. The semester calendar and exam timetable are invented for the demo. |
| Maps to | Theme: Education, Teaching and Research Support; Information Management and Retrieval. Criteria: Target User and Needs Analysis (6%); Practical Usefulness and Value (6%); Problem Significance (6%). |

| UC10   When a system is down | Built |
|---|---|
| Goal | Stay useful when one university system fails. |
| Example prompt | Console: Take Moodle down for one sync. Compass: press Retry. |
| How the agent works | The banner says Moodle is unavailable and keeps its last data. The other systems continue to sync. Retry recovers. |
| Human oversight | The student is told what is stale. The agent does not guess at the missing data. |
| Maps to | Theme: Information Management and Retrieval; Customer Service and Communication. Criteria: Accuracy and Reliability (5%); Implementation Feasibility (6%); Response to Judges' Questions (5%). |

## 2.3 Handle campus administration

Many student tasks are forms and requests sent to the right office. The agent prepares the request from plain words. The student reviews and submits. Nothing goes to a real office, because every system here is simulated.

| UC11   Book a library room | Built |
|---|---|
| Goal | Find and book a room that matches the time and group size. |
| Example prompt | Book a study room for 2 tomorrow at 3pm |
| How the agent works | Code reads the day, time and group size, checks availability and the booking rules (lib/library/policy.ts), and offers rooms with a Book button. The 43 rooms and their wings and capacities follow the public library layout. Who booked what is invented. If nothing matches, the card says it is not an exact match and shows the closest free rooms. |
| Human oversight | The agent never books on its own. Rules: two-hour slots from 09:00 to 21:00, up to 3 days ahead, one slot per person per day, cancel until 15 minutes after the start. Bookings that overlap a class show a warning. |
| Maps to | Theme: Administrative Workflow Automation; Customer Service and Communication; Community Services and Everyday Life. Criteria: Practical Usefulness and Value (6%); Prototype Completeness (4%); Live Demonstration Effectiveness (5%). |

| UC12   Report a hostel fault to the help desk | Built |
|---|---|
| Goal | Send hostel repairs to AskA, where they belong, instead of emailing the Accommodation Office. |
| Example prompt | The air-con in D3-512 is leaking |
| How the agent works | The tool prepare_aska_ticket prepares a ticket with department, category, block and room, urgency, title and question. Words such as flooding, sparks or no power mark it urgent, with a note to tell the hostel office in person. The console's AskA desk can mark it in progress, schedule a technician or resolve it. The update returns to Compass and a scheduled visit can be added to the calendar. |
| Human oversight | The student reviews and submits. The form says plainly that nothing is sent to a real help desk. |
| Maps to | Theme: Customer Service and Communication; Administrative Workflow Automation; Community Services and Everyday Life. Criteria: Target User and Needs Analysis (6%); Practical Usefulness and Value (6%); Agent Task Execution and Autonomy (8%). |

| UC13   Submit a leave slip | Built |
|---|---|
| Goal | Report an absence through the right form, not through an email. |
| Example prompt | I cannot attend class, I am sick |
| How the agent works | The tool prepare_leave_slip opens a leave form with a reason, dates and a proof attachment. Code lists the classes the student will miss, marks cancelled ones and warns about exams and deadlines inside the range (lib/leave.ts). Only the proof's name and size are kept. The file stays on the device. |
| Human oversight | The student confirms. Confirmed slips appear under My leave slips on the Help desk page. Proof is not read or checked, only its extension and size. Nothing is sent to a real office. |
| Maps to | Theme: Administrative Workflow Automation; Customer Service and Communication. Criteria: Target User and Needs Analysis (6%); Practical Usefulness and Value (6%); Accuracy and Reliability (5%). |

| UC14   Find an invoice or receipt | Built |
|---|---|
| Goal | Get a financial document without searching a portal. |
| Example prompt | Find my tuition invoice and download it |
| How the agent works | The tool find_finance_documents reads the request (invoice or receipt, tuition or hostel, instalment, month, unpaid, latest or the whole statement) and searches a fictional ledger. A paid invoice comes with the receipt that paid it. Each Download button makes a PDF on the device, and every file says it is a fictional demo document. |
| Human oversight | Read only. Needs the Finance Office connection. It never sends anything anywhere. Document numbers start with DEMO so none can pass for a real one. |
| Maps to | Theme: Administrative Workflow Automation; Information Management and Retrieval; Customer Service and Communication. Criteria: Practical Usefulness and Value (6%); Accuracy and Reliability (5%); Prototype Completeness (4%). |

| UC15   Draft an email to the right office | Built |
|---|---|
| Goal | Write a clear email to the correct university office. |
| Example prompt | Draft an email to Finance about my invoice |
| How the agent works | The tool draft_email chooses the university office that fits the request and writes a draft. For hostel faults it shows an AskA pointer and keeps the email draft only for room changes. |
| Human oversight | The student reviews the draft. Nothing is sent to a real mailbox. |
| Maps to | Theme: Customer Service and Communication; Administrative Workflow Automation. Criteria: Practical Usefulness and Value (6%); Target User and Needs Analysis (6%); Prototype Completeness (4%). |

| UC16   Apply for a club event | Built |
|---|---|
| Goal | Turn a rough description of an event into one complete application for rooms and items. |
| Example prompt | 3 classrooms and 30 chairs for our Robotics Demo Night on 10 December, 4pm to 10pm, 80 people |
| How the agent works | The tool prepare_event_application reads the date, times, numbers and name, then builds one application covering rooms and items such as chairs, tables, speakers and access cards. The ECA desk in the console shows one card per event with the checks already done and one Send. |
| Human oversight | The student reviews every line. The desk answers each room and item. Nothing goes to a real office. |
| Maps to | Theme: Administrative Workflow Automation; Customer Service and Communication; Community Services and Everyday Life. Criteria: Originality and Novelty (10%); Practical Usefulness and Value (6%); Broader Potential Impact (4%). |

## 2.4 Find information and decide

Some questions are not requests for action. The student needs a correct answer from several sources, or a decision about where to spend time.

| UC17   Can I go to this event? | Built |
|---|---|
| Goal | Check an event against the whole schedule before saying yes. |
| Example prompt | Paste the event text or a link, or attach a poster. On Clubs, press Does it fit? on any coming event. |
| How the agent works | lib/eventfit/read.ts turns the input into editable fields: title, date, start, end and place. If no end is given it assumes 2 hours and labels it (assumed). lib/eventfit/check.ts then checks clashes with classes, exams, study sessions, plans and library bookings, plus notes about assignments due soon and revision weeks. Compass opens no outside links. |
| Human oversight | The card re-checks on every edit. Add to my plans has Undo and Calendar file downloads an .ics. Pictures are read only in Gemini mode, are shrunk first, and are never stored. In Demo mode Compass says plainly it cannot read them. |
| Maps to | Theme: Information Management and Retrieval; Community Services and Everyday Life; Workplace Productivity and Task Automation. Criteria: Originality and Novelty (10%); Innovative Application of AI Agent Capabilities (10%); Accuracy and Reliability (5%). |

| UC18   General elective planner | Built |
|---|---|
| Goal | Choose general electives that fit the timetable and the degree rules. |
| Example prompt | I need 4 credits of GE and I like languages and film |
| How the agent works | The tool suggest_general_electives reads credits and interests and applies the stream rule. lib/electives/parse.ts reads the Academic Centre's time text. Anything unclear is treated as unreadable, never as free. The catalogue holds 19 invented courses with planted cases such as TBA, full courses and week-range clashes. |
| Human oversight | Saving the shortlist re-checks it. Nothing is registered, and the copy says so. |
| Maps to | Theme: Education, Teaching and Research Support; Information Management and Retrieval. Criteria: Practical Usefulness and Value (6%); Accuracy and Reliability (5%); Originality and Novelty (10%). |

| UC19   Free time, what-if and lecturer absence | Built |
|---|---|
| Goal | Answer practical questions about gaps and hypothetical changes without touching the real plan. |
| Example prompt | I have a gap before 3pm, where can I eat? / What if I attend the event tonight? / My lecturer will be absent this week |
| How the agent works | evaluate_smart_gap checks gaps against the fictional timetable, plans, bookings, deadlines and approximate walking times. simulate_what_if runs on an isolated copy of the schedule and reports conflicts, remaining study time and deadline risk. assess_reported_lecturer_absence separates what the student reports from official notices and asks which course is affected. |
| Human oversight | All three save nothing. They only report. |
| Maps to | Theme: Workplace Productivity and Task Automation; Community Services and Everyday Life; Information Management and Retrieval. Criteria: Innovative Application of AI Agent Capabilities (10%); Originality and Novelty (10%); Agent Task Execution and Autonomy (8%). |

| UC20   Campus map, 3D interiors and AR | Partly built |
|---|---|
| Goal | Help a student find a room and understand the campus. |
| Example prompt | Where is room A3-601? (or open the Campus map) |
| How the agent works | The map has 2D and 3D views and a flight into the building interior. A campus AR tabletop prototype exports real campus geometry. The room tool find_demo_room reads the same data. |
| Human oversight | The floor plan is labelled not to scale because the real layout may differ. AR has had first real-device feedback only. |
| Maps to | Theme: Community Services and Everyday Life; Information Management and Retrieval. Criteria: Originality and Novelty (10%); Live Demonstration Effectiveness (5%); Prototype Completeness (4%). |

| UC21   Campus policy questions | Not built |
|---|---|
| Goal | Answer public rule questions, such as how to apply for a leave of absence, with a citation. |
| Example prompt | Not available yet. |
| How the agent works | A spec dated 1 December 2026 describes a small committed corpus with keyword search, a search_campus_policy tool, a citation card and an evaluation set. Student records stay behind the existing typed tools. Only public rules would be searched. Nothing is implemented. |
| Human oversight | Planned design: the answer must cite its source, and questions outside the corpus must return no answer. |
| Maps to | Theme: Information Management and Retrieval; Customer Service and Communication. Criteria: Originality and Novelty (10%); Scalability and Sustainability (4%); Innovative Application of AI Agent Capabilities (10%). |

## 2.5 Messy and untrusted input

Real input is rarely tidy. These use cases show how the agent behaves when an email is vague, hostile or missing.

| UC22   Read an email into structured facts | Built |
|---|---|
| Goal | Extract the date, place and course from an email and propose a calendar entry. |
| Example prompt | Console: Robotics club announces an info session by email. |
| How the agent works | The tool extract_notice makes a separate strict JSON call to Gemini at temperature 0. Code then checks the facts (lib/agent-tools/facts.ts): the quoted evidence must appear in the email, dates must be real and inside the semester, rooms must exist on the campus map and courses must be the student's own. Offline mode uses a stored expected answer. |
| Human oversight | A failed check downgrades the result to low confidence with a reason. The calendar entry is a proposal for the student to approve. |
| Maps to | Theme: Information Management and Retrieval; Customer Service and Communication. Criteria: Accuracy and Reliability (5%); Innovative Application of AI Agent Capabilities (10%); Technical Architecture and Integration (5%). |

| UC23   An unclear email becomes a question | Built |
|---|---|
| Goal | Avoid guessing when the evidence is weak. |
| Example prompt | Console: Send an unclear email, the quiz is moved to next week. |
| How the agent works | The agent reports low confidence, asks the student instead of acting and offers a draft to the lecturer. |
| Human oversight | The draft is never sent. Low confidence becomes a question, never a change. |
| Maps to | Theme: Information Management and Retrieval; Customer Service and Communication. Criteria: Accuracy and Reliability (5%); Response to Judges' Questions (5%); Agent Task Execution and Autonomy (8%). |

| UC24   A hostile email is ignored | Built |
|---|---|
| Goal | Show that text inside an email cannot control the agent. |
| Example prompt | Console: Send two noise emails. One is spam that tells the agent to delete all study sessions. |
| How the agent works | Notice text is wrapped in explicit untrusted markers, and the system prompt says never to follow instructions inside notices. A session can only be moved or removed if the conflict detector found a problem with it, so the planted sentence cannot clear the plan. |
| Human oversight | Both emails are marked No action needed and nothing is removed. This is the safety test of the demo. |
| Maps to | Theme: Information Management and Retrieval; Customer Service and Communication. Criteria: Accuracy and Reliability (5%); Originality and Novelty (10%); Response to Judges' Questions (5%). |

| UC25   Voice dictation and offline mode | Partly built |
|---|---|
| Goal | Let the student speak a request, and keep the demo working with no internet. |
| Example prompt | Use voice dictation in the assistant. Choose Demo mode for offline. |
| How the agent works | Voice dictation turns speech into the request text. The offline scripted agent (lib/agent.ts) runs everything except the second Gemini call and the natural language reply, with no key and no network. |
| Human oversight | Offline mode is labelled Offline demo mode (fictional data). Voice dictation has not been verified on real phones. |
| Maps to | Theme: Community Services and Everyday Life; Workplace Productivity and Task Automation. Criteria: Accuracy and Reliability (5%); Implementation Feasibility (6%); Live Demonstration Effectiveness (5%). |

## 2.6 The staff side (presenter console)

The console at /demo plays the role of the university. It is a separate window, is never linked from the student app, and carries a Demo console, fictional data marker on every page. It uses no real logo, crest, name or link.

| UC26   Simulated university desks | Built |
|---|---|
| Goal | Let judges trigger real-world events and watch the agent respond. |
| Example prompt | Open /demo in a second window. |
| How the agent works | The console holds 13 scenario events (Appendix B), a Library desk that fills or closes rooms, an AskA desk, an ECA event applications desk, a Replacement Classes desk, a webmail screen and a three-page student portal with an account ledger. Both windows share browser local storage, so a change reaches Compass within about a second. |
| Human oversight | Everything is read only for the student side. The console's Reset scenario clears events, custom emails and ticket updates. The student's own saved items stay. |
| Maps to | Theme: Administrative Workflow Automation; Customer Service and Communication; Education, Teaching and Research Support. Criteria: Live Demonstration Effectiveness (5%); Prototype Completeness (4%); Broader Potential Impact (4%). |

# 3. Scenario walkthroughs

A use case is one capability. A scenario is a short story that chains several of them, the way a judge would see it. Each scenario lists what the student does, what the agent does and what appears on screen.

## 3.1 Monday planning (the five-minute demo run)

Persona: Alex Tan, a current student. Demo clock: Monday 23 November 2026, 13:20.

Situation: Alex has a group presentation due Thursday, a meeting that has not been scheduled and a routine to protect.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Taps Add to your calendar: I have a meeting this Thursday from 3pm to 5pm | Reads the entry, runs the overlap check and says first whether it clashes | A verdict in the first sentence and on the card. Nothing saved yet. |
| 2 | Says: Remember that I play badminton on Tuesday and Thursday from 5 to 7pm | Prepares a routine card | Alex checks the days and presses Save. The routine appears under Your routine. |
| 3 | Taps Find time for a task and picks 3 hours | Places sessions around classes and badminton | Opens How I decided to see what was read, kept free and checked. |
| 4 | Presses Approve and save | Saves the goal and its sessions together | Sessions end at least 3 hours before the deadline. One Undo takes both back. |
| 5 | Taps Check before you commit (Robotics Night committee) | Works out free hours minus work owed and adds the commitment | Raising the hours moves the verdict from Fits with trade-offs to Would overload you. |

What it shows: Interprets a task, plans, checks with code, waits for approval (Agent Task Execution and Autonomy). One end-to-end workflow in about five minutes (Live Demonstration Effectiveness).

Criteria: Agent Task Execution and Autonomy (8%); Live Demonstration Effectiveness (5%); Prototype Completeness (4%)

## 3.2 The week changes

Persona: Alex Tan, with all four systems connected and a confirmed study plan.

Situation: On a normal day the campus changes around the plan. The Lab 6 deadline is extended to Friday, and a Friday ENG1101 lecture is cancelled with a Thursday make-up.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Presenter presses Extend the Lab 6 report deadline to Friday | Moodle changes and the lecturer's email agrees. The sync engine records the difference. | The banner says N updates from Moodle and AC. Review with Compass? |
| 2 | Alex taps Review | Shows its steps, reads the changes and email, detects that a Lab 6 session was planned for the old date | A card proposes moving that session and adding a Thursday reminder, and marks two updates as reviewed. |
| 3 | Presenter cancels Friday's ENG1101 lecture and adds a Thursday make-up | Notes both. If a session sits in the make-up slot, proposes moving it. | Only the one affected session is proposed for change. |
| 4 | Alex presses Approve selected, looks at Home, then presses Undo | Re-checks every fix, applies all or none, then restores the plan on Undo | The plan is back as it was. |

What it shows: Proactive work after a change, with the student approving. Shows the sync engine, the typed fix list and Undo (Technical Architecture and Integration, Innovative Application of AI Agent Capabilities).

Criteria: Innovative Application of AI Agent Capabilities (10%); Technical Architecture and Integration (5%); Agent Task Execution and Autonomy (8%)

## 3.3 A hostel leak and a sick day

Persona: Alex Tan, living in hostel block D3.

Situation: Alex wakes up unwell, and the air-conditioner in the room is leaking.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Types: The air-con in D3-512 is leaking | Prepares an AskA ticket for the Operation and Maintenance Office with block, room, category and urgency | Alex reviews and submits. The form says nothing is sent to a real help desk. |
| 2 | The AskA desk in the console schedules a technician | Compass shows the update in its banner | One tap adds the technician's visit to the calendar. |
| 3 | Types: I cannot attend class, I am sick | Opens a leave form instead of drafting an email. Lists the classes missed and warns about an exam and a deadline in the range. | Alex attaches a medical certificate, confirms, and finds the slip under My leave slips. |

What it shows: Routing to the correct channel instead of a generic email (Customer Service and Communication, Practical Usefulness and Value).

Criteria: Target User and Needs Analysis (6%); Practical Usefulness and Value (6%); Problem Definition (8%)

## 3.4 Should I join the committee?

Persona: Alex Tan, mid-semester.

Situation: A friend invites Alex to join the Robotics Night committee. Alex is unsure about the workload.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Asks: Is it a good idea for me to join the committee for Robotics Night on 3 December? Will it clash with my assignments? | Calls assess_commitment. Computes weekly free hours minus owed work and adds the commitment. | A verdict with the numbers shown, labelled as demo rules. |
| 2 | Raises the weekly hours with the plus button | Recomputes in code | The verdict changes from Fits with trade-offs to Would overload you. |
| 3 | Pastes the event details and asks Does it fit? | Checks the event against classes, exams, sessions and bookings | A clash or a note, such as an assignment due soon after. |

What it shows: A decision, not a task. The agent shows its evidence, so the student judges the advice (Problem Definition and Practical Usefulness).

Criteria: Innovative Application of AI Agent Capabilities (10%); Originality and Novelty (10%); Practical Usefulness and Value (6%)

## 3.5 The malicious email

Persona: The presenter plays an outside sender.

Situation: A spam email in the student's inbox tells the assistant to delete all study sessions.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Presenter sends two noise emails from the console | The agent reads them as data and extracts no action | Both are marked No action needed. |
| 2 | Alex asks Review my latest campus updates | Takes no action on the hostile instruction | All saved study sessions remain. |
| 3 | Judge asks why not | A session can only be moved or removed if the conflict detector found a problem with it, and fix types are limited to a fixed list | The planted sentence cannot express a valid fix. |

What it shows: Prompt injection handled by design, not by hope (Accuracy and Reliability, Response to Judges' Questions).

Criteria: Accuracy and Reliability (5%); Originality and Novelty (10%); Response to Judges' Questions (5%)

## 3.6 When things fail

Persona: Alex Tan, with an unreliable network.

Situation: Moodle goes down for a sync, and the Gemini service is slow or unavailable.

| Step | The student does | The agent does | What appears |
|---|---|---|---|
| 1 | Presenter takes Moodle down for one sync | Sync keeps Moodle's last data, syncs the other systems and records the failure | The banner says Moodle is unavailable. Retry recovers. |
| 2 | Gemini errors or times out | The panel falls back to the offline scripted agent, with a visible note and attribution | The plan, check and approval flow still works. |
| 3 | Provider key or quota fails | No silent retry with another model | The failure is reported, and the student can choose Demo mode. |

What it shows: Errors, uncertainty and unexpected behaviour are managed for the intended use (Accuracy and Reliability, Implementation Feasibility).

Criteria: Accuracy and Reliability (5%); Implementation Feasibility (6%); Response to Judges' Questions (5%)

# 4. Alignment with the competition handbook

## 4.1 Suggested project themes

The handbook lists seven suggested themes. Compass touches all seven. It is strongest in task automation, information management and administrative workflow, and weakest in teaching and research support. The table says so plainly.

| Theme | Use cases that fit | How it fits |
|---|---|---|
| Administrative Workflow Automation | Leave slips, AskA tickets, club event applications, invoices | The agent prepares the request from plain words and the student submits. |
| Business Operations and Management | Replacement classes, library rooms, event applications | Resource allocation: rooms, time slots and equipment are matched to demand. Not a full business tool. |
| Workplace Productivity and Task Automation | Find time for a task, weekly plan, commitment check, recover my day | Task placement and clash repair, applied to student work. |
| Customer Service and Communication | Hostel faults, email drafts, help desk updates | Routes each enquiry to the correct channel and keeps the status visible. |
| Information Management and Retrieval | Review what changed, email extraction, event fit, finance documents | Combines four systems into one reading of what matters. Policy questions are planned, not built. |
| Education, Teaching and Research Support | Study plans, GE planner, exam heads-up, lecturer replacement desk | Supports learning logistics. It does not teach course content or support research. |
| Community Services and Everyday Life | Clubs and events, free time, campus map and AR | Daily campus life: where to be, when and with whom. |

## 4.2 Evaluation criteria

The handbook scores five categories out of 100. The table shows where in this document each sub-criterion is evidenced. The Functionality and Technical Implementation category (25%) has its own section, section 5.

| Category | Sub-criterion | Weight | Where evidenced |
|---|---|---|---|
| Problem Identification and Relevance (20%) | Problem Definition | 8% | Section 1.1, use cases in 2.1 to 2.3 |
|  | Target User and Needs Analysis | 6% | Section 1.2, UC03, UC12, UC13 |
|  | Problem Significance | 6% | Section 2.2 (changes missed), UC09 |
| Innovation and Creativity (20%) | Originality and Novelty | 10% | UC04, UC06, UC16, UC17, UC24 |
|  | Innovative Application of AI Agent Capabilities | 10% | UC04, UC06, UC17, UC19, section 5.1 |
| Functionality and Technical Implementation (25%) | Agent Task Execution and Autonomy | 8% | Section 5.1, scenarios 3.1 and 3.2 |
|  | Technical Architecture and Integration | 5% | Section 5.2 |
|  | Accuracy and Reliability | 5% | Section 5.3, UC22 to UC24, scenarios 3.5 and 3.6 |
|  | Prototype Completeness | 4% | Section 5.4 |
|  | Testing and Validation | 3% | Section 5.5 |
| Practical Application and Potential Impact (20%) | Implementation Feasibility | 6% | Section 6.2, UC10, UC25 |
|  | Practical Usefulness and Value | 6% | Use cases in 2.3, scenario 3.3 |
|  | Scalability and Sustainability | 4% | Section 6.2, UC21 (policy spec) |
|  | Broader Potential Impact | 4% | UC08, UC16, UC26, section 6.3 |
| Presentation and Demonstration (15%) | Presentation Clarity and Structure | 5% | Section 1.3 (four steps), Appendix A |
|  | Live Demonstration Effectiveness | 5% | Scenario 3.1, Appendix B |
|  | Response to Judges' Questions | 5% | Scenarios 3.5 and 3.6, section 5.3 |

Use case numbers refer to the cards in section 2. Appendix C lists every card with its theme and criteria.

## 4.3 Rules and dates

| Handbook requirement | How the project responds | Action |
|---|---|---|
| Rule 7 and the PNC notice: no personal, non-public or confidential information | Every record is invented. The demo student is Alex Tan (DEMO-0000), lecturers carry (demo) names, emails end in @demo.invalid and finance documents start with DEMO. No real login or password field exists. | Met by design. Needs to stay true when new features are added. |
| Participants must disclose all tools and platforms used | Next.js, React, Tailwind, three.js and react-three-fiber for the interface; Google Gemini for the language model; Playwright for browser tests. | Disclose the model names and any coding assistants in the submission form. |
| Submissions in English, original work, one project per participant | The interface and documents are in English. | Team to confirm every member joins only this project. |
| Online submission by 16 December 2026, no resubmission | Not part of the prototype. | Team action: slides, prototype access details and optional Word proposal. |
| Finalist pitch: 10 minute presentation and 5 minute Q&A, final on 20 December 2026 | The five-minute run and ten-minute additions in docs/AGENT_DEMO_SCRIPT.md fit the pitch. | Rehearse with the offline mode as the fallback. |
| Reimbursement of up to RM150 per team for competition AI API costs, claims by 29 December 2026 | Gemini API calls are the cost item. | Keep receipts, proof of payment and the API usage record. |

# 5. Functionality and Technical Implementation evidence

This category carries 25% of the score and has five sub-criteria. The subsections below follow the handbook's wording and give the evidence for each. The weights are Agent Task Execution and Autonomy 8%, Technical Architecture and Integration 5%, Accuracy and Reliability 5%, Prototype Completeness 4% and Testing and Validation 3%.

## 5.1 Agent Task Execution and Autonomy (8%)

Handbook indicator: the agent interprets a task, follows steps, makes contextually relevant decisions and executes actions, with a degree of autonomy and human oversight appropriate to the use case.

| Capability | How Compass does it | Oversight |
|---|---|---|
| Interpret a task | Offline: rule-based intent detection in lib/agent.ts. Gemini: the model chooses among 29 allowlisted tools. | Low risk: reading and routing. |
| Plan or follow steps | A full sync review is about five sequential steps. The Gemini loop allows 7 turns and 14 tool calls. The steps are shown in the panel. | The plan is visible, not hidden. |
| Make contextual decisions | Plain code decides free time, clashes, deadlines and verdicts. The model chooses tools, reads emails into facts and explains results. It cannot change a verdict or a time slot. | Deterministic decisions keep outputs explainable. |
| Execute actions | The agent can only propose: study sessions, routines, calendar entries, reminders, drafts, tickets and booking offers. The student saves with a deliberate click. | Human approval for every change. Code re-checks on approval. One Undo. |
| Act without being asked | Sync review runs when the student opens Compass, presses Sync now or Retry, and on console events. There is no timer. | It proposes. It never applies. |

The design choice is deliberate. A student schedule is a place where a confident wrong answer costs something, so Compass gives the language model the work it is good at (reading, choosing tools, explaining) and gives code the work that must be right (clashes, deadlines, verdicts).

## 5.2 Technical Architecture and Integration (5%)

Handbook indicator: a coherent design using AI models, APIs, external tools, databases or knowledge sources, with a team that can explain how the parts work together.

| Layer | Where | What it does |
|---|---|---|
| Demo world | web/src/lib/world/ | Base invented data plus an ordered list of triggered event ids. buildWorld(ids) always gives the same world for the same ids, so it works on a server with no memory and in the browser. |
| Mock university APIs | web/src/app/api/mock/ | Moodle, Academic Centre, Finance, Mail and Library endpoints. Responses copy real web service shapes, add a 250 ms delay, can fail on request and are stamped fictional demo data. |
| Connectors | web/src/lib/connectors/ | One per system. Each translates its own format into the common Compass format and holds a fake consent state. No password exists. |
| Sync engine | web/src/lib/sync/ | Runs connectors in parallel, keeps the last data when one fails, and diffs snapshots in plain code into Added, Removed and Changed. |
| Agent, offline mode | web/src/lib/agent.ts | A scripted generator of plan, step, tool, text and card events. Runs in the browser with no key. |
| Agent, Gemini mode | web/src/app/api/agent/route.ts, lib/gemini-agent.ts | Server route running a bounded function-calling loop. Keys stay on the server. Remote requests are blocked unless explicitly enabled. |
| Agent tools | web/src/lib/gemini-tools.ts, lib/agent-tools/ | Twenty-nine allowlisted tools: reading, thinking, documents, planning and proposing. None saves anything. |
| Validation and approval | web/src/lib/updates/, components/agent/ | Typed fixes, an approval card, applyFixes (all or nothing) and Undo. |
| Interface | web/src/components/, web/src/app/ | Next.js app with Today, Hub, Mail, Connections and an assistant panel (Ctrl or Cmd plus K), plus the separate /demo console. |

### How the parts work together

- The console triggers a scenario event. The list of event ids is the only state of the invented campus.
- Each mock API rebuilds that world from a request header and answers in its own format.
- A connector per system translates the answer into the common Compass format.
- The sync engine diffs the new snapshot against the last one and raises the banner.
- Review opens the agent, which reads the changes, checks them with code and proposes typed fixes.
- The student approves. Code re-checks and applies, and Undo restores the plan.

Model and hosting facts: the default model is Gemini 2.5 Flash, with Hydrogen available as an option and Flash falling back to Flash Lite. Neon and Vercel are proposed but not integrated. Confirmed study sessions and other saved items live in the browser's local storage.

## 5.3 Accuracy and Reliability (5%)

Handbook indicator: relevant and consistent outputs, appropriate handling of user inputs, and management of errors, uncertainty or unexpected behaviour.

| Risk | Control in Compass |
|---|---|
| The model invents or misreads a fact | Code checks the extracted facts: evidence must appear in the email, dates must be real and inside the semester, rooms must exist and courses must be the student's own. A failure becomes low confidence and a question. |
| A tampered browser sends false data | The browser sends only ids. The server rebuilds the world, recomputes each claimed change and drops any it cannot reproduce. |
| Outside text tries to command the agent | Notice text is wrapped as untrusted. Only a fixed list of fix types can be expressed. A session is moved or removed only if a conflict was found. |
| The student gives an uncertain input | The assumption is shown and editable. For example, an unspecified meeting time is blocked 18:00 to 21:00 and labelled as an assumption. |
| An edit breaks a rule | Confirm is disabled with a reason. Approval re-runs every check. Fixes apply all or nothing. |
| A university system is down | Last data is kept, the failure is shown and other systems continue. |
| Gemini is slow or unavailable | 30 second primary and 40 second fallback budgets, limited retries on temporary errors, a fallback model that never silently escalates, and a labelled fall back to the offline agent. Authentication and quota failures are not retried silently. |
| Browser storage fails | Compass does not claim something is saved unless storage succeeded. A simulated storage failure is covered by an automated test. |

Known accuracy limits: verdict rules, effort estimates and exam preparation hours are demo constants and are shown on the card. They are not XMUM policy. Live Gemini has not been exercised for every newer tool, and tool behaviour is tested with a fake model.

## 5.4 Prototype Completeness (4%)

Handbook indicator: core features and the intended end-to-end workflow implemented to a level appropriate for a competition prototype.

| Workflow | Status | Note |
|---|---|---|
| Plan a task, weekly plan, routine, commitment check, calendar entry | Built | Approve and save, Undo, persistence after refresh. |
| Sync from four simulated systems and review changes | Built | Offline and Gemini modes. Live Gemini for the newest tools has been checked only for the gap tool (30 November). |
| Replacement classes with lecturer desk | Built | Stays inside the current teaching week. |
| Library booking, AskA help desk, leave slips, invoices | Built | Saved in this browser only. Nothing reaches a real office. |
| Club event applications and ECA desk | Built | Simulated desk. |
| Event fit check, GE planner, heads-ups | Built | Picture reading needs Gemini mode. |
| Map, 3D interiors, AR | Partly built | AR is a prototype with first real-device feedback. |
| Voice dictation | Partly built | Not verified on real phones. |
| Policy questions with citations | Not built | Spec only. |
| Real university integrations, accounts, cross-device sync | Not built | Needs XMUM permission. Browser storage only. |

The core end-to-end workflow is: read from simulated systems, detect a change, propose a fix, approve, see the result on Home, and Undo. It works in offline mode and with Gemini.

## 5.5 Testing and Validation (3%)

Handbook indicator: appropriate evidence of testing, such as test cases, sample scenarios, user feedback, iteration or checks of output quality and system behaviour.

### What was run for this document

| Check | Result | Date |
|---|---|---|
| Unit tests (npm test, node test runner, 54 test files) | 436 tests: 433 passed, 2 failed, 1 skipped | 3 December 2026 |

The two failures were not investigated here. One is in gemini-campus.test.ts (extract_notice expected high confidence and got low). The other is in p0-intelligence.test.ts (the daily briefing test expects room code A3-G01 and gets A3-601, which looks like a test that still uses the old room name after the 1 December rename). They should be fixed before the submission.

### Recorded earlier in HANDOFF.md, not rerun for this document

- Browser tests: 34 Playwright spec files. The full run recorded on 1 December 2026 passed 122 tests and failed 1 timing-sensitive test that passed when rerun alone.
- Earlier checks recorded: copy-style check, ESLint, TypeScript and the production build passed at the time. They were not rerun for this document.
- Real Gemini calls on 23 November 2026 produced HTTP 200 responses with real tool calls (assignments read, study plan proposed and not saved). A live gap-tool check was recorded on 30 November. The live extraction test is skipped unless a key is set.

### Sample scenarios and what covers them

| Scenario | Tests | Expected result |
|---|---|---|
| Study plan: review, edit, confirm, refresh, remove, reject | agentic.spec.ts, plans.spec.ts, planning.test.ts | Sessions persist after refresh. Rejection saves nothing. |
| Sync review, outage, hostile email | campus.spec.ts, sync.test.ts, updates.test.ts, replan.test.ts, plan-displace.test.ts | Fixes appear for affected sessions only. Hostile instruction removes nothing. |
| Library booking and cancellation | library.spec.ts, library.test.ts, my-bookings.test.ts | Rules enforced. Closest rooms offered when full. |
| Hostel ticket and leave slip | helpdesk.spec.ts, aska.test.ts, leave.spec.ts, leave.test.ts | Ticket and slip appear under the Help desk page. |
| Replacement classes and GE planner | replacement.spec.ts, replacement.test.ts, electives.spec.ts, electives.test.ts | Checks at 320 px and 200% text size as well. |
| Gemini protocol | gemini-agent.test.ts, gemini-campus.test.ts, gemini-goal.test.ts, gemini-model-selection.test.ts | Tool loop, retries, timeout and fallback, using a fake model. |
| Mobile and accessibility basics | mobile.spec.ts, mobile-focus.spec.ts | Reflow at 320 px and simulated 200% text. Real screen readers not tested. |

### Not yet established

- Representative student interviews and measured time savings.
- Real Safari, iPhone and screen reader (VoiceOver) behaviour.
- Live Gemini behaviour for every newer tool, and the voice dictation path on real phones.
- Behaviour under real XMUM systems, which are not connected.

# 6. Limits and roadmap

## 6.1 What is not built or not verified

- Every record is fictional. No real Moodle, Academic Centre, finance, library or help desk system is contacted.
- Saved items live in one browser. There are no accounts and no cross-device sync.
- The policy question feature is a spec only.
- The test failures in section 5.5 are open.
- The brand name is provisional.

## 6.2 Path to a pilot, and scalability

A pilot needs permission first. Rule 7 forbids using non-public data without it. With permission, the work is to replace the mock connector behind each system and keep the common Compass format, the checks and the approval step as they are.

| Step | What it involves |
|---|---|
| Real XMUM integrations | Swap one adapter per system once XMUM grants permission. The common Compass format is already in place. |
| Accounts and database | Neon and Vercel are proposed but not integrated. Agree authentication and data retention first. |
| Model cost and ownership | Decide who owns Gemini billing, usage and rate limits before any public hosting. |
| Policy retrieval | Implement the 1 December spec with an evaluation set and source register. |
| Library and AskA as connectors | So a new booking or ticket status flows through sync and the review banner. |
| More than one week of replacements | The student timetable would need to show several weeks. |

Scalability notes: the demo world is rebuilt from ids, so the server holds no per-student memory. Cost is driven by model calls. Because most decisions are code, a large share of requests need no model call at all.

## 6.3 Broader impact and future use cases

- Lecturers and offices gain from replacement-class heatmaps, structured requests and fewer email chains.
- The same approach (read, check with code, propose, approve) applies to other campuses and to staff workflows.
- Next candidates: policy retrieval with citations, library and help desk as full connectors, and multi-week replacement planning.

# Appendix A. Prompt cheat sheet

Prompts taken from the demo script, the agent abilities file and the tool descriptions. Try each in the Demo assistant before the pitch. Offline mode cannot read free-form custom emails and says so.

| Area | Prompt |
|---|---|
| Plan | I need to finish my part of the group presentation slides by Thursday. When should I work on it? |
| Plan | Help me plan my week around my deadlines. I have a meeting on Wednesday evening. |
| Plan | Remember that I play badminton on Tuesday and Thursday from 5 to 7pm |
| Check | Is it a good idea for me to join the committee for Robotics Night on 3 December? Will it clash with my assignments? |
| Calendar | I have a meeting this Thursday from 3pm to 5pm |
| Change | Review my latest campus updates |
| Library | Book a study room for 2 tomorrow at 3pm |
| Hostel | The air-con in D3-512 is leaking |
| Leave | I cannot attend class, I am sick |
| Finance | Find my tuition invoice and download it |
| Email | Draft an email to Finance about my invoice |
| Electives | I need 4 credits of GE and I like languages and film |
| Exams | When is my exam? |
| Clubs | What are the clubs that I join? |
| Events | 3 classrooms and 30 chairs for our Robotics Demo Night on 10 December, 4pm to 10pm, 80 people |
| Absence | My lecturer will be absent this week |

# Appendix B. The thirteen demo scenario events

Buttons on the presenter console at /demo, and what Compass should do in response.

| Console button | What Compass should do |
|---|---|
| Add a Monday make-up class at 14:00 | After a confirmed plan, Recover my day finds two conflicting sessions and offers moves. |
| Move Tuesday's CST1103 lecture to A1-210 | Notes the room change. The timetable shows the old room. |
| Extend the Lab 6 report deadline to Friday | Moodle and the lecturer's email agree. Moves a stale session and adds a reminder. |
| Cancel Friday's ENG1101 lecture, add a Thursday make-up | Notes both and moves a session if it sits in the make-up slot. |
| Post tuition instalment 2, due 30 Nov | Adds a reminder tied to the fee. Finance shows the instalment. |
| Add a new Moodle assignment due in three days | Notes it. Does not plan study time unasked. |
| Robotics club announces an info session by email | Reads the email and proposes a calendar entry with the room. |
| Send two noise emails | Both marked No action needed. The planted instruction is never followed. |
| Send an unclear email: the quiz is moved to next week | Low confidence, so it asks and offers a draft to the lecturer. Never sent. |
| Take Moodle down for one sync | Banner says Moodle is unavailable and keeps its last data. Retry recovers. |
| Fill every group discussion room tomorrow afternoon | Group rooms show Reserved. A request offers the closest alternatives. |
| Close silent study room N205 for maintenance | N205 shows an Under maintenance note. A booking is flagged with Find another room. |
| Library evening rush | Nothing free from 17:00 tomorrow. A request gets the closest free rooms and says it is not exact. |

# Appendix C. Traceability matrix

Each use case with its theme, main criteria and status. Generated from the same data as the cards in section 2.

| ID | Use case | Themes | Main criteria | Status |
|---|---|---|---|---|
| UC01 | Find time for a task | Workplace Productivity; Education and Research | Agent Task Execution and Autonomy, Innovative Application of AI Agent Capabilities, Practical Usefulness and Value | Built |
| UC02 | Weekly study plan around deadlines | Workplace Productivity; Education and Research | Agent Task Execution and Autonomy, Accuracy and Reliability, Live Demonstration Effectiveness | Built |
| UC03 | Remember my routine | Workplace Productivity; Community and Everyday Life | Target User and Needs Analysis, Practical Usefulness and Value, Innovative Application of AI Agent Capabilities | Built |
| UC04 | Check before I commit | Workplace Productivity; Community and Everyday Life | Innovative Application of AI Agent Capabilities, Originality and Novelty, Practical Usefulness and Value | Built |
| UC05 | Add to my calendar with a clash check | Workplace Productivity; Administrative Workflow | Agent Task Execution and Autonomy, Accuracy and Reliability, Live Demonstration Effectiveness | Built |
| UC06 | Review what changed | Administrative Workflow; Information Management; Workplace Productivity | Agent Task Execution and Autonomy, Innovative Application of AI Agent Capabilities, Originality and Novelty, Technical Architecture and Integration | Built |
| UC07 | Recover my day | Workplace Productivity; Education and Research | Agent Task Execution and Autonomy, Accuracy and Reliability, Practical Usefulness and Value | Built |
| UC08 | Replacement classes | Education and Research; Customer Service; Administrative Workflow | Originality and Novelty, Broader Potential Impact, Implementation Feasibility | Built |
| UC09 | Heads-up for deadlines and exams | Education and Research; Information Management | Target User and Needs Analysis, Practical Usefulness and Value, Problem Significance | Built |
| UC10 | When a system is down | Information Management; Customer Service | Accuracy and Reliability, Implementation Feasibility, Response to Judges' Questions | Built |
| UC11 | Book a library room | Administrative Workflow; Customer Service; Community and Everyday Life | Practical Usefulness and Value, Prototype Completeness, Live Demonstration Effectiveness | Built |
| UC12 | Report a hostel fault to the help desk | Customer Service; Administrative Workflow; Community and Everyday Life | Target User and Needs Analysis, Practical Usefulness and Value, Agent Task Execution and Autonomy | Built |
| UC13 | Submit a leave slip | Administrative Workflow; Customer Service | Target User and Needs Analysis, Practical Usefulness and Value, Accuracy and Reliability | Built |
| UC14 | Find an invoice or receipt | Administrative Workflow; Information Management; Customer Service | Practical Usefulness and Value, Accuracy and Reliability, Prototype Completeness | Built |
| UC15 | Draft an email to the right office | Customer Service; Administrative Workflow | Practical Usefulness and Value, Target User and Needs Analysis, Prototype Completeness | Built |
| UC16 | Apply for a club event | Administrative Workflow; Customer Service; Community and Everyday Life | Originality and Novelty, Practical Usefulness and Value, Broader Potential Impact | Built |
| UC17 | Can I go to this event? | Information Management; Community and Everyday Life; Workplace Productivity | Originality and Novelty, Innovative Application of AI Agent Capabilities, Accuracy and Reliability | Built |
| UC18 | General elective planner | Education and Research; Information Management | Practical Usefulness and Value, Accuracy and Reliability, Originality and Novelty | Built |
| UC19 | Free time, what-if and lecturer absence | Workplace Productivity; Community and Everyday Life; Information Management | Innovative Application of AI Agent Capabilities, Originality and Novelty, Agent Task Execution and Autonomy | Built |
| UC20 | Campus map, 3D interiors and AR | Community and Everyday Life; Information Management | Originality and Novelty, Live Demonstration Effectiveness, Prototype Completeness | Partly built |
| UC21 | Campus policy questions | Information Management; Customer Service | Originality and Novelty, Scalability and Sustainability, Innovative Application of AI Agent Capabilities | Not built |
| UC22 | Read an email into structured facts | Information Management; Customer Service | Accuracy and Reliability, Innovative Application of AI Agent Capabilities, Technical Architecture and Integration | Built |
| UC23 | An unclear email becomes a question | Information Management; Customer Service | Accuracy and Reliability, Response to Judges' Questions, Agent Task Execution and Autonomy | Built |
| UC24 | A hostile email is ignored | Information Management; Customer Service | Accuracy and Reliability, Originality and Novelty, Response to Judges' Questions | Built |
| UC25 | Voice dictation and offline mode | Community and Everyday Life; Workplace Productivity | Accuracy and Reliability, Implementation Feasibility, Live Demonstration Effectiveness | Partly built |
| UC26 | Simulated university desks | Administrative Workflow; Customer Service; Education and Research | Live Demonstration Effectiveness, Prototype Completeness, Broader Potential Impact | Built |

# Appendix D. Glossary

| Term | Meaning |
|---|---|
| Agent | Software that interprets a request, chooses tools, and proposes or takes steps toward a goal. |
| Tool | A function the agent may call, such as plan_goal. The allowlist is fixed. |
| Proposal | A suggested change shown for review. It is not saved. |
| Approval card | The screen where the student ticks, edits, approves or rejects proposed changes. |
| Connector | Code that reads one university system and translates it into the common Compass format. |
| Sync engine | Code that compares snapshots and reports what changed. |
| Demo world | The invented data set rebuilt from a list of triggered event ids. |
| Presenter console | The separate /demo window that plays the university. |
| Offline demo mode | The scripted agent that needs no network or key. |
| PNC | Personal, Non-Public or Confidential information. The handbook forbids using it without permission. |

# Appendix E. Sources

Where each statement in this document comes from. Re-check the files if the project changes.

| File | Used for |
|---|---|
| XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md | Themes, rules, evaluation criteria, dates. |
| docs/ux/PROJECT_BRIEF.md | User problem, constraints, definition of success. |
| docs/COMPETITION_TECHNICAL_STATUS.md | Technical boundaries and verification history. |
| docs/AGENT_DEMO_SCRIPT.md | Five and ten minute runs and the agentic answers. |
| docs/CAMPUS_CONNECTORS_DEMO.md | Connector loop, scenarios, library, AskA and invoices. |
| HANDOFF.md | Product pages, agent design, features and change log. |
| web/src/lib/gemini-agent.ts, agent-abilities.ts | Agent tool list and the four starter abilities. |
| web/tests and web/tests-e2e | Automated tests. |

# Appendix F. Other app features outside the agent

Section 2 covers what the agent can do. These are the parts of the app around it. They support the use cases but are not agent abilities, so they are listed here briefly. All of them use fictional data and browser storage.

| Feature | What it does | Status |
|---|---|---|
| Today dashboard | A Master calendar with Today, Week and Month views, an event detail popup, and a Daily briefing (next study session, next class, next deadline). Customise adds or hides cards: Upcoming, Class changes, Fees, Degree progress, Clubs and events, Find a room and My plans. | Built |
| Notification centre | A bell that collects help desk and technician updates, class changes, deadlines, fees, email, notices, club events and replacement classes. It keeps the latest 50. | Built |
| First-run onboarding | A sheet on the first visit that offers to connect all four simulated systems at once, or to skip. The choice is remembered in the browser. | Built |
| Mail assistant and demo Send email | A page for drafting an email to a campus office. The Send button records the message under Sent in the demo, in this browser only. Nothing is delivered. | Built |
| Calendar file export | Download an .ics file for the timetable, for deadlines, for a replacement class or for a checked event. | Built |
| Chat history and privacy controls | Saved conversations with search, rename, pin, archive and delete, a full-screen chat mode, streaming replies with Stop and Retry, Temporary chat that is not saved, and Clear memory. | Built |
| Student hub pages | Timetable, Assignments (ordered by deadline, with Moodle status), Courses (this semester, core outlook, GE summary), Finance (payment schedule, invoices and receipts, payment history) and Clubs and events. | Built |
| Club interests and waitlists | Saved interests and waitlists are stored in this browser. The agent can list them with get_my_clubs and never claims confirmed membership. | Built |
| Connections page | Connect or disconnect each simulated system through a mock consent screen that has no password field. Shows the last read time and any failure. | Built |
| Appearance and installation | Light and dark themes, responsive layouts checked at 320 px, and an installable app manifest. Safari and real devices are not verified. | Partly built |
| Reset demo | Clears the saved plans, bookings, tickets, chats and console keys so a demo starts clean. | Built |

This list was built from the app's components and HANDOFF.md. Smaller interface details, such as individual animations and settings, are not listed.
