# Remote demo control from a phone: Design

Status: proposed, not implemented
Date: 3 Dec 2026
Builds on: `docs/superpowers/specs/2026-11-24-campus-connectors-agent-design.md` (demo world, console, triggered event ids)
Base code: `main` at `bf8e111`

---

## 1. Why we are doing this

### 1.1 The problem on stage

The demo has two halves: the Compass app (what the student sees) and the demo console at `/demo` (the university side: scenario events, AskA desk, library desk, ECA desk, lecturer desk, webmail). Today they talk through the browser's local storage, so they only work together when both are open **in the same browser on the same computer**.

During the pitch, the presenter has to leave Compass, switch to the console tab, trigger the event, and switch back. This breaks the story at exactly the moment the agent is supposed to look magical: "something changed at the university, and Compass noticed".

### 1.2 What we want

A teammate holds a phone with the console open. They tap "Trigger: fee deadline moved" (or approve an ECA application, or schedule an AskA technician). The presenter's laptop, still on Compass, shows the change within about a second, with no tab switch.

### 1.3 What this is not

- Not a real backend for the product. The pitch line stays: *real architecture, fake data*. This is demo plumbing.
- Not a change to how the world is built. The mock APIs still rebuild the world from the event ids in the `x-compass-events` header. No API route reads the cloud store. The server stays stateless.
- Not real student data. Every synced value is invented demo data, with the exceptions handled in section 6.

---

## 2. How it works today

- `web/src/lib/world/storage.ts` keeps the triggered event ids in `compass:scenario-events:v1`, plus custom emails, AskA updates and read mail.
- Other modules own more keys: ECA decisions (`lib/events/storage.ts`), lecturer replacement requests and answers (`lib/replacement/storage.ts`), and the student's whole saved state `xmum-compass:v1` (`lib/state.tsx`: plans, bookings, tickets, leave slips, event applications and so on).
- Writers save to local storage and dispatch `compass:scenario-changed` in the same window. Other tabs get the browser `storage` event.
- Readers subscribe with `subscribeScenario`, `subscribeStorage` (prefix match) or `useStored` in `components/portal/useScenario.ts`.
- **Both directions matter.** The console writes events and desk decisions that Compass reads. The console's AskA, library and ECA desks also read the student's `xmum-compass:v1`, so they can see the tickets, bookings and applications the student made in Compass.
- `/demo` renders inside the root `Providers`, so the phone also mounts `AppProvider`. That provider hydrates and **persists its own** `xmum-compass:v1` on that device. This matters for section 4.4.

---

## 3. Options considered

| Option | How it works | For | Against |
|---|---|---|---|
| **A. Supabase table plus Realtime (chosen)** | One table of `(room, key, value)`. Each device upserts the keys it owns and subscribes to row changes for its room | Instant push, survives a reload, one free service, the team already has Supabase access | New dependency and env vars. The public key can reach every room (section 6) |
| B. Supabase Realtime Broadcast only | Devices send messages on a channel, nothing is stored | Simplest, no table or policies | A reload or late join on either device loses everything sent before it. Too fragile for a pitch |
| C. Neon or Upstash Redis plus polling | A Next.js route on Vercel stores values. Devices poll every 1 to 2 seconds | Keys stay on the server, rate limiting is possible | We build our own realtime. Polling adds lag and Vercel function calls. More code than A |
| D. Thin Vercel route holding a server key, in front of Supabase | Writes go through `/api/demo-room`, which checks size and room, then writes with a server-only key. Reads still use Realtime | Writes can be validated and rate limited | Two moving parts instead of one. Worth it only if the app is shared publicly after the competition |
| E. LAN only, laptop as server | Phone and laptop on the same Wi-Fi, laptop runs the dev server with an in-memory channel | No cloud at all | Venue Wi-Fi often blocks device to device traffic. Does not work on Vercel, which keeps no memory |

**Decision:** A. Keep D as the upgrade path if the app is ever left online with remote control enabled.

---

## 4. Design

### 4.1 Rooms and pairing

