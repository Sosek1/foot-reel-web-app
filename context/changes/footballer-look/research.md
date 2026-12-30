---
date: 2026-12-30T15:21:53+00:00
researcher: Claude (Opus 5.6)
git_commit: eab3f8602f545ab55978b7adecc95ca4b5815aef
branch: claude/project-thread-611v56 (at main)
repository: foot-reel-web-app
topic: "footballer-look: where the footballer's screens differ from the prototype"
tags: [research, footballer, look, prototype, welcome, menu]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude (Opus 5.6)
---

# Research: the footballer's screens against the prototype

## Research question

S-15 / MS-06: every footballer screen is ready and looks as in the prototype's "Przeglądanie" page. Which differences are left, which of
them were chosen on purpose, and what does closing the rest touch?

## Summary

1. **The structure is already the prototype's.** Colours, font, the four tabs, the order of screens and most texts match. "Profil" is the same.
   What is left is a list of about twenty small differences and five larger ones.
2. **The five larger ones:** the menu disappears over an opened reel, the password screen and the "sent" screen; the welcome's text
   and number; the sign of a used clip; picking darkens the *chosen* clips while the prototype darkens the *others*; the end of the clips.
3. **"New" can become one number without touching the server.** The list of clips already says what was watched, saved and used, so the
   welcome can count what the filter "Nowe" counts. It also corrects an untrue text on a second phone.
4. **"W rolce z 27 grudnia" needs the day of the order,** which the list of clips does not carry. The Worker already reads the
   orders for that list, so one more field is enough. No SQL.
5. **The live prototype has a newer login screen** (logo, "Miło Cię widzieć", Apple and Google, registration) that S-10 did not see. It is
   on the page "ekrany", not on "Przeglądanie", which MS-06 names. Recommended: leave it out of this change.
6. No new dependency, table or setting in Supabase or Cloudflare is needed for the recommended scope.

## How it was compared

- The live prototype, version `1798571074-bcd8` (2026-12-29 19:04 UTC), still the newest on 2026-12-30. The copies in the project files are
  older; `order-review/` is the nearest. Line numbers marked P are those of the live `project/Main.dc.html`, which is **not** in the project files.
- Both were opened in desktop Chromium at 390x844, and eight screens also at 360x640. The app was the build of this commit with
  made-up API answers holding the same clips, orders and notes as the prototype.
- Pairs of pictures, prototype on the left: project files, `footballer-look/1-ogladanie.png`, `2-klipy-i-wybor.png`,
  `3-wysylanie-i-rolki.png`, `4-pozostale.png`.
- Not real differences in those pictures: the play sign over a still clip or reel (reduced motion was on), a dimmed or shaded button in the app
  (the mouse pointer rests on it), missing "Udostępnij" (desktop Chromium cannot share files), and slightly different moments of a clip.
- MS-06 names only the page "Przeglądanie". The profile, the password screen and login are on "ekrany", and the empty pool, loading, a failed clip, no internet and
  the end with nothing saved on "stany". All were compared, because the slice says "every screen".
- Not checked: a real phone, Safari, the phone's keyboard, and the look with real footage.

Paths below without a folder are in `src/react-app/screens/footballer/`; `FootballerScreen.tsx` is one level up.

## A. Different on purpose: leave

| Difference | Where decided (`context/archive/`) |
|---|---|
| Login in a card, eye button, no registration and no reset by e-mail | `2026-12-29-login-restyle/plan-brief.md`; roadmap, Parked |
| A clip is removed at once with "Cofnij", no dialog | `2026-12-30-clip-removal/plan-brief.md` (user) |
| One text for an empty pool, "Nie masz teraz żadnych klipów" | `2026-12-30-clip-removal/plan.md:239` |
| The current password is asked for | `2026-12-30-footballer-profile/plan-brief.md` (user) |
| Sent clips stay saved and keep their notes; "Zapisane" shows all saved clips, so it can be more than "Zapisane: 2" in the bar | `2026-12-28-send-selection/plan.md:18`, `2026-12-30-clip-library/plan-brief.md`, `2026-12-30-clip-notes/plan-brief.md` (user) |
| Sound button in the player | `2026-12-28-swipe-browsing/plan.md:31` (user) |
| A note can be changed from a sent reel; the prototype only shows it there | `2026-12-30-clip-notes/plan-brief.md` (user) |
| The sentence before sending ("Po wysłaniu nie zmienisz już…") | `2026-12-28-send-selection/plan.md:402`, corrected by `clip-notes` |
| "Zrób kolejną rolkę" at the foot of a sent reel | `2026-12-29-reel-delivery/plan-brief.md` (user approved with the phases) |
| One button on iPhone, "Zapisz lub udostępnij" | `2026-12-29-reel-download/plan-brief.md` (user) |
| No note sign on the pictures of the "sent" screen | `2026-12-30-clip-notes/plan.md`, "What We're NOT Doing" |

