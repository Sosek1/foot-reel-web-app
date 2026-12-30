<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Footballer's Profile Implementation Plan

- **Plan**: `context/changes/footballer-profile/plan.md`
- **Scope**: Full plan (reviewed in one context, without sub-agents)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence

- Every "Changes Required" item was read against the code. No missing item, no drift, no file outside the plan.
- `npm test` (639), `npm run check` and `npm run lint` (0 errors) pass, before and after the fix of F1.
- The deploys of the three phases succeeded.
- With the `getAll` rule of plan review F1 taken out, the test for a session that grows to two cookies fails, so it guards the rule. The change was not kept.
- Browser run against the fake server at 360 px: empty fields, a wrong current password, an outage, a lost answer with Back pressed while sending, the repeat that succeeds, a reload, the message going away, "Zapisane" and Back to the profile. The pool was empty, so the numbers themselves were not compared again.
- Rows 3.9 (the real Supabase project) and 3.10 (iPhone and Android) are still open. They are not ticked, so nothing is claimed for them.

## Findings

### F1 — The focus is lost after a failure that is no field's fault

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/react-app/screens/footballer/ChangePassword.tsx`
- **Detail**: Sending switches "Zapisz" off, which takes its focus. After an outage or a lost answer the focus was on the page's body, while the message asks to press "Zapisz" again. Someone using a keyboard or a screen reader had to find it from the start. Seen in the browser run.
- **Fix**: Give the focus back to "Zapisz" together with the message.
- **Decision**: FIXED (the recommended option, taken by the thread). Confirmed in the browser run after an outage and after a lost answer.

### F2 — A late answer to another request can bring the old session back

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `src/worker/auth/session.ts`, `commit`
- **Detail**: If the access token has run out and another request, such as the list of orders, renews the old session while the password is being changed, its cookie may arrive after the new one. The browser then holds a session that the change has ended, and the footballer has to log in again within the hour. The new password works, so nobody is locked out. Found by reading, not reproduced. It is unlikely: opening the profile already renews an old token before the form can be filled in.
- **Fix**: Hold the app's other requests while the password is being changed.
  - Strength: Removes the case.
  - Tradeoff: Every sender (saves, views, notes, removals, orders) would need to know about it.
  - Confidence: MEDIUM — the order of the answers was reasoned out, not measured.
  - Blind spot: How often phones have a request on its way at that moment.
- **Decision**: SKIPPED (the recommended option, taken by the thread): the cost is far above one extra login.
