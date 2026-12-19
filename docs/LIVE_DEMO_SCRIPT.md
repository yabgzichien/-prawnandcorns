# XMUM Compass: Competition Live Demo Script and Controls Guide

**Competition format:** 10-minute presentation + 5-minute Q&A ([XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md](file:///Users/yang/Project/XMUMAI_Comp/prawnsandcorns/XMUM_AI_Agent_Innovation_Competition_2026_Handbook.md)).
**Recommended live demo duration:** **4.5 to 5 minutes** (from 2:00 to 6:45 in your 10-minute pitch), leaving 2 minutes before for the problem statement and 3+ minutes after for technical architecture, testing, and campus rollout.
**Data disclosure:** All student, timetable, assignment, fee, and email records are fictional demo data. Public university Q&A comes from logged-out public XMUM pages and handbooks.

---

## 1. Pre-Stage Setup Checklist (Before Timer Starts)

1. **Two-device setup (recommended so you never alt-tab):**
   - **Laptop (on projector):** Open XMUM Compass (`/`). If demonstrating onboarding from the start, use a fresh browser profile or click **Reset demo** beforehand so the welcome sheet opens on `/`.
   - **Teammate's phone (control deck):** Open `/demo` on the laptop first, click **Link a phone** in the **Phone control** card, and scan the QR code with the teammate's phone. Wait until the phone shows *"Events you trigger here show up on the laptop."* Close `/demo` on the laptop so only Compass is on the projector.
   - *Fallback if Supabase room sync is unavailable:* Keep `/demo` open in a second tab on the same browser origin (`localhost:3457` or your deployment URL) and switch tabs cleanly.
2. **Verify AI and Voice Call readiness (15 minutes before pitching):**
   - Open Compass (`Ctrl/Cmd + K`), open **Assistant settings** (gear icon), and confirm **AI** mode is selected (with **Demo** mode available as an offline fallback).
   - Clear the message box and tap **Phone** once. Check that the call connects. Run one quick test sentence on the venue Wi-Fi to confirm microphone permissions and speaker volume.
   - Keep a short pre-recorded backup video in your slide deck in case venue Wi-Fi or audio fails.

---

## 2. Presenter Controls Cheat Sheet

| Control | Where to find it | What it does |
|---|---|---|
| Open Compass assistant | Ask button or `Ctrl/Cmd + K` | Opens the slide-over AI panel |
| Switch AI / Demo mode | Gear icon in assistant header | Switches between live **AI** models and offline **Demo** mode |
| Voice call (Compass Live) | Blue **Phone** button (shown when chat input is empty) | Starts real-time two-way spoken conversation with tool calling |
| Voice dictation (backup) | **Mic** button beside the Phone button | Records speech and transcribes it into the text box |
| Phone control | `/demo` right sidebar (**Link a phone**) | Syncs scenario triggers from a teammate's phone to the laptop |
| Trigger scenario events | `/demo` (**Announcements** cards) | Injects fictional Moodle, AC, Email, Finance, and Library changes |
| Custom unseen email | `/demo/mail` (**New message**) | Sends an arbitrary unseen email into the demo inbox |
| Close library rooms | `/demo` or `/demo/library` | Marks rooms reserved or closed for maintenance |
| Reset scenario / demo | **Reset** on `/demo` or **Reset demo** in app | Resets triggered events or clears all browser demo state |

---

## 3. Master Live Demo Flow (4 Minutes 45 Seconds)

### Part 1: Onboarding and Dashboard Overview (0:00 to 0:40)

- **Screen:** `/` (first-run welcome sheet, `OnboardingSheet`).
- **Controls:**
  1. Type **`Alex Tan`** as the display name and step through the welcome screens (Cybersecurity student `CYS2404000`, semester courses, extracurricular activities, and weekly overview).
  2. Click **Allow and connect all four** to connect the four mock campus systems (Moodle, Academic Centre, Finance Office, University Email).
  3. Land on the **Today** dashboard.
- **What to point out:**
  - Every student record is fictional demo data (strictly compliant with Competition Rule 7).
  - Give a quick tour of the **Today** dashboard: **Daily briefing** at the top, **Master calendar** uniting classes, deadlines, and fees, and the campus tools below.
- **What to say (short cue):**
  > "We start on onboarding as Alex Tan, a Cybersecurity student at XMUM. After seeing semester courses, activities, and the week ahead, Alex connects all four demo campus systems and lands on the Today dashboard with the daily briefing, master calendar, and campus tools."

---

### Part 2: Hybrid RAG and Honest Refusal (0:40 to 1:30)

- **Controls:** Open the Compass assistant (`Ctrl/Cmd + K` or the Ask button).
- **What to explain while submitting:** Compass uses **hybrid RAG** combining **BM25 keyword search** and **pgvector semantic search** (`gemini-embedding-001`, 768-dim) fused with Reciprocal Rank Fusion over **50 public XMUM web pages and 6 student handbooks** (450 passages).
- **Prompt A (In-scope policy or campus question):**
  > `What items can I bring into the exam hall?`
  *(Alternative: `How do I defer my studies?` or `Which school offers artificial intelligence?`)*
- **What to point out on screen:**
  - The answer cites passages inline as `[1]`, `[2]`.
  - Below the reply sits the **Sources** card (`SourcesCard`) showing the exact matched handbook or web page title, fetch date, expandable excerpt, and **Open the page** link.
- **Prompt B (Out-of-scope / anti-hallucination proof, 15 seconds):**
  > `What is the campus wifi password?`
  *(Alternative: `What is my lecturer's personal phone number?`)*
- **What to point out:** Instead of guessing or inventing a fact, Compass displays **"Not found in public pages"**, states clearly that it could not find the answer in the public pages it holds, and offers a **"Draft an email to ..."** button (when a relevant office matches) so the student can ask the right office directly.

---

### Part 3: Proactive Agent: Deterministic Detection and AI Email Fallback (1:30 to 2:35)

- **Concept to introduce:** Transition from Q&A to our two agent types: the **Proactive Agent** (which monitors campus updates and comes to you automatically) and the **Action Agent** (which you reach out to for tasks).
- **Controls (teammate on Phone control `/demo`):**
  1. Trigger **"Add a new Moodle assignment due in three days"** (`new-moodle-assignment`).
  2. Trigger **"Cancel Friday's ENG1101 lecture, add a Thursday make-up"** (`cancel-lecture-makeup`).
  3. Trigger **"Send an unclear email: the quiz is moved to next week"** (`ambiguous-quiz-email`) or send a custom unseen email via `/demo/mail` (for example, Subject: `CS Quiz Reschedule`, Body: `Hi class, our quiz is pushed to next week, exact day to be confirmed.`).
- **What to point out on laptop (before typing anything):**
  - Look at the **campus update banner** appearing automatically on Today: it shows the new assignment (`Lab 4: Flip-Flops Worksheet`), the cancelled Friday lecture, and a suggested study session to review.
  - Emphasize your engineering point: **using an LLM to detect structured timetable or Moodle diffs is overkill**, so change detection, clash checks, and study slot math run in deterministic TypeScript code.
- **Action / Prompt (to show AI fallback on the unseen/unclear email):**
  - Click **Review with Compass** / **Open Compass** on the banner (or ask in chat):
  > **Prompt:** `What changed on campus, and what does the new email mean for my schedule?`
- **What to point out in the answer:**
  - The AI extraction tool (`extract_notice`) reads the unseen email, validates quotes and dates in code, notices the exact quiz date is missing, and **asks a clarifying question instead of guessing** or silently editing the calendar.
  - *Presenter note on library closure:* Triggering *"Close silent study room N205 for maintenance"* updates library room availability rather than firing the proactive banner, so show N205 maintenance right in Part 4 below.

---

### Part 4: Action Agent: Library Room and Club Activity Booking (2:35 to 3:45)

- **Setup (optional teammate tap on `/demo` right before this part):**
  - Trigger **"Close silent study room N205 for maintenance"** (`library-room-maintenance`) so you can prove live rule checking during booking.
- **Task A: Library study room booking**
  - **Prompt:**
    > `Book silent study room N205 tomorrow at 3pm`
    *(If you did not trigger the N205 closure, use: `Book a library study room for 2 people tomorrow from 3pm to 5pm`)*
  - **What to point out:** Compass checks all 43 modelled library rooms and library booking policies deterministically, flags that N205 is under maintenance (or shows available rooms matching your group size and slot), and renders one-tap **Book** cards where nothing is saved until you click.
- **Task B: Club event room and equipment booking (ECA logistics)**
  - **Prompt:**
    > `Book 2 classrooms and 30 plastic chairs for our Cybersecurity Club workshop on 10 December from 4pm to 8pm for 50 people`
  - **What to point out:** Compass parses the rooms, equipment quantities, date, time, and headcount, runs capacity, timetable clash, stock, and date checks in code (`prepare_event_application`), and prepares an editable **ECA event application** card ready for review and submission.

---

### Part 5: Call Your Agent (Voice Call) and Campus Navigation to Block A1 (3:45 to 4:45)

- **Controls:**
  1. Clear the text box so the blue **Phone** icon appears at the bottom right of the assistant panel.
  2. Tap **Phone** to call Compass directly. Choose **Chat** to read messages without hanging up. Expand the call from the call bar.
  3. Point out the animated **VoiceRing**, live **Captions** below, and **Mute** / **End call** controls.
- **Spoken Prompt 1 (Fast schedule and deadline lookup):**
  > `Hey Compass, what classes do I have tomorrow and what assignments are due soon?`
  - *What happens:* Compass calls `get_demo_timetable` and `get_demo_assignments` directly inside the live session and answers aloud naturally.
- **Spoken Prompt 2 (Action tool inside the call -> auto-minimizing map handoff):**
  > `I'm lost near the library. How do I walk to Block A1?`
  - The call minimizes and the map shows the full path from the library in A3 to Block A1. Pause for the distance. No spoken approval is needed to see a route.
- **Follow up while the call stays connected**
  > `Show me the walking steps.`
  - The steps expand on the same map. If time allows, ask “What can I do on this screen?” or “Zoom out.” End with “Show the whole route again.”
  - Keep 2D on screen if 3D loads slowly. Approving an actual booking or saving a study plan still requires a separate decision.

---

## 4. Quick Backup Plan If Anything Fails on Stage

- **If live AI hits a timeout or quota limit:** Compass automatically switches to **Offline Demo Mode** or lets you toggle **Demo** in Assistant settings (gear icon) so every RAG keyword search, planning, library, club, and map prompt still works without external API calls.
- **If Voice Call cannot connect (venue firewall blocks WebSockets):** Close the call modal, tap the **Mic** icon (*Start voice dictation*) next to the input box, speak `"I'm lost near the library. How do I walk to Block A1?"`, and press Send.
- **If you want a tighter 3-minute demo:** Skip **Prompt B** (out-of-scope RAG check) and **Task A** (library booking) in the live clicks, and cover them on one summary screenshot slide after the demo.
