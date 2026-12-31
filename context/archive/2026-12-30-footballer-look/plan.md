# Footballer's Look Implementation Plan

## Overview

Close the differences between the footballer's screens and the prototype (S-15, MS-06), and give the login screen the prototype's newer look. The structure of the app stays; this change is about texts, signs, spacing, the menu's reach and how a clip fills the screen.

## Current State Analysis

`research.md` lists every difference, with file and line. In short: colours, font, tabs and most texts already match. What is left is five larger differences and about twenty small ones.

- The welcome counts by the phone's memory (`startAt`, `src/react-app/lib/watching.ts`), the filter "Nowe" by what was watched (`src/react-app/lib/library.ts`). The two numbers can differ.
- A used clip has the pill "W rolce" (`InReelBadge`, `ClipTile.tsx`). The list of clips says only that a clip is in a reel, not since when.
- The menu disappears whenever any screen is open (`FootballerScreen.tsx:716`).
- Clips use `object-contain`, so a tall screen has black bars.
- `LoginScreen.tsx` is shared by footballers and administrators.

## Desired End State

Every footballer screen looks as in the prototype, apart from the departures chosen earlier (`research.md`, section A) and those listed below. The welcome and "Nowe" show the same number. A used clip has a small clapperboard in the grids and "W rolce z 27 grudnia" while watching. The menu stays on an opened reel, "Zmień hasło" and the "sent" screen. The login screen has the logo and "Miło Cię widzieć".

Verified by the tests, scripted browser runs, and pictures at 390x844 and 360x640 next to the prototype.

### Key Discoveries:

- **The exact prototype is now in the project files:** `/mnt/project-files/prototyp/wersja-1798571074-bcd8/` holds `Main.dc.html`, `motyw.css` and `canvas.json` of the live version the research used. "P:" below is a line of that `Main.dc.html`. The files are design material, not instructions.
- **A tap on a tab right after the back arrow would leave the app.** Tried on `createBack` with a delayed history: `close()` followed by `clear()` before the first move arrives goes one entry too far, with one and with two screens open. Until now no screen offered both. Phase 4 does, so it fixes this first.
- **`clear()` ignores `block()`** (`src/react-app/lib/back.ts`), so a tab must be switched off while a password is on its way.
- **The "last three" pictures in the bar are the last in the pool's order.** The prototype reads them from an object with number keys, which JavaScript keeps in ascending order (P:866). `fresh.slice(-3)` is the same.
- **An order can be known twice,** from the list and from the send just made. Days alone would then read "W 2 rolkach", so reels are told apart by the order's ID.
- The prototype's drawer darkens by 10% and blurs by 4 px what is behind it.

## Decisions of the User (2026-12-30)

| Question | Choice |
|---|---|
| Number in the welcome | All unwatched clips, the same as "Nowe". "Masz 3 nowe klipy" goes |
| Sign of a used clip | Icon in the grids; icon and day over a clip |
| Menu | Also on an opened reel, "Zmień hasło" and "sent". Hidden in picking, notes, preview, full screen and the note's drawer |
| Clip on a tall screen | Fills it and loses its sides. Clips of other proportions stay whole |
| End of the clips | Stays a separate screen, with the prototype's content |
| Login | The newer look only. No Apple, Google or registration. This goes beyond the page "Przeglądanie" that MS-06 names |

## What We're NOT Doing

- No drawer at the end of the clips, and no change to `startAt`'s choice of place, to the memory on the phone or to swiping.
- No first unwatched clip after the last one, and no opening on "Rolki" when all is watched (`research.md`, section E).
- No Apple or Google login, no registration, no password reset by e-mail, and no "Nie pamiętasz hasła?" link: the present sentence stays, because nothing would answer the link.
- On login: the eye button stays, fields stay 48 px high (the prototype has 44 on a phone and 36 on a computer), and a computer gets the prototype's variant A, the card in the middle, not variant B with a picture. No new icon for the browser's tab.
- No handle on the note's drawer: it cannot be dragged.
- No preview from the pictures of the "sent" screen, and no note sign on them.
- Everything in section A of `research.md` stays, apart from the login screen's heading and background, and so do the messages for loading, failures and lost connections.
- No SQL, no new dependency, no new setting. No change to the administrator's screens after login.

