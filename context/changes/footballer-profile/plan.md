# Footballer's Profile Implementation Plan

## Overview

The footballer's profile shows how many clips they have, how many they saved and how many reels they sent, and lets them change their password after giving the current one (S-14, MS-10). A change must never lock them out.

## Current State Analysis

- "Profil" has a heading, name, e-mail and "Wyloguj" (`src/react-app/screens/FootballerScreen.tsx`, the `tab === "profile"` section).
- All three numbers are in data the screen already fetches: `pool`, `savedClips` and `useOrders`. Orders are loaded only for "Rolki" and an open reel.
- Only an administrator can set a footballer's password (`setFootballerPassword`, `src/worker/accounts/footballers.ts`), which ends all of the footballer's sessions.
- `src/worker/auth/session.ts` is the one place that talks to Supabase about the caller's session. `requireUser` makes a client of its own.
- `test/fake-auth.ts` answers `PUT /user` with success and changes nothing.

## Desired End State

The profile looks as in the prototype: circle with initials, name, e-mail, three numbers that open their screens, "Zmień hasło" and "Wyloguj się". On "Zmień hasło" the footballer gives the current password and the new one twice. Afterwards they are still logged in, "Hasło zmienione." shows in the profile, the old password no longer works, and other devices are logged out. After any failure or lost answer, pressing "Zapisz" again leads to a true answer or to the login screen.

Verified by Worker tests, unit tests and scripted browser runs against the fake server.

### Key Discoveries:

- **The user departed from the research's recommendation** (2026-12-30): the current password is asked for. Section 5 of `research.md` and its open question 4 no longer apply.
- **How it is checked: log in with it, then change the password in that new session, with one client.** Supabase's own `current_password` check cannot be relied on: it is ignored unless a dashboard switch is on. A login by the Worker works whatever the switch says.
- This also removes the dependence on both dashboard switches, according to Supabase Auth's source (`UserUpdate` in `internal/api/user.go`, `master`, read 2026-12-30). "Secure password change" refuses only sessions older than 24 hours, and this one is seconds old. "Require current password" is met by sending `current_password` along, which the library accepts (`auth-js/src/lib/types.ts:544`).
- Supabase ends all sessions except the one that made the change. That is the new session, so its cookie must reach the browser.
- Tried with the real library (`@supabase/ssr`, one client: `getClaims`, `signInWithPassword`, `updateUser`) against the repository's fake Auth, with a valid and with an expired access token. The browser's cookies led to a working session after a success, a refusal, a change without an answer, a wrong current password, and a repeat after a lost answer. The file was not kept.
- Not tried on the real Supabase project.

## What We're NOT Doing

- No password reset by e-mail and no confirmation by e-mail. Who does not know the current password writes to the team, and an administrator sets a new one, as today.
- No password change in the administrator's profile.
- No immediate cut-off of other devices: a phone already logged in may keep access for up to an hour, as with a password set by an administrator.
- "Wysłane" does not count clips. Two orders of five clips are "2" (user, 2026-12-30).
- "Klipy" does not count removed clips. "Zapisane" counts saved clips also when they are already in a reel.
- No endpoint for the numbers and no SQL.
- No change to a name or an e-mail, and no strength meter.
- No change to `.github/workflows/deploy.yml`. The smoke test never changes a password.

## Implementation Approach

The server first, with tests, then the profile with its numbers, then the password screen, which adds the row that opens it. Each phase is pushed to `main` and is safe to be live: until Phase 3 nothing in the app calls the new route.