Messages for loading, failures and lost connections that the prototype does not draw also stay.

## B. Larger differences

### B1. The menu over an opened reel, the password screen and "sent"

The prototype hides the menu only on login, picking and the notes step (P, `bezMenu`). It stays over an opened reel, "Zmień hasło" and the "sent"
screen. The app hides it whenever any screen is open (`FootballerScreen.tsx:716`). No archived plan chose this for these three screens:
S-04 asked for it only in the new reel (`send-selection/plan.md:375`).

What it touches:
- The condition: show the menu when the top screen is a reel, the password or "sent". Preview, note, full screen, picking and notes keep it hidden.
- A tap on a tab has to close the open screens too, as `toWatching` and `toReels` do and as the administrator's side already works
  (`order-review/plan.md:191`). `toLibrary` and `setTab("profile")` do not do it today.
- The active tab: "Rolki" for a reel. For "sent" the prototype marks "Rolki", while the app may have come there from any tab.
- While a password is being sent, `back.block(true)` stops Back; the menu must not get around it.
- Those three screens need `--above-menu` at the foot instead of their own 16 px.
- On the password screen the menu may sit over the phone's keyboard or above it. Only a phone can tell.

### B2. The welcome: words and number

| Case | Prototype (P, `witajTytul`, `witajOpis`) | App (`lib/watching.ts:151`, `Welcome.tsx:43`) |
|---|---|---|
| Nothing watched or saved | "Masz 20 klipów do obejrzenia" / "Zapisz te, z których chcesz mieć rolkę. Potem wybierzesz, które wysłać do montażu." | same title / "…Kolejne klipy przesuwasz palcem w górę." |
| Something watched, nothing saved | "Zostało 6 klipów do obejrzenia" / the same text | the same words, but it counts the clips from the current place to the end |
| Something saved | "Masz 4 zapisane klipy" / "Zostało 6 klipów do obejrzenia. Zapisz kolejne albo zrób rolkę z tych, które już masz." | title the same when nothing new came / the text above |
| Saved, all watched | text "Wszystko obejrzane. Możesz zrobić z nich rolkę." | the text above |
| Clips added since the last visit | no special case | "Masz 3 nowe klipy" |
| "Zrób rolkę" | button without a background | grey button |

**The two meanings of "new".** The welcome compares with the pool at the last "Oglądaj" on this phone (`startAt`). The filter "Nowe" counts
clips that are not watched, saved or used (`lib/library.ts`). In the test run with 20 clips, 8 of them watched and 3 just added, the welcome said "Masz 3 nowe klipy"
while the filter's rule gives 12. On a phone without memory the app says "Masz 20 klipów do obejrzenia" even when all were watched elsewhere.

**Recommended:** one number everywhere, the filter's, with the prototype's words. "Masz 3 nowe klipy" goes, because "Nowe" in the menu's grid would mean
something else. The place where watching starts stays as it is, at the first added clip. So:
- `Start.count` is no longer needed for the text; the count comes from `library(...).new.length`, whose four inputs `FootballerScreen` holds already.
- "Something watched" can be the pool's length being greater than that count.
- A case the prototype avoids: nothing left to watch and nothing saved, while the app still shows a welcome. It needs one short text of its own.
- The hint about swiping is the only place that teaches the gesture (`swipe-browsing/plan.md:234`). Recommended: keep it in the first case only.
- Tests to change: `src/react-app/lib/watching.test.ts:63-104`, `:190-226`. This part suits `/10x-tdd`.

### B3. The sign of a used clip

