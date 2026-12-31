# An Order And Its Finished Reel — Plan Brief

> Full plan: `context/changes/admin-order-view/plan.md`
> Research: `context/changes/admin-order-view/research.md`

## What & Why

The administrator's order gets the prototype's look, plays its finished reel in place, and takes a reel dropped as a file. The team works on orders here every day, and this screen still has its first, plain layout.

## Starting Point

Notes, links, copying, downloading, adding, replacing and removing a reel, and the check before sending all work today, in one narrow column. The API already gives everything needed.

## Desired End State

On a computer the reel stands on the left, with notes and clips on the right; on a phone they follow one another. A finished reel plays by itself without sound. A file dropped on the reel's place opens the check with the footballer's name, and nothing is sent before "Wyślij".

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Playing on opening | By itself, muted | As in the prototype; the right reel is seen at once | Plan (user) |
| Full screen | Today's preview with a time bar | Checking a reel is faster when one can jump | Plan (user) |
| Dropping on a finished reel | Replaces it, through the check | As in the prototype; the check guards against a mistake | Plan (user) |
| "Usuń" | A quieter button under the reel | A reel sent to the wrong person must go quickly | Plan (user) |
| "Pobierz" on a clip | Stays | The user chose it in S-05, and MS-08 keeps what works | Research |
| Several dropped files | None is taken, "Upuść jeden plik." | Guessing could send the wrong reel | Research |
| Failed replacement | Says the footballer still sees the previous reel | Today the old reel just disappears from the screen | Research |
| Refused automatic request | Never leaves the panel | Files not sent yet would be lost | Research |
| Number of columns | Follows the content's width | The side column can be open on a narrow window | Research |
| Links in the notes | One within a sentence stays in the text too | Otherwise nobody knows which link is which | Plan review (user) |
| The preview's link | The one already playing | A new link would download the reel again | Plan review (user) |
| Long file names | Wrap, are not cut as in the prototype | Names often differ only at the end | Plan |

## Scope

**In scope:**
- The order's layout on a phone and on a computer
- The reel playing in the order
- Dropping a file, and "Podmień rolkę" in the top bar on a computer

**Out of scope:**
- API and database changes, files above 100 MB
- Clip filters (S-18), the sending screen (S-19), a centred preview window (S-20)
- Any visible change for the footballer

## Architecture / Approach

One tree with CSS for both layouts, so the reel is never loaded twice. The footballer's player is reused with its link's address passed in. A dropped file joins the path of a chosen one, which ends in the unchanged check. The bar's button reaches the order's file window through a ref.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. The order in the new layout | The prototype's look with every present function | Something the prototype omits gets lost |
| 2. The reel plays in place | Muted playing, a click to the preview | The player is shared with the footballer |
| 3. Dropping a file and the bar's button | Drop to add or replace, button in the bar | A way around the check |

**Prerequisites:** S-16, which is done. Nothing to set up in outside services.
**Estimated effort:** one implementation thread, three phases.

## Open Risks & Assumptions

- Playing and sound on a real phone, and dropping in Safari and Firefox, cannot be checked by the thread.
- Every opening of a finished order downloads up to 100 MB.
- The widths are calculated and get their first real check in Phase 1.

## Success Criteria (Summary)

- The team does everything it does today, on a screen that looks like the prototype.
- No file reaches a footballer without "Wyślij" in the check.
- The footballer's reel works exactly as before.
