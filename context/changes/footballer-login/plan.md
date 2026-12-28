# Footballer Login Implementation Plan

## Overview

Footballers and administrators log in with e-mail and password and land on a screen for their role.
An administrator creates footballers' accounts and sets new passwords on a screen in the app. The
Worker owns the session; the browser holds only an HttpOnly cookie.

This change covers roadmap item S-01 and, by the user's decision during planning, S-06 (FR-001).

## Current State Analysis

- The Worker has one route, `/api/health` (`src/worker/index.ts:5`). The app is one demo page with no
  router (`src/react-app/App.tsx`) and one shadcn/ui component, the button.
- There is no database client, login, secret or test runner. No Supabase project exists yet.
- A code push to `main` goes live. The smoke test needs `/api/health` public and unknown API
  addresses to answer 404 (`.github/workflows/deploy.yml:94-96`).
- The GitHub repository and its Actions logs are public.
- The project's cloud container is refused by `supabase.co` and `workers.dev`, so checks against the
  real services run in the deploy workflow or are done by the user.

## Desired End State

On the live address, the administrator logs in, opens "Piłkarze", adds a footballer by name and
e-mail, and copies a generated password that is shown once. The footballer logs in with it on a phone,
sees their own (still empty) screen, and is still logged in after closing the browser. A footballer
cannot reach the administrator's screen or its API. A forgotten password is replaced by the
administrator on the same screen. Nobody can register on their own.

### Key Discoveries:

Items marked "tried" were run on 2026-12-28 in a scratch copy, with `@supabase/ssr` 0.12.7,
`supabase-js` 2.121.0 and Vitest 4.1.12 on Node 22.24.0, against a fake Auth server.

- Tried: when the access token has expired and the refresh answers 429, the library deletes the
  session cookie, exactly as for a refused token. A passing limit would log the user out.
- Tried: when the refresh answers 5xx or the network fails, the library retries for about 25 seconds
  before returning. The request hangs for that long.
- Tried: with a token still valid for a few seconds, a refused refresh keeps the session.
- Tried: `secrets.required` types the secret in `worker-configuration.d.ts`; the build and the deploy
  dry run pass without it, with a warning. So CI needs no Supabase secret in GitHub.
- Tried: plain Vitest in Node runs the Hono app and the Supabase client. `@cloudflare/vitest-pool-workers`
  is not needed; version 0.23.0 brings its own older Wrangler and failed to install.
- Tried: `npm i vitest@4.1.12` fails on npm 10.9.9 with `Cannot read properties of null (reading
  'edgesOut')`. With `--legacy-peer-deps` it installs; a clean `npm ci` and `npm audit` then pass.
- Error codes such as `invalid_credentials` reach `error.code` only when the server sends the header
  `x-supabase-api-version`, so a fake server must send it.
- `react-router` 8.5.5 needs React 19.2.7 or newer; the project has 19.2.1.
- `CLAUDE.md`: business rules in TypeScript, browser reaches Supabase only through the API.

## What We're NOT Doing

- No self-registration, and no e-mail sent by the app: no reset link, no invitation.
- No creating, listing or resetting administrators in the app. Further administrators are added in the
  Supabase dashboard, like the first one.
- No editing, deactivating or deleting of footballers.
- No password change by the footballer.
- No inactivity limit for administrators. The user chose the same rule as for footballers.
- No database tables. Accounts live in Supabase Auth; tables arrive with S-02.
- No clips, orders, or per-footballer data. This change delivers the guard that S-02 onward use.
- No router. There is one screen per role; add one when a role gets a second screen.
- No styling from the Claude Design prototype. Screens use plain shadcn/ui; styling comes later.
- No browser test suite. `/10x-e2e-setup` is a separate step.
- No second Supabase project for staging, and no move to the paid plan.

## Implementation Approach

Set up access and tests first. Then build each half as an API phase driven test-first, followed by a
screen phase. Every phase is safe to be live: open sign-up is off
before the first login route is published, and each route is guarded from its first commit.

