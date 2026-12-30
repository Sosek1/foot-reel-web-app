# Login screen refresh Implementation Plan

## Overview

Make the login screen look finished: dark like the rest of the app, with the form in a shadcn card. The whole app becomes dark from the first moment, so no light screen flashes before login or after it. Only the look changes; the login logic, API and Worker stay as they are.

## Current State Analysis

- Both roles' screens are dark, but `LoginScreen` and `Message` (loading, no access, no connection) are light. `useDarkPage` (`src/react-app/lib/dark-page.ts:8`) adds the dark theme only while `FootballerScreen` or `AdminFrame` is mounted and removes it afterwards.
- `LoginScreen.tsx:34-90` has 44 px inputs, a separate "Pokaż" button beside the password and an `Alert` box for every error.
- shadcn's `Field` is not in the app. `Card` is (`src/react-app/components/ui/card.tsx`).
- Vitest covers `src/worker` and `src/react-app/lib` only, so the look is checked in a browser with screenshots.

## Desired End State

The app is dark from opening to logging out, on every screen. The login screen shows "Foot Reel" above a card with two 48 px fields, an eye button inside the password field and a "Zaloguj się" button; the line about a forgotten password sits below the card. The reference picture is the third and fourth panel of `login-restyle/proba-390.png` in the project files.

### Key Discoveries:

- `.dark` in `src/react-app/index.css` already has every colour needed.
- In the research trial, `data-invalid` on `Field` also turned the typed text red, because inputs inherit the field's colour (`research.md`, "Trial").
- The API error code is available at submit (`result.error`), but the screen keeps only the message text (`LoginScreen.tsx:24-32`), so it cannot yet tell wrong details from other errors.
- shadcn's `InputGroup` is not used: its input is square and ends before the button, so a saved password colours only part of the field (`reviews/plan-review.md`, F1).

## What We're NOT Doing

- No change to login logic, message texts, the API or the Worker.
- No "Zarejestruj się", no password reset link, no logo.
- No light theme or theme switch. The light values in `index.css` stay, unused.
- No redesign of the notices or of other screens beyond the dark theme and the notices' button height.
- No new automated browser tests; the project has no Playwright setup.

## Implementation Approach

Set the dark theme once, in `index.html`, instead of per screen, then rebuild the form's markup with shadcn parts. One phase, done with `/10x-implement`.

## Critical Implementation Details

- **State sequencing**: `index.html` and `dark-page.ts` must change together. If the hook still removes the `dark` class on unmount, logging out turns the page light.

## Phase 1: Dark app and login card

### Overview

The app is dark from the start and the login form sits in a card.

### Changes Required:

#### 1. Dark theme from the start

**File**: `index.html`

**Intent**: Make the page dark before any script runs, so no screen can be forgotten and nothing flashes white.

**Contract**: `<html lang="pl">` gains `class="dark"` and an inline `color-scheme: dark`.

#### 2. The page hook

**File**: `src/react-app/lib/dark-page.ts`, renamed to `src/react-app/lib/still-page.ts`; callers `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/admin/AdminFrame.tsx`

**Intent**: The hook no longer sets the theme. It keeps its other job, stopping the page from being pulled to reload on the signed-in screens, and gets a name and comment that say so.

**Contract**: `useDarkPage` becomes `useStillPage`; it sets and clears only `overscrollBehavior` on `<html>`. Both callers use the new name.

#### 3. shadcn parts

**File**: `src/react-app/components/ui/field.tsx`, `separator.tsx`

**Intent**: Add shadcn's current form parts instead of hand-made ones.

**Contract**: Added with `npx shadcn@latest add field`. Existing files in `components/ui/` stay unchanged; decline any offer to overwrite them.

#### 4. Login screen

**File**: `src/react-app/screens/LoginScreen.tsx`

**Intent**: Rebuild the markup as in the reference picture and show wrong details on the fields, other errors as text only.

**Contract**:

- Layout: the card is at most 384 px wide, not counting the 24 px side padding (432 px with it; the padding is still at least the safe-area insets), 32 px between heading, card and footer line. The heading has `tracking-tight`. The card has 24 px inner spacing and holds only the form.
- Fields: `FieldGroup`, `Field`, `FieldLabel`; both controls 48 px high with 16 px text at every width. Keep `id`, `type`, `autoComplete`, `autoCapitalize`, `autoCorrect`, `spellCheck` and `required` as they are now.
- Password: the same `Input` as for the e-mail, with 48 px free on the right, and a ghost `Button` with an eye placed over its right end: 44x44 px, `type="button"`, icon in `text-muted-foreground` also when the field is marked, constant `aria-label="Pokaż hasło"` and `aria-pressed` for the state. The icon changes with the state.
- Errors: the screen keeps the error code, not only the text. For `invalid_credentials`, both fields get `data-invalid` and both inputs `aria-invalid`. For every other code no field is marked. The text is always a `FieldError` in one place, between the password field and the button, and the `Alert` is gone. An unknown code still shows the `auth_unavailable` text.
- Typed text stays in the normal text colour (`text-foreground`) when the fields are marked.
- Button: 48 px, 14 px text, "Zaloguj się", and "Logowanie…" while sending, when it is disabled.
- The line "Nie pamiętasz hasła? Napisz do nas, ustawimy nowe." stays, below the card, with `text-balance`. At 390 px it fits on one line.

