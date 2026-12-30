# Note on a Clip — Plan Brief

> Full plan: `context/changes/clip-notes/plan.md`
> Research: `context/changes/clip-notes/research.md`

## What & Why

The footballer can add, change and remove a note on a single clip, and the administrator reads it with the order (S-12, MS-08, FR-008). Today there is only one text for the whole reel, so a wish about one play has no place of its own.

## Starting Point

An order holds its clips and one text, and cannot be changed after sending. Nothing stores a clip's note. The footballer's screens already keep saved, used and watched clips up to date between lists.

## Desired End State

A pencil above the bookmark opens a drawer with one field. The note shows over the clip, and a small pencil marks its picture everywhere. The administrator reads the newest note under the file name, with a dated line when it changed after sending.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Note changed after sending | Reaches the order already sent | The team always reads the newest one | User, against research's advice |
| Sign of such a change | "Zmieniona po wysłaniu" with the date; a removed note leaves no sign | There are no notifications, so a change is easy to miss | User |
| Where notes live | One new table; the order keeps no copy | Follows from the first decision | Plan |
| Note after sending | Stays on the clip | Clearing it would take it from the team | Follows from the first decision |
| Saving a note | Also saves the clip | Only saved clips can be sent | User |
| Without internet | Not saved; the text waits in the open drawer | The footballer is never told "saved" too early | User, on research's advice |
| Length | 300 characters | It is a hint, and the clip shows three lines | User, on research's advice |
| Closing without "Zapisz" | Drops the change without a question | As in the prototype | User |
| Editing from a sent reel | Possible, in the preview | A change reaches the team | User |

## Scope

**In scope:**
- table, route, notes in both lists, check after deploy
- the note and the date line in the administrator's order
- button, note and drawer in the player and the preview
- the icon on pictures, and a corrected sentence before sending

**Out of scope:**
- history of texts, notifications, a sign on the list of orders
- notes on clips that were not sent, for the administrator
- removing clips (S-13)

## Architecture / Approach

`PUT /api/clips/:id/note` writes to the new table `clip_notes`. `GET /api/clips` and the administrator's order read from it, and the order compares the note's date with its own. On the phone a small store holds the notes, changes them only after the server confirms, and does not let a late list bring an old one back. The drawer is one more screen of the existing stack.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. The server keeps notes and hands them out | Table, route, both lists, check | Code live before the SQL would leave the footballer without clips |
| 2. The administrator reads notes in the order | Note and date line under the file name | A long note crowding the row |
| 3. The footballer writes a note while watching | Button, note, drawer | The phone's keyboard over the drawer |
| 4. Notes in the grids and in the preview | Icon, preview, corrected sentence | Too many signs on a small picture |

**Prerequisites:** the user runs `sql/005-clip-notes.sql` in Supabase before Phase 1 is pushed.
**Estimated effort:** one implementation thread, four deploys.

## Open Risks & Assumptions

- The team may have cut the clip before the note changed. The drawer says so; nothing prevents it.
- The PRD says that a sent order is locked. Notes on clips are now an exception to it.
- S-13 has to decide what happens to the note of a removed clip that is in a sent order.
- The keyboard on a real iPhone is not checked until someone tries it.

## Success Criteria (Summary)

- A note written on the phone stands under the right file in the administrator's order
- A note changed after sending shows there with its date
- The footballer never sees "saved" for a note the server does not have
