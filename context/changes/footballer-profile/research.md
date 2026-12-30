---
date: 2026-12-30T13:55:53+00:00
researcher: Claude (Opus 5.6)
git_commit: 8abb1733c7bea47221eaafeee9b97c00f02fde37
branch: main
repository: Sosek1/foot-reel-web-app
topic: "Footballer's profile: clip counts and changing one's own password"
tags: [research, codebase, auth, supabase, profile, footballer]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude (Opus 5.6)
---

# Research: Footballer's profile with counts and password change

**Git Commit**: 8abb173 (`main`)

## Research Question

Roadmap S-14 (MS-10): the footballer sees how many clips they have, saved and sent, and can change
their password. Named risk: changing a password must not lock the footballer out. Questions:

1. What does the prototype show, and what does the app have today?
2. Where does each count come from?
3. How does Supabase change the password of a logged-in user, and what happens to sessions?
4. How could a change lock the footballer out, and what prevents it?
5. What do the tests and the fake server lack?

Method: the repository; the user's live prototype (version `1798571074-bcd8`, newer than the copies in
project files, same profile and password screens as the newest copy); the source of the installed
`@supabase/auth-js` 2.121.0 and `@supabase/ssr` 0.12.7; the source of Supabase Auth, branch `master`,
read on 2026-12-30; Supabase's docs; and one experiment with the real library against the
repository's fake Auth. Nothing was tried on the real Supabase project.

## Summary

- **Small change, no SQL.** All three numbers can come from the two lists the footballer's screen already fetches.
  The password needs one new route.
- **Use the footballer's own session (`auth.updateUser`), not the administrator's function.** It keeps
  the current session and ends the others. The administrator's function ends all, including the one in use.
- **Check the session and change the password with one Supabase client.** The usual pattern, the
  `requireUser` guard and then a second client, failed in the experiment when the access token had expired.
- **Two switches in Supabase's dashboard decide whether this works.** "Secure password change" must be
  off: when on, a session older than 24 hours needs a code sent by e-mail, and the app has no e-mail of its
  own. Their state on the real project is unknown and only the user can see it.
- **Lockout has a way out already:** an administrator can set a new password. The main remaining risk is a
  lost answer, when the footballer does not know which password counts.
- **For the plan:** what "Wysłane" counts, whether to ask for the current password, and where "Klipy" leads.

## Detailed Findings

### 1. Prototype and app today

Profile in the prototype (`Main.dc.html`, block `pil_profil`):

- Circle with initials (72 px), name, e-mail.
- Three equal buttons, each a number over a label: **Klipy**, **Zapisane**, **Wysłane**.
- Row "Zmień hasło" with an arrow, then "Wyloguj się" in red.
- "Hasło zmienione." (`role="status"`) under the numbers after a change; it goes away on moving elsewhere.

| Number | Counts in the prototype | A tap opens |
|---|---|---|
| Klipy | clips not removed | the library |
| Zapisane | saved clips | picking clips for a new reel |
| Wysłane | the footballer's **orders** (`zams.length`), not clips | "Rolki" |

Password screen (block `jest.noweHaslo`): Back, title "Zmień hasło", "Nowe hasło", "Powtórz nowe hasło",
"Zapisz". Errors: "Hasło musi mieć co najmniej 8 znaków." and "Hasła się różnią." It has **no field for the
current password**, and no sending, offline or server error state. The plan has to add those.

App today:

- "Profil" has a heading, name, e-mail and "Wyloguj" (`src/react-app/screens/FootballerScreen.tsx:667-688`).
- The administrator's profile already has the 72 px circle (`src/react-app/screens/admin/AdminProfile.tsx:15-27`).
- Screens over the tabs are the `Over` union with `back.open` and `back.close`, so the phone's Back works
  (`FootballerScreen.tsx:131-139`, `src/react-app/lib/use-back.ts`). `back.block(true)` holds Back while
  something is sent (`FootballerScreen.tsx:408-420`). The password screen fits as one more kind.