#### 5. Notices

**File**: `src/react-app/App.tsx`

**Intent**: Match the button height of the login screen. The notices become dark through change 1.

**Contract**: The "Wyloguj" and "Spróbuj ponownie" buttons go from `h-11` to `h-12`.

### Success Criteria:

#### Automated Verification:

- Tests pass: `npm test`
- Types, build and deploy dry run pass: `npm run check`
- Lint passes: `npm run lint`
- Nothing in `src/` mentions `useDarkPage` or `dark-page`
- `git diff` shows no change in existing `src/react-app/components/ui/` files or in `src/worker/`
- In Chromium at 390x844, 360x640, 640x360 and 1280x800 the login screen has no sideways scroll, and the eye button measures 44x44 px
- In Chromium, `invalid_credentials` marks both fields and `too_many_attempts`, `no_access`, `network`, `invalid_input`, `auth_unavailable` and an unknown code mark none; each shows its text
- In Chromium the page background is dark during loading, login, no access, no connection, and after logging out from both roles
- In Chromium the eye button shows and hides the password without sending the form
- In Chromium with the `:autofill` state forced on both inputs, the fill covers each whole field and stays inside its rounded border

#### Manual Verification:

- Screenshots of the empty form, wrong details and another error match the reference picture's card version
- On a real phone, Safari included, login works with a saved password and the autofilled fields are readable

**Implementation Note**: By the project instructions the implementation thread does the checks itself, compares the screenshots itself and does not wait for confirmation. What it cannot check, such as a real phone, stays unticked and is listed as not checked in the closing message.

---

## Testing Strategy

### Unit Tests:

- None new: no logic in `src/react-app/lib` or the Worker changes. The existing suite guards against regressions.

### Integration Tests:

- A throwaway Playwright script against the dev server, with `/api/me`, `/api/login` and `/api/logout` answered by the script. It is not committed.

### Manual Testing Steps:

1. Open the app logged out: dark loading, then the dark login card.
2. Send a wrong password: both fields red, typed text still light, message above the button.
3. Go offline and send: message above the button, no red fields.
4. Log in and out as a footballer and as the administrator: no light screen at any point.

## Performance Considerations

None.

## Migration Notes

No data changes. The change goes live with the push to `main`; reverting the commit undoes it.

## References

- Related research: `context/changes/login-restyle/research.md`
- Reference picture: `login-restyle/proba-390.png` in the project files
- 48 px button in use: `src/react-app/screens/admin/SendClips.tsx:309`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Dark app and login card

#### Automated

- [x] 1.1 Tests pass: `npm test` — 74a7a88
- [x] 1.2 Types, build and deploy dry run pass: `npm run check` — 74a7a88
- [x] 1.3 Lint passes: `npm run lint` — 74a7a88
- [x] 1.4 Nothing in `src/` mentions `useDarkPage` or `dark-page` — 74a7a88
- [x] 1.5 `git diff` shows no change in existing `src/react-app/components/ui/` files or in `src/worker/` — 74a7a88
- [x] 1.6 In Chromium at 390x844, 360x640, 640x360 and 1280x800 the login screen has no sideways scroll, and the eye button measures 44x44 px — 74a7a88
- [x] 1.7 In Chromium, `invalid_credentials` marks both fields and `too_many_attempts`, `no_access`, `network`, `invalid_input`, `auth_unavailable` and an unknown code mark none; each shows its text — 74a7a88
- [x] 1.8 In Chromium the page background is dark during loading, login, no access, no connection, and after logging out from both roles — 74a7a88
- [x] 1.9 In Chromium the eye button shows and hides the password without sending the form — 74a7a88
- [x] 1.10 In Chromium with the `:autofill` state forced on both inputs, the fill covers each whole field and stays inside its rounded border — 74a7a88

#### Manual

- [x] 1.11 Screenshots of the empty form, wrong details and another error match the reference picture's card version — 74a7a88
- [ ] 1.12 On a real phone, Safari included, login works with a saved password and the autofilled fields are readable
