# Footballer's Profile — Plan Brief

> Full plan: `context/changes/footballer-profile/plan.md`
> Research: `context/changes/footballer-profile/research.md`

## What & Why

The footballer sees how many clips they have, how many they saved and how many reels they sent, and can change their own password (S-14, MS-10). Today only an administrator can replace a password. The named risk is that a change locks the footballer out.

## Starting Point

"Profil" shows a name, an e-mail and "Wyloguj". The three numbers are already in data the app fetches. The server has no route for a footballer's own password.

## Desired End State

The profile looks as in the prototype, and each number opens the screen it counts. After giving the current password and a new one twice, the footballer stays logged in, sees "Hasło zmienione.", and other devices are logged out.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| "Wysłane" | Reels sent, not clips | Matches the prototype and the list it opens; the roadmap's wording is corrected | User |
| Current password | Asked for | Protects against someone holding the unlocked phone | User, against research's advice |
| "Klipy" opens | The library on "Wszystkie" | The number matches the list | User |
| "Zapisane" opens | Picking clips for a new reel | As in the prototype | User |
| How the current password is checked | The Worker logs in with it, then changes the password in that new session | Works whatever the switches in Supabase say | Plan |
| Lost answer | Pressing "Zapisz" again finds out that the change had worked | No footballer left unsure which password counts | Plan |
| Numbers not known | "–", not 0 | 0 would be untrue | Research |

## Scope

**In scope:** the profile's look, three numbers with their taps, the password route, the password screen with all its messages, a fake Auth that follows Supabase's rules, README.

**Out of scope:** reset by e-mail, the administrator's own password, instant cut-off of other devices, changing a name or e-mail, SQL.

## Architecture / Approach

`POST /api/password` checks the session, logs in with the current password and changes it, all with one Supabase client. Supabase ends every session except that new one, whose cookie goes to the browser. The profile and the password screen are new components in the footballer's screen, the latter over the tabs like the others.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Server | The password change, tested | Leaving the browser with an ended session |
| 2. Profile | Look, numbers, taps | A number that differs from its list |
| 3. Password screen | Form, messages, confirmation | Unclear answers, keyboard on a small phone |

**Prerequisites:** none; nothing has to be set in Supabase.
**Estimated effort:** one implementation thread, three phases.

## Open Risks & Assumptions

- Supabase's behaviour is read from its source and tried against a fake, not on the real project.
- If the answer is lost and the session's token runs out before the retry, the footballer lands on the login screen and has to try the new password first. An administrator can always set another.
- Changing the smoke test account's password in the app breaks deploy checks until `SMOKE_PASSWORD` is updated.
- Whether phones offer to update the saved password needs real phones.

## Success Criteria (Summary)

- The three numbers equal what their screens show.
- After a change the new password works, the old one does not, and the footballer was never logged out.
- No failure leaves the footballer without a way forward.
