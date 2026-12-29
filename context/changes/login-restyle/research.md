---
date: 2026-12-29T19:51:28+00:00
researcher: Claude
git_commit: 677415ee78cdea5daf2412aa5e6735152e9b0116
branch: main
repository: Sosek1/foot-reel-web-app
topic: "Give the login screen a light visual refresh in the shadcn style"
tags: [research, login, ui, shadcn, dark-theme]
status: complete
last_updated: 2026-12-29
last_updated_by: Claude
---

# Research: a nicer login screen

## Research Question

What makes the login screen look unfinished, what do the prototype and shadcn/ui offer for it, and
what does a light refresh touch? (S-10, MS-11; one screen for both roles.)

## Summary

1. **The main cause is the light theme.** Both roles' screens are dark and so is the prototype's
   login; the login screen and the notices around it are light. Darkening it needs no new colour.
2. **The prototype's login is almost today's layout**: dark, 48 px controls, 24 px side padding,
   fields marked red on wrong details. It is close to shadcn's `login-05` (no card).
3. **shadcn's current pattern is `Field`** (`FieldGroup`, `FieldLabel`, `FieldError`); its
   `InputGroup` puts the show-password button inside the field. Neither is in the app yet.
4. **Recommended:** the prototype's layout, dark, with `Field` and an eye button inside the password
   field; the three notices in `App.tsx` dark too. No change in the Worker, API or login logic.
5. A throwaway trial of this, with and without a card, built and rendered without problems at four sizes.

## Detailed Findings

### Today's screen

- `src/react-app/screens/LoginScreen.tsx:34-90`: heading, two labelled 44 px inputs, a separate
  80 px "Pokaż" button beside the password, an `Alert` for errors, "Zaloguj", and a line "Nie pamiętasz
  hasła? Napisz do nas, ustawimy nowe."
- It has six messages (`LoginScreen.tsx:8-15`). Only `invalid_credentials` is about wrong details;
  `too_many_attempts`, `no_access`, `network` and `auth_unavailable` are not about a field.
- To keep: `autoComplete`, `autoCapitalize`, `autoCorrect`, `spellCheck`, `required`, 16 px input
  text at all widths (`md:text-base`), side insets in landscape, `disabled` while sending.

### Why it is light

- `useDarkPage` (`src/react-app/lib/dark-page.ts:8-20`) puts `dark` and `color-scheme` on `<html>`
  while a screen is mounted, and removes them after. Its callers are `FootballerScreen.tsx:131` and
  `admin/AdminFrame.tsx:31`.
- `LoginScreen` and `Message` do not call it. `Message` shows loading, no access and no connection
  (`App.tsx:50-71`), so **a signed-in user now sees a light "Ładowanie…" before a dark app**.
  Darkening only `LoginScreen` would add a second jump: light loading, then dark login.
- The light login was a deliberate limit of an earlier change, not a preference: "No dark login
  screen: it is shared with the footballer" (`context/archive/2026-12-28-order-review/plan.md:34`).

| Option | Result |
|---|---|
| A. `useDarkPage()` in `LoginScreen` and `Message` | smallest; the page is still white until the script runs |
| B. `class="dark"` and `color-scheme: dark` on `<html>` in `index.html`; the hook keeps only `overscroll-behavior` | dark from the start; no screen can be forgotten. **Recommended** |

With B the hook must stop removing the class, or the first unmount would turn the page light. The
background is styled by the CSS file (`index.css:123-129`); `color-scheme` in the HTML itself is
meant to keep the page dark before that file loads (inference, not measured).

### The prototype's login

`prototyp/order-review/Main.dc.html:23-32` in the project files, styles in `motyw.css`. The login
markup is identical in the `oglądanie` and `send-selection` prototypes.

| | App | Prototype |
|---|---|---|
| Theme | light | dark; its values for background, card, primary, muted, border, input and radius equal `.dark` and `--radius` in `index.css` |
| Width | at most 384 px | at most 430 px |
| Side padding | 16 px | 24 px |
| Heading to form | 24 px | 32 px; heading `tracking-tight` |
| Inputs and button | 44 px | 48 px, input text 16 px |
| Button | "Zaloguj" | "Zaloguj się", 14 px |
| Wrong details | an alert box | both fields red, text under the password |
| Show password | a button beside the field | none |

