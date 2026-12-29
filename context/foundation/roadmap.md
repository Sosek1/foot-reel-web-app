---
project: "Foot Reel"
version: 1
status: draft
created: 2026-12-24
updated: 2026-12-29
prd_version: 1
main_goal: speed
top_blocker: time
milestone_id: first-sent-selection
milestone_seq: 1
milestone_status: done
---

# Roadmap: Foot Reel

> Derived from `context/foundation/prd.md` (v1), `tech-stack.md` and the repository baseline.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-1: First sent selection** — Status: done

- **Intent:** A real footballer goes through their clips on a phone and sends a selection the team can assemble reels from, without talking to the team.
- **Source materials:** `context/foundation/prd.md` (v1)
- **Done when:** every F-NN and S-NN below is `done`. The PRD's hard deadline for this scope is 2026-12-28.
- **Scope anchors:** FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, US-01 (every PRD must-have).

## Vision recap

3rd and 4th league footballers have plays in their match recordings that they want to show on social media, but have nobody to edit them, and manual editing does not pay off at this level. Foot Reel is where the client picks the moments and the team assembles the reels. The first version ends at choosing clips: clips arrive ready, and finished reels are sent by link outside the app.

## North star

**S-04: The footballer sends their selection** — it is the PRD's primary success criterion, and the four days are spent reaching it first.

"North star" means the smallest end-to-end slice whose delivery would show that the product works. It is placed as early as its prerequisites allow.

## At a glance

| ID   | Change ID            | Outcome (user can …)                                             | Prerequisites | PRD refs                      | Status   |
| ---- | -------------------- | ---------------------------------------------------------------- | ------------- | ----------------------------- | -------- |
| F-01 | first-deploy         | (foundation) the current skeleton is live and redeploys on merge | —             | NFR (iPhone and Android)      | done        |
| S-01 | footballer-login     | log in by role; (admin) create a footballer's account            | F-01          | FR-001, FR-004, Access Control | done        |
| S-02 | clip-upload          | (admin) upload many clips at once to a footballer's pool         | S-01          | FR-002                        | done     |
| S-03 | swipe-browsing       | (footballer) swipe through and play their own clips on a phone   | S-02          | FR-005, US-01                 | done     |
| S-04 | send-selection       | (footballer) mark clips and send them as an order for one reel   | S-03          | FR-006, FR-007, US-01         | done     |
| S-05 | order-review         | (admin) see each order with its clips and notes                  | S-04          | FR-003, US-01                 | done        |

## Baseline

What is in the codebase as of 2026-12-24 (commit `0d73a9e`). Foundations below do not re-scaffold it.

- **Frontend:** partial — React, Vite, Tailwind and shadcn/ui wired; one demo page (`src/react-app/App.tsx`), no routing.
- **Backend / API:** partial — Hono app with `/api/health` only (`src/worker/index.ts`).
- **Data:** absent — no database client, no schema, no R2 binding (`wrangler.json`).
- **Auth:** absent.
- **Deploy / infra:** partial — `wrangler.json` and a dry run in `npm run check`; never deployed, no CI workflow.
- **Observability:** partial — Workers observability and source maps enabled in `wrangler.json`.

There is no test runner yet.

## Foundations

### F-01: First deploy

- **Outcome:** (foundation) the existing skeleton runs on a public HTTPS address and a merge to `main` deploys it.
- **Change ID:** first-deploy
- **PRD refs:** NFR (current iPhone and Android browsers), Guardrail (works comfortably on a phone); `tech-stack.md` (auto-deploy on merge)
- **Unlocks:** phone verification of S-01, S-03 and S-04; the real footballer's use of S-04
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** Cloudflare access for deployment (an API token stored as a GitHub secret), to be provided by the user.
- **Unknowns:**
  - Should the vulnerable versions pinned by the template (2 critical, 9 high in `npm audit`, among them `hono` and `vite`) be updated before the first deploy? Recommended: yes, here. — Owner: user. Block: no.
  - Is the user's existing Cloudflare subscription the Workers Paid plan? — Owner: user. Block: no.
- **Risk:** Placed first so that account and deployment problems show on day one and not on the deadline. Keep it to deploying what exists.
- **Status:** done

## Slices

### S-01: Footballer and administrator login