Phase 1 goes through `/10x-tdd`. In Phase 3 change 1 goes test-first. The rest goes through `/10x-implement`. One thread carries all phases. Manual rows that need a phone or the real project stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`: the profile at `pil_profil` (line 244), the password screen at `jest.noweHaslo` (line 187). It has no field for the current password, no sending state and no server errors; this plan sets them.

No setup is needed from the user before the change goes live. The minimum length in Supabase was planned as 8; a higher one is handled with a message.

## Critical Implementation Details

- **Commit cookies once the session check has passed, whatever follows.** Any later step may have replaced the browser's session, and a change without an answer may already have ended the old one. One request can now store the session up to three times, so `commit` must write each cookie name once, with its last value. The library removes only the cookies it sees through `getAll`, so `getAll` must know the writes collected so far. Otherwise a session that grows from one cookie to two leaves the old one in the browser, where it is read first (reproduced in the plan review, F1).
- **A wrong current password may be a change that already worked.** If the answer to the first try was lost, the repeat's current password is out of date. So when the login with the current password is refused, the Worker tries the new one: if that logs in, the password is already as wanted and the answer is success.
- **401 only for a dead session.** The app leads any 401 to the login screen, so a wrong current password is 422.
- **"Not changed" and "not known" are different answers.** A failure before the change is sent is `auth_unavailable`; no clear answer to the change itself is `unclear`.

## Phase 1: The server changes the password

### Overview

`POST /api/password` for footballers, and a fake Auth that behaves like the real one for it.

### Changes Required:

#### 1. The fake

**Files**: `test/fake-auth.ts`, `test/fake-auth-server.ts`

**Intent**: Make `PUT /user` change the password by Supabase's rules, so that tests can prove who stays logged in.

**Contract**: `PUT /user` with a password, checked in this order: with the setting `secureChange` on, a session created over 24 hours ago gets 400 `reauthentication_needed`; with `requireCurrent` on, a missing or wrong `current_password` gets 400 (`current_password_required`, `current_password_invalid`); the present password gets 422 `same_password`; under `minPasswordLength` (8) gets 422 `weak_password`. Otherwise the password changes and all of the user's sessions end except the caller's. Sessions remember when they were created, kept through a refresh, and a test can make them older. A genuine token whose session is gone gets 403 `session_not_found`. A new fault `"lost"` does the work and never answers. `GET /user` and the administrator's functions stay as they are. The fake server gets one more `/__fake/` address that changes the settings and ends a user's sessions, for the browser runs of Phase 3.

#### 2. The rules

**File**: `src/worker/auth/new-password.ts` (new)

**Intent**: Refuse what cannot work before asking Supabase.

**Contract**: A pure function of the current and new password giving null or the first that applies: `invalid_input` (either is not a non-empty string), `password_too_short` (under 8 code points), `password_too_long` (over 72 bytes in UTF-8), `same_password` (new equals current). Nothing is trimmed.

#### 3. The change

**File**: `src/worker/auth/session.ts`

**Intent**: Check the session, prove the current password and set the new one, always leaving the browser with a working session.

**Contract**: `changePassword(c, current, next)`, with one client, each call to Supabase under the existing 5-second limit:

1. The session check gives the same answers and cookie handling as `checkSession`; share the code. A role other than footballer is `no_access`. From here on cookies are committed on every path.
2. The rules above.
3. Login with the e-mail from the session's claims and the current password. 429 is `too_many_attempts`; an outage or time limit is `auth_unavailable`; refused leads to one login with the new password, where success is `"changed"`, refusal is `wrong_password`, and 429 or an outage are as before.
4. `updateUser` with `password` and `current_password`. `weak_password` is passed on; `same_password` is `"changed"`; 429 is `too_many_attempts`, checked before `isUnavailable`; a time limit, 5xx or `isUnavailable` is `unclear`; any other refusal is logged and is `auth_unavailable`.

Logs name the operation and never hold a password or an address. `commit` writes each cookie name once, with its last value, for all callers. In `connect`, `getAll` answers with the request's cookies as changed by the writes collected so far.

#### 4. The route

**File**: `src/worker/routes/auth.ts`

**Intent**: Offer the change to the app. It cannot sit behind `requireUser`, whose own client would use up the refresh token.

**Contract**: `POST /api/password` with `{ currentPassword, newPassword }`. 204 when changed. 401 `unauthenticated`, 403 `no_access`, 400 `invalid_input`, 422 `password_too_short`, `password_too_long`, `same_password`, `wrong_password` or `weak_password`, 429 `too_many_attempts`, 503 `auth_unavailable` or `unclear`. The session's answers come before those about the input. Always `Cache-Control: no-store`.

#### 5. README

**File**: `README.md`, "Accounts"

**Intent**: Say that a footballer can change their own password, and what that does.

**Contract**: The current password is needed; other sessions end, with up to an hour of access left. The note on the smoke test's account also covers changing its password in the app.

### Success Criteria:

#### Automated Verification:

- After a change the old password is refused, the new one logs in, and the same browser's next request and its next token refresh work
- Another session of the same footballer cannot refresh after a change
- A change with an expired access token works and leaves a working session
- A change works with `secureChange` and a session older than 24 hours, and with `requireCurrent`
- A wrong current password answers 422, changes nothing and leaves the session working
- When the answer to the change is lost, the answer is 503 `unclear` within 7 seconds, the session works, and the same request sent again answers 204, also with the cookie from before the change
- Every other refusal of the contract has a test for its status and code, and an administrator gets 403 with their password unchanged
- After an administrator sets a new password, a phone still logged in with the old one cannot change it by giving the old one, and passwords and addresses are in no log
- Each cookie name is set once in a response
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass
- When the session grows from one cookie to two between the refresh and the login, the browser ends up with the new session only

---

## Phase 2: The profile with its numbers

### Overview

The profile as in the prototype, without the password row.

### Changes Required:

#### 1. The profile

**File**: `src/react-app/screens/footballer/Profile.tsx` (new)

**Intent**: Move the profile out of `FootballerScreen` and give it the prototype's look.

**Contract**: The 72 px circle, name as the `h1`, and e-mail, as in `AdminProfile.tsx`. Then three equal buttons, each a number over its label: "Klipy", "Zapisane", "Wysłane", at least 44 px high, read by a screen reader as label and number. A number that is not known shows "–", read as "brak danych", and its button still works. Then "Wyloguj się". A long name and e-mail wrap, and the numbers fit at 360 px.

#### 2. The numbers and where they lead

**File**: `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Feed the numbers from what is already there, and open the screen each one counts.