- Top bar to copy: `src/react-app/screens/footballer/ReelNotes.tsx:37-47`.
- Password field with an eye to copy: `src/react-app/screens/LoginScreen.tsx:59-91`.

### 2. The counts

`FootballerScreen` stays mounted with all its data while tabs change.

| Number | Source | Note |
|---|---|---|
| Klipy | `pool.length` (`FootballerScreen.tsx:273-276`) | without removed clips, as in the prototype |
| Zapisane | `savedClips.length` (`:284`) | includes taps not yet sent, and saved clips already in a reel |
| Wysłane, as orders | `orders.orders.length` from `useOrders` | loaded today only for "Rolki" and an open reel (`:257-270`) |
| Wysłane, as clips | `inReel` (`:280-283`) limited to `pool` or `known` | no new request |

- Before the first list, and after a failed one, `pool` is empty (`latest` is null, `:174-176`). Showing 0
  would be untrue: show a neutral sign such as "–" until `latest` exists. The same goes for orders in the
  states `loading` and `failed` (`src/react-app/lib/use-orders.ts:6-9`).
- For orders, extend the effect at `FootballerScreen.tsx:258-260` to the tab "profile". `/api/orders` also
  signs one picture link per order with a reel (`src/worker/orders/orders.ts`, `listOrders`); it is the
  request "Rolki" already makes, so no separate count endpoint is needed.
- "Klipy" opens the library on its last filter, "Nowe" at first (`FootballerScreen.tsx:203`). A footballer
  who taps "24 Klipy" could land on an empty "Nowe". Setting the filter to `all` makes the number match.
- "Zapisane": `makeReel()` (`:376-380`) is the app's counterpart of the prototype's screen and has an empty
  state (`src/react-app/screens/footballer/NewReel.tsx:70-79`).

### 3. How Supabase changes the password

`auth.updateUser({ password })` sends `PUT /user` with the user's access token
(`node_modules/@supabase/auth-js/src/GoTrueClient.ts:3422-3472`). In Supabase Auth
(`internal/api/user.go`, `UserUpdate`) the order is:

1. Token and session are checked. If the session row is gone: 403 `session_not_found`.
2. Strength (`internal/api/password.go`): over 72 **bytes** gives 400 `validation_failed`; under the
   project's minimum gives 422 `weak_password`. Polish letters take 2 bytes each.
3. With "Secure password change" on and a session created over 24 hours ago: 400 `reauthentication_needed`,
   unless a code from an e-mail is given.
4. With "Require current password" on: 400 `current_password_required` or `current_password_invalid`.
5. The same password as now: 422 `same_password`.
6. The new password is saved and **all other sessions are deleted, the caller's is kept**
   (`internal/models/user.go`, `UpdatePassword`, calling `LogoutAllExceptMe`), in one transaction.

`PUT /user` is limited per address, 429 when exceeded, with the setting that also covers e-mail codes
(`internal/api/apilimiter/apilimiter.go`, `fieldUser: envRateLimitOtp`). The Worker already passes the
caller's address (`src/worker/auth/session.ts:55`).

| | A. `updateUser` with the user's session | B. `admin.updateUserById` |
|---|---|---|
| Current session | kept | ended; needs a new login straight after |
| Other devices | sessions ended | sessions ended |
| "Secure password change" on | fails for sessions over 24 hours old | not affected |
| Same password as now | refused, `same_password` | accepted |
| Failure half way | none, one transaction | password changed but logged out |

**A is recommended.** B, used by `setFootballerPassword` (`src/worker/accounts/footballers.ts:101-115`),
suits an administrator acting for someone else.

Other devices keep access until their access token expires, one hour by default, because the Worker
verifies tokens without asking Supabase (`getClaims`, `session.ts:85`). README already states this for a
password set by an administrator, and it was accepted then
(`context/archive/2026-12-28-footballer-login/plan.md`, Phase 5).