Phases 2 and 4 go through `/10x-tdd`; phases 1, 3 and 5 through `/10x-implement`. One thread carries
all five.

The only wait for the user is the setup in Phase 1. By the project instructions, the other phases do not
stop at their manual checks, even where a step skill says to: leave those rows unticked, go on, and list
them as not checked in the closing message.

**API contract** (JSON; an error body is `{ "error": "<code>" }`)

| Route | Who | Success | Errors |
|---|---|---|---|
| `POST /api/login` `{email, password}` | anyone | 200 user | 400 `invalid_input`, 401 `invalid_credentials`, 403 `no_access`, 429 `too_many_attempts`, 503 `auth_unavailable` |
| `POST /api/logout` | anyone | 204, always clears the cookie | — |
| `GET /api/me` | logged in | 200 user | 401 `unauthenticated`, 403 `no_access`, 503 `auth_unavailable` |
| `GET /api/admin/footballers` | administrator | 200 `{footballers: [{id, name, email}]}` | 401, 403, 503 as above |
| `POST /api/admin/footballers` `{name, email}` | administrator | 201 `{footballer, password}` | 400 `invalid_input`, 409 `email_taken`, 401, 403, 503 |
| `POST /api/admin/footballers/:id/password` | administrator | 200 `{password}` | 404 `not_found`, 401, 403, 503 |

"User" is `{id, email, name, role}` with `role` equal to `"footballer"` or `"admin"`.

## Critical Implementation Details

- **State sequencing**: the user's Supabase and Cloudflare setup (Phase 1, change 1) is confirmed before
  `secrets.required` reaches `main`. Otherwise the deploy stops. The GitHub secrets of the test footballer
  must exist before the Phase 2 push, or its smoke test fails.
- **State sequencing**: collect the cookies from `setAll` and write them to the response only after the
  outcome is known. On 503 write none, so a limit or an outage never logs anyone out. On success and on
  a genuinely refused token write all of them, with the cache headers from `setAll`.
- **Timing & lifecycle**: race the session check and logout against a 5-second limit and treat a timeout
  as `auth_unavailable`. Without it the library's own retries hold the request for about 25 seconds.
  Login has the same 5-second limit and each account operation 10 seconds, because these calls otherwise
  hang for as long as Supabase does not answer (tried during plan review).
- **Debug & observability**: never log, commit or ask for the secret key, a password, a token or a
  cookie. The generated password exists only in the one response that creates it. Responses carrying a
  password or a user are sent with `Cache-Control: no-store`.

## Phase 1: Supabase Connection and Tests

### Overview

The user creates the Supabase project and the first administrator. The repository gets the client
libraries, configuration and a test runner that also guards deploys.

### Changes Required:

#### 1. Setup done by the user

**File**: none (Supabase and Cloudflare dashboards)

**Intent**: Provide a project with sign-up closed, the key where the Worker can read it, and one
administrator. Give these steps in Polish with direct links, and wait for confirmation. Everything
else in this phase that does not reach `main` can be prepared meanwhile.

**Contract**:

1. Supabase: a new project on the free plan, in an EU region.
2. Authentication settings: "Allow new users to sign up" off; e-mail provider on; minimum password
   length 8 with no required character classes; IP address forwarding on; JWT signing keys are
   asymmetric (ECC).
3. Authentication, Users, Add user: the administrator's e-mail and a strong password, with
   "Auto Confirm User" on.
