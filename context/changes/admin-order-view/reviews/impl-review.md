<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: An Order And Its Finished Reel

- **Plan**: context/changes/admin-order-view/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-31
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 3 observations

The review runs without questions to the user (project instructions), so each decision below is the
recommended one, taken by the reviewer. It was done in one context, without sub-agents: the whole
change is 14 source files. The fixes are in commit 798a2d4.

## Verdicts

Before the fixes.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING (F1, F2) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- 742 tests, check and lint (0 errors, 3 warnings) pass before and after the fixes. No test was added:
  both fixes are about layout, checked in the browser.
- Read in the code: `reel.start` is still called only from "Wyślij" in `ReelReview`; the drop handlers do
  not contain `DeleteReelDialog`; the API and SQL are unchanged; the footballer's callers always leave on
  a refusal, as before.
- Scripted Chromium with a mocked API and a VP9 reel, after the fixes: the reel starts muted and the
  sound button works; the preview asks for no new link, the reel beneath stops and goes on after; a
  dead link with a 401 keeps the panel, "Spróbuj ponownie" leaves it; a 404 fetches the order again; two
  files show "Upuść jeden plik."; one file opens the check with the footballer's name and "Zastąpi
  obecną rolkę.", with no request that writes; a drop on the question about removing opens nothing.
- Not repeated: the implementation's other browser runs, among them a real upload, the full set of
  widths and the footballer's screen.
- Manual rows 1.11, 2.11, 2.12 and 3.11 are unticked and stay pending: they need real devices.

## Findings

### F1 — A file refused after the bar's button gives no visible answer

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/OrderReel.tsx (`wrong`)
- **Detail**: In one column (768 px with the side column shown) the bar's "Podmień rolkę" works while the
  reel is scrolled away. A wrong file's reason appeared 168 px above the window's edge, so nothing seemed
  to happen.
- **Fix**: Scroll the reason into view at each refusal, also when it is the same one again.
- **Decision**: FIXED

### F2 — Copying a long name moves the page

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/AdminOrder.tsx (`ClipRow`)
- **Detail**: "Skopiowano" took room from the name, which wrapped anew: a 63-character name grew from 80 to
  120 px for 1.5 s and pushed "Pobierz" and the rows below down and back, under the pointer.
- **Fix**: Show the word over the end of the row. The row's height stays 80 px. The button now takes the
  row's whole width.
- **Decision**: FIXED

### F3 — README describes the old order screen

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: README.md, "Orders"
- **Detail**: It named the old copy button and "Podmień", and said nothing of dropping or playing in place.
- **Fix**: Describe the new ways.
- **Decision**: FIXED

### F4 — The drop area's contents are not indented

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/react-app/screens/admin/OrderReel.tsx
- **Detail**: The new wrapper hides which parts are inside it, and the dialog must stay outside.
- **Fix**: Indent them.
- **Decision**: FIXED

### F5 — A line of a link and signs only loses the signs

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/lib/notes.ts (`readNotes`)
- **Detail**: A line with a link and no letter or digit leaves the text, so list dashes go as intended, but
  an emoji or "???" beside a link goes too. The link itself is always listed.
- **Fix**: None now; keep emoji if footballers turn out to write so.
- **Decision**: ACCEPTED
