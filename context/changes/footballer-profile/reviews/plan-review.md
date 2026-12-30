<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Footballer's Profile Implementation Plan

- **Plan**: `context/changes/footballer-profile/plan.md`
- **Mode**: Deep (checked in one context, without a sub-agent)
- **Date**: 2026-12-30
- **Verdict**: SOUND after fixes (REVISE before triage)
- **Findings**: 0 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths 8/8 ✓, symbols ✓ (`checkSession`, `commit`, `isUnavailable`, `makeReel`, `Over`, `back.block`, `useVisibleArea`), brief↔plan ✓, Progress↔phases ✓ (11/11, 6/6, 10/10).

The riskiest claims, checked:

- **Supabase's rules** — confirmed in the source of Supabase Auth (`master`, read 2026-12-30): the 24-hour rule looks at the session's creation, `current_password` is ignored unless its switch is on, `same_password` comes after it, and only the caller's session survives. Not tried on the real project.
- **The three numbers equal their lists** — confirmed: `NewReel` shows `savedClips`, the library's "Wszystkie" shows `pool`, "Rolki" shows the same `orders`.
- **One write per cookie name is enough** — not confirmed, see F1.

## Findings

### F1 — Two session writes in one response can leave the old session in the browser

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details, first point; Phase 1, change 3
- **Detail**: The library splits a session over 3180 characters into `.0`, `.1`. On each write it removes only pieces it sees through `getAll`, which in `session.ts` always answers with the request's cookies. If the refresh writes one cookie and the login then writes two, nothing removes the first. The browser keeps both, and the undivided one, the old session, is read first. That session ends with the password change, so the footballer is logged out at the next refresh. Reproduced with the installed `@supabase/ssr` 0.12.7 and the repository's fake Auth, with one write per name as planned; with a `getAll` that knows the earlier writes the new session was kept. It needs an expired access token and a session whose length is close to the limit, so it is rare.
- **Fix**: `getAll` answers with the request's cookies as changed by the writes collected so far. Add a test in which the session grows from one cookie to two between the refresh and the login.
- **Decision**: FIXED in the plan (user, 2026-12-30)

### F2 — An unknown result can be shown as "Nie udało się"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 1, the message table
- **Detail**: The plan separates "not changed" from "not known". But `api()` (`src/react-app/lib/api.ts`) gives the code `auth_unavailable` to every answer it cannot read, such as a 500 from a crashed Worker or a 502 or 504 on the way. The password may have changed by then, while the table says "Nie udało się. Spróbuj ponownie za chwilę."
- **Fix**: Every status of 500 or more, except 503 with `auth_unavailable`, gets the message of `network` and `unclear`. The function takes the status as well as the code.
- **Decision**: FIXED in the plan (user, 2026-12-30)

### F3 — "Wpisz dłuższe" may be the wrong advice

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 1, `weak_password`
- **Detail**: Supabase answers `weak_password` also when the project requires certain kinds of characters, or refuses leaked passwords (`internal/api/password.go`). The project's settings are unknown. A longer password would then be refused again with the same advice.
- **Fix**: The message becomes "To hasło jest za słabe. Wpisz dłuższe, z małą i wielką literą, cyfrą i znakiem, na przykład !."
- **Decision**: FIXED in the plan (user, 2026-12-30)

### F4 — The fake server cannot end a session

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, criterion 3.5; Phase 1, change 1
- **Detail**: The browser run needs an ended session with an access token that has run out. `test/fake-auth-server.ts` offers only `/__fake/faults` over HTTP; the token's lifetime and `endSessions` are reachable only from tests in the same process.
- **Fix**: Phase 1, change 1 also covers `test/fake-auth-server.ts`: one more `/__fake/` address that changes the settings and ends a user's sessions.
- **Decision**: FIXED in the plan (user, 2026-12-30)
