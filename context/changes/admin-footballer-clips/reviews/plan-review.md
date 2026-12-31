<!-- PLAN-REVIEW-REPORT -->
# Plan Review: A Footballer's Clips At A Glance

- **Plan**: context/changes/admin-footballer-clips/plan.md
- **Mode**: Deep (claims checked in the code and the prototype by the reviewer, without a sub-agent; nothing was run or rendered)
- **Date**: 2026-12-31
- **Verdict**: SOUND, all findings fixed in the plan
- **Findings**: 0 critical, 1 warning, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | PASS, one observation, fixed |
| Plan Completeness | WARNING, fixed |

## Grounding

Paths ✓, symbols ✓, brief↔plan ✓ (both carry F1), Progress↔phases ✓ (18 of 18 criteria equal word for word). Confirmed in the code:
`poolClips` has one caller, the administrator's route; only `clips.test.ts:295` compares a listed clip exactly; the fake tables can fail
one table at a time; the page is keyed by footballer and stays mounted under an order and a preview; several refreshes asked for in one
moment make one request (`fresh.ts`); the empty texts are the prototype's; the app nowhere tells the footballer that notes, saves or
views are private.

## Findings

### F1 — A check compares "Wszystkie" with a list that differs on purpose

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, success criteria and Progress 2.2; the brief's success criteria
- **Detail**: The check says that the four filters show the same clips as the footballer's own, and in the same sentence that a removed
  clip appears under "Wszystkie". The footballer's "Wszystkie" leaves removed clips out, so with the removed clip that the check needs
  both cannot hold. The Desired End State has it right: the last three filters match. The brief repeats the error with "Each filter".
- **Fix**: Name "Nowe", "Zapisane" and "W rolkach" in the check, in Progress 2.2 and in the brief.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F2 — The orders are fetched again at three moments, the clips at one of them

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 4
- **Detail**: The change exists so that a new order does not stand in "Zamówienia" while its clips are missing from "W rolkach".
  `FootballerPage.tsx` fetches the orders when an order closes, when the state of a reel on its way changes (`upload`) and when a removal
  of a reel was answered (`ordersVersion`). An administrator who sends a reel and goes back to the page while it uploads gets the
  orders again when it arrives, but not the clips, so the same disagreement can appear.
- **Fix**: Refresh the clips at all three moments. Refreshes of one moment already join into one request. The cost is the list's up to
  10 table requests a few times per reel sent.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F3 — The signs have a second user that no check covers

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, change 3; Progress 2.9
- **Detail**: `TileSigns` is used in `Library.tsx` and also in `NewReel.tsx:120`, at another distance from the edges. Change 3 may move
  its positioning "to its callers" without naming them, and the screenshots check only "the footballer's grid". Signs that lose their
  place on "Nowa rolka" would pass every check.
- **Fix**: Name both callers in change 3, and check both screens in 2.9.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)
