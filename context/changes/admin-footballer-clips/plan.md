# A Footballer's Clips At A Glance Implementation Plan

## Overview

The administrator filters a footballer's clips into all, new, saved and in reels, sees on each tile whether it is saved, in a reel or has a note, and reads the note in the preview. The data is already stored; it only has to reach the administrator's list and screen.

## Current State Analysis

`GET /api/admin/footballers/:id/clips` answers from `poolClips` (`src/worker/clips/clips.ts:180`), which reads only the `clips` table. The footballer's own list, `watchableClips` (line 219), also reads saves, orders, views and notes, and derives `marked`, `inReel`, `watched` and `note` from them. The administrator's grid, `src/react-app/screens/admin/PageClips.tsx`, shows every clip, removed ones faded with a band, and has no filters or signs.

The rules and signs exist on the footballer's side: `library()` (`src/react-app/lib/library.ts`) splits clips into the four filters, and `TileSigns` (`src/react-app/screens/footballer/ClipTile.tsx`) draws the clapperboard and the pencil.

## Desired End State

An administrator opens "Klipy" of a footballer and sees "Wszystkie", "Nowe", "Zapisane" and "W rolkach", starting on "Wszystkie". Each of the last three holds exactly the clips that the footballer's own filter of that name holds. Tiles carry the bookmark, the clapperboard and the pencil. The preview shows the whole note. Clips the footballer removed appear only under "Wszystkie", marked as today, and can still be deleted for good.

### Key Discoveries:

- One table that cannot be read fails the footballer's whole list, because a clip shown as not saved would mislead (`clips.ts:209-218`). The administrator's list follows the same rule.
- Removing a clip leaves its save, view, note and orders in place, so the screen has to leave removed clips out of three filters on purpose (`research.md`, section 5).
- The page stays mounted under an order and a preview, and is keyed by footballer (`AdminScreen.tsx`), so plain state in `PageClips` keeps the filter for as long as it should live.
- `src/worker/clips.test.ts:295` compares a listed clip exactly and changes with the answer.
- No SQL is needed: `service_role` may read all five tables.

## What We're NOT Doing

- Telling the footballer that the team sees what they watched, saved and noted. The user decides on it before the first real footballer gets an account; the roadmap records that.
- Counts on the filters, a "watched" sign, reel dates on tiles, or a fifth filter for removed clips.
- The prototype's own rule for "Nowe": a saved clip is not new, also when no view was recorded.
- Live updates. The grid is refreshed on return to the browser tab, after clips were sent or deleted, and whenever the page fetches its orders again. A preview that is already open keeps the note it was opened with.
- Changing the count of clips on the list of footballers. It leaves removed clips out, so "Wszystkie" can hold more.
- Any change to the footballer's screens or answers, to SQL, to sending (S-19), or to the preview's look beyond the note (S-20).

## Implementation Approach

Two phases, each safe to be live. Phase 1 adds the fields to the existing answer, test-first with `/10x-tdd`. Phase 2 uses them: the choice of clips and texts goes test-first into `src/react-app/lib/`, the screens go through `/10x-implement` and are checked in a scripted browser.

By the project's rule, implementation does not stop between the phases. What needs a real phone stays an open Manual row and is named in the closing message.

## Critical Implementation Details

- **Two things want the tile's lower edge.** A removed clip can also be in a reel and have a note, and on a phone its band takes two lines. The signs have to stand above the band whatever its height, so a fixed distance from the bottom is not enough.

## Phase 1: The States In The Administrator's List

### Overview

Each clip in the administrator's list says whether it is saved, in a reel and watched, and carries its note. Nothing changes on the screen.

### Changes Required:

#### 1. One reading of the states

**File**: `src/worker/clips/clips.ts`

**Intent**: Derive the four states in one place for both lists, so the team and the footballer cannot get different answers from the same data.

**Contract**: A helper used by both `poolClips` and `watchableClips` reads clips, marks, orders, views and notes of one footballer in parallel and returns either the first error or the clips with their states. `PoolClip` becomes `Clip & { picture; marked: boolean; inReel: boolean; watched: boolean; note: string }`, with `note` empty when there is none. `inReel` means in any order sent, with or without a finished reel. Removed clips stay in the list with their states. `WatchableClip`, the order of both lists and the answer to confirming an upload do not change. The administrator's answer gets no link to the films and no list of reels.

#### 2. Tests of the answer

**File**: `src/worker/clips.test.ts`, `src/worker/clip-notes.test.ts`

**Intent**: Fix the meaning of each field and keep notes out of the log.

**Contract**: The exact comparison at `clips.test.ts:295` gains the four fields. New cases: each field true and false; a clip in two orders; another footballer's save, view, note and order do not show; a removed clip keeps its states; an account that is no longer a footballer's still answers; each of the five tables unreadable gives 503. The test "never holds a note's text" also calls the administrator's list, with each of its tables failing.

