<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Who Waits for a Reel

- **Plan**: context/changes/admin-footballers/plan.md
- **Mode**: Deep (claims checked in the code by the reviewer, without a sub-agent; one browser measurement)
- **Date**: 2026-12-31
- **Verdict**: SOUND after the fixes (REVISE before them)
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING, fixed |
| Plan Completeness | WARNING, fixed |

## Grounding

Paths ✓, symbols ✓, brief↔plan ✓, Progress↔phases ✓ (equal word for word, also after the fixes). The refresh pattern, the fake
tables' filter, the callers of `GET /api/admin/orders` and the deploy's smoke test are as the plan says.

## Findings

### F1 — An open order can still throw the panel out to login

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 3
- **Detail**: The plan's rule is that a refresh nobody asked for never leaves the screen, because files not sent yet would be lost.
  `AdminOrder.tsx:75-84` already refreshes on return to the browser tab and calls `onRefused` on a 401 or 403, which replaces the
  whole panel. The plan applies the rule only to the list and the page's orders, so with an order open and the session ended the
  files, or a reel on its way, are still lost.
- **Fix**: Phase 3 makes the open order follow the same rule, with a scripted browser run.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F2 — The test of `replace` can pass while the browser does something else

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, change 1; row 4.2
- **Detail**: With one screen open and its close on its way, `replace` has to push a new entry. In the fake history of
  `back.test.ts` a push before the close arrives is followed by a move to the old screen's entry. Measured in Chromium
  (`pushState`, `back`, `pushState` at once): the browser lands on the entry beneath all screens instead. A `replace` built on the
  fake would show the new footballer with no entry of its own, and the next Back would leave the app. `clear` is not
  affected: `back` followed at once by `go(-1)` landed where it should.
- **Fix**: With one screen and a close on its way, the new entry is pushed only after the close arrives; the case is also run in a
  real browser.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F3 — Nobody says where the keyboard's focus goes when an order opens or closes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 2; row 4.9
- **Detail**: Layers beneath become `inert`, which drops the focus from the row that was pressed. In the path the pressed part becomes
  the `h1` and is no longer a button. Row 4.9 requires that the focus is always visible, but no change provides it.
  `AdminClipPreview.tsx` already gives the focus back to what opened it.
- **Fix**: A layer takes the focus when it opens and gives it back to what opened it when it closes; if that is gone, to the layer
  that is then on top.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F4 — A reel without a picture is an empty tile

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 4; Phase 3, change 3
- **Detail**: A reel's picture may be missing. `OrderReel.tsx:125` and the footballer's `Reels.tsx:150` then show the order's first
  clip. The new route gives no clip pictures for an order with a reel, so the "Rolki" tile would have nothing to fall back to.
- **Fix**: `pictures` holds the first clip's picture for an order with a reel, and the tile uses it as `fallback`.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F5 — The stale notice and the page's tabs stick to the same place

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 3
- **Detail**: The notice taken from `AdminOrders.tsx` is sticky at the top, and the page's tabs stay at the top too, so while
  scrolling one covers the other. No planned screenshot shows them together.
- **Fix**: On the page the notice stands in the orders' section beneath the tabs and is not sticky; a screenshot shows it.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F6 — "Exactly one h1" cannot be met as written

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4, change 3; row 4.10
- **Detail**: The list and the page stay mounted under an order with their own headings, so more than one `h1` is displayed in the
  sense of CSS, although the `inert` ones are not read out.
- **Fix**: Count only headings outside `inert` layers.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)
