---
project: "Foot Reel"
version: 1
status: draft
created: 2026-12-24
updated: 2026-12-31
prd_version: 1
main_goal: speed
top_blocker: capacity
milestone_id: admin-panel
milestone_seq: 3
milestone_status: open
---

# Roadmap: Foot Reel

> Derived from the user's choice of 2026-12-31, the user's prototype (page "Administrator") and the codebase.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-3: The administrator's panel as designed** — Status: open

- **Intent:** The team works in the panel the user designed, on a phone and on a computer: they see who waits for a reel, do the order and send clips.
- **Source materials:** user description (anchors below) and the user's prototype, page "Administrator" (https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV, version read 2026-12-31), phone and computer screens.
- **Done when:** every F-NN and S-NN below is `done`.
- **Scope anchors:**
  - MS-01: The footballers list shows who waits for a reel, with those first, and how many reels and clips each has.
  - MS-02: A footballer's page holds their waiting orders, ready reels and clips; there is no separate orders tab.
  - MS-03: The order and finished-reel screen looks and works as in the prototype.
  - MS-04: A footballer's clips can be filtered into all, new, saved and in reels.
  - MS-05: The sending screen looks and works as in the prototype.
  - MS-06: On a computer the panel has the prototype's layout: side column with footballers, breadcrumbs, table with search.
  - MS-07: Adding a footballer, the profile and the empty states look as in the prototype.
  - MS-08: What the panel does today and the prototype does not show is kept: removing a clip from a pool, removing a reel, setting a new password, the check before a reel is sent.

The footballer's screens do not change in this milestone.

## Vision recap

3rd and 4th league footballers have plays in their match recordings that they want to show on social media, but nobody to edit them. Foot Reel is where they pick the moments and the team assembles the reel. After M-2 the whole footballer side works; the team's side still has its first, plain layout.

## North star

**S-16: Who waits for a reel** — the north star, meaning the smallest end-to-end slice that proves the milestone works: the team finds its next job in the new panel layout.

## At a glance

| ID | Change ID | Outcome (user can …) | Prerequisites | PRD refs | Status |
| -- | --------- | -------------------- | ------------- | -------- | ------ |
| S-16 | admin-footballers | (admin) see who waits and open their orders from the footballer's page | — | MS-01, MS-02, MS-06 | ready |
| S-17 | admin-order-view | (admin) work on an order and its reel as the prototype shows | S-16 | MS-03, MS-08 | proposed |
| S-18 | admin-footballer-clips | (admin) filter a footballer's clips by what happened to them | S-16 | MS-04, MS-08 | proposed |
| S-19 | admin-send-clips | (admin) send clips on the screen from the prototype | — | MS-05, MS-08 | ready |
| S-20 | admin-look | (admin) find every screen as the prototype shows it | S-16, S-17, S-18, S-19 | MS-06, MS-07, MS-08 | proposed |

The recommended order is the order of the rows, one change at a time.

## Baseline

What is in the codebase as of 2026-12-31 (commit `453d46e`). M-3 builds on it and re-scaffolds nothing.

- **Frontend:** present — the panel has four tabs: footballers, sending, orders, profile (`src/react-app/screens/admin/`).
- **Backend / API:** present — footballers, pools, orders and reels (`src/worker/routes/admin-*.ts`). The footballers list carries no counts, and the pool does not say what the footballer watched or saved.
- **Data:** present — marks, views, orders and reels are stored (`sql/`), so no database change is expected.
- **Auth:** present — two roles (`src/worker/auth/`).
- **Deploy / infra:** present — a code push to `main` deploys to production; no staging address.
- **Observability:** partial — Workers observability enabled.

## Foundations

None. The layers this milestone needs exist.

## Slices

### S-16: Who waits for a reel

- **Outcome:** administrator can see on the footballers list who waits for a reel, and open a footballer to see their waiting orders and ready reels; on a computer the panel has the prototype's side column, table and search. The separate "Zamówienia" tab goes.
- **Change ID:** admin-footballers
- **PRD refs:** MS-01, MS-02, MS-06
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - —
- **Risk:** Removing the orders tab must not leave an order unreachable, also one whose account is no longer a footballer's.
- **Status:** ready

