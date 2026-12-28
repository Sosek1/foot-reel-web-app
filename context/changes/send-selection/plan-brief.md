# Send Selection — Plan Brief

> Full plan: `context/changes/send-selection/plan.md`
> Research: `context/changes/send-selection/research.md`

## What & Why

A footballer saves clips while watching, picks which go into a reel, adds notes and sends them as a locked order (S-04). It is the north star: the first time the team learns what to assemble without talking to the player.

## Starting Point

The footballer can only swipe through their clips. Nothing can be saved or sent, and clips have no pictures.

## Desired End State

A tap on the bookmark saves a clip for good, also without a connection. "Zrób rolkę" leads through picking and notes to a sent order, which "Rolki" then shows. Nobody can change a sent order or delete its clips.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Reels per order | always one; FR-007 changed | a good simplification to start with | Plan (user) |
| Notes | for the whole reel, with a link, optional, up to 1000 characters | on the prototype's screen before sending | Plan (user) |
| Screens | "Rolki", a sent reel and the preview are in; notes on a clip, "Klipy" and removing a clip are not | agreed list of the prototype's screens | Plan (user) |
| Pictures | made in the administrator's browser on upload; the same files selected again add missing ones | no new service, about 12 KB each | Plan (user) |
| Saving | each tap goes to the server, one at a time, and waits on the phone until confirmed | phone storage alone can be deleted by Safari | Research |
| Order | one row, ID made on the phone | a repeated send cannot make a second order | Research |
| Lock | the database key itself cannot update or delete orders | not only the app's promise | Research, Plan |
| Clips after sending | all stay saved; sent ones get a badge "W rolce" (changed 2026-12-28; grouping later) | nothing the footballer marked disappears | Implementation (user) |
| Order that did not go through | waits in "Rolki"; never sent by itself | sending is final, so it stays the footballer's act | Plan (user) |
| Deleting an ordered clip | refused | an order would lose its clips | Plan (user) |
| "Obejrzyj od początku" | counts as "Oglądaj" | the same clips are not announced twice | Plan (user) |
| End of the clips | stays a screen, with the prototype's content | works today; the drawer is only a different form | Plan (user) |
| The phone's Back | closes the top screen, no router | otherwise it leaves the app just before sending | Plan review (user) |
| Staging, paid Supabase plan | before a real footballer, not in this change | nobody real uses the app yet | Plan (user) |

## Scope

**In scope:**
- pictures, saving, picking, preview, notes, sending, "Rolki", protection of ordered clips

**Out of scope:**
- the administrator's view of orders (S-05), stages of an order, notes on a single clip, "Klipy", removing clips, several reels in one order, staging

## Architecture / Approach

Two new tables, `clip_marks` and `orders`. The rules on the phone live in two tested modules: `marks.ts` (what is shown, sent and waiting) and `draft.ts` (the unsent order). Marks and orders share one queue that sends one request at a time.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Pictures of Clips | a JPEG with each upload | making it in Safari is not tried |
| 2. Saves and Orders API | tables, routes, lock | must not be pushed before the user runs the SQL |
| 3. Saving Clips While Watching | the bookmark, also offline | moving buttons into the scrolled area on an iPhone |
| 4. New Reel | picking, notes, sending | a lost answer must not double or lose an order |
| 5. "Rolki" Tab | saved and sent reels | small |

**Prerequisites:** the user runs one SQL file in Supabase, free, before Phase 2 is pushed.
**Estimated effort:** one implementation thread across five phases, with that one wait.

## Open Risks & Assumptions

- No real footballer has an account yet. If one does, staging and backups come first.
- Taps made offline on a phone that never opens the app again with a connection are lost. The app shows that they are not saved yet.
- Picks and notes of an unsent order live only on that phone. Saved clips are on the server.
- Nothing is checked on real phones until the user tries it; the phone checks of S-03 are open too.
- The prototype keeps changing. The plan follows one saved version.

## Success Criteria (Summary)

- A footballer sends a selection from a phone, and the team has exactly one order with the right clips and notes.
- Closing the app or losing the connection at any moment loses neither saved clips nor an order.
- A sent order cannot be changed, and its clips cannot be deleted.