Not copied: "Nie pamiętasz hasła?" as a link and "Zarejestruj się" (out of scope). Today's line about
writing to the team stays. The show-password button stays too; the prototype has none, but removing it
would take a function away, and web.dev recommends one [2].

Main buttons on several dark screens are already 48 px, those in dialogs 44 px (`h-12`, e.g. `Welcome.tsx:48`,
`admin/SendClips.tsx:309`).

### What shadcn/ui offers

Read from the registry for this app's style, `radix-nova` (`components.json:3`) [1]:

- `login-01`: a card with title, description and fields. `login-05`: no card, a small logo above a
  centred heading. `login-02` and `login-04` need a picture; `login-03` has a muted background.
- `field`: needs `label` (present) and `separator` (new). `FieldError` has `role="alert"`.
- `input-group`: needs `button`, `input` and `textarea` (all present). Its default height is 32 px
  and its small buttons 24-32 px, so sizes must be set.
- The documentation wants `data-invalid` on `Field`, `aria-invalid` on the control, and `FieldError`
  right after it [3].
- `npx shadcn add` may offer to overwrite existing files such as `button.tsx`; decline.

From web.dev [2]: labels above inputs and not placeholders, a labelled show-password button, disable
the submit button only after a click. The screen already follows these; an icon button needs an
`aria-label`, constant ("Pokaż hasło") when `aria-pressed` carries the state.

### Trial

A copy outside the repository, built with option A on the login screen, `Field`, `InputGroup` and a
44 px eye button. A fake API answered 401. Rendered in Chromium at 390x844, 360x640, 640x360 and
1280x800, with and without a card, empty and with wrong details:

- No sideways scrolling at any of the four sizes. At 640x360 the page scrolls down (415 px without a
  card, 463 px with one); at the other three it fits, measured on the empty form.
- The eye button measured 44x44 px inside a 48 px field.
- With `data-invalid`, the text typed in the fields turned red as well, because the inputs inherit the
  field's colour. `text-foreground` on the inputs would avoid it (not tried).
- Picture (390 px, without and with a card): `login-restyle/proba-390.png` in the project files.

Not checked: Safari, a real phone, a password manager's autofill colours, the other five messages.

## Files the change touches

- `src/react-app/screens/LoginScreen.tsx` - the screen
- `index.html`, `src/react-app/lib/dark-page.ts` - dark from the start (option B)
- `src/react-app/screens/Message.tsx`, `src/react-app/App.tsx` - dark by option B; 48 px buttons to match, optional
- `src/react-app/components/ui/{field,input-group,separator}.tsx` - new, from shadcn

No test covers the look: Vitest runs `src/worker` and `src/react-app/lib` only (`CLAUDE.md`). This is
work for `/10x-implement` with screenshots, not `/10x-tdd`. One phase is enough.

## Historical Context

- `context/archive/2026-12-28-footballer-login/plan.md:334` - the present screen's origin.
- `context/archive/2026-12-29-reel-delivery/research.md:196` - first note that login needs a refresh.

## Open Questions

For the plan, with recommendations:

1. **Card around the form?** No: the prototype has none and phones come first. A card is the more
   recognisable shadcn look and works too; the user can choose from the picture.
2. **How far does the dark theme go?** Whole app from `index.html` (option B), notices included.
3. **Where do errors not about a field go?** Same place and text style, without marking the fields red.
4. **Logo?** None: the app has only Vite's default icon (`public/vite.svg`), so the heading stays text.

## Sources

1. shadcn registry, `https://ui.shadcn.com/r/styles/radix-nova/<name>.json` for `login-01` to `login-05`, `field`, `input-group`, read 2026-12-29
2. https://web.dev/articles/sign-in-form-best-practices
3. https://ui.shadcn.com/docs/components/radix/field