### S-17: Order and finished reel

- **Outcome:** administrator can work on one order as the prototype shows it: read the notes and links, copy the clips' file names, add or replace the finished reel, also by dropping the file on a computer.
- **Change ID:** admin-order-view
- **PRD refs:** MS-03, MS-08
- **Prerequisites:** S-16
- **Parallel with:** S-18, S-19
- **Blockers:** —
- **Unknowns:**
  - —
- **Risk:** The check before a reel is sent stays: a reel shown to the wrong footballer is the worst failure.
- **Status:** proposed

### S-18: Footballer's clips at a glance

- **Outcome:** administrator can filter a footballer's clips into all, new, saved and in reels, and see which have a note.
- **Change ID:** admin-footballer-clips
- **PRD refs:** MS-04, MS-08
- **Prerequisites:** S-16
- **Parallel with:** S-17, S-19
- **Blockers:** —
- **Unknowns:**
  - —
- **Risk:** The team starts to see what the footballer watched and saved, which only the footballer saw so far.
- **Status:** proposed

### S-19: Sending clips

- **Outcome:** administrator can choose a footballer, send many clips and follow each file as the prototype shows it.
- **Change ID:** admin-send-clips
- **PRD refs:** MS-05, MS-08
- **Prerequisites:** —
- **Parallel with:** S-16, S-17, S-18
- **Blockers:** —
- **Unknowns:**
  - —
- **Risk:** The upload works today; a restyle must not lose retrying or the question before unsent files are dropped.
- **Status:** ready

### S-20: The rest of the panel

- **Outcome:** administrator can add a footballer, use the profile and see every empty state as the prototype shows it, on a phone and on a computer.
- **Change ID:** admin-look
- **PRD refs:** MS-06, MS-07, MS-08
- **Prerequisites:** S-16, S-17, S-18, S-19
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - The prototype's new-footballer window says a password link is sent by e-mail, while the app sends no e-mail and shows a password once. Which holds? — Owner: user. Block: no.
- **Risk:** Closes what the other slices leave, so it comes last.
- **Status:** proposed

## Backlog Handoff

| Roadmap ID | Change ID | Suggested issue title | Ready for `/10x-plan` | Notes |
| ---------- | --------- | --------------------- | --------------------- | ----- |
| S-16 | admin-footballers | Who waits for a reel | yes | Start with `/10x-new admin-footballers` |
| S-17 | admin-order-view | Order and finished reel | no | Needs S-16 |
| S-18 | admin-footballer-clips | Footballer's clips at a glance | no | Needs S-16 |
| S-19 | admin-send-clips | Sending clips | yes | — |
| S-20 | admin-look | The rest of the panel | no | Needs S-16, S-17, S-18, S-19 |

## Open Roadmap Questions

1. **Paid Supabase plan: when?** Not approved. The project rule is to have it, and a staging address, before a real footballer gets an account. — Owner: user. Block: none of the slices; it gates the first real footballer.
2. **Faster clip start (`+faststart` in `Sosek1/ai-reel-montage`): do it, and when?** Not decided. — Owner: user. Block: none.
3. **Who or what marks the player's moments in a match?** (PRD) — Owner: user. Block: none.
4. **How does a match recording get from the footballer to the team?** (PRD) — Owner: research, then user. Block: none.
5. **Can a footballer require that a recording is deleted for good?** A removed clip is hidden and its file kept (S-13). — Owner: user. Block: none of the slices.
6. **Is this after-hours work or part of the day job?** (PRD) — Owner: user. Block: none.

## Parked

- **First real footballer (staging, paid plan, checks on phones, deletion for good)** — Why parked: the user chose the panel first on 2026-12-31.
- **Receiving match recordings and connecting the montage engine** — Why parked: the same choice; PRD §Non-Goals for the first version.
- **Filtering clips by match (FR-009)** — Why parked: the prototype does not have it and the app has no match data.
- **Registration and password reset by e-mail** — Why parked: PRD §Access Control has no open sign-up, and the app sends no e-mail.
- **Publishing to Instagram, notifications, payments, app-store app** — Why parked: PRD §Non-Goals.

