---
project: "Foot Reel"
version: 1
status: draft
created: 2026-12-24
updated: 2026-12-31
prd_version: 1
main_goal: speed
top_blocker: capacity
milestone_id: reel-handover
milestone_seq: 2
milestone_status: done
---

# Roadmap: Foot Reel

> Derived from the user's description of 2026-12-29, `context/foundation/prd.md` (v1) and the codebase.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-2: Reel handover and the complete footballer side** — Status: done

- **Intent:** The footballer gets the finished reel in the app, which closes the process: today it cannot be handed to them even when the match is processed and the clips are uploaded. Every footballer screen of the prototype also works in the app, so that the footballer side is ready while the user designs the administrator's side.
- **Source materials:** user description (anchors below), `context/foundation/prd.md` (v1) for FR-008, FR-010, FR-011 and FR-012, and the user's prototype, page "Przeglądanie" (https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV#page-63ec46cedd72).
- **Done when:** every F-NN and S-NN below is `done`.
- **Scope anchors:**
  - MS-01: An administrator uploads the assembled reel to an order.
  - MS-02: The footballer watches their finished reel in the app.
  - MS-03: The footballer saves the reel to their device, in the same quality as it was uploaded.
  - MS-04: The footballer sees where their order stands (FR-011).
  - MS-05: An administrator marks an order as in montage and sees which orders still wait (FR-010).
  - MS-06: Every footballer screen is ready and looks as in the prototype's "Przeglądanie" page.
  - MS-07: The footballer has a "Klipy" screen with new, saved and already used clips.
  - MS-08: The footballer adds a note to a single clip (FR-008).
  - MS-09: The footballer removes a clip (FR-012).
  - MS-10: The footballer's profile shows their counts and lets them change their password.
  - MS-11: The login screen gets a light visual refresh in the shadcn style.

The administrator's screens keep their look: the user is designing that side. Where a slice needs something from the administrator, it is added in the current style.

This milestone brings in scope that PRD v1 left out of the first version (delivery of finished reels), by the user's decision of 2026-12-29.

## Vision recap

3rd and 4th league footballers have plays in their match recordings that they want to show on social media, but nobody to edit them. Foot Reel is where they pick the moments and the team assembles the reel. After M-1 the choosing works; the finished reel still has no way back through the app.

## North star

**S-07: The footballer watches the finished reel** — the north star, meaning the smallest end-to-end slice that proves the milestone works: a reel goes from the team to the footballer inside the app.

## At a glance

| ID   | Change ID     | Outcome (user can …)                                                        | Prerequisites | PRD refs                     | Status   |
| ---- | ------------- | --------------------------------------------------------------------------- | ------------- | ---------------------------- | -------- |
| S-07 | reel-delivery | (admin) upload the finished reel to an order; (footballer) watch it         | —             | MS-01, MS-02                 | done        |
| S-08 | reel-download | (footballer) save the finished reel to their phone                          | S-07          | MS-03                        | done        |
| S-09 | order-status  | (footballer) see where an order stands; (admin) mark it and see what waits  | S-07          | MS-04, MS-05, FR-010, FR-011 | done        |
| S-10 | login-restyle | (both roles) log in on a screen that looks finished                          | —             | MS-11                        | done        |
| S-11 | clip-library  | (footballer) see all clips on a "Klipy" screen                              | —             | MS-07                        | done     |
| S-12 | clip-notes    | (footballer) add a note to a clip; (admin) read it with the order           | —             | MS-08, FR-008                | done     |
| S-13 | clip-removal  | (footballer) remove a clip                                                  | S-11          | MS-09, FR-012                | done     |
| S-14 | footballer-profile | (footballer) see their counts and change their password                | —             | MS-10                        | done     |
| S-15 | footballer-look    | (footballer) use every screen as the prototype shows it                | S-08, S-09, S-11, S-12, S-13, S-14 | MS-06 | done     |

