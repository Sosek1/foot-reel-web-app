# An Order And Its Finished Reel Implementation Plan

## Overview

The administrator's order gets the prototype's look on a phone and on a computer, the finished reel plays in place, and a reel can be added or replaced by dropping a file. The check before a reel is sent does not change.

## Current State Analysis

`AdminOrder.tsx` shows one 720 px column with the notes, the clips, copying and downloading. `OrderReel.tsx` adds, replaces and removes the reel and shows its upload. A chosen file goes through `chosen()` to `ReelReview`, and only its "Wyślij" calls `reel.start`. `GET /api/admin/orders/:id` already gives everything the new screen needs, so neither the API nor the database changes.

Missing are the two-column layout, the prototype's headings, playing in place, and dropping. The footballer's `ReelPlayer` can play the reel, but its link's address is fixed to the footballer's route and any refusal leaves the screen.

## Desired End State

An administrator opens an order and sees whose it is, the reel or the place for it, the notes and the clips, laid out as in the prototype. A finished reel plays by itself without sound. A file dropped on the reel's place opens the check with the footballer's name. No file reaches a footballer without "Wyślij" in that check.

### Key Discoveries:

- The phone's order of content equals the computer's columns read left to right, so one tree and CSS are enough (`research.md`, section 2).
- `src/react-app/lib/use-reel-video.ts` asks for a link by itself, also after a stall. In the panel an automatic refusal must not leave the screen, the rule of `src/react-app/lib/fresh.ts`.
- `src/react-app/screens/AdminScreen.tsx` builds the bar's action, while the file input lives in `src/react-app/screens/admin/OrderReel.tsx`.
- A folder named `folder.mp4` passes `problemOf` when dropped. The check should find it unplayable; Phase 3 proves it.

## What We're NOT Doing

- API or SQL changes, or files above 100 MB.
- The prototype's full screen without a time bar: `AdminClipPreview` stays (user's decision). Its centred window on a computer is S-20.
- Filters on clips (S-18) and the sending screen (S-19).
- Any visible change on the footballer's side.
- Moving `AdminOrder.tsx` to `useFresh`: it does not tell a 404 from other failures.
- Taking one of several dropped files, or queuing them.

## Implementation Approach

Three phases, each safe to be live. First the layout with every present function in it, then the shared player, then dropping. The tested parts are small functions in `src/react-app/lib/`: write those test-first with `/10x-tdd`. Screens go through `/10x-implement` and are checked in a scripted browser.

## Critical Implementation Details

- **Drops on a dialog reach its React parent.** `DeleteReelDialog` is rendered inside the reel's section, and React passes events from a dialog up to the component that renders it, wherever it is on the page. The drop handlers must therefore sit on an element that does not contain the dialog, or a file dropped on the question would open the check.
- **The file window opens only in the click itself.** Nothing may be awaited between the bar's click and the input's `click()`.
- **Same window, two layouts.** At 768 px with the side column hidden and at 1024 px with it shown, the content is equally wide. So the number of columns follows the content's width, and 240 or 340 px follows the window's.

## Phase 1: The Order In The New Layout

### Overview

The order looks like the prototype: one column on a phone, the reel beside the notes and clips on a computer. The reel's place still shows a picture that opens the preview, and everything the screen does today works.

### Changes Required:

#### 1. The order's texts

**File**: `src/react-app/lib/notes.ts`, `src/react-app/lib/notes.test.ts`

**Intent**: Give the texts the prototype shows, tested without a browser.

**Contract**: One function joins the clip count and time into "4 klipy, godz. 20:14", using `clipsText`. The count is `order.clips.length`, so a clip deleted from the pool still counts, as today. Another splits notes, using `linkParts`, into the text and the links. An address alone on its line leaves the text together with that line; one with other words on its line stays there in its short form, so that the sentence still says which link is which. The text is trimmed. All links are listed beneath, in their order. The short form has no `https://`, `http://` or `www.`; the `href` is unchanged. Notes that are only links give an empty text.

#### 2. Kept picture links

**File**: `src/react-app/lib/keep-links.ts`, `src/react-app/lib/keep-links.test.ts`, `src/react-app/screens/admin/AdminOrder.tsx`

**Intent**: A refresh of the order must not download every picture again.

