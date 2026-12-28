<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Footballer Login Implementation Plan

- **Plan**: `context/changes/footballer-login/plan.md`
- **Mode**: Deep (checked in this context; the codebase is too small to need a sub-agent)
- **Date**: 2026-12-28
- **Verdict**: REVISE; SOUND after the fixes
- **Findings**: 0 critical, 4 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Existing paths ✓, line references ✓, brief↔plan ✓, Progress↔phases ✓.

Checked by running, in a scratch copy on Node 22.24.0:

- The three packages install at the planned versions, with 0 findings in `npm audit`.
- A test under `src/worker/` importing `test/fake-auth.ts` passes in Vitest and in `tsc -b`.
- With `secrets.required` set, `SUPABASE_URL` in `.dev.vars` still overrides `vars` under `npm run dev`,
  so the app can be pointed at the fake server.

Not checked: anything against a real Supabase project. The container still refuses `supabase.co` and
`workers.dev`.

## Findings

### F1 — No automated check ever logs in successfully against the real Supabase

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2, change 5 (live checks)
- **Detail**: The live checks prove that a wrong login is refused. A successful login, the real signing
  keys and the role in `app_metadata` are confirmed only by manual rows 3.6-3.9 and 5.6-5.9. The user
  has since decided that implementation does not wait for manual checks, so every automated check could
  pass while nobody can log in.
- **Fix A ⭐ Recommended**: The user adds a test footballer in Phase 1 and saves its e-mail and password as
  GitHub secrets. After each deploy the smoke test logs in as it, checks the role in `/api/me`, and logs out;
  from Phase 4 it also requires 403 from the administrator's list.
  - Strength: Proves the core of the change on the real project, on every deploy, without the user.
  - Tradeoff: A few more minutes of setup, and a test account that stays in the footballers list.
  - Confidence: HIGH — the workflow already runs live checks and reaches both services.
  - Blind spot: Creating accounts and setting passwords on the real project stays unchecked by automation.
- **Fix B**: Keep the plan, and list a successful login as unverified until the user tries it.
  - Strength: No extra setup or account.
  - Tradeoff: A fault in real login surfaces only when the user tries it, possibly after S-02 is built on top.
  - Confidence: HIGH — nothing changes.
  - Blind spot: None significant.
- **Decision**: FIXED in plan via Fix A

### F2 — Phases 3 and 5 stop and wait for the user

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 3 and 5, Implementation Notes; brief, estimated effort
- **Detail**: Both notes say to wait for the user's confirmation. The project instructions changed after
  the plan was written: implementation runs without questions and lists what it could not check.
- **Fix**: Replace both waits with "report the manual rows as not checked, leave them unticked, go on".
  The only wait left is the user's setup in Phase 1.
- **Decision**: FIXED in plan

### F3 — Unlisted session errors have no defined outcome

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 1; Phase 1, change 3
- **Detail**: The plan names the errors that mean `auth_unavailable`, but not what every other error means.
  Tried: a malformed token returns `AuthInvalidJwtError` (400), and a token with an unknown key makes the
  library ask `/auth/v1/user`, which refuses it with 403 `bad_jwt`. Neither clears the cookie. If they were
  read as an outage, the app would show "unavailable" for good and never the login screen. The planned
  fake server also has no `/auth/v1/user`.
- **Fix**: Any other error means `unauthenticated` and the Worker itself expires the cookie. Add
  `/auth/v1/user` to the fake server and tests for both cases.
- **Decision**: FIXED in plan

### F4 — Login and account calls have no time limit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 2, change 4; Phase 4, change 2
- **Detail**: The 5-second limit covers only the session check and logout. Tried: login, creating and listing
  accounts were still hanging after 8 seconds when the server did not answer. A creation cut off by a limit
  may also have succeeded, so the administrator would see an error and then "e-mail taken".
- **Fix**: Give login a 5-second and account calls a 10-second limit. After a failed creation the screen
  reloads the list, and says that if the footballer is there, "Ustaw nowe hasło" gives a password.
- **Decision**: FIXED in plan

### F5 — Whether a new password logs out other devices can be answered now

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5, Implementation Note; brief, open risks
- **Detail**: The plan leaves this for the user to find out. In the Supabase Auth source, an administrator's
  password change ends all of the user's sessions (`internal/api/admin.go:268`,
  `internal/models/user.go:497-521`, `master` on 2026-12-28). A logged-in phone keeps access until its token
  expires, up to one hour by default.
- **Fix**: Record this in the plan and the README, and drop the question to the user.
- **Decision**: FIXED in plan