- A **room** is one demo session, identified by a random code of at least 10 characters (letters and digits, no lookalikes), for example `k7qp3xw9mt`.
- A device joins with `?room=<code>&role=console` or `?room=<code>&role=student`. The room and role are saved per device (`compass:room:v1`, never synced) so a reload stays linked. A "Leave room" control clears them.
- The console has a **Remote control** panel. It creates a room, shows its code and shows a QR code for each role: one for the laptop (`/?room=...&role=student`), one for the phone (`/demo?room=...&role=console`).
- With no room, or without the env vars in section 4.7, the app behaves **exactly as today**. The Supabase client is loaded with a dynamic import only when a room is active, so the normal bundle does not grow.

### 4.2 One writer per key

Each synced key has exactly one owning role. A device pushes only the keys its role owns and applies only the keys the other role owns. This removes merge conflicts instead of resolving them.

| Key | Written by | Read by | Synced? |
|---|---|---|---|
| `compass:scenario-events:v1` | console (Events page) | both | yes, console owns |
| `compass:custom-mail:v1` | console | both | yes, console owns |
| `compass:aska-updates:v1` | console (AskA desk) | both | yes, console owns |
| `compass:mail-read:v1` | console (webmail) | console | yes, console owns, so a reload on the phone keeps it |
| `compass:eca-decisions:v1` | console (ECA desk) | both | yes, console owns |
| `compass:replacements:v1` | console (lecturer desk) | both | yes, console owns |
| `compass:replacement-answers:v1` | student (`ReplacementPanel`) | both | yes, student owns |
| `xmum-compass:v1` | student (`AppProvider`) | both | yes, student owns, **applied under a separate key on the console** (section 4.4) |
| `compass:sent-mail:v1` | student | student | no |
| `compass:student-name:v1`, `compass:onboarding:v1` | student | student | **no** (section 6) |
| theme, chat history, notifications, every `*-seen` key, `compass:acknowledged:v1`, `compass:sync:v1`, `compass:connections:v1` | each device | same device | no |

The list lives in one module (`lib/room/keys.ts`) with a unit test that fails if a `compass:` key exported anywhere in `src/lib` is missing from it. A new key then has to be classified deliberately.

### 4.3 Mirror, do not rewrite the consumers

A small `RoomMirror` sits between local storage and the transport. It does not change any reader.

**Outgoing.** It looks at the device's owned keys when `compass:scenario-changed` fires, and also on a 500 ms timer. The timer is needed because `persistDemoSnapshot` in `state.tsx` saves the student state without announcing it. If the text differs from the last value it pushed or applied for that key, it pushes the new text. A removed key pushes `null`.

**Incoming.** When a row for a key the other role owns changes, it does three things:
1. It runs the value through that key's existing sanitizer: `cleanEventIds`, `sanitizeCustomNotices`, `sanitizeUpdates`, `sanitizeRequests`, `sanitizeAnswers`, the decisions reader, or a JSON shape check for `xmum-compass:v1`. Invalid values are dropped and logged, never applied raw.
2. It writes the value to local storage and records it as the last known value, so the outgoing side does not bounce it back.
3. It dispatches `compass:scenario-changed`, so `useStored`, `subscribeScenario` and `subscribeStorage` pick it up as they do today.

**Echo and ordering.** Each row carries `updated_by` (a random per-tab id) and `version` (increments on every upsert). A device ignores its own echoes and any version older than the one it last applied.

### 4.4 Student state on the console

The phone also runs `AppProvider`, which hydrates once and then persists its own copy of `xmum-compass:v1` whenever its state changes. If the mirror wrote the laptop's student state into that same key on the phone, the phone's provider would overwrite it with stale state.

So on a console device the mirror writes the student's state to a separate read-only key, `compass:room-student:v1`. The three console readers of the student state (`AskaDeskPage`, `LibraryDeskPage`, `useEventData`) read through one helper, `useStudentSnapshot()`. It returns the room key while linked as console, and `xmum-compass:v1` otherwise. This is the only change to existing consumers.