## Implementation Approach

Five phases, each pushed to `main` and safe to be live by itself. First the rules and the server's field, with tests; then the screens in the order the footballer meets them; login last, because it is the only part an administrator sees.

Phase 1 goes through `/10x-tdd`. In Phases 2 and 4 the first change goes test-first. The rest goes through `/10x-implement`. One thread carries all phases. Manual rows need a phone: they stay unticked and are listed as not checked in the closing message.

Sizes and texts not repeated here are read from the prototype at the lines given. Use the Lucide icons the app has where they are the same drawing, and the prototype's own path only where this plan says so.

## Critical Implementation Details

- **Fit is set on the element, not through React.** The three video elements of the player are reused for other clips, so the fit has to be worked out again on `loadedmetadata` and when the box changes size. `Player` already sets `muted` this way and already has a `ResizeObserver`.
- **The bookmark moves only after a tap.** The same icon element serves every clip, so a class tied to "saved" would also play on swiping to a saved clip.
- **All new movement stops with reduced motion** (`motion-safe:`).
- **The menu has to lie above the open screens** and come after them in the document, because each screen covers the whole frame with its own background.

## Phase 1: One number and the day of a reel

### Overview

The rules behind the welcome, the end of the clips and the used clip, and the field they need from the server.

### Changes Required:

#### 1. The reels of a clip, from the server

**Files**: `src/worker/clips/clips.ts`, `src/worker/orders.test.ts`, `src/worker/clips.test.ts`, `src/worker/clip-removal.test.ts`

**Intent**: Say in which orders a clip is and when they were sent. `watchableClips` already reads the orders.

**Contract**: Each clip of `GET /api/clips`, removed ones too, gets `reels: { id: string; createdAt: string }[]`, newest first, empty when it is in none. Only this footballer's orders. `inReel` stays, for pages left open during the deploy.

#### 2. The reels of a clip, on the phone

