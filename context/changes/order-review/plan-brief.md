# Order Review — Plan Brief

> Full plan: `context/changes/order-review/plan.md`
> Research: `context/changes/order-review/research.md`

## What & Why

The administrator sees each sent order with its footballer, clips and notes, and takes the clips to the montage outside the app (S-05). Without it the team does not know what was chosen. By the user's decision the whole panel also takes the prototype's dark look.

## Starting Point

Orders are stored completely, but only footballers can read their own. The panel is a light page with a list of footballers and, in its place, one footballer's pool with uploading.

## Desired End State

A dark panel with "Piłkarze", "Wyślij klipy", "Zamówienia" and "Profil", for a phone and a laptop. An order shows its notes and clips; each clip can be watched, its name copied and its file downloaded under its own name. Clips reach a footballer only after "Wyślij".

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| After the reel is assembled | nothing in the app: no finished reel, no mark | the date is enough for a few orders; can be added later | Plan (user) |
| Taking clips to the montage | copy the name and download the clip | works also without the originals and with repeated names | Plan (user) |
| Look | the prototype's dark look in the whole panel, now | the user's choice over a switch in the light layout | Plan (user) |
| When uploaded clips are visible | all after "Wyślij" | a wrong file can be removed first; closing the page before means uploading again | Plan (user) |
| Phases | five, in one plan | orders work after the third | Plan (user) |
| Prototype's functions left out | "Zmień hasło", an e-mail with a link, notes on a clip, dark login | the app has none of them, and login is shared | Plan (user) |
| Download | a signed link that R2 turns into a saved file | large files never go through the API | Research |
| Proof of the download | the smoke test, on the real R2, in Phase 1 | R2 does not document it and the local bucket ignores it | Plan |
| Upload while changing tabs | goes on | it lives above the tabs | Plan |
| Back with unsent files | asks instead of leaving the app | the files are not in the pool yet and would be lost | Plan review (user) |
| A removed file | also deleted from R2 | it would otherwise stay unseen | Plan |

## Scope

**In scope:**
- orders and download API, dark frame and menu, orders, footballers' list and page, sending clips, profile with logging out

**Out of scope:**
- finished reels, state of an order, notes on single clips, changing the administrator's password, e-mails, notifications, downloading all clips at once, the login screen

## Architecture / Approach

Read-only routes under `/api/admin/orders` join orders with names from accounts and clips. No SQL. The panel reuses the footballer's stack of screens for the phone's Back. The upload queue confirms files on "Wyślij" instead of one by one; confirming is already a separate, repeatable request.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Orders and Download API | routes, and a download proved on the real R2 | R2 may ignore the header; the plan has a way out |
| 2. Dark Frame and Menu | the new frame with today's functions | breaking something that works |
| 3. "Zamówienia" | list, order, preview, copying, downloading | Safari's rules for copying and downloading |
| 4. "Piłkarze" | list, page with pictures, deleting in the preview | small |
| 5. "Wyślij klipy" | recipient, progress, removing, sending together | the largest change to a working queue |

**Prerequisites:** none; nothing to run in Supabase or Cloudflare.
**Estimated effort:** one implementation thread across five phases.

## Open Risks & Assumptions

- If R2 ignores the header, "Pobierz" opens the clip in a new tab, to be saved from the browser's menu.
- The list does not show which orders are done. With more footballers this will be missed.
- Files uploaded but not sent are lost when the page closes, and can remain in R2.
- Safari is checked only by the user. On an iPhone, closing the page with unsent files cannot be stopped; Back asks first.
- The prototype keeps changing. The plan follows one saved version.

## Success Criteria (Summary)

- An administrator opens an order in the live app and has all its clips and notes, without asking the footballer.
- A downloaded file is the right clip under its original name.
- A footballer sees new clips only after "Wyślij", and every function the panel has today still works.
