<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Who Waits for a Reel

- **Plan**: context/changes/admin-footballers/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-31
- **Verdict**: APPROVED after the fixes (NEEDS ATTENTION before them)
- **Findings**: 0 critical, 4 warnings, 5 observations

The review runs without questions to the user (project instructions), so each decision below is the
recommended one, taken by the reviewer. The fixes are in commit e706961.

## Verdicts

Before the fixes; the findings behind each WARNING are fixed.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F3, F5) |
| Scope Discipline | PASS |
| Safety & Quality | WARNING (F1, F2, F4) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Before the fixes: 715 tests, check and lint pass. After them: 727 tests, check and lint pass.
- After the fixes, a scripted Chromium run against the fake server, 13 checks passed: the column's
  dot after closing an order, one request when an order and its page close together, focus after a
  mouse and a keyboard opening, the clips' notice and retry, a page opened while clips were arriving,
  kept picture links, an ended session, the old notice about an unclear account, and a phone held
  sideways (844x390, insets of 47 px, emulated).
- The phase 2 to 4 browser runs of the implementation were not repeated in full.
- Manual rows 2.10, 3.14 and 4.15 are unticked and stay pending: they need a phone and a tablet.

## Findings

### F1 — A page opened while clips are arriving stays without the later ones

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/AdminScreen.tsx (`useOnChange(publishing, …)`)
- **Detail**: The side column can open the recipient's page in the middle of a sending. The end of
  the sending refreshed only the footballers list, so the grid lacked clips that the table counted.
- **Fix**: The end of a sending also refreshes the page's clips.
- **Decision**: FIXED

### F2 — The clips' refresh could leave the panel or take the grid away

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/PageClips.tsx
- **Detail**: "Usuń" and then "Anuluj" in a preview fetches the clips again. With the session ended
  this threw the panel to login and lost files not sent yet; with a short failure it replaced the
  grid with an error. The plan's rule "a refresh nobody asked for never leaves the screen" covered
  the list, the page's orders and the open order, but not the clips. Older than this change.
- **Fix**: The clips use `useFresh` and `StaleNotice` like the rest.
  - Strength: One set of refresh rules, already tested; a hand-written copy goes.
  - Tradeoff: The clips are now also fetched on a return to the browser tab.
  - Confidence: HIGH — both cases ran in a browser.
  - Blind spot: None significant.
- **Decision**: FIXED

### F3 — The column's dot could outlive the last waiting order

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/AdminScreen.tsx (`covered`)
- **Detail**: The plan refreshes the list "when a screen over the tabs closes". It was refreshed only
  when the last one closed. On a computer, after a reel added on another device, the page said that
  nothing waits while the column beside it still showed the dot.
- **Fix**: The list is refreshed when an order closes and when a page closes.
- **Decision**: FIXED

### F4 — On a phone held sideways the wide layout went under the notch

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/AdminFrame.tsx, AdminTopBar.tsx, AdminColumn.tsx
- **Detail**: An iPhone held sideways is wider than 768 px. The button for the column, the only way
  to "Wyślij klipy" and "Profil" from the list there, was 12 px from the edge, under a notch of about 47 px.
- **Fix**: From 768 px the whole frame keeps clear of the safe areas.
- **Decision**: FIXED (seen with emulated insets, not on a device)

### F5 — Focus was lost when a page closed whose opener cannot take it

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/admin/AdminFrame.tsx (`Over`)
- **Detail**: After a click beside the name in the table, after "Zobacz klipy piłkarza", or with the
  column hidden meanwhile, the focus ended on the document, not on the screen then on top.
- **Fix**: The tab beneath can take the focus as well, and does whenever the opener did not.
- **Decision**: FIXED

### F6 — Each refresh downloaded the same pictures again, and reasons at one moment made several requests

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/fresh.ts, src/worker/clips/storage.ts
- **Detail**: Every answer signs new links, so every visible picture was loaded again on each return
  to the browser tab. Leaving a page for another tab sent two equal list requests, at least eight
  reads of the database each.
- **Fix**: `lib/keep-links.ts` keeps a link to the same file for half an hour, and refreshes asked
  for at the same moment make one request.
  - Strength: On the app's side only; how links are signed does not change for the footballer.
  - Tradeoff: One more small file of rules, with tests.
  - Confidence: HIGH — tested, and the kept link was seen in a browser.
  - Blind spot: None significant.
- **Decision**: FIXED

### F7 — A row added while the database is read page by page could be counted twice

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/worker/accounts/footballer-list.ts
- **Detail**: A row added between two pages moves another one to the next page. It was counted twice
  until the next refresh.
- **Fix**: Orders and clips are counted once for each ID.
- **Decision**: FIXED

### F8 — An old notice stayed, a comment was wrong and branches of back.ts had no test

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/react-app/screens/admin/Footballers.tsx, src/react-app/lib/back.test.ts
- **Detail**: "Nie wiemy, czy konto powstało" stayed after the bar's "Dodaj piłkarza" was used and
  cancelled. A comment said that the list is not refreshed beneath a shown password, but it is, safely.
  Opening, replacing again and closing before a close arrives had no test, nor had replacing with
  three screens open.
- **Fix**: The notice goes once the window opens; the comment is right; two tests are added.
- **Decision**: FIXED

### F9 — No heading while a preview covers the panel

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/admin/AdminClipPreview.tsx, ReelReview.tsx
- **Detail**: The plan wants exactly one `h1` on every screen. A preview makes all beneath it inert
  and has none itself. It is a dialog with a name, which a screen reader announces.
- **Fix**: Look at it in S-20, which changes the preview into a centred window.
- **Decision**: ACCEPTED — the preview is out of this plan's scope

## Additions Beyond the Plan

All kept, none harmful: a background load that overtakes an asked-for one takes over its right to
leave; `anew()` and `use-on-change.ts`; `back.ts` also handles opening and closing before a deferred
entry is there; the content area has its own stacking. Which event refreshes what in `AdminScreen`
is covered by scripted browser runs only, as the plan chose.