**Contract**: A function beside `keepOrderLinks`, for one `AdminOrder`: it covers the clips' pictures, null included, and the reel's picture. `AdminOrder.tsx` applies it when an order replaces one already shown. The loading rules in that file (`owed`, `newest`, `forget`, `onLoaded`) do not change.

#### 3. The layout

**File**: `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/screens/AdminScreen.tsx`

**Intent**: Build the prototype's order for both screens from one tree, so that nothing is mounted twice.

**Contract**:
- The order's layer gets `wide: true`.
- Phone header: Back and "Zamówienie z 28 grudnia", or "Rolka z 28 grudnia" with a reel. `AdminScreen` makes this text once, for the header and for the path in the bar, so it is there while the order loads. Below it a row with initials, name and count with time, which goes to the footballer's page like Back. Both are hidden from `md` up, where the bar's path names them.
- Order of the content: reel, notes, clips. The notes are absent when there are none, and their paragraph is absent when only links are left.
- The columns depend on the content's own width, by a container query: two from 560 px, otherwise one. With two, the reel's column is 240 px, and 340 px at most from the `lg` window width up. Its width is also limited by height, so that the 9:16 frame and the row of buttons beneath fit under the bar, but it never goes below 160 px. It stays in sight while the right side scrolls.
- In one column every 9:16 frame of the reel (field, picture, upload, later the player) is `min(54dvh, 480px)` high, whatever the window's width.
- From `md` up the notes and the clips are panels in the style of `FootballerPage.tsx` (`panel`). The clips' panel has the heading "Klipy do tej rolki" with count and time; on a phone only the heading. Clip columns are `repeat(auto-fill, minmax(min(100%, 260px), 1fr))`.
- The stale notice uses `StaleNotice`, not sticky, above both columns. It needs a "retrying" state, which ends with the answer.
- Loading, failed and missing keep their texts and "Spróbuj ponownie".

#### 4. A clip in the order

**File**: `src/react-app/screens/admin/AdminOrder.tsx`

**Intent**: Copy the name with one click anywhere on it, and keep what the prototype leaves out.

**Contract**: The name and the copy sign are one button, labelled "Kopiuj nazwę ...". It copies straight in the click and shows "Skopiowano" for 1.5 s. A long name wraps and is not cut, because file names often differ only at the end. When the clipboard refuses, the message shows the name again as plain, selectable text. Pictures are 63 by 112 px, and 72 by 128 px from `md` up. Below the name: the note, "Zmieniona po wysłaniu, ..." when set, then "Pobierz" with today's rules and messages. "Tego klipu już nie ma" stays in the clip's place.

#### 5. The reel's place

**File**: `src/react-app/screens/admin/OrderReel.tsx`

**Intent**: Show every state of the reel in the prototype's frame without touching how a reel is sent.

**Contract**:
- No reel: "Dodaj gotową rolkę", a button on a phone and a dashed 9:16 field from `md` up. It says nothing about dropping yet.
- A reel: its picture in a 9:16 frame with the play sign; it opens today's preview. Beneath it "Podmień rolkę" and a quieter "Usuń", which opens `DeleteReelDialog`.
- On its way: "Wgrywanie rolki", percentage, bar and "Przerwij"; then "Wysyłanie do piłkarza…". From `md` up inside the 9:16 frame. Failed and unclear keep their messages and buttons.
- Failed while the order still has a reel: also "Piłkarz dalej widzi poprzednią rolkę." Not shown for unclear, where nobody knows.
- An account that is no longer a footballer's gets no way to add or replace, but can still have its reel removed.
- `choose`, `chosen`, `problemOf` and `onCheck` stay as they are. `reel.start` is still called only from "Wyślij" in `ReelReview` (`AdminScreen.tsx`).

### Success Criteria:

#### Automated Verification:

- The count with time, notes that are only a link, a link alone on its line, two links within one sentence, and the shortened link text are covered by tests
- An order's young picture links are kept, old ones are replaced, and a clip without a picture stays without one
- At 360, 390, 768 (side column hidden and shown), 1024 and 1280 px nothing is cut or scrolls sideways, the columns are 1, 1, 2 and 1, 2, 2, and in one column no reel frame is higher than 480 px
- At 844 by 390 px the reel and its buttons fit or can be scrolled to
- Copying by a click on the name works, and a refused clipboard shows the name as selectable text
- "Pobierz", "Zmieniona po wysłaniu", "Tego klipu już nie ma" and removing a reel work as before
- A failed replacement says the footballer still sees the previous reel; a failed first reel and an unclear one do not
- Coming back to the browser tab refreshes the order without downloading its pictures again
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a phone the order reads well, and a tap on a clip's name copies it

