---
date: 2026-12-30T10:58:01+00:00
researcher: Claude (Opus 5.6)
git_commit: 30d5154e7e9fd136fe69552e425cd97b1ea9f30c
branch: claude/project-thread-2p1hz1 (at main)
repository: foot-reel-web-app
topic: "clip-library: a \"Klipy\" screen with new, saved and already used clips"
tags: [research, footballer, clips, watching, localstorage, itp, menu]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude (Opus 5.6)
---

# Research: the "Klipy" screen

## Research question

S-11 / MS-07: the footballer sees their clips on a "Klipy" screen, split into new, saved and in reels, and can tell that a clip
was already used. What does the user's prototype show, what does the app already know about each clip, what is missing, and how
does the screen join the menu without slowing down watching and choosing?

Nothing here was tested on a real phone. "Measured" means desktop Chromium with the app's own font. Design facts come from the
user's prototype at version `1798571074-bcd8` (https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV, page "Przeglądanie"), which is
newer than the copies in the project files. The "Klipy" screen's texts and logic are the same in it and in the newest copy,
`prototyp/order-review/`. The older copies, `oglądanie/` and `send-selection/`, have only two groups (new and watched) and should
not be followed for this screen.

## Summary

1. **"Saved" and "in reels" are ready.** `GET /api/clips` gives `marked` and `inReel` for each clip, and the footballer's screen
   already keeps both current between lists. They need no change to the API or the database.
2. **"New" does not exist yet in the prototype's sense.** There a clip is new until it is watched. The app keeps no record of
   watched clips: one tap on "Oglądaj" makes the *whole pool* count as seen. Reusing that would empty "Nowe" on the first tap.
   This is the one real gap of the slice.
3. **Recommended: keep watched clips on the server**, in a small table like `clip_marks`. Kept only on the phone, the record
   disappears in Safari after 7 days without a tap on the site, and a footballer who comes back after a match would see old
   clips as new. The cost is one SQL file that the user runs by hand before the code goes live.
4. **Saved and used overlap in the app, but not in the prototype.** There, sending un-saves a clip; in the app it stays saved, by
   the user's decision. The plan has to say whether "Zapisane" includes clips already in a reel.
5. **Tapping a tile starts watching at that clip.** The watching screen owns its list and has no way to be told where to start,
   so it needs one new command. This is the most delicate part of the code.
6. **The layout fits.** Four icons in the menu and four filters fit at 360 px, also with three-digit counts.

## Findings

### What the prototype shows

- **Menu**, four icons without words: "Oglądaj", "Klipy" (a 3 by 3 grid), "Rolki", "Profil".
- **Header**: "Klipy" and, when there is any clip, a small button "Zrób rolkę", which opens picking.
- **Filters**: "Nowe 12", "Zapisane 4", "W rolkach 5", "Wszystkie" (no count). "Nowe" is chosen at first, and the choice is
  remembered while the app is open.
- **Grid**: three columns, 9:16 tiles, 2 px apart. A saved clip has the yellow bookmark in the upper right corner, a used one a
  clapperboard icon in the lower left. A note icon beside it belongs to S-12.
- **Tapping a tile** goes to "Oglądaj" at that clip, without the welcome, with the *whole* pool around it, not only the filter.
- **Its rules**: new = not watched; saved = has the bookmark; in reels = in any sent order; all = the pool in its order.
- **Watched** is set for a clip on swiping forward from it, on saving it, and on sending it in an order. Swiping back does not
  set it.
- **Empty states**:

  | Filter | Title | Text | Action |
  |---|---|---|---|
  | no clips at all | Nie ma jeszcze Twoich klipów | Pojawią się tutaj po wgraniu. | none |
  | Nowe | Nie ma nowych klipów | Wszystko już obejrzane. Kolejne pojawią się tutaj po wgraniu. | Pokaż wszystkie |
  | Zapisane | Nie masz zapisanych klipów | Zapisz najlepsze podczas oglądania, a potem zrób z nich rolkę. | Oglądaj klipy |
  | W rolkach | Nic jeszcze nie poszło do rolki | Klipy wysłane do montażu znajdziesz tutaj. Możesz użyć ich ponownie. | Oglądaj klipy |

The prototype also names the reel in the tile's label ("w rolce z 27 grudnia", or "w 2 rolkach"). The app's list of clips has
only yes or no. The dates are in `GET /api/orders`, which is fetched when "Rolki" opens. MS-07 does not need the date.

### What the app knows about a clip

| Group | Source today | Kept current on the phone | Missing |
|---|---|---|---|
| Saved | `clip_marks`, as `marked` | `saved`, with taps not yet confirmed (`lib/marks.ts`) | nothing |
| In reels | `orders.clip_ids`, as `inReel` (`src/worker/clips/clips.ts:206-214`) | `inReel`, with orders just sent (`FootballerScreen.tsx:185-188`) | nothing |
| All | `listClips`, newest batch first, by name in it | `pool` (`FootballerScreen.tsx:183`) | nothing |
| New | none | `Memory.ids`: the pool at the last "Oglądaj" (`lib/watching.ts:15`) | a record of watched clips |

