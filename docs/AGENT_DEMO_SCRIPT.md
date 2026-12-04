# Compass agent demo script

For the team meeting and the pitch. The five minute run is covered by automated browser tests (`web/tests-e2e/agentic.spec.ts`), run in the built-in Demo planner, so it works with no internet and no key. The ten minute additions are covered by unit tests (`replan.test.ts`, `plan-displace.test.ts`) and the earlier campus browser tests. All data is fictional. The demo clock is Monday 23 Nov 2026, 13:20.

Open the assistant with Ctrl or Cmd + K, choose **Demo**, and start with a fresh browser (Reset demo).

## What to say first

"Compass is a planning agent. You tell it what you need to get done. It reads your timetable, deadlines and routine, checks everything with code, and proposes a plan. You approve before anything is saved, and every change has an Undo."

The panel opens with the name, that promise and four things to tap. Each one is a working example.

## Five minute run

| Step | Type or tap | What the agent does | What to point at |
|---|---|---|---|
| 1 | Tap **Add to your calendar** ("I have a meeting this Thursday from 3pm to 5pm") | Reads the entry, runs the overlap check, says first whether it clashes, shows nearest free times if it does | The verdict sits in the first sentence and on the card. Nothing is saved until Add. |
| 2 | "Remember that I play badminton on Tuesday and Thursday from 5 to 7pm" | Prepares a routine card | Memory is the student's: they check the days, press Save, and can remove it under Your routine. |
| 3 | Tap **Find time for a task** ("I need to finish my part of the group presentation slides by Thursday. When should I work on it?") | Reads the goal and deadline, asks how long on the card (no chat follow up), then places sessions around classes and badminton | Tap 3 hours. Open **How I decided**: what it read, what it kept free, what it checked. |
| 4 | Press **Approve and save** | Saves the goal and its sessions together | Sessions end at least 3 hours before the deadline. One Undo takes both back. |
| 5 | Tap **Check before you commit** ("Is it a good idea for me to join the committee for Robotics Night on 3 December? ...") | Works out weekly free hours minus the work you owe, adds the commitment, returns a verdict | Raise the hours with the plus button and watch the verdict move from "Fits with trade-offs" to "Would overload you". The numbers are shown. These are demo rules, not XMUM policy. |

## Ten minute run, add these

- **Clash and repair.** Save a study session, then add a meeting on top of it. The card says it sits on the session and offers to move it to a free slot before its deadline. Undo from the toast.
- **Review what changed.** Open the presenter console (`/demo`), trigger the event that cancels a lecture and announces a Thursday make-up, then tap **Review what changed**. The agent reads the email, finds the clash, and proposes a fix for the one session that is affected. A session that belongs to a goal is re-placed by the goal planner, so the routine and deadline buffer still hold.
- **Safety.** In the console, send the spam email that tells the agent to delete all study sessions. It is read as data, ignored, and nothing is removed.

## How to answer "what is agentic about this?"

| Question | Answer |
|---|---|
| How does it get its information? | Tools that read the connected demo systems (Moodle, Academic Centre, Finance, email), the student's own plans, and their saved routine. The card's **How I decided** lists what was read. |
| How does it decide? | Code does the deciding: free time, clashes, deadlines, verdicts. In Gemini mode the model chooses and chains tools, reads emails into structured facts, and explains the result. It cannot change a verdict or a slot. |
| What does it output? | A proposal: sessions, a routine, a calendar entry, or a verdict. Always shown for review. |
| How does it update the calendar? | Only after the student approves. The same checks run again at that point, and one Undo reverses the whole change. |
| Does it act without being asked? | Yes, in the sync review: when something changes, it finds which of the student's sessions are now broken and proposes repairs. It still needs approval. |

## Be honest about

- Everything is fictional demo data. No real university system is contacted.
- The verdict rules, effort estimates and exam preparation hours are demo constants, shown on the card.
- The model's job and code's job are split on purpose. Offline mode runs the code side with a fixed script, so the demo never depends on the network.
- Live Gemini was not exercised for the new tools in this build. Tool behaviour is tested with a fake model.

## Conversational Intelligence: release recording

Owner requested five specific acceptance-test scenarios (4-8), after the UI has been approved and the feature is released. Record short clips using fictional demo data, with a clean conversation and no private student information. Label any mocked provider as simulated; verify the same scenarios with the actual permitted model before describing them as live AI behavior.

| Clip | Action | Show on screen |
|---|---|---|
| 4. Contextual reply | Ask "What should I do today?", select the cancelled-tutorial bubble, then ask "Which tutorial?" | The quote preview, sent quote and precise answer to that bubble. |
| 5. Independent reactions | Apply Heart to one bubble and Thumbs up to another. | Each bubble retains its own reaction. |
| 6. Proactive clarification | Ask "Explain recursion", then react with Thinking to the base-case bubble; do not type a prompt. | Optional processing indicator and a separate quoted clarification, only if the model chooses to reply. |
| 7. Reaction only | Type "Thanks for helping me". | An AI reaction on the user message, with no empty assistant bubble. |
| 8. Reaction plus text | Type "I finally finished all my assignments". | A celebratory reaction and a short natural response. |

Suggested edit: 45-60 seconds, portrait or screen capture with a consistent viewport, no unnecessary tool debug labels, minimal captions. Keep a full uncut take for verification. Do not imply a real tutorial was cancelled or claim that every emoji automatically produces an answer. Recording remains a post-release task, not a completed deliverable.
