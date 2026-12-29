---
project: "Foot Reel"
version: 1
status: draft
created: 2026-12-24
updated: 2026-12-29
prd_version: 1
main_goal: speed
top_blocker: capacity
milestone_id: reel-handover
milestone_seq: 2
milestone_status: open
---

# Roadmap: Foot Reel

> Derived from the user's description of 2026-12-29, `context/foundation/prd.md` (v1) and the codebase.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-2: Reel handover** — Status: open

- **Intent:** The footballer gets the finished reel in the app, which closes the process: today it cannot be handed to them even when the match is processed and the clips are uploaded.
- **Source materials:** user description (anchors below) and `context/foundation/prd.md` (v1) for FR-010 and FR-011.
- **Done when:** every F-NN and S-NN below is `done`.
- **Scope anchors:**
  - MS-01: An administrator uploads the assembled reel to an order.
  - MS-02: The footballer watches their finished reel in the app.
  - MS-03: The footballer saves the reel to their device, in the same quality as it was uploaded.
  - MS-04: The footballer sees where their order stands (FR-011).
  - MS-05: An administrator marks an order as in montage and sees which orders still wait (FR-010).

This milestone brings in scope that PRD v1 left out of the first version (delivery of finished reels), by the user's decision of 2026-12-29.

## Vision recap

3rd and 4th league footballers have plays in their match recordings that they want to show on social media, but nobody to edit them. Foot Reel is where they pick the moments and the team assembles the reel. After M-1 the choosing works; the finished reel still has no way back through the app.

## North star

**S-07: The footballer watches the finished reel** — the north star, meaning the smallest end-to-end slice that proves the milestone works: a reel goes from the team to the footballer inside the app.

## At a glance

| ID   | Change ID     | Outcome (user can …)                                                        | Prerequisites | PRD refs                     | Status   |
| ---- | ------------- | --------------------------------------------------------------------------- | ------------- | ---------------------------- | -------- |
| S-07 | reel-delivery | (admin) upload the finished reel to an order; (footballer) watch it         | —             | MS-01, MS-02                 | ready    |
| S-08 | reel-download | (footballer) save the finished reel to their phone                          | S-07          | MS-03                        | proposed |
| S-09 | order-status  | (footballer) see where an order stands; (admin) mark it and see what waits  | S-07          | MS-04, MS-05, FR-010, FR-011 | proposed |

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
- **Status:** ready

### S-08: Save the reel to the phone

- **Outcome:** footballer can save the finished reel to their phone and post it from there.
- **Change ID:** reel-download
- **PRD refs:** MS-03, NFR (current iPhone and Android browsers)
- **Prerequisites:** S-07
- **Parallel with:** S-09
- **Blockers:** —
- **Unknowns:**
  - What does it take for the file to land in the photo gallery on iPhone and Android, not only in downloads? — Owner: research. Block: no.
- **Risk:** Saving from a browser differs most between phones and can only be fully confirmed on real ones.
- **Status:** proposed

### S-09: State of an order

- **Outcome:** footballer can see whether an order is sent, in montage or ready; administrator can mark it as in montage and see which orders still wait.
- **Change ID:** order-status
- **PRD refs:** MS-04, MS-05, FR-010, FR-011
- **Prerequisites:** S-07
- **Parallel with:** S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** A state nobody updates misleads, so "ready" should follow from the uploaded reel and not from a separate click.
- **Status:** proposed

## Backlog Handoff

| Roadmap ID | Change ID     | Suggested issue title                       | Ready for `/10x-plan` | Notes                                |
| ---------- | ------------- | ------------------------------------------- | --------------------- | ------------------------------------ |
| S-07       | reel-delivery | Upload a finished reel and watch it         | yes                   | Start with `/10x-new reel-delivery` |
| S-08       | reel-download | Save the finished reel to the phone         | no                    | Needs S-07                           |
| S-09       | order-status  | Show and mark the state of an order         | no                    | Needs S-07                           |

## Open Roadmap Questions

1. **Paid Supabase plan: when?** Not approved. The project rule is to have it, and a staging address, before a real footballer gets an account. — Owner: user. Block: none of the slices; it gates the first real footballer.
2. **Faster clip start (`+faststart` in `Sosek1/ai-reel-montage`): do it, and when?** Not decided. — Owner: user. Block: none.
3. **Who or what marks the player's moments in a match?** (PRD) — Owner: user. Block: none.
4. **How does a match recording get from the footballer to the team?** (PRD) — Owner: research, then user. Block: none.
5. **Is a removed clip hidden or deleted completely?** (PRD) — Owner: research / plan. Block: none.
6. **Is this after-hours work or part of the day job?** (PRD) — Owner: user. Block: none.

## Parked

- **Easier choosing** (grouping saved clips into new and already in a reel, notes on a single clip, removing clips (FR-012), filtering by match (FR-009), "Wszystkie klipy") — Why parked: the user liked the direction; it is the candidate for the next milestone.
- **Manual checks of M-1 on phones, in Safari and with a live upload** — Why parked: the user will test later; findings come back as fixes.
- **Publishing to Instagram from the app** — Why parked: PRD §Non-Goals.
- **Notifications** — Why parked: PRD §Non-Goals; the team writes to the footballer.
- **Receiving full match recordings, running the model or engine from the app, automatic montage, payments, open sign-up, app-store app** — Why parked: PRD §Non-Goals.

## Milestone History

- **M-1: First sent selection** (`first-sent-selection`) — closed 2026-12-29. All six items are live: a footballer can log in, swipe through clips and send a selection, and an administrator sees the order. Not yet proven with a real footballer: no real account exists, and phone, Safari and live-upload manual checks are unverified.

## Done

- **F-01: (foundation) the existing skeleton runs on a public HTTPS address and a merge to `main` deploys it.** — Archived 2026-12-28 → `context/archive/2026-12-24-first-deploy/`. Lesson: —.
- **S-01: user can log in and lands on a screen for their role; a footballer can reach only their own data. An administrator can create a footballer's account and set a new password from the interface.** — Archived 2026-12-28 → `context/archive/2026-12-28-footballer-login/`. Lesson: —.
- **S-02: administrator can pick a footballer and upload many ready clips at once into that footballer's pool.** — Archived 2026-12-28 → `context/archive/2026-12-28-clip-upload/`. Lesson: —.
- **S-03: footballer can browse their own clips one at a time by swiping and play each on a phone.** — Archived 2026-12-28 → `context/archive/2026-12-28-swipe-browsing/`. Lesson: —.
- **S-04: footballer can mark clips, pick some, add notes and send them for one reel; the selection is then a locked order, and a new order can be placed from the same clips.** — Archived 2026-12-28 → `context/archive/2026-12-28-send-selection/`. Lesson: —.
- **S-05: administrator can see each sent order with the footballer, the chosen clips and the notes, and start the montage from it outside the app.** — Archived 2026-12-29 → `context/archive/2026-12-28-order-review/`. Lesson: —.
