<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Footballer Login Implementation Plan

- **Plan**: `context/changes/footballer-login/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-28
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 3 observations

## Triage

By the project instructions this step runs without questions, so the reviewer took the recommended
option for each finding: F1, F2 and F3 fixed, F4 and F5 accepted. The verdicts below describe the state
before the fixes.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

## Evidence

Run in the review container at 9c9b5ed:

- `npm ci`, `npm audit` (0 vulnerabilities), `npm test` (67 passed), `npm run check` and `npm run lint`
  (0 errors, 3 warnings) pass.
- Forged and damaged cookies, 12 kinds, among them tokens with `alg` `none` and `HS256` that claim the
  role `admin`: all answer 401.
- The built browser files contain neither the Supabase address nor a key.
- The deploy run 52368577564 for 577fd69 succeeded, smoke test included. The phase 2 commit 1f47786
  failed at its checks and was not deployed; 1fd5eca repaired it.
- Every planned file change is in place. The only file outside the plan is a small helper,
  `src/worker/auth/timeout.ts`.

**With sign-up in Supabase switched on**: an account created that way has no role in `app_metadata`,
which users cannot write, so login answers 403 without a cookie (covered by tests). The app has no
sign-up route and never sends a Supabase key to the browser.

**Manual rows**: the user reported on 2026-12-28 that both accounts log in on the live address, that the
administrator sees the footballers and the footballer does not. This confirms 5.9. The device is not
known, so 3.6 stays open. Rows 1.5, 3.7-3.9 and 5.6-5.8 are not checked.

## Findings

### F1 — A refused Supabase key looks like a wrong password and logs people out

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/worker/auth/session.ts, `isUnavailable`
- **Detail**: When the secret key is revoked or mistyped, the gateway in front of Supabase Auth answers
  401 "Invalid API key" without an error code. The Worker took this for a verdict about the person.
  Tried with such an answer: a correct password got `invalid_credentials`, and a session due for renewal
  got 401 and lost its cookie. A mistake while replacing the key would log people out for good, against
  the plan's rule that an outage never logs anyone out. It also let the smoke test's check of a wrong
  login pass with a dead key.
- **Fix**: Treat an Auth error without a `code` as `auth_unavailable`.
  - Strength: One rule in one place; Auth always sends a code, the gateway does not.
  - Tradeoff: A real refusal without a code would show as an outage.
  - Confidence: MEDIUM — the code for a wrong password is proven by the smoke test after the deploy.
  - Blind spot: The gateway's exact answer comes from public reports, not from this project.
- **Decision**: FIXED — `src/worker/auth/errors.ts`, with tests for login, renewal and accounts

### F2 — Outages leave no trace in the log

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/worker/auth/session.ts, src/worker/accounts/footballers.ts
- **Detail**: Every unexpected Supabase error became `auth_unavailable` and its cause was dropped. A
  limit, a paused project and a wrong key could not be told apart in the Cloudflare log.
- **Fix**: Log the operation with the error's name, status and code. Never the message, which can hold
  an address.
- **Decision**: FIXED — a test confirms that no token or address is logged

### F3 — The one-time password can vanish from the screen

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/AdminScreen.tsx
- **Detail**: After adding a footballer the list reloaded behind the password dialog. If that reload was
  answered 401 or 403, the whole screen was replaced and the password was lost.
- **Fix**: Reload the list when the dialog closes.
- **Decision**: FIXED

### F4 — A renewed session is not saved when the key download fails right after

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/worker/auth/session.ts, `checkSession`
- **Detail**: If Supabase renews the token but then fails to serve its public keys, the Worker answers 503
  and writes no cookie, as planned. The browser keeps the previous refresh token. On the fake server the
  next request answers 401. The real Supabase documents an exception that lets the parent of the current
  token be used again (`research/knowledge-base.md`, Sessions), so the session should survive.
- **Fix**: Write the cookies on 503 when they carry a new session.
  - Strength: Does not lean on Supabase's exception.
  - Tradeoff: Complicates the simple rule "on 503 write none", and does not help after a timeout.
  - Confidence: MEDIUM — the exception was not tried on the real project.
  - Blind spot: None significant.
- **Decision**: ACCEPTED — needs two faults in a row, and Supabase documents a safeguard

### F5 — Sign-up in Supabase is on, against the plan

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: N/A (Supabase settings), plan row 1.5
- **Detail**: The user switched it on knowingly. The app stays closed to such accounts, see Evidence. Two
  consequences: an address registered that way is "taken" when an administrator adds it, although it is
  not on the list; and tables added from S-02 on must have row level security on from the start.
- **Fix**: Switch it off when it is no longer needed. The request is already with the user.
- **Decision**: ACCEPTED — the user's decision; row 1.5 stays open

## Checks after the fixes

- `npm test` (71 passed), `npm run check` and `npm run lint` pass. The new tests failed before the fix.
- A scripted Chromium run against the fake server covers login, a refused key, adding a footballer, a taken
  address, a new password and the footballer's screen at 390 px. All passed.
- Deploy run 52369791839 for e59be47 succeeded. Its smoke test proves that the real Auth sends a code for a
  wrong password, so F1 did not turn that answer into an outage.
