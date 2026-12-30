# Remove a Clip — Plan Brief

> Full plan: `context/changes/clip-removal/plan.md`
> Research: `context/changes/clip-removal/research.md`

## What & Why

The footballer can remove a clip they do not want and undo it (S-13, MS-09, FR-012). Today every clip the team sends stays in their library for good, and only an administrator can delete one.

## Starting Point

The footballer's list holds the whole pool, and sent orders cannot be changed. The player already keeps the place of a clip that is gone, which is where the undo fits.

## Desired End State

A bin above the pencil removes the clip at once. Its place says "Klip usunięty" with "Cofnij", and the clip is gone from "Klipy", the saved clips and picking. Sent reels stay as they were for both sides. The administrator sees the clip in the pool marked "Usunięty przez piłkarza".

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Hidden or deleted | Hidden, the file stays | A deleted file cannot be brought back | Research |
| Undo | "Cofnij" in the clip's place, no question before removing | A mistake costs one tap | User |
| Clip in a sent order | The order does not change; the team makes the reel with it | The user's choice, replacing that of 2026-12-24 | User, against research's advice |
| Administrator's pool | Removed clips stay, marked | Somebody must be able to delete the file for good | User |
| Note of a removed clip | Stays with the order and can be changed from the sent reel | The team still uses the clip | Follows from the order's choice |
| How long undo lasts | Until the list is taken in anew | No new screen; the user approved the limits | User |
| Storage | Column `clips.removed_at`, the only one the Worker may change | Arrives with rows already read | Research |
| No internet | Nothing is removed, a message shows, also after the footballer moved on | A waiting removal would surprise later | Research |

## Scope

**In scope:** remove and undo in "Oglądaj" and in the preview from picking; every footballer list without the clip; the mark for the administrator; a storage check; the PRD's changed rule.

**Out of scope:** changes to sent orders, notifications, a list of removed clips, a dialog, automatic deletion of files, the pick coming back after undo.

## Architecture / Approach

`PUT` and `DELETE /api/clips/:id/removed` set and clear one date. `GET /api/clips` gives removed clips in a list of their own: offers use the first list, sent reels use both. On the phone a small module of the same kind as the notes' one keeps late lists from undoing a change.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Server | Removal, undo, both lists, new orders | The SQL has to be run before the push |
| 2. Administrator | The mark in the pool and its preview | Text on a narrow tile |
| 3. Watching | The bin, "Cofnij", every other screen | Mixing up the two lists; late answers |
| 4. Preview | The same bin while picking | Undo without a place in the newest list |

**Prerequisites:** the user runs `sql/006-clip-removal.sql` in Supabase at the start of implementation.
**Estimated effort:** one implementation thread, four phases.

## Open Risks & Assumptions

- The SQL was run on a local PostgreSQL 16, not on Supabase; the smoke test checks it there.
- Whether a footballer may demand real deletion of their footage was not researched. A clip in an order cannot be deleted in the app at all.
- Four buttons on a small phone are judged on screenshots; accidental taps need a real phone.

## Success Criteria (Summary)

- The footballer removes a clip with one tap and gets it back with one tap, with its bookmark and note.
- A removed clip is offered nowhere, and a sent reel looks the same for the footballer and the team.
- The administrator sees which clips were removed and can still delete them for good.
