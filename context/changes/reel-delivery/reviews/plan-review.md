<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Reel Delivery

- **Plan**: `context/changes/reel-delivery/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-29
- **Verdict**: REVISE → SOUND after the fixes
- **Findings**: 0 critical, 5 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Files to modify exist and the referenced symbols are where the plan says. Brief and plan agree. Progress matches the phases word for word (11, 8 and 14 rows). The prototype's lines match the texts and sizes in the plan.

Confirmed in the code (read, not run): the clips' sending can move to `lib/sending.ts` with its tests unchanged; Back's guard works when the upload starts under open screens; "Rolki" stays mounted under an open order; the order of cleanup and removal never revives an old reel.

## Findings

### F1 — "Porzuć" can be pressed when the reel can no longer be stopped

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, changes 2 and 3
- **Detail**: Clips are confirmed only on a click, which an open dialog blocks. A reel goes from `sending` to `publishing` by itself. The dialog's action is stored when it opens (`AdminScreen.tsx:53`, `:78`), so with the dialog open "Porzuć" meets a `cancel()` that does nothing: the footballer gets the reel although the text said "Nie trafi do piłkarza". When logging out, the panel also leaves in the middle of the confirmation.
- **Fix**: The dialog follows the upload. While the reel is `publishing`, "Porzuć" is disabled and the text says that the reel is being sent; on `sent` with nothing else at stake the dialog closes and nothing is left or logged out; on `unclear` it shows that state's text. `cancel()` answers whether it stopped the reel, and logging out goes on only when it did.
  - Strength: the text is true at every moment.
  - Tradeoff: a little more state in `AdminScreen`.
  - Confidence: HIGH — the gap follows from the plan's own rules.
  - Blind spot: None significant.
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)

### F2 — Taking a file back can meet a late confirmation and lose the old reel

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 3; Phase 3, change 4
- **Detail**: From `unclear` the administrator can give up while the Worker still finishes the confirmation. Confirmation sees the file, taking back deletes it, confirmation adds the row and cleans up the older reels. The footballer is left with a reel that does not play, or with none, and the old one is gone. Clips have the same window (`clips.ts:108-127`), but there nothing older is lost.
- **Fix**: After the row is in, confirmation looks for the file again before it cleans up; without it, it deletes its own row, answers `not_uploaded` and leaves the older reels. The administrator's order is fetched again also after a cancel. "Older" means the rows after this one in the table's order, never "all others".
  - Strength: one more `head` per confirmation; the old reel stays until the new file is known to be there.
  - Tradeoff: a window of one storage call remains.
  - Confidence: HIGH — traced through the plan's order of steps.
  - Blind spot: None significant.
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)

### F3 — A failed upload for another order is forgotten

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2
- **Detail**: `failed` is not "unfinished", so a reel for order B may start while A's has failed. The plan takes A's file back only in `retry()` and `cancel()`, so what arrived would stay in the bucket, unseen.
- **Fix**: `start()` first takes back what a `failed` upload left, then begins. A test covers it.
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)

### F4 — The player in place has no look for a reel that stands still

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 3
- **Detail**: A phone can refuse even a muted start, for example an iPhone saving its battery, and can stop a video during a call or in the background. With reduced motion the plan itself does not start it. The clips' players then show a play sign (`Player.tsx:120-126`, `ClipPreview.tsx:53-55`). In place the plan has only a spinner, which could turn forever, and does not say how the reel starts again. A video that hangs without an error is not covered either (`Player.tsx` gives up after 15 s).
- **Fix**: Whenever the reel stands still in place, its picture or frame has a play sign and a tap opens the full screen, which starts it. It resumes by itself when the page is visible again and when the full screen closes, unless reduced motion is on. 15 s without progress while loading counts as a failure. The reels' sound setting is held in `FootballerScreen`, separate from the clips' (the clips' player owns its own).
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)

### F5 — The refreshed list has no owner above "Rolki"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, changes 1 and 2
- **Detail**: The opened order is a copy in the stack of screens, and `FootballerScreen` keeps only clip IDs from the list (`:142-144`). After five minutes away, new clips switch the tab to "Oglądaj" beneath the open order (`Watch.tsx:233-237`), which unmounts "Rolki" and ends its refreshing. And after a link answers 404, the list still shows the removed reel until the next fetch.
- **Fix**: `FootballerScreen` holds the orders and fetches them: when "Rolki" opens, after sending, when the page becomes visible with "Rolki" or an order open, and after a 404 for a reel's link. "Rolki" and the order read them from there.
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)

### F6 — Small things the plan does not name

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 1-3
- **Detail**: (a) The check before sending shows the order's day, so two orders of one footballer from the same day look alike. (b) `AdminOrder` in `lib/api.ts` needs `reel`, and `lib/draft.test.ts:6` stops compiling once `Order` requires it. (c) The present tests compare whole orders (`orders.test.ts`, `admin-orders.test.ts`) and have to expect the new field.
- **Fix**: The check shows the day and the time (`sentAt`); the files are named in the phases that change them.
- **Decision**: FIXED (in the plan; approved by the user on 2026-12-29)
