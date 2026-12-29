# Reel Delivery — Plan Brief

> Full plan: `context/changes/reel-delivery/plan.md`
> Research: `context/changes/reel-delivery/research.md`

## What & Why

An administrator uploads the finished reel to a sent order, and the footballer watches it in the app (S-07). Today the process does not close: a reel cannot be handed over even when the match is processed and the clips are uploaded.

## Starting Point

Clips already go from the browser straight to R2, and orders are stored and locked. There is no place for a reel in the database, the API or on any screen.

## Desired End State

"Rolki" shows orders "W montażu" and a gallery of "Gotowe". A finished order has the reel at its top, with sound and a full screen. The administrator adds the reel in the order, after watching the file, and can replace or remove it.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| A reel already seen | can be replaced and removed | a reel with another player must go at once | Plan (user) |
| When the footballer gets it | after the administrator watched it and pressed "Wyślij" | a wrong reel is the worst failure | Plan (user) |
| Largest reel | 100 MB, as for clips | the user's choice over the recommended 500 MB; about 34 s to 2 min by quality | Plan (user) |
| An order without a reel | "W montażu" from the moment of sending | as in the prototype | Plan (user) |
| Footballer's two screens | the prototype's layout; "Zrób kolejną rolkę" stays | the target the user named; the button works today | Plan (user approved with the phases) |
| Where the reel is stored | a table of its own, bound to order and footballer together | the database refuses a mismatch, and orders stay locked | Research |
| Several reels for one order | the newest counts; older ones are deleted | no moment without a reel while replacing | Research |
| Removing | older ones first, the chosen one last | otherwise a leftover old reel would come back | Plan |
| A file that this browser cannot play | cannot be sent | it would probably fail on some phones too | Plan |
| Coming back to the app | the list of reels refreshes by itself | the footballer comes from the message that it is ready | Plan |
| Administrator's part | one separate component | the user is designing that side now | Research |

## Scope

**In scope:** the table and its SQL, the routes, "Rolki" and the opened order, the player, adding, checking, replacing and removing a reel.

**Out of scope:** "Udostępnij" and "Pobierz rolkę" (S-08), states set by hand and marks in the administrator's list (S-09), files above 100 MB, notifications, a new look of the administrator's side, the footballer's other screens.

## Architecture / Approach

Browser → signed link → R2, then a confirmation writes the row, as for clips. The footballer is read from the stored order and never sent by the browser. The order's ID is in the file's key. The footballer gets a link by session and order together. The upload lives above the panel's tabs and joins the present warnings.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Database and API | table, all routes, a check after the deploy | the SQL has to run before the push |
| 2. The footballer watches the reel | both screens and the player | starting with sound on an iPhone |
| 3. The administrator adds the reel | choosing, checking, sending, replacing, removing | leaving during an upload |

**Prerequisites:** the user runs `sql/003-reels.sql` once in Supabase before Phase 1 goes to `main`. Free of charge.
**Estimated effort:** one thread, three phases, one wait for the user.

## Open Risks & Assumptions

- No real finished reel was measured. One above 100 MB has to be made smaller outside the app; raising the limit later is a small change.
- Playback and sound on real phones can only be checked by hand.
- "W montażu" is shown before anyone starts the montage. S-09 has to decide whether it still needs the state "wysłane".
- The administrator's component may be replaced soon by the user's design.

## Success Criteria (Summary)

- A reel sent to an order plays for that order's footballer and for nobody else.
- A replaced or removed reel is gone from the app and from the storage.
- Nothing reaches the footballer before "Wyślij".