4. SQL editor, with the user's own e-mail and name put in. It must return exactly one row:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
     || jsonb_build_object('role', 'admin', 'name', 'IMIĘ')
   where email = 'ADRES'
   returning email, raw_app_meta_data;
   ```
5. API keys: a secret key (`sb_secret_...`), saved in Cloudflare as a secret named
   `SUPABASE_SECRET_KEY` on the Worker `foot-reel` (Settings, Variables and Secrets). It is never
   pasted in the thread. The project URL is not secret and is sent in the thread.

6. A test footballer, used only by the deploy's smoke test: Add user as in step 3 with a made-up address
   and a strong password, then the SQL from step 4 with that address, a name such as `Test` and the role
   `footballer` in place of `admin`.
7. The same address and password saved in GitHub (repository Settings, Secrets and variables, Actions) as
   `SMOKE_EMAIL` and `SMOKE_PASSWORD`. They are never pasted in the thread. This account shows in the
   footballers list; after "Ustaw nowe hasło" on it, `SMOKE_PASSWORD` must be updated too.

Menu names may have changed; if one does not match, check the current Supabase documentation.

#### 2. Dependencies

**File**: `package.json`, `package-lock.json`

**Intent**: Add the Supabase libraries and Vitest at the versions tried during planning.

**Contract**: Exact versions: `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.121.0; development:
`vitest` 4.1.12, installed with `--legacy-peer-deps` because of the npm fault above. Script
`"test": "vitest run"`.

#### 3. Test configuration and fake Auth server

**File**: `vitest.config.ts`, `tsconfig.node.json`, `test/fake-auth.ts`, `test/fake-auth-server.ts` (new, except the tsconfig)

**Intent**: Run Worker tests in Node, and let the screens be exercised where Supabase is unreachable.

**Contract**: `vitest.config.ts` is separate from `vite.config.ts`, so tests do not load the Cloudflare
plugin; environment `node`; tests are `src/worker/**/*.test.ts`. `fake-auth.ts` is a function from
`Request` to `Response` covering password login, refresh, logout, the public keys, the current user
(`/auth/v1/user`) and the admin user routes, with ES256 tokens, the `x-supabase-api-version` header, and switchable faults (429, 5xx,
network failure, refused refresh). Tests put it behind a stubbed global `fetch`. `fake-auth-server.ts`
serves the same function on localhost for `npm run dev`. All test files are type-checked by `tsc -b`
and none reaches the built app.

#### 4. Worker configuration

**File**: `wrangler.json`, `worker-configuration.d.ts`, `.dev.vars.example` (new)

**Intent**: Give the Worker its Supabase address and make a missing key stop the deploy.

**Contract**: `vars.SUPABASE_URL` with the project URL; `secrets.required: ["SUPABASE_SECRET_KEY"]`;
types regenerated with `npm run cf-typegen`. The example file names the variables with empty or dummy
values only.

#### 5. Tests before deploy

**File**: `.github/workflows/deploy.yml`, `README.md`, `CLAUDE.md`

**Intent**: A failing test stops a deploy, and people and agents know the command.

**Contract**: `npm test` runs between `npm run lint` and `npm run check`. `CLAUDE.md` gains the test
command and drops "There is no test runner yet"; before a commit, tests must pass too. README gains
local setup of `.dev.vars` and how to run against the fake server. If pushing the workflow file is
refused, give the user the change to make in GitHub's web editor.

### Success Criteria:

#### Automated Verification:

- Clean install passes and `npm audit` reports 0 vulnerabilities: `npm ci && npm audit`
- Tests pass, including one that logs in against the fake Auth server: `npm test`
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run for the push succeeds with the tests step in it: `gh api repos/Sosek1/foot-reel-web-app/actions/runs`

#### Manual Verification:

- The Supabase project exists with sign-up off, IP forwarding on and asymmetric signing keys
- The first administrator exists and the SQL returned one row with the role `admin`
- `SUPABASE_SECRET_KEY` is saved as a secret on the Worker `foot-reel`
- The test footballer exists with the role `footballer`, and `SMOKE_EMAIL` and `SMOKE_PASSWORD` are saved in GitHub

**Implementation Note**: The manual checks here are the user's setup and come before the push. After
the deploy succeeds, go on to Phase 2.

---

## Phase 2: Login API

### Overview

Login, logout, the current user and the role guard, test-first.

### Changes Required:

#### 1. Session handling

**File**: `src/worker/auth/session.ts` (new)

