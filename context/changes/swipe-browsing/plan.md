# Swipe Browsing Implementation Plan

## Overview

A footballer opens the app on a phone and goes through their own clips one at a time: swipe up for the next, swipe down for the
previous. Each clip starts by itself, muted. The screen looks like the user's prototype. Roadmap item S-03 (FR-005, US-01).

## Current State Analysis

- The footballer sees a fixed "no clips yet" text (`src/react-app/screens/FootballerScreen.tsx:3-12`), and the screen gets no `onRefused`,
  so an expired session has no way out of it (`src/react-app/App.tsx:73-77`).
- Every clip route is for administrators (`src/worker/index.ts:16`). `requireUser("footballer")` works (`src/worker/auth/guard.ts:16`).
- `listClips` gives the settled order (`src/worker/clips/clips.ts:111`); `signGet` makes a one-hour link (`src/worker/clips/storage.ts:56`).
- The dark colours of the prototype are already in the app as `.dark` (`src/react-app/index.css`), with the same values. Nothing uses them yet.
- Vitest runs in plain Node, without a DOM. There are no component tests.
- The container has no real phone, LTE or R2.

## Desired End State

A footballer logs in, sees how many clips wait, taps "Oglądaj" and swipes through all of them to an end screen. On a simulated connection the
next clip starts in under a second. After a break they start with new clips if any came, otherwise where they stopped. They can turn
sound on, pause by tapping, and log out from "Profil". Another footballer's clips cannot be asked for at all.

### Key Discoveries:

- Measured in `research.md`: the next clip held in a `<video preload="auto">` starts in about 0.1 s. From nothing it takes
  0.45-0.67 s with `+faststart` and 1.05-1.30 s without it. Fetching whole files is worse and needs a CORS change.