### 4. What could lock the footballer out

| Risk | Finding | Prevention |
|---|---|---|
| Typo in the new password | hidden characters | the "Powtórz" field; an eye as on the login screen |
| The change logs them out | not with A | use A |
| Expired token at the moment of the change | see the experiment | one client for check and change |
| Lost answer or time limit | the Worker stops waiting, but does not cancel (`src/worker/auth/timeout.ts:3`), so the password may have changed | say it is unclear, keep the typed text, let them send the same again; `same_password` after an unclear try means it had worked |
| "Secure password change" is on | every session over 24 hours old is refused | the user checks the switch; map the code to "unavailable" and log it |
| Password too long | 72-byte limit | check bytes in the Worker and on the screen |
| The phone keeps the old password | password managers match by account | hidden `username` field with the e-mail, both fields `new-password`, form removed after success |
| Forgotten later | no reset by e-mail (parked in the roadmap) | exists: an administrator sets a new one |

**Experiment** (real library, repository's fake Auth extended for the test to accept `PUT /user`; file not kept):

| Case | Result |
|---|---|
| One client, valid token | changed; session works after; no cookie to write |
| One client, expired token | refreshed and changed; the new cookie is given to `setAll`; session works after |
| Guard's client, then a second client, valid token | changed |
| Guard's client, then a second client, **expired token** | `refresh_token_not_found`, password **not** changed |
| Session ended elsewhere, token still valid | `getClaims` passes, `updateUser` is refused |

The fourth case fails because the second client reads the old refresh token from the request's cookies.
Real Supabase allows reuse for 10 seconds by default, so it would likely pass there, but the code should
not rely on it.

Consequences for the Worker:

- Put `changePassword(c, password)` in `src/worker/auth/session.ts`, "the one place that talks to Supabase
  about the caller's session". It connects once, checks claims and the role, calls `updateUser`, commits cookies.
- Commit cookies also when the change is refused, or a token refreshed on the way is lost.
- The route then cannot sit behind `requireUser`, which makes its own client (`src/worker/auth/guard.ts:15-25`).
  It must repeat the guard's answers and `Cache-Control: no-store`. `authRoutes` is the natural place.
- **401 only for a dead session.** The front end leads any 401 to the login screen
  (`src/react-app/App.tsx:39-42`), so a refused password must be 400 or 422.
- `session_not_found` reaches our code as `AuthSessionMissingError`, status 400 and no `code`
  (`auth-js/src/lib/errors.ts:134-138`). `isUnavailable` (`src/worker/auth/errors.ts:8-9`) does not count it
  as an outage; map it to `unauthenticated`. This is a phone whose password an administrator has just replaced.
- Check 429 before `isUnavailable`, which also matches 429, as `logIn` does (`session.ts:118-119`).
- Do not trim the password: login does not (`src/worker/routes/auth.ts:14-17`).

### 5. Asking for the current password

The prototype does not. What it protects from: someone holding an unlocked, logged-in phone.

| Option | For | Against |
|---|---|---|
| 1. No field (prototype) | shortest; works for a footballer who has forgotten the generated password but is still logged in | whoever holds the phone can take over the account until an administrator resets it |
| 2. Field, checked by Supabase (`current_password`) | checked in the same request | works **only** with "Require current password" on: when off, Supabase ignores the value and any text passes; after a lost answer, a retry says the current password is wrong |
| 3. Field, checked by our own login call first | independent of the switch | an extra session and login limits; same problem on retry |

**Recommended: 1.** It matches the prototype, avoids a new way to get stuck, and the account holds clips
and orders only. The user decides in the plan.

If 1 is chosen, "Require current password" must be off too, or every change is refused.

### 6. Tests and the fake server

- `test/fake-auth.ts:285` answers any method on `/user` with the user, so `PUT /user` **looks successful and
  changes nothing**. It needs: the change, `weak_password`, `same_password`, ending other sessions but not
  the caller's, and optionally `reauthentication_needed`.
- The fake answers a missing session with `bad_jwt`; the real one with `session_not_found`. Worth matching,
  because the library turns only the latter into `AuthSessionMissingError`.
- `endSessions` (`test/fake-auth.ts:87-94`) ends all sessions, right for an administrator's change only.
- Faults for the target `user` already exist (`:14`), for outage, time limit, 429 and refused key.
- Patterns: `src/worker/accounts.test.ts:184-195`, and the expired token at `src/worker/routes.test.ts:206`.
- Worth testing first: password rules; the old password stops working and the new one works; the caller stays
  logged in; another session cannot refresh; an expired token; each refusal's status; no password in logs.
- The repository has no Playwright setup; earlier slices used a scripted Chromium with `npm run dev`.
- The deploy's smoke test logs in as a real test footballer (`.github/workflows/deploy.yml:113-117`).
  Changing **that** account's password in the app breaks deploy checks until `SMOKE_PASSWORD` is updated.
  Use another account for a manual check, and extend the README's note.

## Architecture Insights

- Name, role and e-mail come from the token's claims, and a password change touches none of them, so
  `/api/me` and the screen's `user` stay valid.
- The rule "at least 8" lives in Supabase's settings (planned as 8 in
  `context/archive/2026-12-28-footballer-login/plan.md`, Phase 1). Checking it in the Worker as well gives a
  clear message; `weak_password` still has to be handled in case the dashboard asks for more.