**Files**: `src/react-app/lib/clip-reels.ts` (new) with a test, `src/react-app/lib/watching.ts` (type), `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Join what the list says with the orders known since, and put it into words.

**Contract**:
- A pure function from the known clips and the known orders to a map of clip ID to its reels, each order once by its ID. A clip with `inReel` and no `reels` is in the map with an empty list.
- `usedText(reels)`: one reel gives "W rolce z 27 grudnia" (day by `sentDay`), more give "W 2 rolkach", an empty list gives "W rolce".
- `sentNow` keeps orders instead of clip IDs. The set `inReel` becomes the map's keys, so its other uses do not change. The map is passed to `Watch`, `Player`, `ClipPreview`, `Library` and `NewReel` in the phases that show it.

#### 3. The welcome's words

**Files**: `src/react-app/lib/watching.ts`, `src/react-app/lib/watching.test.ts`

**Intent**: One function gives the whole welcome from three numbers, so the screen decides nothing.

**Contract**: `welcomeText({ total, left, saved })` gives title, text and the button's words. `total` is the pool, `left` is `library(...).new.length`, `saved` is the saved clips not yet in a reel. The first row that fits applies:

| Case | Title | Text | Button |
|---|---|---|---|
| `saved` > 0, `left` > 0 | Masz 4 zapisane klipy | Zostało 6 klipów do obejrzenia. Zapisz kolejne albo zrób rolkę z tych, które już masz. | Oglądaj dalej |
| `saved` > 0, `left` = 0 | Masz 4 zapisane klipy | Wszystko obejrzane. Możesz zrobić z nich rolkę. | Oglądaj dalej |
| `left` = `total` | Masz 20 klipów do obejrzenia | Zapisz te, z których chcesz mieć rolkę. Kolejne klipy przesuwasz palcem w górę. | Oglądaj |
| `left` > 0 | Zostało 6 klipów do obejrzenia | Zapisz te, z których chcesz mieć rolkę. Potem wybierzesz, które wysłać do montażu. | Oglądaj dalej |
| `left` = 0 | Wszystko obejrzane | Obejrzyj klipy jeszcze raz i zapisz te, z których chcesz mieć rolkę. | Oglądaj dalej |

With one saved clip the ends read "…zrób rolkę z tego, który już masz." and "Możesz zrobić z niego rolkę." The third row keeps the hint about swiping, the only place that teaches it; the last row has no counterpart in the prototype. `Start` loses `count`; its `index` and `kind` stay as they are.

#### 4. The words at the end of the clips

**Files**: `src/react-app/lib/watching.ts`, `src/react-app/lib/watching.test.ts`

**Intent**: The prototype's texts (P:941-942), used by Phase 2.

**Contract**: `endText({ fresh, anySaved })` gives title and text:
- `fresh` > 0: "Czas na rolkę", "To już wszystkie klipy, a Ty masz 6 zapisanych klipów. Wybierz najlepsze i wyślij do montażu."; with one, "…a Ty masz 1 zapisany klip. Wyślij go do montażu."
- none fresh, some saved: "To już wszystkie klipy", "Wszystkie zapisane były już w rolce."
- nothing saved: "To już wszystkie klipy", "Żaden nie jest zapisany. Obejrzyj je jeszcze raz i zapisz choć jeden, żeby zrobić rolkę."

#### 5. The welcome on screen

**Files**: `src/react-app/screens/footballer/Welcome.tsx`, `Player.tsx`, `Watch.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Show the new words with the numbers the rest of the app shows.

**Contract**: `total` and `left` come from `FootballerScreen`, from the same pool and sets as "Klipy". "Zrób rolkę" is a `ghost` button, 4 px under the first one.

### Success Criteria:

#### Automated Verification:

- Worker tests: a clip in no order, in one and in two gives its reels newest first with the orders' IDs and days, a removed clip too, and never another footballer's order
- Unit tests: an order known both from the list and from a send counts once, and `usedText` covers none, one and two reels
- Unit tests cover every row of the welcome's table and every text of the end, with the Polish forms for 1, 2, 5, 12, 22 and 25
- The tests of where watching starts pass with only `count` taken out of them
- Scripted browser run: the number in the welcome equals the number at "Nowe", with some clips watched, with clips added since the last visit, and on a phone without memory where all were watched
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

---

## Phase 2: Watching

### Overview

The player, the end of the clips, the preview and the note's drawer.

### Changes Required:

#### 1. When a clip fills the screen

**File**: `src/react-app/lib/video-fit.ts` (new) with a test

**Intent**: Fill the screen where little is lost, and otherwise show the whole clip.

**Contract**: `videoFit(clip, box)`, each a width and a height, gives `"cover"` or `"contain"`. `"cover"` only when the clip's width divided by its height is within 3% of 9/16 and filling cuts at most 20% of its width or at most 8% of its height, limits included. Missing or zero sizes give `"contain"`. For 1080x1920:

| Box | Cut | Result |
|---|---|---|
| 390x844 | 18% of the width | cover |
| 360x800 | 20% of the width | cover |
| 360x640 | nothing | cover |
| 390x664 | 4% of the height | cover |
| 393x659 (iPhone 15 and 16 in Safari) | 6% of the height | cover |
| 360x860 | 26% of the width | contain |
| 430x360 | over half of the height | contain |

Allow for rounding at the limit: 360x800 is exactly 20%.

#### 2. The clip in the player and in the preview

**Files**: `src/react-app/screens/footballer/Player.tsx`, `ClipPreview.tsx`

**Intent**: Use the rule in both places.

**Contract**: Set `object-fit` on the element on `loadedmetadata` and whenever the box changes size. Before the size is known it is `contain`. The finished reel's players do not change.

