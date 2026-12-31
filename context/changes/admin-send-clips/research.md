---
date: 2026-12-31T21:30:28+00:00
researcher: Claude (Opus 5.6)
git_commit: 00f0362
branch: main
repository: foot-reel-web-app
topic: "admin-send-clips: send clips on the screen the prototype shows"
tags: [research, admin, upload, layout, drag-and-drop]
status: complete
last_updated: 2026-12-31
last_updated_by: Claude (Opus 5.6)
---

# Research: sending clips, as the prototype shows it

## Research question

S-19 (`change.md`, roadmap MS-05, MS-08): what does the prototype's sending screen show on a phone and on a computer, what does
today's screen lack, and what must a restyle not lose (retrying, the question before unsent files are dropped)?

Method: reading the code at `00f0362` and the prototype. Nothing was run, rendered or measured; widths below are calculated. The
prototype is `/mnt/project-files/prototyp/wersja-1798571074-bcd8/Main.dc.html`; the live artifact's `Main.dc.html` and `motyw.css`
(version `1798657192-6044`) have the same SHA-256 as that copy. "Prototype" lines are lines of that file.

## Summary

1. **The phone's screen is nearly there.** The three steps, texts, file states and "Ponów" exist. What is missing is small: some sizes,
   one label, and a way back to the footballer when sending was opened from their page.
2. **The computer's screen is the real work.** The prototype shows two panels side by side: "Do kogo" with every footballer, and
   "Klipy" with the files. Today it is the phone's one-step-at-a-time column, at most 720 px wide.
3. **The upload itself need not change.** No API, SQL or storage change is needed. The queue (`src/react-app/lib/upload.ts`) and its
   tests can stay as they are.
4. **Two panels make a wrong click easy.** In the prototype, choosing another footballer keeps the files. In the app it cannot: a file
   goes to the chosen footballer's folder as soon as it is added. So a click on another footballer must ask first, as "Zmień" does.
5. **Files before a footballer** is the one new behaviour. The prototype's computer screen allows it. The app has no place for such
   files today, and a file dropped then disappears without a word. This is the main decision for the plan.

## Findings

### 1. What the prototype shows

**Phone** (lines 490-515), three steps:

| Step | Contents |
|---|---|
| Whom | "Wyślij klipy", a line, "Do kogo trafią?", rows with initials, name, e-mail and an arrow; with no footballers, a text and "Dodaj piłkarza" |
| Files | the footballer with "Zmień"; the place for files; the list; at the foot a 48 px button, only when there are files |
| Sent | a mark, "Wysłano 6 klipów", "Kuba Nowak ma je już w swoich klipach.", "Zobacz klipy piłkarza", "Wyślij kolejne" |

Opened from a footballer's page, step two has a centred title and an arrow "Wróć do piłkarza" (lines 496-497, `zProfilu` in line
913). The arrow goes back to the page and keeps the files.

**Computer**, from 768 px (lines 108-134; styles `.fr-wys`, `.fr-panel`, `.fr-pole` in `motyw.css`):

- Two panels, 300 px and the rest, 16 px apart. From 768 to 1023 px they stand one above the other.
- **"Do kogo"**: every footballer as a button at least 56 px high; the chosen one has a lighter background and a tick, with
  `aria-pressed`. Alphabetical, without search and without the yellow dot. With no footballers: "Nie ma jeszcze piłkarzy." and "Dodaj piłkarza".
- **"Klipy"**: a dashed place for files (200 px high, 64 px once there are files) with "albo upuść je tutaj"; the list; then the button,
  on the right under the list and not across the whole width.
- The button also has the text "Wybierz piłkarza", disabled, when files are ready and nobody is chosen (line 917).
- After sending, only the "Klipy" panel changes to the result, at least 360 px high, with the two buttons side by side. "Do kogo" stays,
  and choosing anybody there, the same person too, starts a new list (`wybierz`, line 846).
- The top bar has only the path "Wyślij klipy", with no button. This exists already (`AdminScreen.tsx`, `path` and `action`).

**A file's row** is the same on both: name, state on the right, a 3 px bar, "Ponów" after a failure, a cross.

### 2. What differs today

| Thing | Today (`SendClips.tsx`) | Prototype |
|---|---|---|
| Computer layout | the phone's steps, 720 px column (`wide` only for "Piłkarze", `AdminScreen.tsx:416`) | two panels, full width |
| Choosing on a computer | a step of its own, then "Zmień" | always in sight, no "Zmień" |
| Label of the empty place | "Wybierz pliki" | "Wybierz pliki z klipami" |
| Height of the place | 160 px, then 56 px (line 241) | 200 px, then 64 px |
| File's row, above and below | 6 px (`py-1.5`) | 10 px |
| Button on a computer | full width, stays at the foot of the screen (line 310) | on the right, after the last file |
| Line under the phone's title | none | present |
| Arrow to the footballer, phone | none; `sendTo` closes the page (`AdminScreen.tsx:230-239`) | present |
| Sent, on a computer | whole screen, buttons one above the other | inside the panel, side by side |