## Milestone History

- **M-1: First sent selection** (`first-sent-selection`) — closed 2026-12-29. All six items are live: a footballer can log in, swipe through clips and send a selection, and an administrator sees the order. Not yet proven with a real footballer: no real account exists, and phone, Safari and live-upload manual checks are unverified.
- **M-2: Reel handover and the complete footballer side** (`reel-handover`) — closed 2026-12-31. All nine items are done: the finished reel reaches the footballer in the app and every footballer screen follows the prototype. Open at closure: the deploy of the new look was not confirmed and nothing of it was checked on a phone.

## Done

- **F-01: (foundation) the existing skeleton runs on a public HTTPS address and a merge to `main` deploys it.** — Archived 2026-12-28 → `context/archive/2026-12-24-first-deploy/`. Lesson: —.
- **S-01: user can log in and lands on a screen for their role; a footballer can reach only their own data. An administrator can create a footballer's account and set a new password from the interface.** — Archived 2026-12-28 → `context/archive/2026-12-28-footballer-login/`. Lesson: —.
- **S-02: administrator can pick a footballer and upload many ready clips at once into that footballer's pool.** — Archived 2026-12-28 → `context/archive/2026-12-28-clip-upload/`. Lesson: —.
- **S-03: footballer can browse their own clips one at a time by swiping and play each on a phone.** — Archived 2026-12-28 → `context/archive/2026-12-28-swipe-browsing/`. Lesson: —.
- **S-04: footballer can mark clips, pick some, add notes and send them for one reel; the selection is then a locked order, and a new order can be placed from the same clips.** — Archived 2026-12-28 → `context/archive/2026-12-28-send-selection/`. Lesson: —.
- **S-05: administrator can see each sent order with the footballer, the chosen clips and the notes, and start the montage from it outside the app.** — Archived 2026-12-29 → `context/archive/2026-12-28-order-review/`. Lesson: —.
- **S-07: administrator can upload the assembled reel to a sent order, and the footballer can watch it next to that order.** — Archived 2026-12-29 → `context/archive/2026-12-29-reel-delivery/`. Lesson: —.
- **S-08: footballer can save the finished reel to their phone, or share it with the phone's share window, and post it from there.** — Archived 2026-12-29 → `context/archive/2026-12-29-reel-download/`. Lesson: —.
- **S-09: footballer can see whether an order is sent, in montage or ready; administrator can mark it as in montage and see which orders still wait.** — Archived 2026-12-29 → `context/archive/2026-12-29-order-status/`. Delivered with two states on the administrator's list; marking by hand was dropped by the user. Lesson: —.
- **S-10: footballer and administrator can log in on a screen refreshed in the shadcn style.** — Archived 2026-12-30 → `context/archive/2026-12-29-login-restyle/`. Lesson: —.
- **S-11: footballer can see their clips on a "Klipy" screen, split into new, saved and in reels, and can tell that a clip was already used.** — Archived 2026-12-30 → `context/archive/2026-12-30-clip-library/`. Lesson: —.
- **S-12: footballer can add and change a note on a clip, and the administrator reads it with the order.** — Archived 2026-12-30 → `context/archive/2026-12-30-clip-notes/`. Lesson: —.
- **S-13: footballer can remove a clip they do not want.** — Archived 2026-12-30 → `context/archive/2026-12-30-clip-removal/`. Lesson: —.
- **S-14: footballer can see how many clips they have and saved and how many reels they sent, and can change their password.** — Archived 2026-12-30 → `context/archive/2026-12-30-footballer-profile/`. Lesson: —.
- **S-15: footballer can go through the whole app and find every screen as the prototype shows it.** — Archived 2026-12-30 → `context/archive/2026-12-30-footballer-look/`. Archived before the deploy passed and without the checks on a phone. Lesson: —.