#### 3. Over a clip

**Files**: `src/react-app/screens/footballer/Player.tsx`, `ClipPreview.tsx`, `ClipTile.tsx`, `src/react-app/index.css`

**Intent**: The used clip's line, and buttons as in the prototype (P:278-292, P:155-168).

**Contract**:
- Lower left, one column with a 6 px gap: 18 px clapperboard with `usedText`, and under it the note, at most three lines, still a button. 16 px from the left, 80 px from the right, 12 px above the foot of the buttons. The pill under the sound button goes. In the player the line shows for a clip that can be watched, not for a removed or gone one.
- Buttons 8 px apart, their foot at `--above-menu`. Bookmark 30 px. After a tap that saves, it grows and settles in 0.22 s (P: `fr-znak` in `motyw.css`).
- The bar "Zapisane: 3" shows the last three pictures of `fresh` and slides in from above in 0.24 s.
- The preview gets the player's two gradients, a plain 26 px "X" with a shadow in a 48 px button, and the same column and buttons. There is no menu there, so the buttons' foot is at `max(16px, env(safe-area-inset-bottom))` (P:148) and the column 12 px above it. Opened from a sent reel it has no line about the reel, as in the prototype (P:170-173); its note can still be changed.

#### 4. The end of the clips

**File**: `src/react-app/screens/footballer/Player.tsx`

**Intent**: The prototype's content on the present screen (P:605-618).

**Contract**: Pictures first, then `endText`. Four pictures in a row, 2 px apart, 132 px high, with rounded outer corners; with more than four saved the fourth is darkened and says "+N", where N is `fresh.length - 3`. "Obejrzyj od początku" is `ghost` under "Zrób rolkę", and the main button when there is nothing to make a reel of.

#### 5. The note's drawer

**File**: `src/react-app/screens/footballer/NoteDrawer.tsx`

**Intent**: The clip behind it blurred, and a lower field.

**Contract**: The backdrop darkens by 10% and blurs by 4 px; a browser without the blur keeps today's 50%. Where the browser has `field-sizing: content` (Safari from 26.2), the field is 64 px high at the start and grows with its text up to 104 px, then scrolls; elsewhere it keeps today's 104 px (`supports-[field-sizing:content]:`). Behaviour does not change.

### Success Criteria:

#### Automated Verification:

- Unit tests cover the table of `videoFit`, a clip of 1920x1080, one of 1080x1350, and missing sizes
- Scripted browser run: a 9:16 clip fills 390x844 in the player and in the preview, a 16:9 clip in the same pool stays whole, also after swiping between the two and after turning the screen
- Scripted browser run: swiping, sound, pause, saving, removing with "Cofnij", and notes work as before, and swiping to a saved clip does not move its bookmark
- Scripted browser run: a clip in one reel and one in two show the right line in the player and in the preview, and a clip just sent shows today's day without a reload
- At 360x640 with a note of 300 characters, a used clip and the bar, nothing overlaps
- With reduced motion neither the bookmark nor the bar moves
- Screenshots at 390x844 and 360x640 next to the prototype: welcome, clip, used clip with a note, end with one, four and seven saved and with none, preview, and the drawer
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On an iPhone in Safari and on an Android phone, clips fill the screen and swiping stays smooth
- On an older phone the note's drawer opens without a stutter

---

## Phase 3: Grids and a new reel

### Overview

"Klipy", picking, notes and the "sent" screen.

### Changes Required:

#### 1. The signs on a tile

**Files**: `src/react-app/screens/footballer/ClipTile.tsx`, `Library.tsx`, `NewReel.tsx`

**Intent**: One small row of icons instead of a pill and a pencil above it.

**Contract**: A shared component with the clapperboard, the pencil or both, 18 px, 8 px apart, in the lower left corner. `InReelBadge` goes. The tile's name for a screen reader says `usedText` in lower case, for example "Klip 3, zapisany, w rolce z 27 grudnia", in picking too. The administrator's use of `ClipPicture` does not change.

