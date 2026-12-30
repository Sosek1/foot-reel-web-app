# Login screen refresh — Plan Brief

> Full plan: `context/changes/login-restyle/plan.md`
> Research: `context/changes/login-restyle/research.md`

## What & Why

Give the login screen a light refresh in the shadcn style. The user finds it off-putting, and research points to the main cause: it is light while the rest of the app is dark.

## Starting Point

The login screen works, but it is light, with a separate "Pokaż" button and an alert box for errors. The loading, no access and no connection notices are light too.

## Desired End State

The app is dark from opening to logging out. Login is a card with two tall fields, an eye button inside the password field and a "Zaloguj się" button. Wrong details turn the fields red.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Card around the form | Yes | The user chose it from the picture over the prototype's version without a card. | Plan |
| Reach of the dark theme | Whole app, set in `index.html` | No light screen flashes before login; approved by the user. | Research, approved in Plan |
| Errors not about a field | Text only, no red fields | Red fields would wrongly blame the typed details. | Research, approved in Plan |
| Show-password button | Kept, as an eye icon in the field | The prototype has none, but removing it would take a function away. | Research |
| Logo | None | The app has no logo of its own. | Research |
| Number of phases | One | The change is small and only about the look. | Plan |

## Scope

**In scope:**

- Dark theme from the start, notices included
- The login form's look and how it shows errors
- 48 px buttons on the notices

**Out of scope:**

- Login logic, API, Worker, message texts
- Sign-up, password reset by e-mail, logo, theme switch

## Architecture / Approach

The dark theme moves from a per-screen hook to `index.html`; the hook keeps only its scroll behaviour and is renamed. The form is rebuilt from shadcn's `Card`, `Field`, `Input` and `Button`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Dark app and login card | The whole change | Password autofill colours in Safari, which cannot be checked in the cloud |

**Prerequisites:** none
**Estimated effort:** one session, one phase, with `/10x-implement`

## Open Risks & Assumptions

- Safari and a real phone are not available to the implementation thread; that check stays open.
- The push to `main` goes straight to production.

## Success Criteria (Summary)

- No light screen appears at any point, for either role.
- The login screen matches the card version in the picture the user chose from.
- Logging in works exactly as before.
