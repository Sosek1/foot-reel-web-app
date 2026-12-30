<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Note on a Clip

- **Plan**: `context/changes/clip-notes/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS, one benign addition (F5) |
| Safety & Quality | WARNING (F1), fixed |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS, one manual row pending |

## Evidence

Reviewed `43459b3..b6768d0` in the thread itself, without sub-agents.

- All planned changes match their contracts. `sql/005-clip-notes.sql` is the plan's text. The route sits behind the footballer guard and takes the footballer only from the session; the date comes from the database; the same text is not written again; no note reaches a log.
- Before the fixes `npm test` (548), `npm run check` and `npm run lint` (0 errors, 3 warnings) passed, and the Deploy workflow was green for `240ecea`. After the fixes: 549 tests, check and lint pass.
- A new throwaway Chromium script, with the built app and a fake API, repeated the main cases of rows 2.1-2.3, 3.2-3.6 and 4.2: saving, changing and removing, the bookmark, a cut connection, a lost answer, a hanging save, a clip that is gone, pausing under the drawer, the preview, and the administrator's refresh and stale message. All hold after the fixes.
- Not repeated by the script: the "sent" screen that replaces the drawer during a save, a swipe that starts on the note, the icon in each grid, and a note changed from a sent reel (read in the code only). Five screenshots were looked at: the player at 360 px (new), and the saved ones of the drawer at 360x280, the preview at 390, picking at 360 and the order at 390.
- Row 3.10 (a real iPhone) is still open; it cannot be checked in the container. No real note has been written in production yet, so the date line was not seen there.

## Findings

### F1 — Two quick closes also close the screen beneath the drawer

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/lib/back.ts`, `close`
- **Detail**: Each `close` asked the browser to go back, also when the last one had not arrived yet. A fast double tap outside the drawer over the preview, or repeated Escape, closed the preview too (seen in the script). The flaw is older than this change, but tapping outside a drawer makes it easy to hit.
- **Fix**: Ignore a `close` while one is on its way; a test in `back.test.ts` fails without it.
- **Decision**: FIXED

### F2 — The error message could lie out of view above a keyboard

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/screens/footballer/NoteDrawer.tsx`
- **Detail**: In the saved 360x280 screenshot only the button's text says that a save failed; the message is scrolled away under the field.
- **Fix**: Scroll the message into view when it appears. Checked at 360x280.
- **Decision**: FIXED

### F3 — In a sent reel the note's icon had no words for a screen reader

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/react-app/screens/footballer/Reel.tsx`
- **Detail**: `NoteIcon` is hidden from screen readers because "the tile's own name says so", which was not true here. The plan asked for it only in "Klipy" and in picking.
- **Fix**: Add ", z notatką" to the tile's name.
- **Decision**: FIXED

### F4 — Focus is lost after removing a note opened by a tap on its text

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/react-app/screens/footballer/NoteDrawer.tsx`
- **Detail**: The text that opened the drawer is gone with the note, so nothing takes the focus back. It matters only with a keyboard or a screen reader; on touch there is no effect.
- **Fix**: Give the focus to the pencil button in that case.
- **Decision**: SKIPPED — the app is used by touch, and the next Tab starts from the top of the page.

### F5 — The player's buttons stand 4 px higher than before

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: `src/react-app/screens/footballer/Player.tsx`
- **Detail**: Not in the plan. It keeps "W rolce" off the menu, which row 3.7 requires.
- **Fix**: Keep it; recorded here.
- **Decision**: ACCEPTED
