<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Order Review

- **Plan**: context/changes/order-review/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-29
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 1 observation — all fixed in this review

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

The routes, the download link, the screens and the upload queue match the plan, and nothing from
"What We're NOT Doing" was added. Every new route is behind the administrator's guard. The review was
done in one context, without sub-agents.

Checked before the fixes: 351 tests, types, build, dry run and lint pass, and the deploy runs of all
five phases succeeded. The scripted Chromium runs of the implementation left no files, so their rows
were not re-run. Rows 3.9, 3.10, 5.17 and 5.18 are for the user and stay open.

### Every place that deletes from R2

| Place | Can it reach a clip in the pool or in an order? |
|---|---|
| "Usuń" in the preview (`deleteClip`) | Meant to delete from the pool. Asks for orders first; a clip in an order, or an outage, deletes nothing. |
| X on the list, "Porzuć", logging out (`remove`, `clear`) | Yes, before F1. Not after it. |
| "Ponów" (`retry`) | Yes, before F1, when an earlier confirmation had landed. Not after it. |
| Confirming a file of a wrong size, or a duplicate (`confirmUpload`) | No: only its own ID, and only when that ID has no row. |
| The storage check after a deploy | No: only its own key under `checks/`. |

## Findings

### F1 — Taking files off the list could delete clips the footballer already has

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/upload.ts (`deleteArrived`), src/worker/clips/clips.ts (`deleteClip`)
- **Detail**: When the answers to a confirmation are lost, the file goes back to "Gotowy" although the clip may be in the pool. X, "Porzuć", changing the recipient and logging out then sent the ordinary deletion, which removes the file, the picture, the row and the footballer's save of it, without the warning that a deletion from the pool gives. "Ponów" sent the same request while the file was being prepared again. Clips in an order were protected. The texts also said that such files had not been sent.
- **Fix**: A route of its own for unsent files, `DELETE /clips/uploads/:clipId`, that answers 409 `in_pool` and deletes nothing when the clip has a row. The alert and the question say that some clips may have reached the footballer, and that those stay.
  - Strength: Only "Usuń" in the preview can now remove a clip from a pool.
  - Tradeoff: After a lost answer, a clip taken off the list can stay with the footballer, and has to be deleted on their page. The plan's text of the alert changed.
  - Confidence: HIGH — tests, and a Chromium run with the answers cut off: both clips stayed in the pool.
  - Blind spot: A confirmation still running on the server at the very moment of the removal. If it adds the row before the file goes, the row goes too; in a window of milliseconds after that, a row without a file is still possible.
- **Decision**: FIXED

### F2 — The result of a sending that ends on another tab is never shown

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/AdminScreen.tsx (`onTab`)
- **Detail**: Coming back to "Wyślij klipy" cleared the result before it was seen. The administrator met the choice of a footballer, with no word on whether the clips went or how many files did not.
- **Fix**: Clear the result when the tab that shows it is left or tapped again, not when it is entered.
- **Decision**: FIXED

### F3 — Logging out with unsent files shows nothing for up to five seconds

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/AdminScreen.tsx, src/react-app/screens/admin/AdminProfile.tsx
- **Detail**: While the files are taken back, "Wyloguj" stayed active and could be tapped again.
- **Fix**: Disable it until the login screen appears.
- **Decision**: FIXED

## After the fixes

F1-F3 were checked in Chromium against the local fake server and bucket. The final run of tests,
types, build, dry run and lint passes.