**Intent**: One place that talks to Supabase about the caller's session and decides what happens to
the cookie.

**Contract**: A Supabase client is created per request with the secret key and the header
`sb-forwarded-for` set from `CF-Connecting-IP`. The cookie has the fixed name `foot-reel-session`,
with `httpOnly`, `secure`, `sameSite: "lax"`, `path: "/"` and the library's 400-day lifetime. The
session is checked with `getClaims()`. Outcomes: a user, `unauthenticated`, `no_access` or
`auth_unavailable`. A 429, an `AuthRetryableFetchError` and the 5-second limit all mean
`auth_unavailable`. Every other error, such as a malformed token (`AuthInvalidJwtError`) or one refused by
`/auth/v1/user` (`bad_jwt`), means `unauthenticated`; the library does not clear the cookie in these cases,
so the Worker expires it itself, chunks included. Cookies otherwise follow the rule in Critical
Implementation Details.

#### 2. User and role

**File**: `src/worker/auth/user.ts` (new)

**Intent**: Turn verified claims into a user, and nothing else into one.

**Contract**: `role` and `name` come from `app_metadata`, `id` from `sub`. A missing or unknown role is
`no_access`. The token's own `role` claim and `user_metadata` are never read. A missing name falls back
to the e-mail.

#### 3. Guard

**File**: `src/worker/auth/guard.ts` (new)

**Intent**: Middleware that later slices put in front of their routes.

**Contract**: `requireUser(role?)` answers 401, 403 or 503, or places the user in the Hono context.
Handlers take the user's id only from there, never from the request. It is applied to specific routes
or groups, not to all of `/api/*`.

#### 4. Routes

**File**: `src/worker/routes/auth.ts` (new), `src/worker/index.ts`

**Intent**: Expose login, logout and the current user as in the API contract.

**Contract**: Hono's `csrf()` covers `/api/*`. The e-mail is trimmed and lower-cased. A wrong password
and an unknown e-mail give the same answer. A login whose account has no valid role answers 403 and
sets no cookie. Login that passes the 5-second limit answers 503 and sets no cookie. Logout uses `scope: "local"`, and expires every `foot-reel-session` cookie, chunks
included, even when Supabase does not answer.

#### 5. Live checks

**File**: `.github/workflows/deploy.yml`

**Intent**: Prove on the live address that the guard works and that the Worker reaches the real
Supabase project, which the container cannot check.

**Contract**: The smoke test also requires `GET /api/me` without a cookie to answer 401, and
`POST /api/login` with a made-up address at `example.com` to answer 401 with `invalid_credentials`.
Existing retries apply. A paused Supabase project therefore turns the run red.

It also logs in as the test footballer with `SMOKE_EMAIL` and `SMOKE_PASSWORD`, requires `GET /api/me` with
the received cookie to answer 200 with the role `footballer`, and logs out. The secrets are passed only as
that step's environment. The run's log is public, so no password, cookie, address or response body is
printed, also when a check fails; the cookie file stays in `runner.temp`.

### Success Criteria:

#### Automated Verification:

- Tests cover every row of the API contract for login, logout and the current user: `npm test`
- Tests confirm the cookie is `HttpOnly`, `Secure` and `SameSite=Lax`, and that no response body contains a token
- Tests confirm that a 429, a 5xx, a network failure and a timeout while refreshing an expired token answer 503 within 6 seconds and leave the cookie unchanged
- Tests confirm that a refused refresh with an expired token answers 401 and clears the cookie
- Tests confirm that a role placed only in `user_metadata`, or an unknown role, gives 403
- Tests confirm that a footballer gets 403 from a route guarded for administrators
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run succeeds and its smoke test confirms both new live checks
- Tests confirm that a malformed token and a token refused by `/auth/v1/user` answer 401 and clear the cookie
- Tests confirm that a login Supabase does not answer gives 503 within 6 seconds and sets no cookie
- The smoke test logs in as the test footballer on the live address, gets the role `footballer`, and logs out