- An iPhone may load only metadata ahead (`research/web-findings.md`, [preload-ios]). This cannot be settled without a phone.
- WebKit's policy for iOS: muted video may start from code; video with sound needs a `touchend`, `click`, `doubleclick` or `keydown`
  handler; **un-muting without a gesture pauses the video** (https://webkit.org/blog/6784/new-video-policies-for-ios/, from 2016, read 2026-12-28).
- The prototype has no sound button; the user chose to have one. It has no counter over the clip.

## What We're NOT Doing

- No marking, notes, summary, "Rolki" tab or strip of chosen clips: S-04. The gesture and the right-hand column leave room for them.
- No "Klipy" tab with a grid of all clips. It needs thumbnails, which the app does not have; the user left it out.
- No deleting of clips by the footballer, although the prototype has a button for it since 2026-12-28: it is FR-012, parked in the roadmap.
- No restyling of login or the administrator's screens, no registration and no password reset, although the prototype shows them.
- No `+faststart`: a separate change in `ai-reel-montage`. No lighter copies of clips.
- No memory of the place across devices, and no list of which clips were watched. The phone remembers one place.
- No sound at the start, and no memory of the sound setting after the page is closed.
- No committed browser test suite, no router, no new table, secret or CORS change.
- No play-and-pause trick to make Safari load the hidden clip. It is an untested idea, kept for the case that the phone check shows late starts.

## Implementation Approach

Phase 1 adds the footballer's route, phase 2 the rules of watching as plain functions; both go through `/10x-tdd`. Phase 3 builds the
screen through `/10x-implement`. One thread carries all three. Phases 1 and 2 change nothing a user sees, so each phase is safe to be live.

By the project instructions the implementation does not wait for the user: leave the manual rows unticked and list them as not checked.

**API contract**: `GET /api/clips`, footballers only.

| Answer | When |
|---|---|
| 200 `{clips: [{id, url}]}` | always the caller's own clips, in the order of `listClips`; `[]` for an empty pool |
| 401 `unauthenticated`, 403 `no_access` | no session; an administrator or an account without a role |
| 503 `auth_unavailable`, `storage_unavailable` | the session, the table or signing failed; never a partial list |

**Rules of watching**

- *New* means a clip whose ID was not in the pool when the footballer last tapped "Oglądaj" on this phone.
- **Where to start**: at the first new clip in the pool's order, if there is one. Otherwise at the clip where they stopped. If that clip was deleted,
  at the nearest following clip of the remembered order that still exists, else at the end screen. If they stopped at the end screen and nothing is new, the end screen.
  With nothing remembered, or something unreadable, at the first clip.
- After the new clips come the old ones from the first, as they lie in the pool.
- The pool counts as seen, and stops being new, only on tapping "Oglądaj". Opening the app and closing it on the welcome does not hide new clips.
- **Coming back to an open page**: when it becomes visible after at least 5 minutes hidden, the list is fetched. If it has new clips, the welcome shows at the first of them, also over the end screen,
  the empty pool or "Profil". Without new clips nothing changes.
- **The order does not change while watching.** A list fetched again only gives new links to the clips already there. Added and deleted clips are taken in only when a welcome is shown,
  or on "Obejrzyj od początku" and "Sprawdź ponownie".
- **Links** last 60 minutes. The list is fetched again when it is older than 50 minutes and a clip becomes current or the page becomes visible.
- **A clip that fails**: on an error, or after 15 seconds with neither time nor buffer moving while it should play, the list is fetched and the clip retried once by itself.
  Then the message with "Spróbuj ponownie" shows, which does the same again. If the fetched list no longer has the clip, "Tego klipu już nie ma." shows instead, without a button. Other clips can still be reached by swiping.

## Critical Implementation Details

- **State sequencing, video elements**: exactly three `<video>` elements for the life of the screen. The clip at index `i` always uses element `i % 3`, so when moving
  by one only the element leaving the window changes its `src`. The elements lie absolutely in the scrolled content at `i * 100%`; moving an element
  to another parent would stop it and could lose the iPhone's permission for sound. An element with no clip gets its `src` removed and `load()` called.
- **State sequencing, links**: a fetched list gives new links to elements that change their clip or have failed. Never replace the `src` of a loaded clip only
  because its link is newer: that would start the download again.
- **Timing & lifecycle, sound**: the tap handler sets `muted = false` on all three elements itself, synchronously, not through a React effect. React does not reliably
  reflect `muted`, so set the property on the element. If playing with sound is then refused, or the element pauses without us asking within 1 second after we started it with sound
  on a visible page, set all to muted, play once more and show the sound as off. Any other pause by the phone (a call, headphones, a hidden page) keeps the sound setting; on a visible page it shows the Play sign.
- **Timing & lifecycle, start**: a clip becomes current when it covers more than half of the screen, not when scrolling ends. A second `play()` interrupted by a quick
  swipe rejects with `AbortError`; ignore it. Only `NotAllowedError` means refused, and it shows as paused with the Play sign, not as an error.
- **Debug & observability**: never log links, also not from the browser. The repository and its Actions logs are public.

## Phase 1: Footballer's Clips API

### Overview

One route that gives a footballer their own clips, with links ready to play.

### Changes Required:

#### 1. Clips to watch

**File**: `src/worker/clips/clips.ts`

**Intent**: Join the settled order with signed links, so that no link has to be asked for during a swipe.

**Contract**: A new exported function, footballer ID in, `{id, url}[]` or `ClipError` out. Uses `listClips` and `signGet`. One failed signature makes the whole answer `storage_unavailable`.

#### 2. Route

**File**: `src/worker/routes/clips.ts` (new), `src/worker/index.ts`

**Intent**: Expose it to footballers only.

**Contract**: As in the API contract. The guard is mounted in `index.ts` over `/api/clips` and everything under it, like the administrator's. The ID comes only from `c.get("user")`;
nothing in the request is read. The answer has no file name, size or date.

#### 3. Smoke test

**File**: `.github/workflows/deploy.yml`

**Intent**: Prove the route on the real services after each deploy.

**Contract**: Without a cookie 401. Logged in as the test footballer, 200 with `clips` being an array. Print neither the body nor its length: it holds signed links.
Existing retries apply. If pushing the workflow file is refused, leave it out, name it in the closing message and go on.

### Success Criteria:

#### Automated Verification:

- Tests cover 200, 401, 403 for an administrator and each 503 of `GET /api/clips`, with no call to the table when refused: `npm test`
- Tests confirm that a footballer gets only their own clips, also when the request carries another footballer's ID
- Tests confirm the order of the administrator's list, `[]` for an empty pool, and that an item has exactly `id` and `url`
- Tests confirm that each link is a signed GET of the footballer's own object and lasts 3600 seconds
- Tests confirm that no log line contains a key or a link
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run succeeds and its smoke test reads the footballer's list from the real services

**Implementation Note**: No manual checks. Go on to Phase 2.

---

## Phase 2: Rules of Watching

### Overview

Everything that can be decided without a screen, built test-first in Node.

### Changes Required:

#### 1. Rules

**File**: `src/react-app/lib/watching.ts`, `src/react-app/lib/watching.test.ts` (new)

**Intent**: One tested place for the rules above, so the screen only carries them out.

**Contract**: Plain functions without React, the DOM, storage or the clock; the time is passed in.

- Which clip each of the three elements holds, for a given current index and number of clips.
- Where to start and what the welcome says (first time, new clips, continuing, or the end screen), from the remembered record and the list.
- What to remember: the IDs of the pool in order as of the last "Oglądaj", and the current clip's ID or the end. Reading it back accepts any text and gives nothing for a bad one.
- What a list fetched again changes while watching: links by clip ID, never the order or the number of clips; which clips are gone from it.
- Whether a return to an open page fetches the list (5 minutes hidden, that included) and whether it then shows the welcome.
- Whether links are too old, and whether a failure is retried by itself or shown.
- Polish texts with the right plural: "Masz 1 klip / 2 klipy / 5 klipów do obejrzenia", "Masz 1 nowy klip / 2 nowe klipy / 5 nowych klipów",
  "Został 1 klip / Zostały 2 klipy / Zostało 5 klipów do obejrzenia". When continuing, the count includes the clip where they stopped: at 12 of 40 it is 29.

### Success Criteria:

#### Automated Verification:

- Tests confirm that moving by one, either way, changes the clip of exactly one element, and that pools of 0, 1, 2 and 3 clips and both ends work: `npm test`
- Tests confirm the start: stopped at 12 of 40 with 10 new clips starts at the first new one; with none new, at 12; the same after leaving at the second new clip starts there
- Tests confirm the start with a deleted clip, with everything after it deleted, from the end screen with and without new clips, and with nothing or something unreadable remembered
- Tests confirm that a new clip lying in the middle of the pool is where watching starts
- Tests confirm that closing the app on the welcome leaves the new clips new, and that a return after 5 minutes shows the welcome only when there are new clips
- Tests confirm that a list fetched again while watching changes only links, also when clips were added before the current one or deleted, and names the clips that are gone
- Tests confirm the limits: links 50 minutes old are kept and older ones are not; the first failure is retried and the second shown
- Tests confirm the texts for 1, 2, 5, 12, 22 and 25 clips
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run for the push succeeds

**Implementation Note**: No manual checks. Go on to Phase 3.

---

## Phase 3: Watching Screen

### Overview

The footballer's screens as in the user's prototype, board "Przeglądanie", without the parts that belong to later items.

### Changes Required:

#### 1. Frame, menu and profile

**File**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/` (new components), `src/react-app/App.tsx`, `src/react-app/index.css`, `index.html`

**Intent**: A dark full-screen frame of its own instead of `Layout`, with a permanent place for logging out.

**Contract**: `FootballerScreen` gets `onRefused`, as `AdminScreen` does. The `dark` class is on `<html>` while this screen is mounted, so no white shows at the edges, and is removed on leaving.
The frame is `100dvh` high, at most 430 px wide and centred on larger screens, and the page itself does not scroll.

The menu floats 20 px from the sides and `max(12px, env(safe-area-inset-bottom))` from the bottom: 56 px high, fully rounded, 82% `--card` with a blurred background. Two tabs with icons
and `aria-label`: "Oglądaj" and "Profil" (the footballer's initials in a circle), the current one with `aria-current="page"`. "Profil" shows the name, the e-mail and "Wyloguj".
It covers the clip, which pauses and stays mounted; coming back continues it if it was playing.

`index.html` gets `viewport-fit=cover`. `Layout`, `LoginScreen` and `Message` therefore keep their content clear of the side insets in landscape.

#### 2. Player

**File**: `src/react-app/screens/footballer/` (new components)

**Intent**: Swiping and playing, following "Rules of watching" and "Critical Implementation Details".

**Contract**:

- One scroll container with `scroll-snap-type: y mandatory` and `overscroll-behavior: contain`; one empty full-height place per clip and a last one for the end screen, each with
  `scroll-snap-stop: always`. Native scrolling, no touch code of our own except on the welcome.
- Videos: `muted`, `playsinline`, `loop`, `preload="auto"`, no `crossorigin`, no `controls`, `object-fit: contain` on black. The whole clip is always visible; narrow bars on tall phones are intended.
- Only the current clip plays, from its beginning. A tap pauses and resumes; paused shows a large Play sign. Swiping to another clip plays it also when the previous one was paused.
  With `prefers-reduced-motion` clips start paused and buttons jump without animation.
- Sound button in the right-hand column, 48x48 px, 8 px from the right, above the menu: off at first, `aria-pressed`, applies to the following clips.
- "Poprzedni klip", "Następny klip" and "Zatrzymaj"/"Odtwórz" as in the prototype: visually hidden, shown when reached by keyboard, always there for a screen reader. Clips other than the current one are hidden from it.
- Dark gradients at the top and bottom keep the controls readable on a bright clip.
- States of a clip: a spinner until the first frame, never a bare black screen; "Nie udało się odtworzyć klipu" with "Spróbuj ponownie".
- The page hidden: pause. Visible again: continue if it was playing.

#### 3. Welcome, end and other states

**File**: `src/react-app/screens/footballer/` (new components)

**Intent**: The rest of the board, with texts that promise only what this version does.

**Contract**:

- Welcome, on every opening of the app and on coming back to an open page with new clips, over the first clip to be watched, which plays muted behind it: the text from `watching.ts`, below it "Kolejne klipy przesuwasz palcem w górę.", and a button, "Oglądaj" or, when continuing, "Oglądaj dalej".
  The tap also calls `play()`, so a phone that refused to start by itself starts here. A swipe up anywhere on the welcome does exactly what the button does and stays on the clip behind it;
  it is recognised on `touchend`, over 30 px upwards. The clips do not scroll while the welcome is shown. In "Rules of watching", "tapping Oglądaj" includes this swipe. No welcome when the start is the end screen, nor after coming back from "Profil".
- End: "To już wszystkie klipy" and "Obejrzyj od początku". Swiping down returns to the last clip.
- Empty: "Nie ma jeszcze Twoich klipów", "Pojawią się tutaj po wgraniu.", "Sprawdź ponownie".
- The list loading: a spinner. The list failed: "Nie udało się pobrać klipów." and "Spróbuj ponownie". A failed fetch in the background shows nothing unless the clip itself fails. 401 and 403 leave through `onRefused`.
- The place is kept in `localStorage` under a key with the footballer's ID, and saved on "Oglądaj" and then each time a clip or the end becomes current. Nothing is saved while a welcome is shown. If storage is not available, watching works and starts at the first clip.

#### 4. Documentation

**File**: `README.md`

**Intent**: The team knows what the footballer sees.

**Contract**: The "Clips" section gains: the order, where watching starts after a break and that only that phone remembers it, muted start, one-hour links, and that a clip deleted by an administrator leaves an open phone only at the next welcome or start from the beginning.

### Success Criteria:

#### Automated Verification:

- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- With `npm run dev`, the fake server, local R2 and generated 1080x1920 H.264 clips with sound, a scripted Chromium run with touch goes through 8 clips by swiping up to the end screen and back down
- In the same run, one strong flick moves by exactly one clip, only the current clip plays, and the page never has more than three `<video>` elements
- In the same run, through a connection limited to 10 Mbit/s with 160 ms to answer, the median start of the next clip after 1.5 s on the current one is under 1 second, also for clips without `+faststart`
- In the same run, a second visit starts where the first stopped, and after an administrator uploads two clips it starts at the first of them; a page left open on the end screen shows the welcome with them after 5 minutes hidden
- In the same run, a refused `play()` shows the Play sign and a tap starts the clip; a refused start with sound continues muted with the sound shown as off, and a later pause from outside keeps the sound on and shows the Play sign
- In the same run, turning sound on applies to the next clip, and pausing by a tap does not carry over to the next clip
- In the same run, an expired link is replaced without a message; a clip that keeps failing shows the message, a deleted one shows that it is gone, and the next clip can still be reached
- In the same run, a stalled download shows the message after two limits of 15 seconds, and "Spróbuj ponownie" plays the clip once the connection is back
- In the same run, an empty pool, a failed list, a 401 while watching, logging out from "Profil" and previous and next by keyboard work, and a swipe up on the welcome starts the clip behind it
- Screenshots of the welcome, a clip, paused, loading, failed, the end, the empty pool and "Profil" at 390x844 and 360x640 show no covered control and no horizontal scrolling, and one at 1280 px shows a centred clip
- The login and administrator's screens look the same as before in screenshots at 390 px and 1280 px
- The deploy run for the push succeeds

#### Manual Verification:

- On an iPhone, swiping moves one clip at a time, clips start by themselves, and pulling down at the first clip does not reload the page
- On an Android phone, the same
- On LTE, the next clip starts in under one second on both phones
- On an iPhone, sound turned on stays on for the following clips, or the button shows that it is off
- On an iPhone in Low Power Mode, the Play sign shows and a tap starts the clip
- The browser's bars and the home indicator cover no button on either phone

**Implementation Note**: The scripted run is a one-off check, not a committed suite. Generate its clips; never commit real ones. Attach the screenshots to the closing message. List all
manual rows as not checked, first of all the start of the next clip on an iPhone, and say whether the clips on the live address have `+faststart` if that is known.

---

## Testing Strategy

### Unit Tests:

- `watching.ts`: the elements, the start, the remembered record, links, failures and texts.

### Integration Tests:

- `GET /api/clips` through `app.request()` with the existing fakes, in the style of `src/worker/clips.test.ts`.
- After each deploy, the footballer's list on the real services.

### Manual Testing Steps:

1. Upload 5-10 real clips to a test footballer and log in as them on an iPhone and an Android phone with Wi-Fi off.
2. Swipe through all of them at a normal pace, then quickly. Watch how long each takes to start.
3. Turn sound on and swipe twice more. Then close the page, open it again and check the place.
4. On the iPhone, turn on Low Power Mode and open the page again.

Desktop Chromium is not a phone. It proves the logic and the simulated timing, not how Safari loads ahead, sound after a swipe or the browser's bars.

## Performance Considerations

- The goal is a start in under one second after a swipe. Three elements hold the previous, current and next clip; two ahead were not measured and would cost more data.
- Forty clips of 10 s are about 320 MB and of 60 s about 2 GB. The app does not reduce this.
- Signing 100 links took 56-72 ms of processor time (archived `clip-upload/research.md`), well within the plan's limit.

## Migration Notes

No data to migrate and no setup for the user. Clips uploaded before the engine sets `+faststart` keep the slow form until they are converted and uploaded again. Rolling back the Worker leaves a harmless record in the phone's storage.

## References

- Related research: `context/changes/swipe-browsing/research.md`
- Roadmap item: `context/foundation/roadmap.md`, S-03
- Requirements: `context/foundation/prd.md`, FR-005, US-01, Non-Functional Requirements
- Prototype: "Foot Reel: ścieżka piłkarza", boards 1 and 2 of "Przeglądanie" and the page "Stany". The code of both is copied outside the repository, in the project's files,
  `prototyp/oglądanie/`. The copy is older than the artifact, which changed after planning (seen at version `1798490757-0224`); the screens of this slice are the same in both apart from texts about saving. This plan holds what is needed from it.
- Similar implementation: `src/worker/routes/admin-clips.ts:43`, `src/react-app/screens/admin/FootballerClips.tsx:46`, `src/react-app/lib/upload.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Footballer's Clips API

#### Automated

- [x] 1.1 Tests cover 200, 401, 403 for an administrator and each 503 of `GET /api/clips`, with no call to the table when refused: `npm test` — b0befa7
- [x] 1.2 Tests confirm that a footballer gets only their own clips, also when the request carries another footballer's ID — b0befa7
- [x] 1.3 Tests confirm the order of the administrator's list, `[]` for an empty pool, and that an item has exactly `id` and `url` — b0befa7
- [x] 1.4 Tests confirm that each link is a signed GET of the footballer's own object and lasts 3600 seconds — b0befa7
- [x] 1.5 Tests confirm that no log line contains a key or a link — b0befa7
- [x] 1.6 Types, build, dry run and lint pass: `npm run check && npm run lint` — b0befa7
- [x] 1.7 The deploy run succeeds and its smoke test reads the footballer's list from the real services — b0befa7

### Phase 2: Rules of Watching

#### Automated

- [x] 2.1 Tests confirm that moving by one, either way, changes the clip of exactly one element, and that pools of 0, 1, 2 and 3 clips and both ends work: `npm test` — 2c4b0db
- [x] 2.2 Tests confirm the start: stopped at 12 of 40 with 10 new clips starts at the first new one; with none new, at 12; the same after leaving at the second new clip starts there — 2c4b0db
- [x] 2.3 Tests confirm the start with a deleted clip, with everything after it deleted, from the end screen with and without new clips, and with nothing or something unreadable remembered — 2c4b0db
- [x] 2.4 Tests confirm that a new clip lying in the middle of the pool is where watching starts — 2c4b0db
- [x] 2.5 Tests confirm that closing the app on the welcome leaves the new clips new, and that a return after 5 minutes shows the welcome only when there are new clips — 2c4b0db
- [x] 2.6 Tests confirm that a list fetched again while watching changes only links, also when clips were added before the current one or deleted, and names the clips that are gone — 2c4b0db
- [x] 2.7 Tests confirm the limits: links 50 minutes old are kept and older ones are not; the first failure is retried and the second shown — 2c4b0db
- [x] 2.8 Tests confirm the texts for 1, 2, 5, 12, 22 and 25 clips — 2c4b0db
- [x] 2.9 Types, build, dry run and lint pass: `npm run check && npm run lint` — 2c4b0db
- [x] 2.10 The deploy run for the push succeeds — 2c4b0db

### Phase 3: Watching Screen

#### Automated

- [x] 3.1 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 94d858b
- [x] 3.2 With `npm run dev`, the fake server, local R2 and generated 1080x1920 H.264 clips with sound, a scripted Chromium run with touch goes through 8 clips by swiping up to the end screen and back down — 94d858b
- [x] 3.3 In the same run, one strong flick moves by exactly one clip, only the current clip plays, and the page never has more than three `<video>` elements — 94d858b
- [x] 3.4 In the same run, through a connection limited to 10 Mbit/s with 160 ms to answer, the median start of the next clip after 1.5 s on the current one is under 1 second, also for clips without `+faststart` — 94d858b
- [x] 3.5 In the same run, a second visit starts where the first stopped, and after an administrator uploads two clips it starts at the first of them; a page left open on the end screen shows the welcome with them after 5 minutes hidden — 94d858b
- [x] 3.6 In the same run, a refused `play()` shows the Play sign and a tap starts the clip; a refused start with sound continues muted with the sound shown as off, and a later pause from outside keeps the sound on and shows the Play sign — 94d858b
- [x] 3.7 In the same run, turning sound on applies to the next clip, and pausing by a tap does not carry over to the next clip — 94d858b
- [x] 3.8 In the same run, an expired link is replaced without a message; a clip that keeps failing shows the message, a deleted one shows that it is gone, and the next clip can still be reached — 94d858b
- [x] 3.9 In the same run, a stalled download shows the message after two limits of 15 seconds, and "Spróbuj ponownie" plays the clip once the connection is back — 94d858b
- [x] 3.10 In the same run, an empty pool, a failed list, a 401 while watching, logging out from "Profil" and previous and next by keyboard work, and a swipe up on the welcome starts the clip behind it — 94d858b
- [x] 3.11 Screenshots of the welcome, a clip, paused, loading, failed, the end, the empty pool and "Profil" at 390x844 and 360x640 show no covered control and no horizontal scrolling, and one at 1280 px shows a centred clip — 94d858b
- [x] 3.12 The login and administrator's screens look the same as before in screenshots at 390 px and 1280 px — 94d858b
- [x] 3.13 The deploy run for the push succeeds — 94d858b

#### Manual

- [ ] 3.14 On an iPhone, swiping moves one clip at a time, clips start by themselves, and pulling down at the first clip does not reload the page
- [ ] 3.15 On an Android phone, the same
- [ ] 3.16 On LTE, the next clip starts in under one second on both phones
- [ ] 3.17 On an iPhone, sound turned on stays on for the following clips, or the button shows that it is off
- [ ] 3.18 On an iPhone in Low Power Mode, the Play sign shows and a tap starts the clip
- [ ] 3.19 The browser's bars and the home indicator cover no button on either phone