- Count characters as code points, `[...password].length`, as Supabase does, and bytes with `TextEncoder`.
- `onRefused` and `isUnclear` (`src/react-app/lib/api.ts:44-45`) already separate "log in again" from "we do
  not know".

## Historical Context (from prior changes)

- `context/archive/2026-12-28-footballer-login/plan.md:57` left a password change by the footballer out of
  that change; this one adds it.
- `context/archive/2026-12-28-order-review/plan.md:33` left "Zmień hasło" out of the administrator's profile.
  S-14 is about the footballer only, so it stays out. A route limited to footballers keeps it so.
- `context/archive/2026-12-30-clip-library/` built the library, its filters and the meaning of "saved" used here.

## Related Research

- `context/archive/2026-12-28-footballer-login/research.md`

## Open Questions

For the user, in the plan:

1. **What does "Wysłane" count?** The roadmap says clips, the prototype counts orders and leads to "Rolki".
   Recommended: orders, so the number matches the list it opens.
2. **Ask for the current password?** Recommended: no, as in the prototype.
3. **"Klipy" opens the library on "Wszystkie"?** Recommended: yes.

Needed from the user before the change is live:

4. In Supabase, Authentication, the e-mail provider's settings: "Secure password change" and "Require current
   password" both off, and the minimum length 8. Not checked: this container has no access to the project.
   Supabase's docs give no default.

Not verified: behaviour on the real project, and whether iPhone and Android offer to update the saved password.

## Sources

- Supabase Auth source, `master`: [user.go](https://raw.githubusercontent.com/supabase/auth/master/internal/api/user.go),
  [password.go](https://raw.githubusercontent.com/supabase/auth/master/internal/api/password.go),
  [models/user.go](https://raw.githubusercontent.com/supabase/auth/master/internal/models/user.go),
  [apilimiter.go](https://raw.githubusercontent.com/supabase/auth/master/internal/api/apilimiter/apilimiter.go).
  The hosted project may run a slightly different version.
- [Password security](https://supabase.com/docs/guides/auth/password-security),
  [Password-based Auth](https://supabase.com/docs/guides/auth/passwords),
  [User sessions](https://supabase.com/docs/guides/auth/sessions),
  [CLI config](https://supabase.com/docs/guides/local-development/cli/config)
- [Create Amazing Password Forms](https://chromium.org/developers/design-documents/create-amazing-password-forms), Chromium
- [The user's prototype](https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV), version `1798571074-bcd8`
