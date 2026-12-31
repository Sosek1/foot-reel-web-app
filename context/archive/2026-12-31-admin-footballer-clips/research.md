---
date: 2026-12-31T15:01:54+00:00
researcher: Claude (Opus 5.6)
git_commit: ff66bb6
branch: claude/project-thread-uuqwpi
repository: foot-reel-web-app
topic: "admin-footballer-clips: filter a footballer's clips by what happened to them"
tags: [research, admin, clips, filters, notes, marks, views]
status: complete
last_updated: 2026-12-31
last_updated_by: Claude (Opus 5.6)
---

# Research: a footballer's clips, filtered for the administrator

## Research question

S-18 (`change.md`, roadmap MS-04, MS-08): what does the prototype show in a footballer's "Klipy"; what do the API and the screen give
and lack; and what happens there to clips the footballer removed, which the prototype does not show?

Method: reading the code at `ff66bb6` and the prototype. Nothing was run, rendered or measured. The prototype is
`/mnt/project-files/prototyp/wersja-1798571074-bcd8/Main.dc.html`; the live artifact still has version `1798657192-6044`, the one whose
files S-16's research found equal to this copy. "Prototype" lines below are lines of that file.

## Summary

1. **The data exists; no SQL is needed.** Saves, views, notes and orders are each read per footballer today, for the footballer's own
   list (`watchableClips`, `src/worker/clips/clips.ts:219`). The administrator's list (`poolClips`, line 180) reads only `clips`.
2. **The rules and signs exist too.** `library()` splits clips into the four filters and `TileSigns` draws "in a reel" and "has a note".
   Both can be used as they are, so the team and the footballer cannot get different answers from the same data.
3. **The change is small:** four more fields in one answer, four buttons and the signs in `PageClips.tsx`, and the note in the preview.
   No new route, no new screen, no change for the footballer.
4. **Removed clips need a rule.** Recommended: they appear only under "Wszystkie", marked as today. "Nowe", "Zapisane" and "W rolkach"
   then hold the same clips as the footballer's own filters.
5. **The team starts to see more than the footballer is told:** what they watched and saved, and notes on clips they never sent. Two
   earlier plans left this out on purpose; MS-04 replaces that. It is a point for the user to confirm, not a technical obstacle.

## Findings

### 1. What the prototype shows

The same on a phone (lines 470-489) and in the "Klipy" panel on a computer (lines 65-83), apart from spacing:

- **Four round buttons**, one chosen: "Wszystkie", "Nowe", "Zapisane", "W rolkach". No counts: the script computes them (`ileK1` to
  `ileK3`, line 905), but nothing displays them. The chosen one is light with dark text (line 906). Each is 44 px high to the touch and
  32 px to the eye. On a computer they stand to the right of the "Klipy" heading; on a phone they are a row that can scroll sideways.
- **It starts on "Wszystkie"** each time a footballer is opened, also after "Zobacz klipy" (`pilSeg: 0`, lines 846 and 913).
- **The buttons are hidden when the footballer has no clips** (`pilMaKlipy`, line 903).
- **Signs on a tile:** a yellow bookmark in the top right corner when saved; in the bottom left corner a clapperboard when in a reel and
  a pencil when noted. There is no sign for "watched" or "new".
- **Empty texts** (line 904): "Ten piłkarz nie ma jeszcze klipów.", "Wszystkie klipy są już obejrzane.", "Piłkarz nie ma zapisanych
  klipów.", "Żaden klip nie trafił jeszcze do rolki."
- **The preview** opened from a tile shows the note, at most three lines, and nothing about saves or reels (lines 576-581, 850).
- "W rolkach" means in any sent order, with or without a finished reel (`uz`, line 898).
- Removed clips are left out of everything (`zywe`, line 626).

**One difference between the prototype and the app.** The prototype's "Nowe" for the administrator is "not watched and not in a reel"
(line 899). The app's is "not watched, not saved and not in a reel" (`src/react-app/lib/library.ts:12-22`). They differ for a clip
that is saved but has no recorded view. Recommended: the app's rule, so that both sides mean the same by "Nowe".

### 2. The API