**Contract**:

| Number | Value | Not known | A tap |
|---|---|---|---|
| Klipy | `pool.length` | `latest` is null | "Klipy" on "Wszystkie", from the top |
| Zapisane | `savedClips.length` | `latest` is null | `makeReel()`; Back returns to the profile |
| Wysłane | `orders.orders.length` | `orders` is not `ready` | "Rolki" |

Orders are also loaded when the profile opens and when the app comes back to it. A tap on "Klipy" in the menu still opens the library where it was left.

### Success Criteria:

#### Automated Verification:

- `npm test`, `npm run check` and `npm run lint` pass
- Scripted browser run: the three numbers equal the contents of "Wszystkie", of the clips offered for a new reel and of "Rolki", also after saving a clip, removing a clip and sending an order
- Scripted browser run: each tap opens its screen, "Klipy" on "Wszystkie" also after another filter was left on, and Back from the new reel returns to the profile
- Scripted browser run: with the clip list or the orders failing, "–" shows instead of 0
- Screenshots at 360 and 390 px, with a long name and e-mail, compared with the prototype
- The deploy and its smoke test pass

---

## Phase 3: The "Zmień hasło" screen

### Overview

The form, its messages, and the row in the profile that opens it.

### Changes Required:

#### 1. The checks on the phone

**File**: `src/react-app/lib/new-password.ts` (new), with a test

**Intent**: Tell the footballer what is wrong before anything is sent, and turn the server's answers into messages.

**Contract**: Pure functions giving a message and the field it belongs to, or none. Checked on "Zapisz", every field that is wrong at once:

| Case | Field | Message |
|---|---|---|
| Current empty | current | Wpisz obecne hasło. |
| New under 8 code points | new | Hasło musi mieć co najmniej 8 znaków. |
| New over 72 bytes | new | Hasło jest za długie. |
| New equals current | new | Nowe hasło musi być inne niż obecne. |
| Repeat differs, new is fine | repeat | Hasła się różnią. |
| `wrong_password` | current | Obecne hasło jest nieprawidłowe. |
| `weak_password` | new | To hasło jest za słabe. Wpisz dłuższe, z małą i wielką literą, cyfrą i znakiem, na przykład !. |
| `too_many_attempts` | form | Za dużo prób. Odczekaj kilka minut i spróbuj ponownie. |
| `network`, `unclear`, and any status of 500 or more except 503 with `auth_unavailable` | form | Nie wiemy, czy hasło się zmieniło. Sprawdź internet i naciśnij „Zapisz” jeszcze raz. |
| anything else | form | Nie udało się. Spróbuj ponownie za chwilę. |

