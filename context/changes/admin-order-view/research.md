---
date: 2026-12-31T10:50:42+00:00
researcher: Claude (Opus 5.6)
git_commit: 4124aa1
branch: main
repository: foot-reel-web-app
topic: "admin-order-view: work on an order and its finished reel as the prototype shows"
tags: [research, admin, orders, reels, layout, drag-and-drop]
status: complete
last_updated: 2026-12-31
last_updated_by: Claude (Opus 5.6)
---

# Research: an order and its finished reel in the administrator's panel

## Research question

S-17 (`change.md`, roadmap MS-03, MS-08): what does the prototype show for one order, on a phone and on a computer; what does today's
code give and lack; and how can a dropped file and the new look come in without weakening the check before a reel is sent?

Method: reading the code at `4124aa1` and the prototype, and one small Chromium script for dropped files (section 4). The app and
the prototype were not rendered. The saved prototype `/mnt/project-files/prototyp/wersja-1798571074-bcd8/` is current: the live
artifact still has version `1798657192-6044`, whose files the research of S-16 found equal to it. `P:` below means a line of its
`Main.dc.html`. Paths without a folder are in `src/react-app/screens/admin/`.

## Summary

1. **No API or SQL change is needed.** `GET /api/admin/orders/:id` already gives everything the screen shows.
2. **Most of the work is layout.** Notes, links, copying, adding, replacing, removing and the check exist. Missing are the two-column
   computer layout, the reel playing in place, the prototype's headings, and dropping a file.
3. **A dropped file must go through the same path as a chosen one**, `chosen()` in `OrderReel.tsx`, which leads to `ReelReview`. Then
   nothing is sent before "Wyślij", exactly as today.
4. **The footballer's reel player can be reused**, after two changes: where it asks for the link, and what it does when refused.
5. **"Podmień rolkę" sits in the top bar on a computer**, but the file input lives deep in the order. This is the one structural change.
6. **The prototype omits seven things the screen does today** (section 5). Recommended: keep them all.

## Findings

### 1. What the prototype shows

**Phone** (P:517-531), from the top:
- Header: "Zamówienie z 28 grudnia", or "Rolka z ..." once there is a reel, with "Wróć do piłkarza".
- A row with initials, name and "4 klipy, godz. 20:14". It leads to the footballer's page, like Back.
- The reel, one of three states: a button "Dodaj gotową rolkę"; "Wgrywanie rolki" with a percentage and a bar; or the reel playing in
  a 9:16 frame of `min(54dvh, 480px)` with a sound button, a tap for the full screen, and "Podmień rolkę" beneath.
- "Uwagi do całej rolki": the text without addresses, then each address as a link without `https://` and `www.`.
- "Klipy do tej rolki": picture (63 by 112 px), file name with a copy sign, "Skopiowano" for 1.5 s, and the note. The whole row of
  the name copies, not only the sign.

**Computer** (P:83-107, `.fr-zam` in `motyw.css`), from 768 px:
- The reel on the left, `min(340px, (100dvh - 112px) * 9/16)` wide, or 240 px below 1024 px, staying in sight while the right side
  scrolls. Without a reel it is a dashed 9:16 field: "Dodaj gotową rolkę", "albo upuść plik tutaj".
- On the right two panels: the notes (only if there are any), and "Klipy do tej rolki" with "4 klipy, godz. 20:14" and clips in columns
  of at least 260 px, pictures 72 by 128 px.
- "Podmień rolkę" is in the top bar, only when there is a reel and none is being uploaded (P:36, `biPodmien` P:920).
- A file can be dropped on the whole reel column, also when a reel is there (`onDrop` on `.fr-zam-film`, P:85), which replaces it.
- No row with the footballer; the path in the bar names them. The path exists since S-16 (`AdminScreen.tsx`, `path`).

The prototype's upload is a simulation: it has no check, failure, cancelling, or refusal of a wrong file (`dodajFilm`, defined at P:781).

### 2. What exists and what differs

| Element | Today | Needed |
|---|---|---|
| Phone header | footballer's name (`AdminOrder.tsx`, `h1`) | "Zamówienie z ..." / "Rolka z ...", then the footballer's row |
| Count and time | large and centred | "4 klipy, godz. 20:14" (`TIME` in `lib/notes.ts` is not exported) |
| Reel | small picture that opens a preview, with "Podmień" and "Usuń" (`OrderReel.tsx`) | plays in place |
| Notes | same parts; links shown with `https://`; an empty paragraph when the notes are only a link | trim the text, shorten the link's text, no empty paragraph |
| Clip's name | a text plus a separate copy button | one button with name and sign |
| Clips' heading | none | "Klipy do tej rolki" |
| Width | 720 px column: the order's layer does not set `wide` (`AdminScreen.tsx`, `layers.push`) | `wide: true` and two columns |
| Dropping | the panel swallows a file dropped outside "Wyślij klipy" (`AdminScreen.tsx`, `takesFiles`) | the reel's column takes it |