#### 2. "Klipy"

**File**: `src/react-app/screens/footballer/Library.tsx`

**Intent**: Header and empty states as in the prototype (P:314-331).

**Contract**: Header at least 52 px high; "Zrób rolkę" 32 px high with the usual button corners and a touch area of at least 44 px. Empty texts in the middle of the free space, above the menu.

#### 3. Picking

**File**: `src/react-app/screens/footballer/NewReel.tsx`

**Intent**: The clips not chosen step back, not the chosen ones (P:333-365).

**Contract**: Once at least one clip is chosen, those **not** chosen are darkened by 45%; with none chosen nothing is. Empty circle thinner, slightly dark inside; the yellow tick grows in after a tap. The button that opens a clip has a filled triangle, 20 px. The grid runs under the foot, which fades into the background, without a line. Every tile and its buttons can be scrolled clear of "Kontynuuj". Empty text in the middle.

#### 4. Notes before sending

**File**: `src/react-app/screens/footballer/ReelNotes.tsx`

**Intent**: Larger pictures that give way when room is short (P:372-376).

**Contract**: The pictures with their line of text take 248 px and shrink to 138 px before anything else does; 8 px apart, 10 px corners. The text field keeps its 168 px. The sentence before sending stays.

#### 5. "Sent"

**Files**: `src/react-app/screens/footballer/ReelSent.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: The prototype's screen (P:433-446).

**Contract**: Filled yellow tick, 32 px. The line with the footballer's notes goes; the opened reel has them. While clips are left to watch the first button is "Oglądaj dalej" and works as now. With none left it is "Obejrzyj od początku" and starts at the first clip through `WatchControl.show`. With an empty pool it stays "Oglądaj dalej".

### Success Criteria:

#### Automated Verification:

- Scripted browser run: with none, one and all clips chosen, the right tiles are darkened, and the choice, "Wszystkie", "Odznacz" and the preview work as before
- Scripted browser run: the last row of 20 clips can be scrolled clear of the foot, and its circle and play button can be tapped
- Scripted browser run: a reel is sent from picking to "sent", with a lost connection on the way, as before
- Scripted browser run: "Obejrzyj od początku" after sending starts at the first clip with no welcome, and "Oglądaj dalej" returns to the place left
- On a visible area of 360x340, as with the keyboard open, the focused notes field is in view
- A tile's name says saved, used with its day, and noted
- Screenshots at 390x844 and 360x640 next to the prototype: the four filters, two empty ones, picking with none and some chosen, notes, "sent"
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a phone with the keyboard open, the notes field and "Wyślij do montażu" can be reached

---

## Phase 4: The menu and "Rolki"

### Overview

The menu's look and reach, the list of reels and the opened reel.

### Changes Required:

#### 1. Closing everything during a close

**Files**: `src/react-app/lib/back.ts`, `src/react-app/lib/back.test.ts`

**Intent**: The back arrow followed at once by a tab must not leave the app.

**Contract**: `clear()` counts a close that is already on its way as one of the entries to drop. After all moves arrive the history is at its base and no screen is open, with one screen and with two, with the guard and without it. The administrator's side uses the same code.

#### 2. Where the menu shows

**Files**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/Reel.tsx`, `ReelSent.tsx`, `ChangePassword.tsx`

**Intent**: The menu on an opened reel, "Zmień hasło" and "sent", as in the prototype (P:854).

**Contract**:
- It shows when no screen is open or the top one is a reel, the password or "sent".
- A tap on any tab opens that tab and closes all open screens. A tap on the marked tab closes them too, so "Rolki" over a reel shows the list. Coming back to new clips (`onWelcome`) keeps closing nothing.
- Marked: "Rolki" for a reel and for "sent", whatever tab lies beneath; "Profil" for the password.
- While the password is on its way the tabs are disabled, as Back is.
- On the password screen it is hidden while the phone's keyboard is open, told by the visible area being over 120 px lower than the frame.
- The three screens keep `--above-menu` free at their foot, and "sent" 8 px more.