- **Outcome:** user can log in and lands on a screen for their role; a footballer can reach only their own data. An administrator can create a footballer's account and set a new password from the interface.
- **Change ID:** footballer-login
- **PRD refs:** FR-001, FR-004, Access Control, Guardrail (never sees another footballer's material)
- **Prerequisites:** F-01, a Supabase project
- **Parallel with:** —
- **Blockers:** Supabase project and its keys, to be provided by the user.
- **Unknowns:**
  - None. Login method resolved 2026-12-28: e-mail and password.
- **Risk:** Every later slice depends on knowing who is asking. Only the first administrator is created by hand. Account screens were planned as S-06 and moved here on 2026-12-28 by the user's decision, which puts them before the north star.
- **Status:** done

### S-02: Upload clips to a footballer's pool

- **Outcome:** administrator can pick a footballer and upload many ready clips at once into that footballer's pool.
- **Change ID:** clip-upload
- **PRD refs:** FR-002
- **Prerequisites:** S-01, an R2 bucket
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - Which real clips are used to test (length, size, format)? The engine's one-clip-per-window output is still being reworked. — Owner: user. Block: no.
- **Risk:** Files go straight to R2 as links, never through the API (`tech-stack.md`). Browsing cannot be judged without real clips in the pool.
- **Status:** done

### S-03: Swipe through clips

- **Outcome:** footballer can browse their own clips one at a time by swiping and play each on a phone.
- **Change ID:** swipe-browsing
- **PRD refs:** FR-005, US-01, NFR (next clip starts in under one second on LTE), NFR (current iPhone and Android browsers)
- **Prerequisites:** S-02
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - How should clips be loaded ahead so the next one starts in under a second on LTE, on both iPhone and Android? — Owner: research. Block: no.
- **Risk:** The least certain technical part: phone video autoplay and preloading differ between browsers. Check it on a real phone before building marking on top.
- **Status:** done

### S-04: Send the selection

- **Outcome:** footballer can mark clips, pick some, add notes and send them for one reel; the selection is then a locked order, and a new order can be placed from the same clips.
- **Change ID:** send-selection
- **PRD refs:** FR-006, FR-007, FR-008 (notes on the whole reel), US-01, NFR (an interrupted session keeps its marks), Guardrail (a selection is never lost)
- **Prerequisites:** S-03
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** The north star. Marks must be saved as they are made, not only on sending.
- **Status:** done

### S-05: Administrator sees the order

- **Outcome:** administrator can see each sent order with the footballer, the chosen clips and the notes, and start the montage from it outside the app.
- **Change ID:** order-review
- **PRD refs:** FR-003, US-01
- **Prerequisites:** S-04
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Small, and the step that closes the flow: without it the team does not know what was chosen.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID         | Suggested issue title                       | Ready for `/10x-plan` | Notes                        |
| ---------- | ----------------- | ------------------------------------------- | --------------------- | ---------------------------- |
| F-01       | first-deploy      | Deploy the skeleton and deploy on merge     | yes                   | Start with `/10x-new first-deploy` |
| S-01       | footballer-login  | Footballer and administrator login          | no                    | Needs F-01                   |
| S-02       | clip-upload       | Upload many clips to a footballer's pool    | no                    | Needs S-01                   |
| S-03       | swipe-browsing    | Swipe through and play clips on a phone     | no                    | Needs S-02                   |
| S-04       | send-selection    | Mark clips and send a locked order          | no                    | Needs S-03                   |
| S-05       | order-review      | Show sent orders to the administrator       | no                    | Needs S-04                   |

## Open Roadmap Questions

From the PRD's `## Open Questions`:

1. **Who or what marks the player's moments in a match?** The engine follows the ball, does not know a specific player, and needs the time windows given to it. — Owner: user. Block: none in this milestone (the app receives ready clips).
2. **How does a match recording get from the footballer to the team in the first version?** — Owner: research, then user. Block: none (upload of recordings is out of the first version).
3. **Is a removed clip moved to a "removed" folder or deleted completely?** — Owner: research / plan. Block: none (clip removal is parked).
4. **Is this after-hours work or part of the day job?** `after_hours_only: true` is an assumption. — Owner: user. Block: none, but it decides how much time there really is before 2026-12-28.

## Parked

- **S-06 `create-footballer`** — Not parked: merged into S-01 on 2026-12-28; the ID is not reused.
- **Notes on a single clip (part of FR-008)** — Why parked: nice-to-have; notes on the whole reel moved to S-04 on 2026-12-28.
- **Filtering clips by match (FR-009)** — Why parked: nice-to-have, not needed in the first version.
- **Moving an order to the next stage (FR-010) and showing the stage to the footballer (FR-011)** — Why parked: nice-to-have, demoted because of the deadline.
- **Removing a clip and undoing it (FR-012)** — Why parked: nice-to-have, demoted because of the deadline.
- **Receiving full match recordings** — Why parked: PRD §Non-Goals.
- **Delivering finished reels and publishing to Instagram** — Why parked: PRD §Non-Goals.
- **Running the model or the engine from the app, and automatic montage** — Why parked: PRD §Non-Goals.
- **Payments, open sign-up, club or agent accounts, notifications, app-store app** — Why parked: PRD §Non-Goals.

## Milestone History

- **M-1: First sent selection** (`first-sent-selection`) — closed 2026-12-29. All six items are live: a footballer can log in, swipe through clips and send a selection, and an administrator sees the order. Not yet proven with a real footballer: no real account exists, and phone, Safari and live-upload manual checks are unverified.

## Done

- **F-01: (foundation) the existing skeleton runs on a public HTTPS address and a merge to `main` deploys it.** — Archived 2026-12-28 → `context/archive/2026-12-24-first-deploy/`. Lesson: —.
- **S-01: user can log in and lands on a screen for their role; a footballer can reach only their own data. An administrator can create a footballer's account and set a new password from the interface.** — Archived 2026-12-28 → `context/archive/2026-12-28-footballer-login/`. Lesson: —.
- **S-02: administrator can pick a footballer and upload many ready clips at once into that footballer's pool.** — Archived 2026-12-28 → `context/archive/2026-12-28-clip-upload/`. Lesson: —.
- **S-03: footballer can browse their own clips one at a time by swiping and play each on a phone.** — Archived 2026-12-28 → `context/archive/2026-12-28-swipe-browsing/`. Lesson: —.
- **S-04: footballer can mark clips, pick some, add notes and send them for one reel; the selection is then a locked order, and a new order can be placed from the same clips.** — Archived 2026-12-28 → `context/archive/2026-12-28-send-selection/`. Lesson: —.
- **S-05: administrator can see each sent order with the footballer, the chosen clips and the notes, and start the montage from it outside the app.** — Archived 2026-12-29 → `context/archive/2026-12-28-order-review/`. Lesson: —.