- `GET /api/admin/footballers/:id/clips` (`src/worker/routes/admin-clips.ts:44`) gives ID, name, size, date, date of removal and a
  picture's link. It does not check the account, so it also answers for one that is no longer a footballer's.
- `watchableClips` reads `clips`, marks, orders, views and notes together and derives `marked`, `inReel`, `watched` and `note`
  (`clips.ts:223-270`). All four table reads exist, take a footballer's ID and read long lists page by page (`clips/table.ts`,
  `orders/table.ts`). `service_role` may read all of them (`sql/002`, `004`, `005`).

| Way | Verdict |
|---|---|
| Add `marked`, `inReel`, `watched`, `note` to each clip of the existing answer, from one helper shared with `watchableClips` | recommended: one rule for both sides, one request |
| Call `watchableClips` for the administrator | gives no names, sizes or dates, and signs a link to every film, which the grid does not need |
| A second request for the states | the grid could show clips without their signs, and two answers can disagree |
| Filter in the database, one request per filter | a request and a wait on every tap; the whole list is on the screen anyway |

- **Cost:** for each table one request per started 1000 rows plus the empty page that ends the read (`readAll`, `src/worker/db.ts`). For a
  footballer with at most 1000 rows in each table that is up to 10 requests instead of 2, the tables in parallel. The footballer's own
  list already costs the same.
- **When one table cannot be read.** `watchableClips` and `admin-orders.ts:1-3` fail the whole answer, because a clip shown as not saved
  would mislead. Recommended: the same here. The price: the pool, and deleting a clip from it, then also depend on those four tables.
  A failed refresh keeps the old grid with a notice (`PageClips.tsx`), so this shows mostly on first opening.
- **The note** should be sent as text, not as a yes or no, because the preview shows it. It must stay out of the log, as the rule in
  `db.ts` and the test "never holds a note's text" (`src/worker/clip-notes.test.ts`) demand.
- New fields do not disturb a page opened before the deploy.

### 3. The screen

- `PageClips.tsx` holds the grid, loading, failed and stale states. The filter can be plain state there: the page stays mounted under a
  preview and an order, and a phone's hidden tab is hidden with CSS (`FootballerPage.tsx`, `panel`), so the choice survives all three.
  Opening another footballer mounts a new page (`key: footballer.id`, `AdminScreen.tsx`), so it starts on "Wszystkie", as in the prototype.
- The "Klipy" heading is drawn by `FootballerPage`, outside `PageClips`. On a computer the buttons belong beside it, so the heading has to
  move into `PageClips` or the row has to be placed next to it.
- `library()` takes sets of IDs, while the answer has flags on each clip, so three sets have to be built. `TileSigns` and `ClipPicture`
  come from `footballer/ClipTile.tsx`; the bookmark is written inline in `Library.tsx`.
- **Two things want the bottom left corner:** the signs and the band "Usunięty przez piłkarza" (`PageClips.tsx:68`). A removed clip can
  still be in a reel and have a note, so the signs have to stand above the band.
- The tile's spoken name is "Podgląd: 01.mp4, usunięty przez piłkarza". It should gain "zapisany", "w rolce" and "z notatką", because the
  signs are hidden from screen readers. Unlike the footballer's tiles it needs no reel date: the answer above does not carry one.
- **Width at 360 px:** not measured. The prototype lets the row scroll, which is safe whatever the texts' width. Check it in the
  implementation's scripted run at 360, 390, 768 and 1280 px.

### 4. The preview

- `AdminClipPreview` with `pool` set shows size, date, the removal and "Usuń" in a strip under the film. It gets the clip from the grid,
  so the note arrives with it without a request.
- The film has the browser's own controls at its lower edge, so the prototype's place for the note, over the film, would collide with
  them. Recommended: the note in the strip, above size and date.
- A note has at most 300 characters (`clips.ts:22`). The prototype cuts it to three lines with no way to read the rest. For a clip that was
  never sent the preview is the team's only place to read it, so it should be readable in full, for example scrolling inside the strip.
- Deleting (MS-08) needs no change. After it, the grid is fetched again and the chosen filter may become empty, which its own text covers.

### 5. Removed clips