#### 3. The browser's type

**File**: `src/react-app/lib/api.ts`

**Intent**: Let the screen use the fields in Phase 2.

**Contract**: `PoolClip` mirrors the Worker's type.

### Success Criteria:

#### Automated Verification:

- API tests cover each field true and false, a clip in two orders, a removed clip, and an account that is no longer a footballer's
- API tests show that another footballer's save, view, note and order change nothing in the answer
- API tests give 503 when any one of the five tables cannot be read, and the log holds no note
- The footballer's list answers as before: its existing tests pass unchanged
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

---

## Phase 2: Filters, Signs And The Note

### Overview

The grid gets the four filters and the signs, and the preview gets the note.

### Changes Required:

#### 1. What each filter holds

**File**: `src/react-app/lib/pool-filters.ts` (new), `src/react-app/lib/pool-filters.test.ts` (new)

**Intent**: Keep the choice of clips, the visibility of the buttons and the texts outside the screen, tested without a browser.

**Contract**: From `PoolClip[]` it gives the clips of each `LibraryFilter`, using `library()` over the clips that are not removed for "new", "saved" and "inReel", and the whole list for "all". Order is kept. The buttons show only when at least one clip is not removed; without them "all" is shown, whatever was chosen before. Empty texts are the prototype's:

| Case | Text |
|---|---|
| No clips at all | Ten piłkarz nie ma jeszcze klipów. |
| "Nowe" | Wszystkie klipy są już obejrzane. |
| "Zapisane" | Piłkarz nie ma zapisanych klipów. |
| "W rolkach" | Żaden klip nie trafił jeszcze do rolki. |

The tile's spoken name is built here too: "Podgląd: 01.mp4", then ", zapisany", ", w rolce", ", z notatką" and ", usunięty przez piłkarza", each only when true.

#### 2. The filters and signs

**File**: `src/react-app/screens/admin/PageClips.tsx`, `src/react-app/screens/admin/FootballerPage.tsx`

**Intent**: Show the filters and signs as the prototype does.

**Contract**: Buttons "Wszystkie", "Nowe", "Zapisane", "W rolkach", in this order, in a group named "Pokaż klipy", each with `aria-pressed`. They are round, 32 px high to the eye and 44 px to the touch; the chosen one is light with dark text. On a phone the row scrolls sideways inside itself when it does not fit. From `md` up it stands to the right of the "Klipy" heading and may wrap below it; for that the heading moves from `FootballerPage` into `PageClips`, and shows also while loading and after a failure. The filter starts on "all" and is state of `PageClips`.

A saved clip has the yellow bookmark in the top right corner, as in `Library.tsx`. `TileSigns` stands in the bottom left corner, above the band of a removed clip.

#### 3. The signs' place

**File**: `src/react-app/screens/footballer/ClipTile.tsx`

**Intent**: Let the signs stand above a band, if their fixed positioning gets in the way.

**Contract**: Positioning may move from `TileSigns` to its callers, `Library.tsx` and `NewReel.tsx`, which place it at different distances from the edges. The tiles of both screens look the same.

#### 4. Clips refreshed with the orders

**File**: `src/react-app/screens/admin/FootballerPage.tsx`, `src/react-app/screens/admin/PageClips.tsx`

**Intent**: The page fetches the orders again when an order closes, when the state of a reel on its way changes and when a removal of a reel was answered. Fetch the clips at the same moments, so that a new order does not stand in "Zamówienia" while its clips are missing from "W rolkach".

**Contract**: `PageClips` refreshes when `orderOpen` goes from true to false and when `upload` or `ordersVersion` changes, beside the present refresh on `version`. Refreshes of one moment already join into one request (`fresh.ts`). The chosen filter and the pictures stay.

#### 5. The note in the preview

**File**: `src/react-app/screens/admin/AdminClipPreview.tsx`

**Intent**: Show the whole note, because for a clip that was never sent this is the team's only place to read it.

**Contract**: Only for a preview opened from a pool, and only when there is a note. It stands in the strip under the film, above the size and date, across the full width, with its line breaks. A note too long for its box scrolls inside it, also by keyboard, and has the accessible name "Notatka". The box takes at most about a third of the screen's height, so the film and "Usuń" stay in sight at 360x640. Previews from an order and of a reel do not change.

### Success Criteria:

#### Automated Verification:

- Unit tests of `pool-filters.ts` cover each filter with removed clips present, a saved clip without a view, a pool where every clip is removed, the kept order, the empty texts and the spoken names
- Scripted browser run: "Nowe", "Zapisane" and "W rolkach" show the same clips as the footballer's own filters for the same data, and a removed clip appears only under "Wszystkie"
- Scripted browser run: a removed clip that is saved, in a reel and noted shows all its signs above the band at 360 px
- Scripted browser run: the chosen filter stays after a preview, after an order and after switching the phone's tabs, and another footballer starts on "Wszystkie"
- Scripted browser run: deleting the last clip of a filter shows that filter's text, and a footballer whose clips are all removed has no filters and a plain grid
- Scripted browser run: an order sent meanwhile puts its clips under "W rolkach" once another order is closed, and also when a reel arrives while the page is in sight
- Scripted browser run: a note of 300 characters with line breaks can be read to its end by touch and by keyboard at 360x640, with the film and "Usuń" in sight
- Scripted browser run at 360, 390, 768 and 1280 px: the filters do not scroll the page sideways, and each can be reached
- Screenshots at 360x640, 390x844 and 1280x800 next to the prototype: the grid with signs, an empty filter and the preview with a note; the footballer's "Klipy" and "Nowa rolka" are unchanged
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On an iPhone in Safari and on an Android phone, a long note scrolls in the preview and does not cover the film's controls

---

## Testing Strategy

### Unit Tests:

- API: the cases of Phase 1, against the fake tables, which can fail one table at a time (`"select orders"`).
- `pool-filters.ts`: which clips, whether the buttons show, the texts and the names.

### Integration Tests:

- A scripted browser against the fakes, with clips covering every state alone and combined, two orders, and a second footballer.

### Manual Testing Steps:

1. Open a footballer on a phone, go to "Klipy" and choose each filter.
2. Open a clip with a long note, scroll the note and use the film's controls.

## Performance Considerations

For a footballer with at most 1000 rows in each table the list takes up to 10 table requests instead of 2, the tables in parallel. The footballer's own list already costs the same. Switching a filter asks the server for nothing.

The administrator's list, and with it deleting a clip from it, now also depends on the saves, orders, views and notes being readable. A failed refresh keeps the old grid with a notice.

## Migration Notes

None. New fields do not disturb a page that was opened before the deploy.

## References

- Related research: `context/changes/admin-footballer-clips/research.md`
- Prototype: page "Administrator", `/mnt/project-files/prototyp/wersja-1798571074-bcd8/Main.dc.html`, lines 65-83, 470-489 and 895-906
- Similar implementation: `src/react-app/screens/footballer/Library.tsx`, `src/worker/clips/clips.ts:219`
- Earlier decision that removed clips stay in the pool, marked: `context/archive/2026-12-30-clip-removal/plan-brief.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The States In The Administrator's List

#### Automated

- [x] 1.1 API tests cover each field true and false, a clip in two orders, a removed clip, and an account that is no longer a footballer's — c8963b7
- [x] 1.2 API tests show that another footballer's save, view, note and order change nothing in the answer — c8963b7
- [x] 1.3 API tests give 503 when any one of the five tables cannot be read, and the log holds no note — c8963b7
- [x] 1.4 The footballer's list answers as before: its existing tests pass unchanged — c8963b7
- [x] 1.5 `npm test`, `npm run check` and `npm run lint` pass — c8963b7
- [x] 1.6 The deploy and its smoke test pass — c8963b7

### Phase 2: Filters, Signs And The Note

#### Automated

- [x] 2.1 Unit tests of `pool-filters.ts` cover each filter with removed clips present, a saved clip without a view, a pool where every clip is removed, the kept order, the empty texts and the spoken names — 3d3be00
- [x] 2.2 Scripted browser run: "Nowe", "Zapisane" and "W rolkach" show the same clips as the footballer's own filters for the same data, and a removed clip appears only under "Wszystkie" — 3d3be00
- [x] 2.3 Scripted browser run: a removed clip that is saved, in a reel and noted shows all its signs above the band at 360 px — 3d3be00
- [x] 2.4 Scripted browser run: the chosen filter stays after a preview, after an order and after switching the phone's tabs, and another footballer starts on "Wszystkie" — 3d3be00
- [x] 2.5 Scripted browser run: deleting the last clip of a filter shows that filter's text, and a footballer whose clips are all removed has no filters and a plain grid — 3d3be00
- [x] 2.6 Scripted browser run: an order sent meanwhile puts its clips under "W rolkach" once another order is closed, and also when a reel arrives while the page is in sight — 3d3be00
- [x] 2.7 Scripted browser run: a note of 300 characters with line breaks can be read to its end by touch and by keyboard at 360x640, with the film and "Usuń" in sight — 3d3be00
- [x] 2.8 Scripted browser run at 360, 390, 768 and 1280 px: the filters do not scroll the page sideways, and each can be reached — 3d3be00
- [x] 2.9 Screenshots at 360x640, 390x844 and 1280x800 next to the prototype: the grid with signs, an empty filter and the preview with a note; the footballer's "Klipy" and "Nowa rolka" are unchanged — 3d3be00
- [x] 2.10 `npm test`, `npm run check` and `npm run lint` pass — 3d3be00
- [x] 2.11 The deploy and its smoke test pass — 3d3be00

#### Manual

- [ ] 2.12 On an iPhone in Safari and on an Android phone, a long note scrolls in the preview and does not cover the film's controls