The function for the server's answers takes the status as well as the code, because `api()` gives `auth_unavailable` to every answer it cannot read. The server's codes for length and sameness give the same messages as the phone's checks.

#### 2. The password field

**File**: `src/react-app/components/PasswordField.tsx` (new), `src/react-app/screens/LoginScreen.tsx`

**Intent**: One password field with an eye, taken from the login screen and used by both.

**Contract**: Takes the label, `autoComplete`, value, error and the eye's label. The login screen looks and works as before, with "Pokaż hasło". On the new screen each eye names its field.

#### 3. The screen

**File**: `src/react-app/screens/footballer/ChangePassword.tsx` (new)

**Intent**: Let the footballer change the password without a way to get stuck.

**Contract**:

- Top bar as in `ReelNotes.tsx`: Back ("Wróć do profilu") and the title "Zmień hasło". The button stays reachable with the keyboard open (`useVisibleArea`).
- A form with a hidden `username` field holding the e-mail, then "Obecne hasło" (`current-password`), "Nowe hasło" and "Powtórz nowe hasło" (both `new-password`), then "Zapisz". Under the current password: "Nie pamiętasz hasła? Napisz do nas, ustawimy nowe."
- A failed check moves the focus to the first wrong field. Typing in a field clears its error; changing the new password also clears the repeat's.
- While sending, the fields and Back are off and the button says "Zapisywanie…". After any failure the typed text stays.

#### 4. Opening and closing it

