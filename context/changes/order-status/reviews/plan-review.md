<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Order Status on the Administrator's List

- **Plan**: `context/changes/order-status/plan.md`
- **Mode**: Deep (verified in the thread itself, without a sub-agent)
- **Date**: 2026-12-29
- **Verdict**: REVISE, SOUND after the fixes
- **Findings**: 0 critical, 2 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

Paths ✓, symbols (`readAll`, `listAll`, `listAdminOrders`, `clipsText`, `toSendText`, `version`, `forget`) ✓, prototype line 641 ✓, README sentence ✓, `select` grant on `reels` ✓, brief↔plan ✓ except F3, Progress↔phases ✓ (17 of 17 rows). `AdminOrderSummary` and `/api/admin/orders` have no users beyond those the plan names.

## Findings

### F1 — A reel that arrived without a clear answer leaves "do montażu" in the list

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 2, "When to fetch again"
- **Detail**: The list is fetched again only when the upload becomes `sent`. When the answers to the confirmation are lost, the upload ends as `unclear` (`src/react-app/lib/reel-upload.ts:98-108`), though the reel may be stored and the footballer may see it. If the order was closed while the reel was being published, the list was fetched too early and nothing fetches it again: the row says "do montażu" without a notice. Dropping an unclear upload (`cancel`) ends in no reel and does not refetch either.
- **Fix**: Fetch the list again after every change of the upload's state, not only to `sent`. Progress in percent is not a change of state. An extra fetch is harmless, as the plan already says.
- **Decision**: FIXED (user, 2026-12-29)

### F2 — The notice about a failed refresh can be out of sight

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, "The list"
- **Detail**: The plan keeps the scroll position and does not say where the notice goes. In `AdminOrder.tsx` it is an ordinary block above the content. On the list, someone who opened an order far down comes back to that row, with the notice above the visible part, and sees an old state that looks current.
- **Fix**: The notice sticks to the top of the visible part of the list, and the browser run checks it on a scrolled list.
- **Decision**: FIXED (user, 2026-12-29)

### F3 — Three statements promise more than the plan does

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Brief, "Success Criteria"; plan, "Performance Considerations"
- **Detail**: (a) The brief says that coming back never shows an old state without saying so, but during a refetch the old rows stay without a word: usually a moment, on a dead connection up to 60 seconds (`src/react-app/lib/api.ts`, `TIME_LIMIT_MS`). (b) `readAll` stops only at an empty page (`src/worker/db.ts:32-45`), so any reels at all cost two requests, not one. (c) Every refetch brings newly signed links, so the visible pictures are downloaded again. They do not blink: in Chromium the old picture stayed until the new one arrived (checked on a small page, not in the app).
- **Fix**: Correct the three statements. No change to what is built: in the usual case the list is already fetched when the reel arrives, before the order is closed.
- **Decision**: FIXED (user, 2026-12-29)