### 4.5 Joining and reset

- **Join.** The device pulls the room's rows. For keys the other role owns, the cloud wins and a missing row clears the local key. For keys this device owns, the cloud also wins on join, so a laptop left with rehearsal state cannot overwrite the live room.
- **Join reaches in-memory state by reloading.** `AppProvider` reads `xmum-compass:v1` once, at mount, and the mirror loads later through a dynamic import. If the mirror only rewrote local storage, the provider's persist effect would write its stale in-memory state back, and the mirror would push that up. So after the first pull, the mirror writes the pulled values and reloads the page once. Leaving a room also reloads. Only after the reload does the device start pushing.
- **Reset.** "Reset demo" on either device, through `resetScenario` on the console or `resetDemo` in Compass, upserts the reserved key `__reset` with a new generation number, and upserts `null` for every synced key. `__reset` is the one key both roles may write. A device that receives a newer generation clears all synced keys locally and calls its normal reset path: `resetDemo` in Compass, `resetScenario` on the console. Rows written by a device still on an older generation are ignored.
- **Upserts only.** Nothing in the design deletes rows while a demo is running. Supabase Realtime does not apply column filters to `DELETE` events, so a filtered subscription would miss them.
- **Room lifetime.** Rows older than 24 hours can be deleted by a scheduled SQL job, or by hand before the pitch. Nothing depends on old rooms.

### 4.6 Status, offline and fallback

- Both devices show a small status label next to the console header and in Compass's top bar while in a room: `Linked to room k7qp: live`, `Reconnecting`, or `Not linked: changes stay on this device`. Per `docs/ux/UX_GUIDELINES.md`, it never says "synced" unless the last push was acknowledged.
- When the connection drops, each device keeps working locally, as today. It marks owned keys changed while offline as pending. On reconnect it pushes the pending keys, then pulls the rest.
- **Pitch fallback.** The current two-tab flow on one laptop is untouched. If venue Wi-Fi blocks the connection, the presenter leaves the room and switches tabs as before.

### 4.7 Transport and configuration

- `RoomTransport` interface: `pull(room)`, `push(room, key, value, version)`, `subscribe(room, onRow)`, `status`. There are two adapters:
  - `SupabaseTransport`: uses `@supabase/supabase-js`, upserts and listens to Postgres changes filtered by `room`.
  - `MemoryTransport`: an in-memory store for unit tests and Playwright, so tests stay offline.
- Env, in `web/.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_DEMO_ROOMS=on`. New Supabase projects issue a publishable key. A project with only the legacy anon key can use that key in the same variable. Either key is designed to be public, and both act as the `anon` role. The real values still go only in `.env.local` and Vercel env vars, never in git.
- Table, one migration:

```sql
create table public.demo_room_keys (
  room        text not null check (room ~ '^[a-z0-9]{10,32}$'),
  key         text not null check (char_length(key) <= 64),
  value       text check (value is null or octet_length(value) <= 65536),
  version     bigint not null default 0,
  updated_by  text not null check (char_length(updated_by) <= 40),
  updated_at  timestamptz not null default now(),
  primary key (room, key)
);
-- The reserved key '__reset' holds the room's reset generation as its value (section 4.5).
alter table public.demo_room_keys enable row level security;
-- Anyone with the public key may read and write rows that pass the checks above.
create policy demo_rw on public.demo_room_keys for all to anon using (true) with check (true);
alter publication supabase_realtime add table public.demo_room_keys;
```

---

## 5. The phone console

`/demo` is a desktop e-services portal. The aim is phone control, so the build includes a compact **Cue list** view at `/demo/remote`:

- The 13 scenario events in demo-script order (`docs/AGENT_DEMO_SCRIPT.md`) as large buttons, each showing whether it has been triggered.
- Shortcuts to the AskA, ECA and lecturer desks, which already work at narrow widths or get fixed until they do.
- The room status label and a Reset button that asks for confirmation.

The full portal pages stay reachable from the phone. The cue list is just the fast path on stage.

