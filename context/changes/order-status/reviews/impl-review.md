<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Order Status on the Administrator's List

- **Plan**: context/changes/order-status/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-29
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 2 observations

## Verdicts

As found, before the fix.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (observations F1, F2) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- `npm test` (485 tests), `npm run check` and `npm run lint` (no errors) pass, before and after the fix. The deploys of both phases (`98c67c0`, `ce3afaa`) succeeded.
- A new scripted Chromium run against `npm run dev`, the fake server and local R2 passed before and after the fix. It covered rows 2.2 to 2.7: both texts, newest first; closing by the button, Back and the menu after a real upload; removal; a reel arriving while the list is open; a removal answered after Back; an unclear upload; rows and scroll kept during a refetch; a late older answer; a failed refetch with the notice in sight; a failed first fetch; "Nieznany piłkarz". The name and the failures came from a stand-in for the API's answer.
- 2.8: at 390x844, 360x640 and 1280x800 no row text is cut and nothing scrolls sideways, measured with both states and the notice.
- Every change of the upload state that can leave a new reel behind (`sent`, `unclear`, a cancel answered `in_use`) reaches the list, traced in `src/react-app/lib/reel-upload.ts`.
- The changed files were read in one context, without sub-agents, because the code change is about 130 lines.
- Manual row 2.11 (the texts in the live app) is still open: there are no live accounts here.

## Findings

### F1 — "Spróbuj ponownie" in the notice gives no sign that it was pressed

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/AdminOrders.tsx
- **Detail**: The notice and the button stayed the same until an answer, up to 60 seconds on a dead connection, and another failure changed nothing at all. The press looked ignored.
- **Fix**: Until the answer, disable the button and label it "Odświeżam…", as "Usuwam…" does in the removal dialog.
- **Decision**: FIXED

### F2 — With a top safe area, rows show above the notice

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/AdminOrders.tsx, the sticky notice
- **Detail**: With a simulated 47 px safe area the notice sticks below it, and rows scroll through the strip above. Every scrolled screen of the panel does the same under that strip, the notice stays readable, and the app declares no full-screen mode in which it would be common.
- **Fix**: Cover the strip, at the price of a gap or a hidden heading when the list is at its top.
- **Decision**: SKIPPED — cosmetic, and the look of this list is being redesigned by the user.