**Files**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/Profile.tsx`

**Intent**: Put the screen over the profile like the others, and confirm the change there.

**Contract**: The row "Zmień hasło" with an arrow, above "Wyloguj się". A new kind in `Over`, so the phone's Back closes it; `back.block` holds it while sending. 401 and 403 go to `onRefused`. After a success the screen closes and "Hasło zmienione." shows under the numbers in a `role="status"` element that is always in the profile; it goes away when the footballer leaves the profile or opens a screen over it.

### Success Criteria:

#### Automated Verification:

- Unit tests cover every row of the message table, and the boundaries of 7 and 8 characters and of 72 and 73 bytes, with Polish letters
- `npm test`, `npm run check` and `npm run lint` pass
- Scripted browser run: change the password, see "Hasło zmienione.", reload and still be logged in, log out, be refused with the old password and log in with the new one
- Scripted browser run: a wrong current password, a refused repeat, and a lost answer followed by "Zapisz" again, which ends in success
- Scripted browser run: Back does nothing while sending and closes the screen otherwise, and an ended session whose access token has run out leads to the login screen
- Scripted browser run: the login screen works and looks as before
- Screenshots at 360 and 390 px: empty, errors, sending, unclear, a low screen as with the keyboard open, and the profile after success
- The deploy and its smoke test pass

#### Manual Verification:

- On the real app, with a test footballer other than the smoke test's: change the password, stay logged in, log out and log in with the new one
- On an iPhone and an Android phone: the phone offers to update the saved password, and "Zapisz" is reachable with the keyboard open

---

## Testing Strategy

### Unit Tests:

- Password rules in the Worker and on the phone, and the messages.

### Integration Tests:

- `POST /api/password` through the whole Worker against the fake Auth, as in `src/worker/routes.test.ts`. The expired token uses that file's `expired()`.

### Manual Testing Steps:

1. Log in as a test footballer on two devices, **not** as the smoke test's account.
2. On one, change the password. It stays logged in.
3. Log out and in again with the new password.
4. On the other device, open the app after an hour: it asks to log in.

## Performance Considerations

A change makes three or four calls to Supabase, each limited to 5 seconds, so 20 seconds at most, within the app's own 60. Opening the profile makes the request "Rolki" already makes.

## Migration Notes

None. Undoing the change is reverting its commits; passwords already changed stay valid.

## References

- Research: `context/changes/footballer-profile/research.md`
- The guard and session: `src/worker/auth/guard.ts`, `src/worker/auth/session.ts`
- Screens over the tabs: `src/react-app/screens/footballer/ReelNotes.tsx`, `src/react-app/lib/back.ts`
- [Supabase Auth, user.go](https://raw.githubusercontent.com/supabase/auth/master/internal/api/user.go)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The server changes the password

#### Automated

- [x] 1.1 After a change the old password is refused, the new one logs in, and the same browser's next request and its next token refresh work — 7e62158
- [x] 1.2 Another session of the same footballer cannot refresh after a change — 7e62158
- [x] 1.3 A change with an expired access token works and leaves a working session — 7e62158
- [x] 1.4 A change works with `secureChange` and a session older than 24 hours, and with `requireCurrent` — 7e62158
- [x] 1.5 A wrong current password answers 422, changes nothing and leaves the session working — 7e62158
- [x] 1.6 When the answer to the change is lost, the answer is 503 `unclear` within 7 seconds, the session works, and the same request sent again answers 204, also with the cookie from before the change — 7e62158
- [x] 1.7 Every other refusal of the contract has a test for its status and code, and an administrator gets 403 with their password unchanged — 7e62158
- [x] 1.8 After an administrator sets a new password, a phone still logged in with the old one cannot change it by giving the old one, and passwords and addresses are in no log — 7e62158
- [x] 1.9 Each cookie name is set once in a response — 7e62158
- [x] 1.10 `npm test`, `npm run check` and `npm run lint` pass — 7e62158
- [x] 1.11 The deploy and its smoke test pass — 7e62158
- [x] 1.12 When the session grows from one cookie to two between the refresh and the login, the browser ends up with the new session only — 7e62158

### Phase 2: The profile with its numbers

#### Automated

- [x] 2.1 `npm test`, `npm run check` and `npm run lint` pass — 5146885
- [x] 2.2 Scripted browser run: the three numbers equal the contents of "Wszystkie", of the clips offered for a new reel and of "Rolki", also after saving a clip, removing a clip and sending an order — 5146885
- [x] 2.3 Scripted browser run: each tap opens its screen, "Klipy" on "Wszystkie" also after another filter was left on, and Back from the new reel returns to the profile — 5146885
- [x] 2.4 Scripted browser run: with the clip list or the orders failing, "–" shows instead of 0 — 5146885
- [x] 2.5 Screenshots at 360 and 390 px, with a long name and e-mail, compared with the prototype — 5146885
- [x] 2.6 The deploy and its smoke test pass — 5146885

### Phase 3: The "Zmień hasło" screen

#### Automated

- [x] 3.1 Unit tests cover every row of the message table, and the boundaries of 7 and 8 characters and of 72 and 73 bytes, with Polish letters — 062ae45
- [x] 3.2 `npm test`, `npm run check` and `npm run lint` pass — 062ae45
- [x] 3.3 Scripted browser run: change the password, see "Hasło zmienione.", reload and still be logged in, log out, be refused with the old password and log in with the new one — 062ae45
- [x] 3.4 Scripted browser run: a wrong current password, a refused repeat, and a lost answer followed by "Zapisz" again, which ends in success — 062ae45
- [x] 3.5 Scripted browser run: Back does nothing while sending and closes the screen otherwise, and an ended session whose access token has run out leads to the login screen — 062ae45
- [x] 3.6 Scripted browser run: the login screen works and looks as before — 062ae45
- [x] 3.7 Screenshots at 360 and 390 px: empty, errors, sending, unclear, a low screen as with the keyboard open, and the profile after success — 062ae45
- [x] 3.8 The deploy and its smoke test pass — 062ae45

#### Manual

- [ ] 3.9 On the real app, with a test footballer other than the smoke test's: change the password, stay logged in, log out and log in with the new one
- [ ] 3.10 On an iPhone and an Android phone: the phone offers to update the saved password, and "Zapisz" is reachable with the keyboard open