- **In the grids** ("Klipy", picking) the prototype has a small clapperboard in the lower left corner, with the note's pencil beside it (18 px, 8 px apart). The app
  has a pill "W rolce" with the pencil above it (`ClipTile.tsx`, `InReelBadge`; `Library.tsx`, `NewReel.tsx`).
- **Over a clip** the prototype has a line at the lower left, above the note: icon and "W rolce z 27 grudnia", or "W 2 rolkach". The app has the pill
  under the sound button, squeezed against the menu (`Player.tsx:523`), and above the buttons in the preview (`ClipPreview.tsx`).

**Recommended:** the prototype's version in all of these places. The words then stay where there is room for them, and the grid
gets calmer. The tile's name for a screen reader already says "w rolce".

The day has two possible sources:

| Source | For | Against |
|---|---|---|
| **`GET /api/clips` gives the days of the orders holding the clip** (recommended) | arrives with the clips; `watchableClips` already reads all orders with `created_at` (`src/worker/clips/clips.ts`, `src/worker/orders/table.ts`) | the answer's shape changes: `inReel` appears in worker and app code and in six test files |
| `GET /api/orders` fetched when the app opens | no server change | another request that signs pictures; the line would appear late |

An order just sent is known on the phone before the next list (`sentNow`, `FootballerScreen.tsx`); it now keeps only clip IDs and would have to keep the day.
Adding a field beside `inReel` instead of replacing it keeps the change small.

### B4. Picking clips for a reel (`NewReel.tsx`)

| | Prototype | App |
|---|---|---|
| Darkened tiles | those **not** chosen, once at least one is chosen (P, `cien`) | those chosen (`:95`) |
| Button that opens a clip | a filled triangle, like "play" | four arrows, "full screen" (`:121`) |
| Empty circle | thinner line, slightly dark inside | thicker line, clear inside (`:106`) |
| Foot | the grid fades into the background | a line above the button |

The first one matters most: now the chosen clips look switched off.

### B5. The end of the clips

The prototype slides a drawer over the blurred last clip. The app has a separate full screen after it (`Player.tsx:542-590`). S-04 chose to keep "a screen, as now,
**with the prototype's content**" (`send-selection/plan.md:50`), and the content is not all there:

- The text is missing when something is saved: "To już wszystkie klipy, a Ty masz 6 zapisanych klipów. Wybierz najlepsze i wyślij do montażu."
- The fourth picture has no "+3" when there are more.
- "Obejrzyj od początku" is a grey button, in the prototype it has no background.

**Recommended:** keep the screen, add the content. The place after the last clip is part of the player's logic (`startAt`, `scrolled`, `restart`,
memory `at: null`), so a drawer means rebuilding it for looks only.

## C. Small differences to align

| Screen | Prototype | App now |
|---|---|---|
| Menu | "Oglądaj" with a filled triangle and rounder corners; initials in a filled grey circle of 26 px, with a white ring when active | outline icon (`FootballerScreen.tsx:728`); empty circle of 30 px with a border (`:766`) |
| "Klipy", header | "Zrób rolkę" with the usual button corners, header 52 px | a pill, header 56 px (`Library.tsx:98-105`); keep its 44 px touch area |
| "Klipy" and "Rolki", empty | text in the middle of the free space | near the top (`pt-28`, `pt-36` in `Library.tsx:138`, `Reels.tsx:165`, `NewReel.tsx:71`) |
| "Rolki", header | stays in place, line below it, 20 px to the content | scrolls away, no line; without the card "W montażu" sticks to the title (`Reels.tsx:50`) |
| "Rolki", nothing saved but reels exist | "+ Nowa rolka" in the header, opens watching | missing. Show it only when the card "Nowa rolka" is not there |
| Opened reel | line under the header | none (`Reel.tsx`) |
| Notes before sending | pictures up to about 220 px high, shrinking on a small phone | always 96 px (`ReelNotes.tsx:56`) |
| "Sent" | filled yellow tick; "Obejrzyj od początku" when nothing is left to watch | outline tick (`ReelSent.tsx:32`); always "Oglądaj dalej" |
| Bar "Zapisane: 3" | the last three saved clips, slides in | the first three (`Player.tsx:435`), appears at once |
| Bookmark | a short "pop" when saved, 30 px | no movement, 28 px |
| Buttons over a clip | 8 px apart | 4 px, because there are four; 8 px would need 12 px more height, which fits at 360x640 |
| Preview of a clip | the same dark gradients at top and bottom as in the player; a plain "X" | no gradients, so white icons can vanish on a light clip; "X" in a dark circle (`ClipPreview.tsx`) |
| Note drawer | the clip behind it is blurred; a lower field; a handle | darkened, not blurred; a higher field; no handle (`NoteDrawer.tsx`) |