**Implementation Note**: This phase has no manual checks. Go on to Phase 3.

---

## Phase 3: Login and Role Screens

### Overview

The first screens a person sees, in Polish, comfortable on a phone.

### Changes Required:

#### 1. App states

**File**: `src/react-app/App.tsx`, `src/react-app/lib/api.ts` (new)

**Intent**: Replace the demo page with the screen that matches who is asking.

**Contract**: On start the app makes one `GET /api/me` and nothing else until it answers. States:
loading, login, footballer, administrator, no access, and unavailable. "Unavailable" covers 503 and no
network, and offers a retry; it never shows the login screen. A 401 from any later request returns to
login. The app has no other address; any path shows the same state.

#### 2. Login screen

**File**: `src/react-app/screens/LoginScreen.tsx` (new), shadcn components under `components/ui/`

**Intent**: Let someone holding a phone in one hand log in without help.

**Contract**: E-mail and password, a button to show the password, and a submit button that is disabled
while sending. `autocomplete` is `username` and `current-password`, so phones offer to save it. Text
in fields is at least 16 px, because iPhones zoom in on smaller fields. The typed e-mail stays after an
error. Messages: wrong details, too many attempts, no access, service unavailable. Under the form:
"Nie pamiętasz hasła? Napisz do nas, ustawimy nowe." No registration link.

#### 3. Role screens