The menu's icon for sending also differs. It belongs to the frame, so it is S-20's.

### 3. What the app does and the prototype does not show

MS-08 keeps all of these:

- States "Już jest w puli" and the four reasons for rejection (`SendClips.tsx:16-34`, `sending.ts`, `REASONS`).
- "Wybrano 120 plików. Na liście może być najwyżej 100. Nic nie dodano."
- "Nie wiemy, czy wszystkie klipy dotarły do piłkarza." after a sending without a clear answer.
- "Nie poszły pliki: 2." and "Bez miniatury: 1." on the result.
- Loading, a failed list of footballers with "Spróbuj ponownie", and the notice that the list may be out of date.
- The total in "Wgrywanie, gotowe 3 z 6" leaves out rejected files and those already in the pool. The prototype counts every row.
- Only `.mp4`, although the prototype's names end in `.MOV`. Settled by the user in S-02 (`context/archive/2026-12-28-clip-upload/`).

### 4. What guards the files, and must survive

| Guard | Where |
|---|---|
| "Ponów" runs one failed file again from the start | `upload.ts`, `retry` |
| Changing the footballer asks "Porzucić niewysłane pliki?", also with only failed files left | `AdminScreen.tsx:110-117`, `leaving`; `use-upload.ts:101`, `unsent` |
| "Wyślij klipy" on another footballer's page asks the same | `AdminScreen.tsx:230-239`, `sendTo` |
| Logging out asks, then takes the files back | `AdminScreen.tsx:120`, `logOut` |
| The phone's Back asks instead of leaving the app; closing the page asks too, except in Safari on an iPhone | `AdminScreen.tsx`, `back.guard` and `beforeunload` |
| Files survive a change of tab | the queue lives in `AdminScreen`, not in the screen |
| Nothing can be added, removed, repeated or changed while files are being sent | `publishing` in `upload.ts`, and disabled buttons |
| A result that came while another tab was open is still shown | `AdminScreen.tsx:246`, `tidySent` |

None of them lives in the look of the screen, but three depend on the screen calling the right thing:

1. **Choosing in "Do kogo" must go through `leaving`.** Today `onChoose` is `upload.choose` directly (`SendClips.tsx:60`), which is safe only
   because the list is never shown together with files. `choose` stops the old queue and empties the list without asking, and
   without deleting what arrived (`use-upload.ts:36-58`).
2. **"Do kogo" must be disabled while files are being sent**, as "Zmień" is. `clear` does nothing then, and `choose` would stop the
   sending halfway.
3. **Choosing the same person must not ask or empty anything.** `choose` returns early for the same footballer; `leaving` alone would not.

After a result, choosing someone should first take the sent clips off the list, as `sendTo` does (`if (done) upload.tidy()`). Clips
already sent are never deleted by `clear` (`upload.ts:225-237`). Failed files that remain still raise the question.

### 5. Why files cannot follow a change of footballer

The queue is made for one footballer (`use-upload.ts:42-55`), and the footballer's ID is part of the file's place in storage
(`src/worker/clips/storage.ts:14`). "Ready" means the file is already there. Moving files to someone else would mean uploading them again.
The question and a new start are therefore right, and also safer: a clip with the wrong footballer is worse than a second upload.

### 6. Files chosen before a footballer

This can happen only in the two-panel layout, opened from the menu. Today `add` returns without a word when nobody is chosen
(`use-upload.ts:60-61`), while the panel accepts the drop (`takesFiles`, `AdminScreen.tsx:210`). So dropped files vanish. On the present
screen that is already so in step one.

| Option | For | Against |
|---|---|---|
| **A. Keep the files, start when somebody is chosen (recommended)** | as in the prototype; dropping first works | files wait in memory; new logic, to be tested |
| B. The place is disabled until somebody is chosen, with "Najpierw wybierz piłkarza" | least code; a drop gets an answer | differs from the prototype; the files must be picked again |

With A: the files stand as "Czeka", the button reads "Wybierz piłkarza" and is disabled, and choosing somebody starts them without a
question. The rules for type, size and the limit of 100 apply at once. Logging out, Back and closing the page treat them as unsent.
Nothing reaches a footballer before "Wyślij" in either option. The rule can be plain logic in `lib/`, built test-first.

### 7. Layout on a computer