---

## Phase 2: The Reel Plays In Place

### Overview

A finished order plays its reel at once, muted and repeating. A click opens today's preview with the time bar.

### Changes Required:

#### 1. The reel's link and refusals

**File**: `src/react-app/lib/use-reel-video.ts`, `src/react-app/screens/footballer/ReelPlayer.tsx`, `src/react-app/screens/footballer/ReelFullScreen.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Let the footballer's player serve the panel, with no change for the footballer.

**Contract**:
- `useReelVideo` takes the link's address in place of `orderId`. The footballer's callers pass `/api/orders/:id/reel/link`.
- `onRefused` also learns whether the person asked (true only for `retry`) and answers whether it left the screen. When it did not, the problem becomes "failed". The footballer's screen always leaves, as today.
- `ReelPlayer` takes its frame's size from outside, with today's `frameClass` as the default.

#### 2. The player in the order

**File**: `src/react-app/screens/admin/OrderReel.tsx`, `src/react-app/screens/admin/AdminClipPreview.tsx`, `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/screens/AdminScreen.tsx`

**Intent**: Replace the still picture with the player.

**Contract**:
- One `ReelPlayer` with `key={reel.id}` and the address `/api/admin/orders/:id/reel/:reelId/link`. A refresh of the order does not restart it; a replaced reel starts anew.
- It starts muted each time an order is opened; the sound's state lives in the order.
- `covered` is true while a preview, the check or the question about removing is open.
- A click opens `AdminClipPreview` through `onPreviewReel`, which also passes the player's link on. The preview starts with that link, because a new one is another address and the browser would download the whole reel again. When it does not play, the preview asks once by itself for a new link, and only then shows today's error with "Spróbuj ponownie". That automatic request never leaves the panel on a 401 or 403. Previews of clips do not change. `ReelFullScreen` is not used here.
- Only "Spróbuj ponownie" may leave the panel on a 401 or 403. An automatic request that is refused shows "Nie udało się odtworzyć rolki".
- A 404 fetches the order again, as a load nobody asked for.
- While a replacement is on its way or has failed, the player is not mounted.

### Success Criteria:

#### Automated Verification:

- Opening a finished order starts the reel muted, and the sound button turns the sound on and off
- A click opens the preview with the time bar and without a request for a new link, the reel in the order stops meanwhile and goes on after closing; with a link that no longer works the preview gets a new one by itself
- The reel also stops under the check and under the question about removing
- A refresh of the order does not restart the reel, and a replaced reel plays the new file
- A 401 on an automatic request keeps the panel and files not sent yet; a 401 after "Spróbuj ponownie" leaves
- A reel removed elsewhere (404) makes the order load again and show that there is none
- With reduced motion the reel stands still with the play sign
- The footballer's reel still plays, opens on the full screen, renews its link and leaves on a 401
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a phone the reel starts by itself without sound, and the sound button works
- On a footballer's phone the reel plays as before

---

## Phase 3: Dropping A File And The Bar's Button

### Overview

On a computer a file dropped on the reel's column opens the check, also over a finished reel. "Podmień rolkę" moves to the top bar there.

### Changes Required:

#### 1. Which dropped files are taken

**File**: `src/react-app/lib/sending.ts`, `src/react-app/lib/sending.test.ts` (new)

**Intent**: Decide without a browser what a drop means.

**Contract**: A function takes the dropped files and answers nothing (no files), one file, or a text to show: "Upuść jeden plik." for more than one, otherwise the reason from `problemOf`. `accept` does not apply to a drop, so this is the only filter before the check.

#### 2. The column takes a file

**File**: `src/react-app/screens/admin/OrderReel.tsx`

**Intent**: A dropped file goes the same way as a chosen one.

**Contract**:
- `dragover` and `drop` work on the whole reel column, on an empty field and on a finished reel. A file that fits goes to `onCheck`, where the check shows "Zastąpi obecną rolkę." when there is one. Nothing is sent before "Wyślij".
- The column is highlighted while files, not text, are dragged over it and it takes files now. The file itself is judged after the drop, because its name and size are not known before. The highlight goes also when the drag ends elsewhere. Moving over the column's own parts does not make it flicker.
- Ignored without a message: a drop while this order's reel is on its way, failed or unclear, while another order's reel is on its way (its notice is already shown), and for an account that is no longer a footballer's.
- The empty field adds "albo upuść plik tutaj" from `md` up.
- The window's listeners in `AdminScreen.tsx` stay: they stop the browser from opening a file dropped beside the column.

#### 3. "Podmień rolkę" in the bar

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/screens/admin/OrderReel.tsx`