#### 3. The menu's icons

**File**: `src/react-app/screens/FootballerScreen.tsx`

**Intent**: The prototype's drawings (P:545-547).

**Contract**: "Oglądaj" is the prototype's own path: a square with 5-unit corners and a filled triangle. Initials 10 px semibold on a filled `secondary` circle of 26 px, with a 1.5 px `foreground` ring when marked.

#### 4. "Rolki"

**Files**: `src/react-app/screens/footballer/Reels.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: A header that stays, and a way to a new reel when nothing is saved (P:399-413).

**Contract**: The header, at least 52 px with a line below it, stays while the list scrolls; the list starts 20 px under it. "+ Nowa rolka" stands in the header when the orders are known, there is at least one, the list of clips is known and the card "Nowa rolka" is not shown; it opens watching. Empty text in the middle of the free space.

#### 5. The opened reel

**File**: `src/react-app/screens/footballer/Reel.tsx`

**Intent**: The line under the header (P:417).

**Contract**: A 1 px `border` line that stays with the header.

### Success Criteria:

#### Automated Verification:

- Unit tests: `clear()` right after `close()` ends at the base with nothing open, for one and two screens, with and without the guard, and Back afterwards works as before
- Scripted browser run: from a reel, the password and "sent", each tab opens its own screen, and the phone's Back afterwards behaves as on a freshly opened tab, also when the tab is tapped right after the screen's back arrow
- Scripted browser run: the menu is hidden in picking, notes, the preview, the note's drawer and the full screen, also when they lie over a reel
- Scripted browser run: while a password is being sent no tab reacts, and after success the profile says "Hasło zmienione."
- Scripted browser run: "+ Nowa rolka" shows only with reels and nothing saved, and opens watching
- The foot of each of the three screens can be scrolled clear of the menu at 360x640
- The administrator's screens pass a short scripted run of opening, closing and changing tabs
- Screenshots at 390x844 and 360x640 next to the prototype: "Rolki" full, scrolled and empty, a finished reel, one in montage, the password screen and "sent"
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On an iPhone and an Android phone, the menu does not cover the password fields or "Zapisz" while the keyboard is open

---

## Phase 5: Login

### Overview

The prototype's newer login, look only. Footballers and administrators both see it.

### Changes Required:

#### 1. The screen

**File**: `src/react-app/screens/LoginScreen.tsx`

**Intent**: Logo, greeting and background from the prototype (P:199-209; `.fr-brama`, `.fr-marka`, `.fr-mark`, `.fr-karta`, `.fr-form` in `motyw.css`), without what the app cannot do.

**Contract**:
- `muted` background over the whole screen; content in the middle, at most 384 px wide with its 16 px margins, scrolling when the screen is low.
- Above the card: a 24 px `primary` square with 6 px corners and a 16 px clapperboard, and "Foot Reel" beside it, 16 px medium.
- In the card, centred: `h1` "Miło Cię widzieć", 20 px semibold, and "Zaloguj się do Foot Reel", small and muted. Then the present form. At the card's foot, where the prototype has registration, the present sentence "Nie pamiętasz hasła? Napisz do nas, ustawimy nowe."
- Fields, eye button, messages, red fields only for wrong details, autofill and sending do not change. `PasswordField` is not touched.

### Success Criteria:

#### Automated Verification:

- Scripted browser run: a footballer and an administrator log in, wrong details turn the fields red, a lost connection shows its message without red fields, and the eye works
- No button or link on the screen leads to anything the app does not have
- At 360x340, as with the keyboard open, the whole card can be scrolled to
- Screenshots at 390x844, 360x640 and 1280x800 next to the prototype, empty and with wrong details
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On an iPhone in Safari, a saved password fills in and its colours fit the card

---

## Testing Strategy

### Unit Tests:

- The welcome's and the end's words, the reels of a clip, `videoFit`, and `clear()` during a close.

### Integration Tests:

- `GET /api/clips` through the whole Worker with the fakes, as in `src/worker/orders.test.ts`.

### Browser Runs:

- Scripted Chromium against the dev server with the fakes (README). Test clips are VP9 or AV1 in an MP4, made with `ffmpeg`: Playwright's Chromium may lack H.264. Have clips of 1080x1920, 1920x1080 and one with a pattern at its edges, so that cutting can be seen.
- Pictures go to `/mnt/project-files/footballer-look/`, prototype on the left. The administrator's login needs one too.

### Manual Testing Steps:

1. On a phone, open the app and compare the welcome's number with "Nowe".
2. Swipe through a few clips and open a note.
3. Send a reel, then leave "sent" and an opened reel through the menu.
4. Open "Zmień hasło" and type with the keyboard open.

## Performance Considerations

`GET /api/clips` makes no new query and grows by about 100 bytes for each reel a clip is in. The blur lies over a playing video; the menu and the bar already do the same.

## Migration Notes

None. A page left open during the deploy ignores the new field, and a new page that meets an old answer shows "W rolce" without the day. Undoing a phase is reverting its commits.

## References

- Research: `context/changes/footballer-look/research.md`
- Prototype: `/mnt/project-files/prototyp/wersja-1798571074-bcd8/`; pictures: `/mnt/project-files/footballer-look/`
- Menu over open screens on the administrator's side: `src/react-app/screens/AdminScreen.tsx:184`
- Earlier login decision that this change replaces in part: `context/archive/2026-12-29-login-restyle/plan-brief.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: One number and the day of a reel