`FootballerScreen` holds all of these in one place and passes them to the "Rolki" tab in the same way, so the new screen needs no
request of its own for them.

### "New": two meanings

- In the app, a clip is new when it was not in the pool at the last "Oglądaj" or "Obejrzyj od początku" on this phone
  (`Watch.tsx:265-275`, `watching.ts:45-51`). This decides where watching starts and the welcome "Masz 3 nowe klipy".
- "No list of which clips were watched" was an explicit limit of S-03 (archived `swipe-browsing/plan.md:40`).

| Way | For | Against |
|---|---|---|
| A. Reuse `Memory.ids` | no new data | "Nowe" is empty right after the first "Oglądaj", while the text says everything was watched. Does not do what the prototype shows |
| B. Watched clips in `localStorage` | no database change; least work | Safari deletes script-written storage after 7 days without a tap, click or key on the site; scrolling does not count, and an app added to the Home Screen is exempt [itp]. Another phone starts from nothing |
| **C. Watched clips on the server** | lasts, and is the same on each phone | a table, a route, a queue for sending, and SQL run by hand |

**Recommended: C.** The footballer comes back after a match, so a week without a tap is ordinary use, and B fails exactly when
new clips arrive: they would be lost among old ones shown as new. The same reasoning put saved clips on the server in S-04
(archived `send-selection/research.md:25`, `:75`).

With B or C, count a clip as watched also when it is saved or in a reel, as the prototype does. This follows from data already
there and needs no write.

What C touches, all with a pattern to follow:

- `sql/004-…sql`: footballer, clip and time, keyed and cascading like `clip_marks` (`sql/002-marks-orders.sql`). A deleted clip
  then takes its record along.
- `src/worker/clips/table.ts` (beside `createMarksTable`), `watchableClips` (one more list, one more field), one route in
  `src/worker/routes/clips.ts`.
- `test/fake-tables.ts:34`, and the storage check, which probes the existing tables.
- **Order of going live:** `watchableClips` fails the whole answer when any of its lists cannot be read. If the new list follows
  that rule and the code is live before the table, the footballer gets no clips at all. So the SQL runs first, as for S-07, or
  this one list is allowed to fail and then nothing counts as new.
- Sending: a view is worth less than a saved clip. It must not show "Zapiszemy, gdy wróci internet", and it should not delay a
  bookmark or an order in the queue of `lib/marks.ts`, which sends one request at a time.

The roadmap says no real footballer has an account yet (`roadmap.md`, Milestone History), so no old records need moving.

**The two meanings stay side by side.** After C, the welcome may say "Masz 3 nowe klipy" (arrived since the last "Oglądaj") while
the filter says "Nowe 12" (not watched). Recommended: leave the welcome and the starting place alone, because the slice's risk
is slowing down watching, and see S-15 for bringing the words together. The user may prefer otherwise.

### Saved and in reels

- The prototype empties the saved set of the clips that were sent. The app does not: "sent clips stay saved" is the user's
  change of 2026-12-28 (archived `send-selection/plan.md:18`). So in the app one clip can be both.
- Grouping saved clips into new ones and used ones was left for "later, after the user has thought it through in the design"
  (`send-selection/plan.md:55`). The filters above are that design.
- Existing counts: the bar over the clips ("Zapisane: 2"), the dot on "Rolki" and the welcome count only saved clips that are
  not in a reel (`fresh`, `FootballerScreen.tsx:190`). Picking shows every saved clip, used ones with the badge "W rolce".

| "Zapisane" shows | Effect |
|---|---|
| **saved and not in a reel** (recommended) | same number as the bar "Zapisane: 2"; groups do not overlap, as in the prototype; a used clip moves to "W rolkach" and keeps its bookmark there |
| every saved clip | everything with a bookmark in one place, but the number differs from the bar and used clips show twice |

### Starting to watch at a tapped clip

- `Watch` is always mounted under the tabs and owns the list, the place and the welcome. Others reach it through `WatchControl`,
  which has `refresh`, `reload` and `freshen` (`Watch.tsx:55-61`). It needs a fourth command, to show a given clip.
- `takeIn(clips, index, null)` (`Watch.tsx:134`) already does the main part: it sets the place, removes the welcome and moves the
  scroll through `jump` (`Player.tsx:240`). "Obejrzyj od początku" uses it this way.