The recommended order is the order of the rows, one change at a time.

## Baseline

What is in the codebase as of 2026-12-29 (commit `670c14a`). M-2 builds on it and re-scaffolds nothing.

- **Frontend:** present — footballer and administrator screens, including "Rolki" and the order view (`src/react-app/screens/`).
- **Backend / API:** present — login, clips and orders routes (`src/worker/routes/`); nothing for finished reels.
- **Data:** partial — clips, marks and orders (`sql/`), R2 bucket for clips (`wrangler.json`); an order has no state and no reel.
- **Auth:** present — two roles, footballers limited to their own data (`src/worker/auth/`).
- **Deploy / infra:** present — a code push to `main` deploys to production; no staging address.
- **Observability:** partial — Workers observability enabled.

## Foundations

None. The layers this milestone needs exist.

## Slices

### S-07: Finished reel reaches the footballer

- **Outcome:** administrator can upload the assembled reel to a sent order, and the footballer can watch it next to that order.
- **Change ID:** reel-delivery
- **PRD refs:** MS-01, MS-02, Guardrail (never sees another footballer's material)
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** A database change is likely, and the user runs it by hand in Supabase.
- **Unknowns:**
  - How large are real reels, and do they fit the limit that clips have? — Owner: research / plan. Block: no.
  - Can a wrong reel be replaced or removed after the footballer has seen it? — Owner: user, at planning. Block: no.
- **Risk:** A reel shown to the wrong footballer is the worst failure here, so it is bound to an order and never picked separately from it.
- **Status:** done

### S-08: Save the reel to the phone

- **Outcome:** footballer can save the finished reel to their phone, or share it with the phone's share window, and post it from there.
- **Change ID:** reel-download
- **PRD refs:** MS-03, NFR (current iPhone and Android browsers)
- **Prerequisites:** S-07
- **Parallel with:** S-09
- **Blockers:** —
- **Unknowns:**
  - What does it take for the file to land in the photo gallery on iPhone and Android, not only in downloads? — Owner: research. Block: no.
- **Risk:** Saving from a browser differs most between phones and can only be fully confirmed on real ones.
- **Status:** done

### S-09: State of an order

- **Outcome:** footballer can see whether an order is sent, in montage or ready; administrator can mark it as in montage and see which orders still wait.
- **Change ID:** order-status
- **PRD refs:** MS-04, MS-05, FR-010, FR-011
- **Prerequisites:** S-07
- **Parallel with:** S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** A state nobody updates misleads, so "ready" should follow from the uploaded reel and not from a separate click.
- **Status:** done

### S-10: Login that looks finished

- **Outcome:** footballer and administrator can log in on a screen refreshed in the shadcn style.
- **Change ID:** login-restyle
- **PRD refs:** MS-11
- **Prerequisites:** —
- **Parallel with:** S-11, S-12
- **Blockers:** —
- **Unknowns:** —
- **Risk:** The screen is shared by both roles. The prototype's registration and e-mail reset links are not copied: there is no open sign-up and the app sends no e-mail.
- **Status:** done

### S-11: All clips in one place

- **Outcome:** footballer can see their clips on a "Klipy" screen, split into new, saved and in reels, and can tell that a clip was already used.
- **Change ID:** clip-library
- **PRD refs:** MS-07
- **Prerequisites:** —
- **Parallel with:** S-10, S-12
- **Blockers:** —
- **Unknowns:** —
- **Risk:** A new item in the menu; watching and choosing must stay as quick as now.
- **Status:** done

### S-12: Note on a single clip

- **Outcome:** footballer can add and change a note on a clip, and the administrator reads it with the order.
- **Change ID:** clip-notes
- **PRD refs:** MS-08, FR-008
- **Prerequisites:** —
- **Parallel with:** S-10, S-11
- **Blockers:** A database change is likely, run by the user by hand.
- **Unknowns:**
  - Does a note changed after sending reach an order already sent? — Owner: user, at planning. Block: no.
- **Risk:** A note that the team never sees is worse than none.
- **Status:** done

### S-13: Remove a clip

- **Outcome:** footballer can remove a clip they do not want.
- **Change ID:** clip-removal
- **PRD refs:** MS-09, FR-012
- **Prerequisites:** S-11
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - The prototype removes for good after a confirmation, while FR-012 asks for undo. Which holds? — Resolved 2026-12-30: undo, in place of the clip.
  - What happens to a clip that is in a sent order? — Resolved 2026-12-30: the order keeps it.
- **Risk:** Losing a clip by accident cannot be repaired if removal is final.
- **Status:** done

### S-14: Footballer's profile

- **Outcome:** footballer can see how many clips they have and saved and how many reels they sent, and can change their password.
- **Change ID:** footballer-profile
- **PRD refs:** MS-10
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Changing a password must not lock the footballer out.
- **Status:** done

### S-15: Every screen as in the prototype

- **Outcome:** footballer can go through the whole app and find every screen as the prototype shows it.
- **Change ID:** footballer-look
- **PRD refs:** MS-06
- **Prerequisites:** S-08, S-09, S-11, S-12, S-13, S-14
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Earlier screens followed an older version of the prototype; this closes what the other slices leave.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID     | Suggested issue title                       | Ready for `/10x-plan` | Notes                                |
| ---------- | ------------- | ------------------------------------------- | --------------------- | ------------------------------------ |
| S-07       | reel-delivery | Upload a finished reel and watch it         | yes                   | Start with `/10x-new reel-delivery` |
| S-08       | reel-download | Save the finished reel to the phone         | no                    | Needs S-07                           |
| S-09       | order-status  | Show and mark the state of an order         | no                    | Needs S-07                           |
| S-10       | login-restyle | Refresh the login screen                    | yes                   | —                                    |
| S-11       | clip-library  | All clips on a "Klipy" screen               | yes                   | —                                    |
| S-12       | clip-notes    | Note on a single clip                       | yes                   | —                                    |
| S-13       | clip-removal  | Remove a clip                               | no                    | Needs S-11                           |
| S-14       | footballer-profile | Profile counts and password change     | yes                   | —                                    |
| S-15       | footballer-look    | Match every screen to the prototype    | no                    | Needs the slices above               |

## Open Roadmap Questions

1. **Paid Supabase plan: when?** Not approved. The project rule is to have it, and a staging address, before a real footballer gets an account. — Owner: user. Block: none of the slices; it gates the first real footballer.
2. **Faster clip start (`+faststart` in `Sosek1/ai-reel-montage`): do it, and when?** Not decided. — Owner: user. Block: none.
3. **Who or what marks the player's moments in a match?** (PRD) — Owner: user. Block: none.
4. **How does a match recording get from the footballer to the team?** (PRD) — Owner: research, then user. Block: none.
5. ~~**Is a removed clip hidden or deleted completely?**~~ (PRD) — Resolved 2026-12-30: hidden, the file is kept.
6. **Is this after-hours work or part of the day job?** (PRD) — Owner: user. Block: none.

## Parked

- **Filtering clips by match (FR-009)** — Why parked: the prototype's footballer screens do not have it and the app has no match data.
- **Registration and password reset by e-mail (shown on the prototype's login)** — Why parked: PRD §Access Control has no open sign-up, and the app sends no e-mail.
- **Manual checks of M-1 on phones, in Safari and with a live upload** — Why parked: the user will test later; findings come back as fixes.
- **Publishing to Instagram from the app** — Why parked: PRD §Non-Goals.
- **Notifications** — Why parked: PRD §Non-Goals; the team writes to the footballer.
- **Receiving full match recordings, running the model or engine from the app, automatic montage, payments, open sign-up, app-store app** — Why parked: PRD §Non-Goals.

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