**One tree, not two.** The phone's order (reel, notes, clips) equals the computer's columns read left to right, so CSS alone can do both.
Two trees, one hidden, would mount two players and download the reel twice.

### 3. Playing the reel in place

`ReelPlayer` and `ReelFullScreen` (`src/react-app/screens/footballer/`) already do what the prototype shows: muted, repeating, sound
button, full screen, still for reduced motion, a new link when one expires. What has to change:

- **The link's address** is fixed to the footballer's route in `lib/use-reel-video.ts` (two calls to `/api/orders/${orderId}/reel/link`). The
  administrator's is `/api/admin/orders/:id/reel/:reelId/link`. Pass the address in. Behaviour for the footballer must stay the same.
- **A refusal.** The player asks for a link by itself, also after a stall, and on 401 or 403 leaves the screen. In the panel that
  could throw away files not sent yet, against the rule in `lib/fresh.ts` ("only one that was asked for may leave the screen").
  Recommended: in the panel an automatic refusal shows "Nie udało się odtworzyć rolki", and only "Spróbuj ponownie" may leave.
- **Its size.** `frameClass` fixes the phone's height; the computer needs the column's width instead.
- **`covered`** must be true under the check and under any preview, so that two videos never play together.
- **Its key is the reel's ID**, as for the footballer (`FootballerScreen.tsx`, `key={reel.id}`). Then a refresh of the order does not
  restart the reel, and a replacement starts the new one.
- **404** means someone removed or replaced the reel: fetch the order again.

Cost: every opening of a finished order starts downloading the reel (`preload="auto"`), up to 100 MB. The prototype asks for it, and the
footballer's screen does the same.

**Full screen:** the panel's `AdminClipPreview` has the browser's controls, so one can jump within the reel, and shows the file's name. The
prototype has only pause and sound. Recommended: keep `AdminClipPreview`, since checking a reel is easier with a time bar. Its centred window
on a computer is S-20, as decided in S-16.

### 4. Adding and replacing, also by dropping

The path today: `choose()` opens the file window, `chosen(file)` refuses a wrong type, size or name (`problemOf`, `lib/sending.ts:22`),
`onCheck` opens `ReelReview` with "Dla: name", the order's date and "Zastąpi obecną rolkę.", and "Wyślij" is enabled only after the file
shows a picture. `reel.start` runs from nowhere else; "Spróbuj ponownie" repeats a file already checked.

**Measured** in the container's Chromium, with files dropped through the browser's debugging protocol:

| Dropped on the field | What the page gets |
|---|---|
| one `.mp4` | one file, `video/mp4`; the panel's own window listener hears the same drop afterwards |
| two files | both |
| a folder named `folder.mp4` | one "file" of 4096 bytes, type `video/mp4` |
| one file while the screen is `inert` | the field hears nothing; only the window listener does |

What follows:
- The window listener does no harm on the order: `takesFiles` is true only on "Wyślij klipy". It must stay, because it stops the browser from
  opening a file dropped beside the field.
- While the check or a preview is open the order is `inert`, so a second file cannot slip in under it.
- `accept` does not apply to a drop, so `problemOf` is the only filter. It lets such a folder through; `ReelReview` should then find it
  unplayable and keep "Wyślij" disabled. That last step is read from the code, not run.
- Rules the prototype does not give. Recommended:

  | Case | Behaviour |
  |---|---|
  | More than one file | nothing is taken; "Upuść jeden plik." |
  | A reel of this order is on its way, failed or unclear | the drop is ignored; the box already says what to do |
  | A reel of another order is on its way | ignored; "Najpierw dokończ wysyłanie rolki w innym zamówieniu." is already shown |
  | Account no longer a footballer's | no field and no drop, as today (`takes`) |
  | Dragging over the column | the field is highlighted, so it is clear where to drop |

**The button in the bar.** `AdminScreen` builds the bar's action and shows none over an order (`action`), while the input, the refusal text
and the conditions live in `OrderReel`.

| Way | Verdict |
|---|---|
| The order reports whether its reel can be replaced (beside `ready` in `onLoaded`), and `AdminScreen` holds a ref through which the bar opens the order's file window | recommended: one input, one path to the check |
| Move the input and all its rules up to `AdminScreen` | works, but the largest screen grows with rules of one order |
| Keep the button under the reel on a computer too | simplest, but not the prototype |

The file window must open directly in the click, without waiting for anything.

A failed replacement hides the old reel, though the footballer still sees it (`!onTheWay && reel`). Recommended: say so in the box, for
example "Piłkarz dalej widzi poprzednią rolkę."

### 5. What the prototype omits and the screen has

MS-08 names removing a reel and the check, and says in general that what the panel does today is kept. Recommended places:

| Today | Place |
|---|---|
| "Usuń" with its question (`DeleteReelDialog`) | a quiet button under the reel, on both layouts; on the phone beside "Podmień rolkę" |
| The check (`ReelReview`) | unchanged |
| "Pobierz" on each clip | under the note, on both layouts. The user chose "copy the name and download the clip" in S-05 |
| "Zmieniona po wysłaniu" with the date | under the note. The user's decision in `clip-notes` |
| "Tego klipu już nie ma" | the clip's place, as today |
| Cancelling, failure, unclear result, "Wysyłanie do piłkarza…" | inside the reel's place, in the prototype's style |
| Loading, failed, stale, missing order | as today; `StaleNotice.tsx` can replace the hand-written notice |

A refused clipboard today asks the user to select the name by hand. Once the name is inside a button, selecting it may not work in every
browser (not tested), so the refusal should show the name again as plain text.

### 6. Refreshing the order

- The order is fetched again when a reel arrives or goes, after a removal, and on every return to the browser tab (`AdminOrder.tsx`, `load`).
- Each answer signs new links, so every visible picture is downloaded again. S-16 fixed this elsewhere with `lib/keep-links.ts`; the order was
  not included. Recommended: add the order there, with its clips' and reel's pictures.
- `AdminOrder.tsx` still has its own copy of the rules in `lib/fresh.ts`. Moving to `useFresh` is optional: it does not tell 404 from other
  failures, and the order also has to call `forget()` and `onLoaded`. Recommended: leave the loading as it is.

### 7. Widths to check

Arithmetic from the classes, not a rendering. The side column is 256 px (`AdminColumn.tsx`, `w-64`), the margins 48 px, the gap 24 px, a
panel's padding 32 px.

| Window | Side column | Reel | Inside the clips' panel | Clip columns |
|---|---|---|---|---|
| 1280 | shown | 340 | 580 | 2 |
| 1024 | shown | 340 | 324 | 1 |
| 768 | hidden (default) | 240 | 424 | 1 |
| 768 | shown by the user | 240 | 168 | none fits 260 px, the content would be cut |

So the two-column layout has to depend on the room left, not on the window: a container query, as the footballers table does, or
one column there. The clips' columns should be `minmax(min(100%, 260px), 1fr)`.
A phone held sideways (844 by 390) gets the wide layout: a 240 px reel is 427 px tall, taller than the window. The height limit should apply
below 1024 px too; it gives about 156 px there.

### 8. Tests

- Without a browser, in `src/react-app/lib/`: which dropped files are taken (none, one, several, wrong type), the "4 klipy, godz. 20:14" text,
  notes that are only a link, the shortened link text, and kept links for an order.
- Existing tests of the reel routes and of the upload (`src/worker/reels.test.ts`, `lib/reel-upload.test.ts`) need no change.
- In a scripted browser at 360, 390, 768 and 1280 px: a dropped file opens the check and sends nothing before "Wyślij"; two files; a drop
  beside the field; the bar's "Podmień rolkę"; a failed replacement; removal; the reel pauses under the check; 401 during automatic playing with
  unsent files; an account that is no longer a footballer's.
- The footballer's player has to be checked again, because its code changes.
- Not checkable here: playing and sound on a real phone, and dropping from a real desktop, also in Safari and Firefox.

## Recommendation

A safe order for pushing to `main`: (1) the order's content in the new layout, one column on a phone and two on a computer, with everything
from section 5 in place; (2) the reel playing in place; (3) "Podmień rolkę" in the bar and dropping a file. Each phase is usable alone and
none changes the way to `reel.start`.

## Out of scope here

Filters on clips (S-18), sending clips (S-19), the centred preview and the remaining look (S-20), files above 100 MB.

## Open questions for the plan

| # | Question | Recommended |
|---|---|---|
| 1 | Does "Pobierz" stay on each clip, although the prototype has only copying? | yes |
| 2 | Where does "Usuń" the reel go? | a quiet button under the reel |
| 3 | Does the reel play by itself, muted, when a finished order is opened? | yes, as in the prototype |
| 4 | Does the full screen keep the time bar? | yes, unlike the prototype |
| 5 | Can a reel be replaced by dropping a file on it? | yes, through the check with "Zastąpi obecną rolkę." |
| 6 | What happens with several dropped files? | none is taken, with a message |

## Historical context

- `context/archive/2026-12-29-reel-delivery/plan-brief.md`: the reel reaches the footballer only after the administrator watched it and pressed
  "Wyślij"; it can be replaced and removed; 100 MB at most; a file this browser cannot play cannot be sent. All still in the code.
- `context/archive/2026-12-28-order-review/plan-brief.md`: copying the name and downloading the clip (user's decision).
- `context/archive/2026-12-30-clip-notes/plan-brief.md`: "Zmieniona po wysłaniu" with the date (user's decision).
- `context/archive/2026-12-30-clip-removal/plan-brief.md`: a clip the footballer removed stays in a sent order (user's decision).
- `context/archive/2026-12-31-admin-footballers/reviews/impl-review.md`: F2 (a background refresh never leaves the screen), F6 (kept links),
  F9 (no heading under a preview, left to S-20).