Removing sets a date and leaves the save, the view and the note in place (`setClipRemoved`, `clips.ts`), so a removed clip still counts as
saved or used unless it is left out on purpose.

| Way | Verdict |
|---|---|
| Only under "Wszystkie", marked | recommended: the other three equal the footballer's own, and deleting for good stays possible |
| In every filter that fits | "Zapisane" would show clips the footballer threw away |
| A fifth filter, "Usunięte" | not in the prototype; worth it only if pools grow large |

- The clips count on the list leaves removed ones out (`listKeptOwners`, `clips/table.ts`), so "Wszystkie" can hold more than that count
  says. This is so today and stays so.
- When the footballer removed every clip, "Nowe" would wrongly say that everything was watched. Showing the buttons only when at least
  one clip is kept, as the prototype does, and otherwise the plain grid, avoids it.

### 6. How fresh it is

- The grid is fetched on opening, on return to the browser's tab, and after clips were sent or one was deleted (`useFresh`, `version`).
  What the footballer watches or saves meanwhile appears at the next of these. No live updates exist in the panel.
- Closing an order refreshes the orders on the page but not the clips (`FootballerPage.tsx`). A new order could then stand in
  "Zamówienia" while its clips are missing from "W rolkach" until the next refresh. Small; refreshing both at that moment would close it.
- "Watched" means that the clip played on the footballer's screen and the phone has reported it. A phone without internet reports later
  (`src/react-app/lib/views.ts`), so "Nowe" can be behind for a while.
- `keepClipLinks` spreads each clip, so new fields come from the new answer and pictures do not reload.

### 7. Tests

- `src/worker/clips.test.ts:295` compares a listed clip exactly and will fail until the four fields are added to it.
- **API cases:** each field true and false; a clip in two orders; another footballer's save, view, note and order do not leak; a removed
  clip keeps its fields; an account that is no longer a footballer's; each of the five tables unreadable gives 503. The fake tables can
  fail one table at a time (`"select orders"`, `test/fake-tables.ts`), and 401 and 403 on this route are covered already.
- **Without a browser**, if kept in `src/react-app/lib/`: which clips each filter holds when some are removed, when the buttons show, and
  the empty texts.
- **In a scripted browser run:** the four filters, signs on a removed tile, the filter kept after a preview, deleting the last clip of a
  filter, a 300-character note in the preview.

## Recommendation

Two phases, each safe on `main`: (1) the API gives the four fields, test-first; (2) the filters, the signs and the note in the preview.
The code of phase 2 needs the fields of phase 1.

## Out of scope here

Sending clips (S-19), the preview's own look and the remaining empty states (S-20), the order screen (done in S-17), dates of reels on
tiles, a "watched" sign, live updates, and any change to the footballer's screens.

## Open questions for the plan

| # | Question | Recommended |
|---|---|---|
| 1 | The team will see what the footballer watched and saved, and notes on clips never sent. The app does not tell them. Is that fine? | yes for this slice; decide on telling them before the first real footballer |
| 2 | Where do clips the footballer removed appear? | only under "Wszystkie", marked |
| 3 | Is a saved clip with no recorded view "Nowe"? The prototype says yes, the footballer's screen says no | no, one rule for both sides |
| 4 | Counts on the buttons? The footballer has them, the prototype's administrator does not | none, as in the prototype |
| 5 | A long note in the preview: three lines, or all of it? | all of it |

Questions 1 and 2 are the user's. The others follow from the recommendations unless the user says otherwise.

## Historical context

- `context/archive/2026-12-30-clip-library/plan.md:43`, "No watched status for the administrator": superseded by MS-04. Its rule for
  "Nowe" and "a saved clip already in a reel stays in Zapisane" (line 40) still hold in `library.ts`.
- `context/archive/2026-12-30-clip-notes/plan.md:43`, no notes on clips that were not sent for the administrator: superseded by the
  roadmap's outcome of S-18.
- `context/archive/2026-12-30-clip-removal/plan-brief.md`, removed clips stay in the administrator's pool, marked, so that somebody can
  delete the file for good (user's decision): still holds, and is why they cannot simply be dropped as in the prototype.
- The roadmap's baseline, "the pool does not say what the footballer watched or saved": confirmed.