- What the command has to handle:
  - **Different lists.** The grid would show `latest`, the newest list. `Watch` keeps the order and number of clips it started
    with, and a later fetch only renews links (`relink`). A clip uploaded meanwhile can be in the grid and not in `Watch`. Then
    the newest list has to be taken in.
  - **The welcome not passed yet.** With no memory, the effect at `Watch.tsx:259-263` saves no place, so the command has to call
    `remember`, as `begin` does. That marks the pool as seen for the welcome, as "Oglądaj" does.
  - **The place moves.** Tapping an old clip makes it the place to continue from. The prototype does the same.
  - **Sound.** Clips are muted unless sound was turned on. If the phone refuses sound, the player mutes and goes on
    (`Player.tsx:113-131`).
  - **A clip that is gone.** It leaves the grid with the next list. In the player it already says "Tego klipu już nie ma."
- The full-screen `ClipPreview` is a simpler way, already used in picking, and the phone's Back closes it. But it is a different
  behaviour than the prototype's, has no swiping, and would not count the clip as watched without more code. Recommended:
  watching, as in the prototype.
- The phone's Back does not move between tabs today, only closes screens over them (`lib/back.ts`). After a tap on a tile, Back
  therefore would not return to the grid. The prototype returns through the menu.

### The screen in the frame

- A tab is one more value of `tab` (`FootballerScreen.tsx:111`), one `<section>` like "Rolki" (`:393`) and one menu button. No
  watching code runs because of it: clips pause while another tab covers them (`Player.tsx:92`).
- Tabs other than "Oglądaj" are unmounted when left. The chosen filter has to be kept in `FootballerScreen` to survive, and so
  does the scroll place if coming back from a clip should find the grid as it was.
- Opening the tab should call `freshen()`, as picking does, because links to pictures last 60 minutes and are treated as old
  after 50.
- That does not look for clips uploaded a moment ago. Today new clips arrive on opening the app, or on coming back after 5
  minutes. Fetching on every opening of the tab, as "Rolki" does with orders, would show them sooner.
- Ready to reuse: `ClipPicture` with lazy loading and a plain tile for a missing picture, `InReelBadge` (`ClipTile.tsx`),
  `NoList` for loading and failure, the grid classes of `NewReel.tsx`, and `Grid3x3` in the installed `lucide-react`.
- The app marks a used clip with the words "W rolce", also in picking and in the player; the prototype's grid has an icon.
  Recommended: the app's badge, so that one thing looks the same everywhere, and S-15 can change it in all places at once.
- Pictures are JPEG with a longer side of 640 px at most (`lib/upload-steps.ts:10`), enough for a tile of about 120 px.

Measured widths of the four filters at 14 px, weight 500, with 16 px at the sides:

| Count in each filter | Space between filters at 360 px | At 390 px |
|---|---|---|
| 9 | 21 px | 31 px |
| 40 | 12.5 px | 22.5 px |
| 120 | 4 px | 14 px |

Four menu buttons at 360 px get (360 - 40 - 16) / 4 = 76 px each, above the 44 px that a finger needs.

### Tests

- Vitest covers `src/worker` and `src/react-app/lib`, not screens. The grouping rule (new, saved, used) and what counts as
  watched should therefore be plain functions in `lib/`, written test-first. So can the server part.
- The screen and "watch from this clip" need a scripted Chromium run, as in earlier slices. The repository has no browser test
  suite.

## For the plan

Decisions for the user, each with a recommendation:

1. **Where watched clips are kept.** Recommended: on the server, which means running one SQL file by hand before the release.
2. **What "Zapisane" shows.** Recommended: saved clips that are not in a reel yet.
3. **When a clip counts as watched.** The prototype: on swiping forward from it. Recommended: as soon as it is the clip on screen
   with no welcome over it, so a clip opened from the grid also leaves "Nowe". The effect at `Watch.tsx:259` already runs then.
4. **What "Zrób rolkę" in the header does with nothing saved.** The prototype shows the button whenever there are clips; picking
   already has an empty state for it. Recommended: as in the prototype.

Settled, no question needed: four filters with the prototype's texts, three columns, tapping starts watching in the whole pool,
the menu's order. Out of scope: removing (S-13), notes (S-12), filtering by match, the date of the reel on a tile.

## Open questions

- How the grid scrolls on a real phone with many clips, and whether the sticky parts sit well around the iPhone's safe areas.
  Not checked.
- Whether a video starts at once after a tap on a tile on a real iPhone. The clip is not loaded ahead then, so S-03's finding
  applies: slower without `+faststart` (archived `swipe-browsing/research.md`, Summary 3). Not checked.

## Sources

- [itp] https://webkit.org/tracking-prevention/ (read 2026-12-30, stored copy of 2026-12-29)
- The user's prototype, version `1798571074-bcd8`: `Main.dc.html`, artboards "Klipy, nowe", "Klipy, zapisane", "Klipy, w rolkach"
- Archived changes: `2026-12-28-swipe-browsing`, `2026-12-28-send-selection`