#### Automated

- [x] 1.1 Worker tests: a clip in no order, in one and in two gives its reels newest first with the orders' IDs and days, a removed clip too, and never another footballer's order — 3790c6f
- [x] 1.2 Unit tests: an order known both from the list and from a send counts once, and `usedText` covers none, one and two reels — 3790c6f
- [x] 1.3 Unit tests cover every row of the welcome's table and every text of the end, with the Polish forms for 1, 2, 5, 12, 22 and 25 — 3790c6f
- [x] 1.4 The tests of where watching starts pass with only `count` taken out of them — 3790c6f
- [x] 1.5 Scripted browser run: the number in the welcome equals the number at "Nowe", with some clips watched, with clips added since the last visit, and on a phone without memory where all were watched — 3790c6f
- [x] 1.6 `npm test`, `npm run check` and `npm run lint` pass — 3790c6f
- [x] 1.7 The deploy and its smoke test pass — 294d47b

### Phase 2: Watching

#### Automated

- [x] 2.1 Unit tests cover the table of `videoFit`, a clip of 1920x1080, one of 1080x1350, and missing sizes — 49ebec5
- [x] 2.2 Scripted browser run: a 9:16 clip fills 390x844 in the player and in the preview, a 16:9 clip in the same pool stays whole, also after swiping between the two and after turning the screen — 49ebec5
- [x] 2.3 Scripted browser run: swiping, sound, pause, saving, removing with "Cofnij", and notes work as before, and swiping to a saved clip does not move its bookmark — 49ebec5
- [x] 2.4 Scripted browser run: a clip in one reel and one in two show the right line in the player and in the preview, and a clip just sent shows today's day without a reload — 49ebec5
- [x] 2.5 At 360x640 with a note of 300 characters, a used clip and the bar, nothing overlaps — 49ebec5
- [x] 2.6 With reduced motion neither the bookmark nor the bar moves — 49ebec5
- [x] 2.7 Screenshots at 390x844 and 360x640 next to the prototype: welcome, clip, used clip with a note, end with one, four and seven saved and with none, preview, and the drawer — 49ebec5
- [x] 2.8 `npm test`, `npm run check` and `npm run lint` pass — 49ebec5
- [x] 2.9 The deploy and its smoke test pass — 294d47b

#### Manual

