<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Footballer's Look Implementation Plan

- **Plan**: `context/changes/footballer-look/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-30
- **Verdict**: NEEDS ATTENTION (at review; every code finding but F8 is fixed; F1 closed by the later deploy)
- **Findings**: 0 critical, 5 warnings, 3 observations
- **Fixes**: 8c35958

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

## Evidence

- Every "Changes Required" item was read against the code. Nothing planned is missing. `Menu.tsx` is a new file the plan does not name; all it does is in Phase 4.
- `npm test` (662, with the fixes 663), `npm run check` and `npm run lint` (0 errors) pass, before and after the fixes.
- Browser runs in Chromium against the built app with a mocked API, before and after the fixes. The mock had no video files, so how clips fill the screen was checked by reading and by the unit tests only.
- Rows 2.10, 2.11, 3.10, 4.11 and 5.7 need a phone. They are not ticked, so nothing is claimed for them.

## Findings

### F1 — No phase has been deployed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan rows 1.7, 2.9, 3.9, 4.10, 5.6
- **Detail**: The runs of Phases 1-5 waited in GitHub's queue and were cancelled, and the repeated run of `d85015c` was still queued at the review. Neither the deploy nor the smoke test has passed. The rows are rightly not ticked.
- **Fix**: Tick the rows once a run that holds this code passes.
- **Decision**: FIXED — run 52831752456 of `294d47b`, which holds all five phases and the review fixes, passed the deploy and the smoke test on 2026-12-30T23:49:49Z. Rows 1.7, 2.9, 3.9, 4.10 and 5.6 are ticked.

### F2 — The "sent" screen loses its top on low screens

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/screens/footballer/ReelSent.tsx`
- **Detail**: With `justify-end`, what does not fit goes out at the top, where scrolling cannot reach. The menu's room at the foot made this start at 360x512: the pictures were cut, and sideways (740x320) the tick too.
- **Fix**: `mt-auto` on the pictures instead of `justify-end`.
- **Decision**: FIXED. At 360x512 and 740x320 the top is reachable and the last button scrolls clear of the menu; 360x640 and 390x844 have the content where it was.

### F3 — In picking, the keyboard's focus lands under the foot

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/screens/footballer/NewReel.tsx`
- **Detail**: The foot now lies over the grid, and the browser does not know it. Moving with the Tab key put the focus on play buttons hidden behind "Kontynuuj".
- **Fix**: The foot's height as `scroll-padding-bottom` of the grid.
- **Decision**: FIXED. With 12 clips at 360x512 no focused button lies under the foot.

### F4 — The welcome can say "Masz 0 klipów do obejrzenia"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/react-app/lib/watching.ts`, `welcomeText`
- **Detail**: The plan's table has no row for an empty pool. It is reached by "Zrób rolkę" on the welcome, removing every clip in the preview, and going back.
- **Fix**: A first case for `total` 0 with the empty pool's present words, "Nie masz teraz żadnych klipów" and "Nowe pojawią się tutaj po wgraniu.", and "Oglądaj dalej", beneath which "Cofnij" still works.
- **Decision**: FIXED, with a unit test. This adds a row to the plan's table.

### F5 — The open keyboard is told by the window, not by the frame

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/react-app/screens/footballer/Menu.tsx`
- **Detail**: The plan compares the visible area with the frame. The code used `window.innerHeight`, so in a browser that shrinks it with the keyboard the menu would stay over the password form.
- **Fix**: Measure the frame.
- **Decision**: FIXED. With a simulated keyboard the menu hides and returns in both kinds of browser. A real phone is still row 4.11.

### F6 — With the phone sideways, a tap on "Zrób rolkę" can remove the clip

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/screens/footballer/Player.tsx`
- **Detail**: Below about 350 px of height the column of buttons reaches up over the bar "Zapisane: 3", and the bin took taps at the bar's right end. Mostly older; the larger gaps made it start 8 px sooner.
- **Fix**: The bar lies above the column.
- **Decision**: FIXED. At 740x340 and 740x320 the bar takes the tap, and the bin still works below it.

### F7 — Small sizes differ from the prototype

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `LoginScreen.tsx`, `Menu.tsx`, `Library.tsx`, `NewReel.tsx`, `Reels.tsx`
- **Detail**: The logo's corners were 8 px instead of 6, and two menu icons had thicker lines than the third. Smaller still: the place of the bookmark and the tick on tiles, the fade over the picking grid, the room under the card "Nowa rolka", and the gap under "Miło Cię widzieć".
- **Fix**: The prototype's numbers.
- **Decision**: FIXED. Left as it is: a tile's name in picking does not say "zapisany", because every clip there is saved.

### F8 — `replace()` does not count a close on its way

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/lib/back.ts`, `replace`
- **Detail**: Older code, with the flaw that Phase 4 fixed in `clear()`. If the answer that an unclear order did arrive comes in the few milliseconds between a tap on the back arrow and its effect, "sent" could close at once. The reel is sent either way and is in "Rolki". Found by reading, not reproduced.
- **Fix**: Count the close as `clear()` does.
  - Strength: Both ways of closing would follow one rule.
  - Tradeoff: With one screen open an entry has to be added during a move, which browsers may order differently.
  - Confidence: MEDIUM — the case of two screens is simple, that of one is not.
  - Blind spot: Not tried in Safari.
- **Decision**: SKIPPED. The harm is small and the moment very short; not caused by this change.