Notes for the plan:
- Movement has to stop when the phone asks for reduced motion, as in the prototype's `motyw.css`.
- A handle on the drawer promises that it can be dragged. The app's drawer cannot be, and it follows the keyboard by its own code (`useVisibleArea`).
  Recommended: blur, but no handle.
- On the notes step the pictures must shrink first when the keyboard is open, so that the field stays in view.
- The "sent" screen's extra line with the footballer's notes is not in the prototype. It was not found as a decision. Recommended: remove it, since the
  same text is in the opened reel.
- In the prototype the pictures on the "sent" screen open a preview. Recommended: leave out; the opened reel has it.

## D. Clips on a tall screen

The prototype's drawings fill the whole screen. The app shows the whole clip and leaves black bars (`object-contain`, `Player.tsx:625`, `ClipPreview.tsx:141`).
No archived decision about it was found.

The engine's clips are 1080x1920 (`clip-upload/research.md:41`), so by calculation:

| Visible area | Bars now | Lost if the clip fills the screen |
|---|---|---|
| 390x844 (whole screen) | 75 px at the top and at the bottom | 18% of the width |
| 390x700 (for example with browser bars) | 3 px at the top and at the bottom | 1% of the width |
| 360x640 | none | nothing |

**Recommended:** fill the screen, as in the prototype, only for clips close to 9:16; others stay whole. The cost is small in a phone's browser, where the app is used.
The argument against: at the edge of a tall screen the ball could be cut off while the footballer judges the clip. This is a decision for the user.

## E. Behaviour, not look

The prototype also behaves differently in two places. MS-06 is about the look, so the recommendation is to leave both:
- After the last clip it goes to the first unwatched one, if any is left, before saying that these were all.
- When everything was watched and nothing is saved, it opens on "Rolki" instead of the end of the clips.

## For the plan

Decisions for the user, each with a recommendation:

1. **One number of new clips in the welcome and in "Klipy"** (B2). Recommended: yes, the number of unwatched clips; "Masz 3 nowe klipy" goes.
2. **Used clip** (B3). Recommended: the prototype's icon in the grids and "W rolce z 27 grudnia" over a clip.
3. **Menu over an opened reel, the password screen and "sent"** (B1). Recommended: yes, as in the prototype.
4. **Does a clip fill a tall screen** (D). Recommended: yes for 9:16 clips.
5. **End of the clips** (B5). Recommended: stays a screen, with the missing text and "+3".
6. **The newer login.** The live page "ekrany" has a logo, "Miło Cię widzieć", Apple and Google, and registration. The last three need functions
   the app does not have, and registration is parked. S-10's research read only the older copies. Recommended: not in this change; the user
   chose the present card on 2026-12-29.

The rest of C needs no question.

**A possible split,** each part safe to be live by itself:
1. Test-first: the welcome's text and count; the day of the reel in `GET /api/clips`.
2. Watching: welcome, sign of a used clip, buttons, end of the clips, preview, filling the screen.
3. Grids and making a reel: "Klipy", picking, notes, "sent".
4. The frame: menu's icons, menu over three screens, "Rolki" and the opened reel.

Vitest does not cover screens. As in earlier changes, those need a scripted Chromium run and pictures at 390x844 and 360x640. The administrator's
screens use `ClipPicture` from `ClipTile.tsx`, but neither `InReelBadge` nor `NoteIcon`, so changing the signs does not reach them.

## Open questions

- Whether the menu gets in the way of the keyboard on the password screen, on a real iPhone and Android. Not checked.
- Whether blurring the clip behind the drawer is smooth on an older phone. Not checked; the menu and the bar already blur what is behind them.

## Sources

- The user's prototype, https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV, version `1798571074-bcd8`: `project/Main.dc.html`, `project/motyw.css`,
  `project/canvas.json` (which screen is on which page)
- Archived changes named above, `context/foundation/roadmap.md` (M-2, MS-06, Parked)