**Intent**: Put the button where the prototype has it, with one file input and one way to the check.

**Contract**:
- `onLoaded` also says whether the account takes reels. A 404 reports an order with no reel that takes none, so the button goes with the order. What was reported is forgotten when the order closes, so opening it again shows no button before its new answer.
- The bar shows the button when the order has a reel, its account takes reels, and no reel of this order is on its way, failed, unclear or just sent. It is disabled while another order's reel is on its way.
- `AdminScreen` holds a ref through which the button opens the file window of `OrderReel`, directly in the click. The ref is empty once the order closes.
- "Podmień rolkę" under the reel is then shown only below `md`. "Usuń" stays under the reel everywhere.
- A refusal of a file chosen from the bar is shown under the reel, as for any other.

### Success Criteria:

#### Automated Verification:

- No file, one good file, a wrong type, an empty one, one over 100 MB and several files are covered by tests
- One dropped .mp4 opens the check with the right footballer, and no upload request leaves before "Wyślij"
- A drop on a finished reel shows "Zastąpi obecną rolkę." and closing the check leaves the reel as it was
- Two files open nothing and show "Upuść jeden plik."
- A folder named folder.mp4 cannot be sent
- A drop beside the column, on the open question about removing and under the check does nothing
- A drop is ignored while a reel is on its way or failed, in this order or on its way in another, and for an account that is no longer a footballer's
- The bar's button opens the file window, is absent without a reel and during an upload, is absent on opening the same order again until it has loaded, and disabled while another order's reel is on its way
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a computer a file dragged from a folder onto the reel's place opens the check, also in Safari or Firefox if the team uses them

---

## Testing Strategy

### Unit Tests:

- `lib/notes.ts`, `lib/keep-links.ts` (Phase 1) and the choice of a dropped file in `lib/sending.ts` (Phase 3).
- `src/worker/reels.test.ts` and `lib/reel-upload.test.ts` must pass unchanged.

### Integration Tests:

- Scripted browser runs with Playwright against `npm run dev` and `test/fake-auth-server.ts` (README, "Without Supabase"). As in earlier changes the scripts are not kept in the repository.
- Files are dropped through the browser's debugging protocol, as in the research.

### Manual Testing Steps:

The project instructions let the implementation go on without waiting for these; what was not checked is listed as unchecked.

1. On a phone, open a finished order: the reel plays without sound, then turn the sound on.
2. On a phone, copy a clip's name and paste it elsewhere.
3. As a footballer on a phone, open a reel and its full screen.
4. On a computer, drag a file from a folder onto the reel's place.

## Performance Considerations

Every opening of a finished order downloads its reel, up to 100 MB, as on the footballer's screen (user's decision). The preview uses the same link, so it does not download the reel again (measured in Chromium). Kept links stop pictures from being downloaded again on each return to the tab.

## Migration Notes

No data changes. Phase 1 stands alone; Phases 2 and 3 change the same component, so revert the later one first.

## References

- Related research: `context/changes/admin-order-view/research.md`
- The way to sending: `src/react-app/screens/admin/OrderReel.tsx` (`chosen`), `src/react-app/screens/admin/ReelReview.tsx`
- Player: `src/react-app/screens/footballer/ReelPlayer.tsx`; its use: `src/react-app/screens/FootballerScreen.tsx:591`
- Container query in the panel: `src/react-app/screens/admin/Footballers.tsx:147`
- Prototype: `/mnt/project-files/prototyp/wersja-1798571074-bcd8/`, live at https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The Order In The New Layout