- **One tree for both layouts**, as in S-17: "Do kogo" is always there and a phone hides it once somebody is chosen. Two trees would mean two
  file inputs and two copies of the windows for adding a footballer.
- **The width of the content should decide, not the window's**, as on the order (`AdminOrder.tsx:208-213`), because the side column can be
  open from 768 px. Content is 720 px wide both in a 768 px window without the column and in a 1024 px window with it (calculated:
  window, less the 256 px column, less 48 px of margins). A threshold near 640 px leaves the files about 324 px and gives both
  windows two panels. The prototype puts the first of them in one column, so this is a small deliberate difference.
- **The button after 100 files** would be about 5000 px down in the prototype's layout (calculated from its rows of about 54 px). Recommended:
  on the right as in the prototype, but staying at the foot of the window, as today.
- **A long list of footballers** has the same problem: the chosen one can be out of sight while the files are watched. Recommended:
  the "Do kogo" panel stays in place and scrolls inside, and the button or the panel's heading names the footballer.
- **The list of footballers can be loading or failed while files are on their way**, because every refresh shares it. The "Klipy" panel must
  not depend on it, and the chosen footballer comes from `upload.recipient`, not from the list. "Do kogo" must then still name them.

### 8. Dropping files

- The listener on the window works and must stay: it stops the browser from opening a file dropped elsewhere (`AdminScreen.tsx:208-227`).
  The whole tab takes files, not only the dashed place, which is more forgiving than the prototype.
- Nothing shows that a drop will be taken. S-17 draws a dashed outline (`OrderReel.tsx`, `dragOver`). Recommended: the same here.
- After a sending, the result ignores a drop (`takesFiles` needs `!done`), while the prototype starts a new list for the same person (line 808).
- The listener does not know about open windows: a drop during "Porzucić niewysłane pliki?" adds files behind it. Two panels bring this
  no closer, but the plan can close it with one condition.

### 9. The way back to the footballer on a phone

`sendTo` closes the page before it shows sending. The simplest way: remember that sending was opened from a page, show the arrow, and open the
page again as "Zobacz klipy piłkarza" does (`AdminScreen.tsx:477`). The files stay, because the queue lives above the tabs. It is forgotten
when a tab is tapped or another footballer chosen. The page would open on the tab it was opened with, unless that is remembered too.

The phone's own Back is a separate matter: with no files it leaves the app from this screen, today too. Making it return to the page would
need sending to be a screen in the history (`back.ts`). Not recommended here; the arrow covers what the prototype shows.

### 10. One small inconsistency

After "Zobacz klipy piłkarza" the footballer stays chosen, so "Wyślij klipy" in the menu later opens on them. The prototype forgets
them (line 913), and so does the app when the result is left by the menu (`tidySent`). Recommended: forget them here too, unless failed files are left.

## Code references

- `src/react-app/screens/admin/SendClips.tsx`: the whole screen; most of the change is here
- `src/react-app/screens/AdminScreen.tsx:110-117, 208-260, 416, 471-483`: the question, dropping, choosing, width, wiring
- `src/react-app/lib/use-upload.ts:36-64`: choosing and adding; the place for option A
- `src/react-app/lib/upload.ts`: the queue; no change expected
- `src/react-app/screens/admin/AdminFrame.tsx:81-82`: what a wide tab gets
- `README.md:62`: describes this screen and will need the new behaviour

## Historical context

- `context/archive/2026-12-28-order-review/plan.md` (phase 5) set the present behaviour: files go up at once, reach the footballer only after
  "Wyślij", and unsent ones are never dropped without a question. Its plan review added the guards for Back and for the time of sending.
- `context/archive/2026-12-31-admin-footballers/` built the frame, the shared list and the wide layout this screen now joins.
- `context/archive/2026-12-31-admin-order-view/` settled one tree for both layouts and the outline for a dropped file.

## Tests

`upload.test.ts` covers the queue. `use-upload.ts` and the screens have no tests of their own, so choosing another footballer with files, the
disabled list while sending and the kept result need a scripted browser with a mocked API, as in S-17. Dropping in Safari and Firefox,
and a real phone, cannot be checked by a thread.

## Open questions

For `/10x-plan` to ask the user:

1. **Files before a footballer on a computer:** keep them and wait (A, recommended) or disable the place until somebody is chosen (B)?
2. **"Wyślij" on a computer:** staying at the foot of the window (recommended) or after the last file, as in the prototype?

Recommended without a question: asking before a change of footballer, although the prototype does not; "Do kogo" disabled while sending; the
outline on dragging; the arrow back on a phone; no search in "Do kogo", because the prototype has none.

Out of scope: the menu's icon, the window for adding a footballer and the remaining look (S-20), `.mov`, files above 100 MB.