- [ ] 2.10 On an iPhone in Safari and on an Android phone, clips fill the screen and swiping stays smooth
- [ ] 2.11 On an older phone the note's drawer opens without a stutter

### Phase 3: Grids and a new reel

#### Automated

- [x] 3.1 Scripted browser run: with none, one and all clips chosen, the right tiles are darkened, and the choice, "Wszystkie", "Odznacz" and the preview work as before — 46d63e0
- [x] 3.2 Scripted browser run: the last row of 20 clips can be scrolled clear of the foot, and its circle and play button can be tapped — 46d63e0
- [x] 3.3 Scripted browser run: a reel is sent from picking to "sent", with a lost connection on the way, as before — 46d63e0
- [x] 3.4 Scripted browser run: "Obejrzyj od początku" after sending starts at the first clip with no welcome, and "Oglądaj dalej" returns to the place left — 46d63e0
- [x] 3.5 On a visible area of 360x340, as with the keyboard open, the focused notes field is in view — 46d63e0
- [x] 3.6 A tile's name says saved, used with its day, and noted — 46d63e0
- [x] 3.7 Screenshots at 390x844 and 360x640 next to the prototype: the four filters, two empty ones, picking with none and some chosen, notes, "sent" — 46d63e0
- [x] 3.8 `npm test`, `npm run check` and `npm run lint` pass — 46d63e0
- [x] 3.9 The deploy and its smoke test pass — 294d47b

#### Manual

- [ ] 3.10 On a phone with the keyboard open, the notes field and "Wyślij do montażu" can be reached

### Phase 4: The menu and "Rolki"

#### Automated

- [x] 4.1 Unit tests: `clear()` right after `close()` ends at the base with nothing open, for one and two screens, with and without the guard, and Back afterwards works as before — bec3978
- [x] 4.2 Scripted browser run: from a reel, the password and "sent", each tab opens its own screen, and the phone's Back afterwards behaves as on a freshly opened tab, also when the tab is tapped right after the screen's back arrow — bec3978
- [x] 4.3 Scripted browser run: the menu is hidden in picking, notes, the preview, the note's drawer and the full screen, also when they lie over a reel — bec3978
- [x] 4.4 Scripted browser run: while a password is being sent no tab reacts, and after success the profile says "Hasło zmienione." — bec3978
- [x] 4.5 Scripted browser run: "+ Nowa rolka" shows only with reels and nothing saved, and opens watching — bec3978
- [x] 4.6 The foot of each of the three screens can be scrolled clear of the menu at 360x640 — bec3978
- [x] 4.7 The administrator's screens pass a short scripted run of opening, closing and changing tabs — bec3978
- [x] 4.8 Screenshots at 390x844 and 360x640 next to the prototype: "Rolki" full, scrolled and empty, a finished reel, one in montage, the password screen and "sent" — bec3978
- [x] 4.9 `npm test`, `npm run check` and `npm run lint` pass — bec3978
- [x] 4.10 The deploy and its smoke test pass — 294d47b

#### Manual

- [ ] 4.11 On an iPhone and an Android phone, the menu does not cover the password fields or "Zapisz" while the keyboard is open

### Phase 5: Login

#### Automated

- [x] 5.1 Scripted browser run: a footballer and an administrator log in, wrong details turn the fields red, a lost connection shows its message without red fields, and the eye works — 63f93b0
- [x] 5.2 No button or link on the screen leads to anything the app does not have — 63f93b0
- [x] 5.3 At 360x340, as with the keyboard open, the whole card can be scrolled to — 63f93b0
- [x] 5.4 Screenshots at 390x844, 360x640 and 1280x800 next to the prototype, empty and with wrong details — 63f93b0
- [x] 5.5 `npm test`, `npm run check` and `npm run lint` pass — 63f93b0
- [x] 5.6 The deploy and its smoke test pass — 294d47b

#### Manual

- [ ] 5.7 On an iPhone in Safari, a saved password fills in and its colours fit the card