---

## 6. Security, privacy and competition rule 7

- **The room code is obscurity, not access control.** With the public anon key and the open policy, anyone who has the key (it is in the shipped JavaScript) can read or write any room. Writing junk can only disturb a demo: every incoming value passes the existing sanitizers, and all data is fictional. This is acceptable for the competition. If remote control stays enabled on a public deployment afterwards, switch to option D.
- **Never sync the typed student name.** A judge or visitor may type their real name in the first-run welcome (`compass:student-name:v1`). That key stays on the device. The name also reaches `xmum-compass:v1`: event applications store it as `applicant.name`, and AskA ticket text is drafted with it (`draftTicket(..., studentName)`). So before pushing the student state, the mirror replaces the typed full name and first name with the demo name, Alex Tan, wherever they appear. A unit test covers both records. The console desks on the phone therefore show Alex Tan. If the team prefers, the simpler alternative is to force the demo name while the laptop is in a room.
- **Free text leaves the device.** Custom emails typed into the console and AskA ticket descriptions are stored in the cloud row. The console's custom email form adds the note: "Sent to the demo room. Use invented text only."
- No real Moodle, AC, Finance or mail system is contacted. Supabase only holds demo state.

---

## 7. Acceptance checks

1. Without a room or env vars, every existing unit and e2e test passes unchanged, and no request goes to Supabase (checked in the network log).
2. Two Playwright browser contexts with separate storage, joined to one room through `MemoryTransport`. Triggering an event on the console context shows the Compass banner on the student context within 2 seconds, with no navigation.
3. A ticket the student submits appears on the console's AskA desk. A technician the console schedules appears in Compass.
4. Reloading either device keeps the room and its state.
5. Reset on either device returns both to the starting state.
6. The console never overwrites `xmum-compass:v1` on the laptop, and the student never overwrites console-owned keys (unit test on role filtering). Joining with stale rehearsal state on the laptop shows the room's state after the reload, and the stale state is never pushed.
7. With a typed name such as "Mei Ling", the pushed student state contains "Alex Tan" instead, in event applications and AskA ticket text.
8. A malformed or oversized remote value is dropped and the app keeps working (unit test per sanitizer).
9. Offline: blocking the transport shows `Reconnecting`. Changes made meanwhile appear on the other device after reconnecting.
10. `/demo/remote` at 360 and 390 px: no horizontal scroll, touch targets at least 44 px, readable in light and dark themes.
11. One live rehearsal: a real phone on mobile data and a laptop on venue-like Wi-Fi, against the real Supabase project. Record the observed delay.
12. `npm run check:copy && npm test && npm run lint && npm run build`, plus `npm run test:e2e` in Chromium.

---

## 8. Build steps

1. `lib/room/keys.ts` key list and its classification test.
2. `RoomTransport`, `MemoryTransport` and `RoomMirror`, with unit tests for echo, versions, role filtering, join, reset and sanitizing.
3. `useStudentSnapshot()` and the three console readers switched to it.
4. Supabase migration, `SupabaseTransport`, env vars and the dynamic import.
5. Status label in both shells, plus the Remote control panel with QR codes.
6. `/demo/remote` cue list.
7. Playwright two-context spec, then the live rehearsal from check 11.

---

## 9. Pitch-day checklist

- Supabase pauses free projects after about 7 days of low activity. Open the project the day before, and run a full rehearsal on the morning of the pitch.
- Create a fresh room right before the pitch. Scan the laptop QR code on the laptop and the console QR code on the phone. Check that both show `live`.
- Keep the phone on mobile data if the venue Wi-Fi is uncertain.
- If the status shows `Reconnecting` for more than a few seconds, leave the room on the laptop and use the two-tab flow.

---

## 10. Open questions for the team

- Do we want the QR pairing, or is typing a short room code on the phone enough?
- Should the cue list be the default `/demo` page on narrow screens?
- Which team member's Supabase account owns the project, so someone is responsible for keeping it awake before the pitch?