**File**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/AdminScreen.tsx` (new)

**Intent**: Show that login worked and give S-02 and S-03 a place to build on.

**Contract**: Both show the user's name and "Wyloguj". The footballer sees an empty state saying that
the team will add their clips here. The administrator sees the heading "Piłkarze"; its content comes in
Phase 5, so until then the screen says it is being prepared.

#### 4. Page language

**File**: `index.html`

**Intent**: The interface is Polish, and browsers otherwise offer to translate it.

**Contract**: `lang="pl"`.

### Success Criteria:

#### Automated Verification:

- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- With `npm run dev` and the fake Auth server, a scripted Chromium run logs in as each role, reloads and stays logged in, and logs out
- In the same run, wrong details, a 503 and no network each show their own message, and a 503 does not show the login screen
- Screenshots at 390 px and 360 px show no horizontal scrolling and no covered button
- The deploy run for the push succeeds

#### Manual Verification:

- On the live address on a phone, the administrator logs in and sees the administrator's screen
- After closing the browser completely and opening the address again, the administrator is still logged in
- "Wyloguj" returns to the login screen, and reloading does not log back in
- Wrong details show an understandable message

**Implementation Note**: The scripted run is a one-off check, not a committed test suite. After the
deploy, attach the screenshots and the live address, report the manual checks as not checked, and go on to
Phase 4.

---

## Phase 4: Footballer Accounts API

### Overview

List, create and set a new password, for administrators only, test-first.

### Changes Required:

#### 1. Password generator

**File**: `src/worker/accounts/password.ts` (new)

**Intent**: Passwords strong enough for a private hand-over and easy to retype on a phone.

**Contract**: 12 characters from lower-case letters and digits without the look-alikes `0 o 1 l i`,
in three groups joined by hyphens, such as `k7mp-3xqd-9wtn`. Drawn from `crypto.getRandomValues`
without modulo bias.

#### 2. Accounts

**File**: `src/worker/accounts/footballers.ts` (new)

**Intent**: The rules for footballers' accounts, on top of Supabase's admin functions.

**Contract**: Uses its own client with the secret key and no user session, never the login client.
Creating sets `email_confirm: true` and `app_metadata` `{role: "footballer", name}`; the name is stored
there because users cannot change it. The name is 1 to 80 characters after trimming. Listing goes
through all pages, keeps only accounts with the role `footballer`, and sorts by name in Polish order.
Setting a password first reads the account and answers 404 unless its role is `footballer`, so this
route can never change an administrator's password. An existing e-mail is `email_taken`, whichever role
holds it. Any 429, 5xx or passing the 10-second limit is
`auth_unavailable`.

#### 3. Routes

**File**: `src/worker/routes/admin-footballers.ts` (new), `src/worker/index.ts`

**Intent**: Expose the three operations as in the API contract.

**Contract**: The whole `/api/admin/*` group is behind `requireUser("admin")`. The role in a request
body is ignored.

#### 4. Live check

**File**: `.github/workflows/deploy.yml`

**Intent**: Prove that the administrator's API is closed on the live address.

**Contract**: The smoke test requires `GET /api/admin/footballers` to answer 401 without a cookie, and 403
when logged in as the test footballer.

### Success Criteria:

#### Automated Verification:

- Tests cover every row of the API contract for the three routes: `npm test`
- Tests confirm that each of the three routes answers 401 without a cookie and 403 for a footballer, with no admin call made to Supabase
- Tests confirm that setting a password for an administrator's id answers 404 and changes nothing
- Tests confirm that a `role` sent in the body does not create an administrator
- Tests confirm the password format and that a password appears only in the response that creates it
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run succeeds and its smoke test confirms the new live check
- Tests confirm that each account operation Supabase does not answer gives 503 within 11 seconds
- The smoke test, logged in as the test footballer, gets 403 from `GET /api/admin/footballers`

**Implementation Note**: This phase has no manual checks. Go on to Phase 5.

---

## Phase 5: Footballers Screen

### Overview

The administrator creates accounts and sets new passwords without leaving the app.

### Changes Required:

#### 1. List and adding

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/` (new)

**Intent**: Show the footballers and let the administrator add one.

**Contract**: The list shows name and e-mail and looks right with one entry. States: loading, empty
with a prompt to add the first footballer, failed with a retry. "Dodaj piłkarza" asks for name and
e-mail. A taken e-mail is reported next to its field and keeps what was typed. A repeated tap sends one
request. After a 503 or a lost connection the account may exist anyway, so the screen reloads the list and
says that if the footballer is on it, "Ustaw nowe hasło" gives them a password.

#### 2. Password shown once

**File**: `src/react-app/screens/admin/` (new)

**Intent**: Hand the password over safely; it cannot be read again later.

**Contract**: After creating an account or setting a new password, a dialog shows the e-mail and the
password, a button that copies the password, and a note that it will not be shown again. It closes only
with its own button, not by tapping outside or pressing Escape. The password is kept only in that
component's memory. If copying is refused by the browser, the password can still be selected.

#### 3. New password

**File**: `src/react-app/screens/admin/` (new)

**Intent**: Handle a forgotten password.

**Contract**: "Ustaw nowe hasło" on each entry asks for confirmation with the footballer's name, and
says that the old password stops working. Then it opens the same dialog.

#### 4. Documentation

**File**: `README.md`

**Intent**: The team can find how accounts work.

**Contract**: A short "Accounts" section: footballers are added in the app, administrators in the
Supabase dashboard with the SQL from Phase 1 and placeholders for the e-mail and name. No real
addresses. It also says what the test footballer is for, and that a new password ends the footballer's
sessions, while a phone already logged in keeps access for up to an hour.

### Success Criteria:

#### Automated Verification:

- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- With `npm run dev` and the fake Auth server, a scripted Chromium run adds a footballer, logs in as them with the shown password, and logs in again after a new password is set
- In the same run, a taken e-mail, an empty list and a failed list each show their own state
- Screenshots at 1280 px and 390 px show no horizontal scrolling and no covered button
- The deploy run for the push succeeds
- In the scripted run, an account creation that answers 503 reloads the list and shows the hint about "Ustaw nowe hasło"

#### Manual Verification:

- On the live address, the administrator adds a test footballer and copies the password
- On a phone, the test footballer logs in with it, sees the empty clips screen, and is still logged in after closing the browser
- After "Ustaw nowe hasło", the old password no longer logs in and the new one does
- The test footballer sees no footballers list or other administrator function

**Implementation Note**: After the deploy, attach the screenshots and finish. List every unticked manual row
of Phases 3 and 5 as not checked, above all login on a real phone, and adding a footballer and setting a new
password on the real project, which no automated check covers.

Supabase's source shows that an administrator's password change ends all of the user's sessions. A device
already logged in keeps access until its token expires, up to one hour by default. This is accepted.

---

## Testing Strategy

### Unit Tests:

- Password format and alphabet; mapping claims to a user; mapping Supabase errors to the API's codes.

### Integration Tests:

- The Hono app called through `app.request()` with Supabase replaced by the fake server: every row of
  the API contract, cookie attributes, faults during refresh, and access by role.
- After each deploy, the smoke test checks the guard and logs in as the test footballer on the real
  Supabase project.

The fake server is our reading of Supabase, not Supabase. The live checks and the manual steps are what
confirm the real project. Manual steps the user has not done are reported as not checked, never as passed.

### Manual Testing Steps:

1. Log in as the administrator on the live address, on a phone; close the browser and open it again.
2. Add a test footballer on a computer and copy the password.
3. Log in as the test footballer on a phone.
4. Set a new password for them; try the old one, then the new one.

## Performance Considerations

With asymmetric keys, checking a session makes no call to Supabase, except once an hour for a refresh.
Several requests sent at once with an expiring token each refresh it (`research.md`, "What was tried").
Starting the app with a single `/api/me` avoids that burst.

## Migration Notes

There is no data to migrate. Rolling back the Worker leaves the accounts in Supabase untouched. The
secret must stay on the Worker while `secrets.required` lists it. If the secret key leaks, create a new
one in Supabase, replace it on the Worker, then delete the old one.

A free Supabase project may pause after 7 days of low activity, and then nobody can log in or refresh.
The user decides on the paid plan before the real footballer gets access (S-04).

## References

- Related research: `context/changes/footballer-login/research.md`
- Roadmap items: `context/foundation/roadmap.md`, S-01 and the merged S-06
- Requirements: `context/foundation/prd.md`, FR-001, FR-004, Access Control
- Deploy and smoke test: `.github/workflows/deploy.yml:94-96`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Supabase Connection and Tests

#### Automated

- [x] 1.1 Clean install passes and `npm audit` reports 0 vulnerabilities: `npm ci && npm audit` — 566bbe1
- [x] 1.2 Tests pass, including one that logs in against the fake Auth server: `npm test` — 566bbe1
- [x] 1.3 Types, build, dry run and lint pass: `npm run check && npm run lint` — 566bbe1
- [x] 1.4 The deploy run for the push succeeds with the tests step in it: `gh api repos/Sosek1/foot-reel-web-app/actions/runs` — 30e40eb

#### Manual

- [ ] 1.5 The Supabase project exists with sign-up off, IP forwarding on and asymmetric signing keys
- [x] 1.6 The first administrator exists and the SQL returned one row with the role `admin` — 566bbe1
- [x] 1.7 `SUPABASE_SECRET_KEY` is saved as a secret on the Worker `foot-reel` — 566bbe1
- [x] 1.8 The test footballer exists with the role `footballer`, and `SMOKE_EMAIL` and `SMOKE_PASSWORD` are saved in GitHub — 566bbe1

### Phase 2: Login API

#### Automated

- [x] 2.1 Tests cover every row of the API contract for login, logout and the current user: `npm test` — 1fd5eca
- [x] 2.2 Tests confirm the cookie is `HttpOnly`, `Secure` and `SameSite=Lax`, and that no response body contains a token — 1fd5eca
- [x] 2.3 Tests confirm that a 429, a 5xx, a network failure and a timeout while refreshing an expired token answer 503 within 6 seconds and leave the cookie unchanged — 1fd5eca
- [x] 2.4 Tests confirm that a refused refresh with an expired token answers 401 and clears the cookie — 1fd5eca
- [x] 2.5 Tests confirm that a role placed only in `user_metadata`, or an unknown role, gives 403 — 1fd5eca
- [x] 2.6 Tests confirm that a footballer gets 403 from a route guarded for administrators — 1fd5eca
- [x] 2.7 Types, build, dry run and lint pass: `npm run check && npm run lint` — 1fd5eca
- [x] 2.8 The deploy run succeeds and its smoke test confirms both new live checks — 1fd5eca
- [x] 2.9 Tests confirm that a malformed token and a token refused by `/auth/v1/user` answer 401 and clear the cookie — 1fd5eca
- [x] 2.10 Tests confirm that a login Supabase does not answer gives 503 within 6 seconds and sets no cookie — 1fd5eca
- [x] 2.11 The smoke test logs in as the test footballer on the live address, gets the role `footballer`, and logs out — 1fd5eca

### Phase 3: Login and Role Screens

#### Automated

- [x] 3.1 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — d2a56a2
- [x] 3.2 With `npm run dev` and the fake Auth server, a scripted Chromium run logs in as each role, reloads and stays logged in, and logs out — d2a56a2
- [x] 3.3 In the same run, wrong details, a 503 and no network each show their own message, and a 503 does not show the login screen — d2a56a2
- [x] 3.4 Screenshots at 390 px and 360 px show no horizontal scrolling and no covered button — d2a56a2
- [x] 3.5 The deploy run for the push succeeds — d2a56a2

#### Manual

- [ ] 3.6 On the live address on a phone, the administrator logs in and sees the administrator's screen
- [ ] 3.7 After closing the browser completely and opening the address again, the administrator is still logged in
- [ ] 3.8 "Wyloguj" returns to the login screen, and reloading does not log back in
- [ ] 3.9 Wrong details show an understandable message

### Phase 4: Footballer Accounts API

#### Automated

- [x] 4.1 Tests cover every row of the API contract for the three routes: `npm test` — c288b6a
- [x] 4.2 Tests confirm that each of the three routes answers 401 without a cookie and 403 for a footballer, with no admin call made to Supabase — c288b6a
- [x] 4.3 Tests confirm that setting a password for an administrator's id answers 404 and changes nothing — c288b6a
- [x] 4.4 Tests confirm that a `role` sent in the body does not create an administrator — c288b6a
- [x] 4.5 Tests confirm the password format and that a password appears only in the response that creates it — c288b6a
- [x] 4.6 Types, build, dry run and lint pass: `npm run check && npm run lint` — c288b6a
- [x] 4.7 The deploy run succeeds and its smoke test confirms the new live check — c288b6a
- [x] 4.8 Tests confirm that each account operation Supabase does not answer gives 503 within 11 seconds — c288b6a
- [x] 4.9 The smoke test, logged in as the test footballer, gets 403 from `GET /api/admin/footballers` — c288b6a

### Phase 5: Footballers Screen

#### Automated

- [x] 5.1 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 577fd69
- [x] 5.2 With `npm run dev` and the fake Auth server, a scripted Chromium run adds a footballer, logs in as them with the shown password, and logs in again after a new password is set — 577fd69
- [x] 5.3 In the same run, a taken e-mail, an empty list and a failed list each show their own state — 577fd69
- [x] 5.4 Screenshots at 1280 px and 390 px show no horizontal scrolling and no covered button — 577fd69
- [x] 5.5 The deploy run for the push succeeds — 577fd69
- [x] 5.10 In the scripted run, an account creation that answers 503 reloads the list and shows the hint about "Ustaw nowe hasło" — 577fd69

#### Manual

- [ ] 5.6 On the live address, the administrator adds a test footballer and copies the password
- [ ] 5.7 On a phone, the test footballer logs in with it, sees the empty clips screen, and is still logged in after closing the browser
- [ ] 5.8 After "Ustaw nowe hasło", the old password no longer logs in and the new one does
- [x] 5.9 The test footballer sees no footballers list or other administrator function — e59be47