#### Automated

- [x] 1.1 The count with time, notes that are only a link, a link alone on its line, two links within one sentence, and the shortened link text are covered by tests — 8db1118
- [x] 1.2 An order's young picture links are kept, old ones are replaced, and a clip without a picture stays without one — 8db1118
- [x] 1.3 At 360, 390, 768 (side column hidden and shown), 1024 and 1280 px nothing is cut or scrolls sideways, the columns are 1, 1, 2 and 1, 2, 2, and in one column no reel frame is higher than 480 px — 8db1118
- [x] 1.4 At 844 by 390 px the reel and its buttons fit or can be scrolled to — 8db1118
- [x] 1.5 Copying by a click on the name works, and a refused clipboard shows the name as selectable text — 8db1118
- [x] 1.6 "Pobierz", "Zmieniona po wysłaniu", "Tego klipu już nie ma" and removing a reel work as before — 8db1118
- [x] 1.7 A failed replacement says the footballer still sees the previous reel; a failed first reel and an unclear one do not — 8db1118
- [x] 1.8 Coming back to the browser tab refreshes the order without downloading its pictures again — 8db1118
- [x] 1.9 `npm test`, `npm run check` and `npm run lint` pass — 8db1118
- [x] 1.10 The deploy and its smoke test pass — 37f0ddb

#### Manual

- [ ] 1.11 On a phone the order reads well, and a tap on a clip's name copies it

### Phase 2: The Reel Plays In Place

#### Automated

- [x] 2.1 Opening a finished order starts the reel muted, and the sound button turns the sound on and off — 2a2f1e4
- [x] 2.2 A click opens the preview with the time bar and without a request for a new link, the reel in the order stops meanwhile and goes on after closing; with a link that no longer works the preview gets a new one by itself — 2a2f1e4
- [x] 2.3 The reel also stops under the check and under the question about removing — 2a2f1e4
- [x] 2.4 A refresh of the order does not restart the reel, and a replaced reel plays the new file — 2a2f1e4
- [x] 2.5 A 401 on an automatic request keeps the panel and files not sent yet; a 401 after "Spróbuj ponownie" leaves — 2a2f1e4
- [x] 2.6 A reel removed elsewhere (404) makes the order load again and show that there is none — 2a2f1e4
- [x] 2.7 With reduced motion the reel stands still with the play sign — 2a2f1e4
- [x] 2.8 The footballer's reel still plays, opens on the full screen, renews its link and leaves on a 401 — 2a2f1e4
- [x] 2.9 `npm test`, `npm run check` and `npm run lint` pass — 2a2f1e4
- [x] 2.10 The deploy and its smoke test pass — 2a2f1e4

#### Manual

- [ ] 2.11 On a phone the reel starts by itself without sound, and the sound button works
- [ ] 2.12 On a footballer's phone the reel plays as before

### Phase 3: Dropping A File And The Bar's Button

#### Automated

- [x] 3.1 No file, one good file, a wrong type, an empty one, one over 100 MB and several files are covered by tests — b12c803
- [x] 3.2 One dropped .mp4 opens the check with the right footballer, and no upload request leaves before "Wyślij" — b12c803
- [x] 3.3 A drop on a finished reel shows "Zastąpi obecną rolkę." and closing the check leaves the reel as it was — b12c803
- [x] 3.4 Two files open nothing and show "Upuść jeden plik." — b12c803
- [x] 3.5 A folder named folder.mp4 cannot be sent — b12c803
- [x] 3.6 A drop beside the column, on the open question about removing and under the check does nothing — b12c803
- [x] 3.7 A drop is ignored while a reel is on its way or failed, in this order or on its way in another, and for an account that is no longer a footballer's — b12c803
- [x] 3.8 The bar's button opens the file window, is absent without a reel and during an upload, is absent on opening the same order again until it has loaded, and disabled while another order's reel is on its way — b12c803
- [x] 3.9 `npm test`, `npm run check` and `npm run lint` pass — b12c803
- [x] 3.10 The deploy and its smoke test pass — b12c803

#### Manual

- [ ] 3.11 On a computer a file dragged from a folder onto the reel's place opens the check, also in Safari or Firefox if the team uses them
