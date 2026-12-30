<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Login screen refresh

- **Plan**: `context/changes/login-restyle/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1
- **Date**: 2026-12-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS, one manual row pending |

## Evidence

Reviewed `67c474c..aeda5f5` in the thread itself, without sub-agents: the hand-written diff is small.

- All five planned changes match their contracts. No unplanned change; `src/worker/` and the existing `components/ui/` files are untouched.
- `npm test` (485), `npm run check` and `npm run lint` (0 errors, 3 warnings) pass, before and after the fix below.
- A new throwaway Chromium script with a fake API repeated rows 1.6 to 1.11: four sizes, all six codes and an unknown one, the dark page in every state and after logging out from both roles, the eye button, and the forced `:autofill` state. All hold. The screenshots match the card version of `login-restyle/proba-390.png`, with the typed text light as the plan asks.
- Row 1.12 (a real phone, Safari included) is still open. It cannot be checked in the container.

## Findings

### F1 — Two eye buttons in Microsoft Edge

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/LoginScreen.tsx:62
- **Detail**: Edge draws its own reveal button inside password fields once something is typed, so it would stand next to ours. The plan did not foresee it. Source: https://learn.microsoft.com/en-us/microsoft-edge/web-platform/password-reveal
- **Fix**: Hide Edge's button on this input with `[&::-ms-reveal]:hidden`.
- **Decision**: FIXED (by the thread, under the project's rule for step 12). The rule is in the built CSS and Chromium is unaffected; not seen in Edge itself.
