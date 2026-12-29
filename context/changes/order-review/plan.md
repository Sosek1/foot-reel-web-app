# Order Review Implementation Plan

## Overview

The administrator sees every sent order with its footballer, clips and notes, copies a clip's file name or downloads the clip, and assembles the reel outside the app (S-05, FR-003, US-01). By the user's decision the whole administrator's panel also takes the prototype's dark look, menu and way of uploading.

## Current State Analysis

- Orders are stored completely (`sql/002-marks-orders.sql:14`), but `/api/orders` serves only footballers. There is no list of all orders and no download.
- The panel is one light column with a header (`src/react-app/screens/Layout.tsx`): the list of footballers, or one footballer's pool in its place (`src/react-app/screens/AdminScreen.tsx`). It has no menu, and the phone's Back leaves the app.
- An upload lives inside the open pool (`screens/admin/ClipUpload.tsx`). Each file is confirmed, and so visible to the footballer, right after it arrives (`lib/upload.ts`, `upload`).
- Only the footballer's part is dark: `FootballerScreen` sets the `dark` class on `<html>` while it is shown. The dark tokens already equal the prototype's (`src/react-app/index.css`, prototype's `motyw.css`).

## Desired End State

An administrator on a phone or a laptop works in a dark panel with four parts: "Piłkarze", "Wyślij klipy", "Zamówienia", "Profil". "Zamówienia" lists all orders, newest first. An order shows the footballer, the time, the notes with links, and each clip with its picture, preview, file name to copy and "Pobierz", which saves the right file under its own name. Clips sent to a footballer appear in their pool only after "Wyślij".

Verified by the tests and scripted runs in each phase, and by one order taken from the live app to files on a disk.

### Key Discoveries:

- `createOrdersTable` has one order and one footballer's orders (`src/worker/orders/table.ts:31-48`); a list of all is the same query without the filter, through `readAll`.
- Everything under `/api/admin/*` is behind the guard already (`src/worker/index.ts`).
- Footballers' names exist only in Supabase Auth (`src/worker/accounts/footballers.ts`, `listFootballers`).
- `createBack` (`src/react-app/lib/back.ts`) is not tied to the footballer's screens.
- R2 is not documented to honour `response-content-disposition`, and the local bucket ignores it, so only the real bucket can prove a download (`research.md`, section 5).
- Confirming is already a separate request (`PUT /clips/:clipId`) that is safe to repeat, so sending on "Wyślij" needs no change in the database.

## What We're NOT Doing

- No finished reel in the app, no mark or stage on an order. The list does not say which orders are done.
- No notes on single clips: the app does not store them.
- No "Zmień hasło" in the profile and no e-mail with a link for a new footballer: the app has neither. The generated password and "Ustaw nowe hasło" stay.
- No dark login screen: it is shared with the footballer.
- No sequence of clips: an order's list is in the pool's order, and the screen neither numbers the clips nor calls it a wanted sequence.
- No special mark for two clips with the same name: the picture, the preview and the download tell them apart.
- No count of clips beside a footballer in the list (the prototype has one; the e-mail stays, which tells accounts apart), and no "W rolce" icon on the administrator's tiles.
- No download of all clips at once, no notifications of new orders, no router, no new SQL.

## Implementation Approach

The API comes first and proves the download on the real bucket before any screen depends on it. Then the frame, so that the order screens are built once, in their final look. Orders are usable after Phase 3. Phases 4 and 5 move the existing functions into the prototype's layout; the upload queue changes last, because it carries the most risk and nothing waits for it.

Phase 1 and the queue of Phase 5 go through `/10x-tdd`, the rest through `/10x-implement`. Each phase is pushed to `main`, and so live, before the next begins.

The prototype is artifact `1e35a7ee-e32f-4173-a3f9-ee6d26d97d78`, version `1798500893-134c`, page "Administrator"; a copy is in `/mnt/project-files/prototyp/order-review/` (`Main.dc.html`, `motyw.css`). It is a source of layout and texts, not of rules: where it differs from this plan, the plan wins.

## Critical Implementation Details

- **Download link**: the file name goes into the header as `attachment; filename="clip.mp4"; filename*=UTF-8''<encoded>`. `encodeURIComponent` leaves `'`, `(`, `)` and `*` as they are, and throws on a lone surrogate; both must be handled, or one odd name breaks the download. `aws4fetch` signs a space as `%20` but writes it into the link as `+`; replace every `+` in the finished link with `%20` (a real plus is already `%2B`), because R2 may not read `+` as a space.
- **Starting a download**: the link is fetched on the click and then opened with `location.assign` in the same tab. With the attachment header the page stays. Safari blocks a new tab opened after waiting for a request, so do not use one.
- **Copying**: call `clipboard.writeText` directly in the click, with the name already on the screen. Safari can refuse it after an `await`.
- **State sequencing (Phase 5)**: the upload and its recipient live above the tabs, so that changing the tab neither stops nor forgets them. Until Phase 5 the menu is hidden while a pool is open, because the upload still lives there.
- **Logs**: notes, names, keys and links never reach a log, as in `src/worker/db.ts`.

## Phase 1: Orders and Download API

### Overview

Read-only routes for orders, and a link that downloads, proved on the real R2. Nothing in the app uses them yet. Through `/10x-tdd`.

### Changes Required:

#### 1. All orders

**File**: `src/worker/orders/table.ts`

**Intent**: Read the orders of all footballers, for the administrator's list.

**Contract**: `listAll()` returns `StoredOrderRow[] | TableError`, by `created_at` descending, then `id`, through `readAll`.

#### 2. What an order looks like to an administrator

**File**: `src/worker/orders/admin-orders.ts` (new)

**Intent**: Join orders with footballers' names, clips' names and signed pictures. A partial answer would mislead, so any source that cannot be read fails the whole answer.

**Contract**:

- List item: `{ id, footballer: { id, name }, clipCount, createdAt, picture }`. `picture` is a signed link to the first clip's picture, not checked for existence.
- One order: `{ id, footballer: { id, name }, createdAt, notes, clips: [{ id, name, picture }] }`, in the stored order.
- `footballer.name` is null when the account is no longer a footballer; the order is still given. `name` and `picture` of a clip are null when it is no longer in that footballer's pool.
- Clips are read with the existing `clips.list(footballerId)`, not with a new filter.
- Errors: `not_found`, `auth_unavailable`, `storage_unavailable`.

#### 3. Routes for orders

**File**: `src/worker/routes/admin-orders.ts` (new), `src/worker/index.ts`

**Intent**: Serve both behind the administrator's guard.

**Contract**: `GET /api/admin/orders` gives `{ orders }`; `GET /api/admin/orders/:id` gives `{ order }`, 404 for an unknown or malformed ID, with the ID lower-cased. Outages give 503.

#### 4. Download link

**File**: `src/worker/clips/storage.ts`, `src/worker/clips/clips.ts`, `src/worker/routes/admin-clips.ts`

**Intent**: Give a link that makes the browser save the clip under its original name.

**Contract**: `signDownload(key, name)` signs a GET with `response-content-disposition` as above. `GET /api/admin/footballers/:id/clips/:clipId/download` gives `{ url }`, or 404 when the row or the file itself is missing. The file is checked with `head`, because the page would otherwise leave for R2's error.

#### 5. Proof on the real bucket

**File**: `src/worker/routes/storage-check.ts`, `test/fake-r2.ts`, `README.md`

**Intent**: Prove after each deploy that R2 returns the header, with a name that holds Polish letters, a quotation mark, brackets and a colon.

**Contract**: After the signed PUT and `head`, a signed download of the same object must answer 200 with exactly the signed `Content-Disposition`; otherwise `failed` is `r2_download`, and the log says which: the status of a refused link, or a missing or different header, never the link itself. The object is still deleted. The fake bucket learns a signed GET that returns the header, and a fault that leaves it out. README names the new value.

A refused link (any status other than 200) is a fault in our signing: fix it. Only a 200 without the header means that R2 ignores it. In that case the deploy's smoke test fails with `r2_download` while the live app is unaffected. Then: remove this check, keep the route, and in Phase 3 let "Pobierz" open an empty tab directly in the click and put the link into it, so the file can be saved from the browser's own menu. Record it in the closing message as a change from the plan.

### Success Criteria:

#### Automated Verification:

- Tests confirm that the list holds orders of several footballers, newest first, each with its footballer, number of clips, time and a signed picture of its first clip: `npm test`
- Tests confirm that one order gives its notes and its clips with names in the stored order, that a clip gone from the pool has null name and picture, and that an account that is no longer a footballer gives a null name
- Tests cover 401, 403 for a footballer, 404 for an unknown and a malformed ID, and 503 when orders, clips or accounts cannot be read, for every new route
- Tests confirm that a download link carries the encoded name for Polish letters, quotation marks, brackets, a colon and a lone surrogate, that the link holds no `+`, and that a missing row or a missing file gives 404
- Tests confirm that no log line holds notes, names, keys or links
- Tests confirm that the storage check names `r2_download` when the header does not come back and when the link is refused, logs the two differently, and deletes its object
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run succeeds, and its smoke test proves the download header on the real R2

---

## Phase 2: Dark Frame and Menu

### Overview

The panel gets the prototype's frame: dark, a menu at the foot on a phone and at the side on a laptop, and "Profil". The existing screens work inside it unchanged.

### Changes Required:

#### 1. Dark page

**File**: `src/react-app/lib/dark-page.ts` (new), `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Move the effect that darkens `<html>` out of the footballer's screen, so both roles share it.

**Contract**: A `useDarkPage()` hook with the present behaviour, including the clean-up that keeps the login screen light.

#### 2. Frame

**File**: `src/react-app/screens/admin/AdminFrame.tsx` (new), `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/Layout.tsx`

**Intent**: Replace the header with the prototype's frame and menu. `Layout` has no other user and goes; the `ScreenProps` type moves to a file of its own.

**Contract**:

- Below 768 px: full height, content scrolls inside, the menu floats at the foot as in the footballer's part, icons only with `aria-label`.
- From 768 px: the menu is a 220 px column on the left with icons and labels; content is at most 720 px wide.
- Tabs in this phase: "Piłkarze" (first after login) and "Profil". A tab is added only in the phase that builds it.
- The menu is hidden while a pool is open, until Phase 5.
- `aria-current` marks the open tab. Touch targets are at least 44 px. Content is never hidden behind the menu.

#### 3. Profile

**File**: `src/react-app/screens/admin/AdminProfile.tsx` (new), `src/react-app/lib/initials.ts` (new)

**Intent**: Show who is logged in and hold "Wyloguj", which leaves the header.

**Contract**: Initials, name, e-mail, "Administrator", "Wyloguj". The initials' rule moves out of `FootballerScreen`.

### Success Criteria:

#### Automated Verification:

- In a scripted Chromium run, every existing function works in the new frame: adding a footballer, a new password, uploading, watching and deleting a clip, and the question before leaving an upload
- In the same run, "Wyloguj" in "Profil" leads to a light login screen, and a footballer's screens look as before
- Screenshots at 390x844, 360x640, 768x1024 and 1280x800 of both tabs, an open pool and each dialog show no light surface, covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

---

## Phase 3: "Zamówienia"

### Overview

The list of orders and one order, from which the montage starts.

### Changes Required:

#### 1. Screens over the tabs

**File**: `src/react-app/lib/use-back.ts` (new), `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/AdminScreen.tsx`

**Intent**: Give the panel the phone's Back, as the footballer has. The hook moves out of `FootballerScreen`.

**Contract**: `useBack<Screen>()` around `createBack`. The administrator's stack holds an order and a preview over it. Choosing a tab, also the open one, clears the stack. The menu stays visible over an order, not over a preview.

#### 2. List

**File**: `src/react-app/screens/admin/AdminOrders.tsx` (new), `src/react-app/lib/api.ts`

**Intent**: Show all orders, fetched each time the tab opens, since nothing announces a new one.

**Contract**: A row holds the picture of the first clip (a plain tile without one), the footballer's name or "Nieznany piłkarz", the number of clips (`clipsText`) and the day, and opens the order. States: loading; failed with "Spróbuj ponownie"; empty with "Nie ma jeszcze zamówień" and "Pojawią się tutaj, gdy piłkarz wyśle wybrane klipy.". 401 and 403 leave the panel as elsewhere. The types of the two answers go to `lib/api.ts`.

#### 3. One order

**File**: `src/react-app/screens/admin/AdminOrder.tsx` (new)

**Intent**: Everything needed to assemble the reel, in the prototype's layout without the finished reel.

**Contract**:

- Title: the footballer's name. Then the number of clips, `sentAt`, and "Uwagi do całej rolki" with links as separate rows (`linkParts`); without notes the section is absent.
- A row per clip: a picture that opens the preview, the whole file name (wrapped, not cut: names from one match differ only at the end) with a copy button, and "Pobierz".
- Copying shows "Skopiowano" for 1.5 s. A refusal shows "Nie udało się skopiować. Zaznacz nazwę i skopiuj ręcznie.", and the name can be selected.
- "Pobierz" is disabled while its link is fetched. Errors: "Tego klipu już nie ma." for 404, otherwise "Nie udało się pobrać klipu. Spróbuj ponownie.", at that clip.
- A clip that is gone shows a plain tile with "Tego klipu już nie ma" and no buttons.
- Loading, a failed order with "Spróbuj ponownie", and an order that is not found each have their own state.

#### 4. Preview

**File**: `src/react-app/screens/admin/AdminClipPreview.tsx` (new)

**Intent**: Watch one clip on the full screen, as in the prototype, with a link asked for at that moment.

**Contract**: Takes the footballer's ID, the clip's ID and name. Uses the existing `/link` route and native video controls, with "Zamknij" and the name at the top. Full screen below 768 px, a centred 430 px column above. Closed by its button, Escape and Back; focus goes into it and returns to the picture.

#### 5. Documentation

**File**: `README.md`

**Intent**: Describe how an administrator takes an order.

**Contract**: A short "Orders" section: the list, copying, downloading, and that the app does not record which orders are done.

### Success Criteria:

#### Automated Verification:

- In a scripted Chromium run, an order sent by a footballer appears first in "Zamówienia" after the tab is opened again, with its name, number of clips and day
- In the same run, the order shows its notes with a working link, and every clip with its own name and picture; copying puts exactly that name on the clipboard, and a refused copy shows its message
- In the same run, with the attachment header added to the local bucket's answer, "Pobierz" saves a file with the clip's bytes under its original name with Polish letters, the page stays, and two clips with one name give two different files
- In the same run, a deleted file, an outage of each source and an expired session show the states above, and a clip that is gone shows the plain tile
- In the same run, Back closes the preview, then the order, and keeps the list; choosing a tab from an order closes it
- Screenshots at 390x844, 360x640 and 1280x800 of the list, the empty list, an order with long names and notes, and the preview match the prototype's layout and show no covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On a computer, a clip downloaded from an order in the live app opens and has its original name
- In Safari on a Mac or an iPhone, "Pobierz" saves the clip and copying a name works

---

## Phase 4: "Piłkarze"

### Overview

The list of footballers and a footballer's page in the prototype's layout, with pictures instead of a list of files.

### Changes Required:

#### 1. Pictures in the administrator's pool

**File**: `src/worker/clips/clips.ts`, `src/worker/routes/admin-clips.ts`, `src/react-app/lib/api.ts`

**Intent**: The grid needs a picture for each clip.

**Contract**: Each item of `GET /api/admin/footballers/:id/clips` also has `picture`, a signed link not checked for existence. One link that cannot be signed fails the answer, as in `watchableClips`. The footballer's answer does not change.

#### 2. List

**File**: `src/react-app/screens/admin/Footballers.tsx` (new), `src/react-app/screens/AdminScreen.tsx`

**Intent**: Move the list out of `AdminScreen` into the prototype's form.

**Contract**: A row holds initials, name and e-mail, and opens the footballer's page. "Dodaj piłkarza" is the plus at the top, and a full button in the empty state. The dialogs, their texts and the notice after an unclear answer stay as they are.

#### 3. Footballer's page

**File**: `src/react-app/screens/admin/FootballerClips.tsx`

**Intent**: Show who it is and all their clips at a glance.

**Contract**: Back button, initials, name, e-mail, "Ustaw nowe hasło" (moved here from the list), the upload section unchanged until Phase 5, then a grid of pictures: three in a row, six from 768 px. A clip without a picture shows a tile with its file name. The page joins the stack of screens; while an upload runs, Back is blocked and the page's own button asks, as today. The block holds only while the page itself is the top screen, because it would also stop a preview over it from closing; it returns when the preview closes. Back is also blocked while the dialog with a new password is open, since the password is shown once.

#### 4. Deleting from the preview

**File**: `src/react-app/screens/admin/AdminClipPreview.tsx`, `DeleteClipDialog.tsx`, `WatchClipDialog.tsx`

**Intent**: The grid has no room for buttons, so watching and deleting meet in the preview.

**Contract**: Opened from a pool, the preview also shows the size and the date, and "Usuń", which opens the existing dialog. After a deletion both close and the list is fetched again. Opened from an order it offers no deletion. `WatchClipDialog` goes.

### Success Criteria:

#### Automated Verification:

- Tests confirm that each clip in the administrator's list has its own signed picture, that a failed signing gives 503, and that the footballer's answer is unchanged: `npm test`
- In a scripted Chromium run, a footballer is added from the list and from the empty state, and gets a new password on their page
- In the same run, a clip is watched and deleted from the grid, the grid then lacks it, and a clip that is in an order cannot be deleted and says why
- In the same run, Back closes the preview, then the page; during an upload Back changes nothing, and the page's own button asks first
- In the same run, a preview opened during an upload closes by its button, Escape and Back while the upload goes on, and Back does not close a page that shows a new password
- In the same run, a pool of 100 clips opens with pictures loaded only as they come into view
- Screenshots at 390x844, 360x640 and 1280x800 of the list, the empty list, a page with clips, without clips and with a missing picture match the prototype's layout, apart from what this plan leaves out, and show no covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

---

## Phase 5: "Wyślij klipy"

### Overview

Uploading gets its own tab: choose the footballer, watch each file arrive, remove a wrong one, and send all at once. The queue goes through `/10x-tdd`, the screen through `/10x-implement`.

### Changes Required:

#### 1. Upload queue

**File**: `src/react-app/lib/upload.ts`, `src/react-app/lib/upload.test.ts`, `src/react-app/lib/upload-steps.ts`

**Intent**: Separate arriving from being sent to the footballer, and let the list grow and shrink while it runs.

**Contract**: Each file has a stable ID of its own in the list. `UploadState` gains `ready` (in the bucket, not confirmed) and `publishing`. The queue offers:

- `add(files)`: appends and starts at once; at most `MAX_FILES` in the list together, otherwise none of the new ones is taken and the caller is told.
- `remove(id)`: stops the file if it is on its way, takes it off the list and asks the server to delete what arrived. That request is best effort and never blocks the list. A file already in the pool (`skipped`) is only taken off the list.
- `retry(id)`: runs a failed file again from the start.
- `publish()`: confirms every `ready` file, three at a time, with the present pauses. It is possible only when no file is waiting or on its way and at least one is ready. A clear refusal makes a file `failed`; an answer that stays unclear puts it back to `ready`, so the next "Wyślij" only repeats the confirmation, which is safe. `duplicate` makes it `skipped`.
- `clear()`: removes everything, as `remove` does for each.
- While files are being published, `add`, `remove`, `retry` and `clear` do nothing. Otherwise a removal could delete a file whose row is just being added, and the pool would show a clip without a file.
- Deletions, also those of `clear()`, go three at a time, and a 401 or 403 for them is ignored. `clear()` returns a promise that ends when they have.
- A 401 or 403 for any other request stops the queue as today.

All files sent together form one batch; after a completed sending the next files form a new one. What stays as it is: three at once, hashing one by one, the 60-second stall, pictures and their 15 seconds, the reasons for rejection.

#### 2. Removing a file that was never confirmed

**File**: `src/worker/clips/clips.ts`

**Intent**: A removed file must not stay in R2, unseen by everyone.

**Contract**: `DELETE /api/admin/footballers/:id/clips/:clipId` without a row also deletes the file and the picture under that ID, and still answers 204. The check for orders comes first in both cases, and an outage of it deletes nothing.

#### 3. The upload above the tabs

**File**: `src/react-app/lib/use-upload.ts` (new), `src/react-app/lib/back.ts`, `src/react-app/lib/back.test.ts`, `src/react-app/lib/use-back.ts`, `src/react-app/screens/AdminScreen.tsx`

**Intent**: Keep the files and their recipient while the administrator looks at orders or footballers.

**Contract**: "Unsent" means any file waiting, on its way, ready, publishing or failed. While there are unsent files:

- closing or reloading the page asks, through `beforeunload`, which Safari on an iPhone does not do;
- Back with no screen open, on any tab, asks "Porzucić niewysłane pliki?" instead of leaving the app. Agreeing calls `clear()` and stays in the app. For this `createBack` gains a guard: one history entry beneath all screens, put back when Back reaches it, and kept by `clear()` and `replace()` of the stack. Without the guard it works as before, so the footballer's screens do not change;
- changing the recipient, and "Wyślij klipy" on another footballer's page, ask "Porzucić niewysłane pliki?" and then call `clear()`; logging out asks the same, and waits for the deletions at most 5 seconds, because they need the session;
- "Pobierz" in an order is disabled with "Najpierw dokończ wysyłanie klipów.", because it navigates the page and could stop the upload.

Failed files alone neither disable "Pobierz" nor make closing the page or Back ask: nothing would be interrupted. Changing the recipient and logging out still ask.

While files are being published, which lasts seconds, the buttons that add, remove or repeat files, "Zmień", "Wyślij klipy" on a footballer's page and "Wyloguj" are disabled, and Back with no screen open does nothing.

The menu is now always visible, except over a preview.

#### 4. Screen

**File**: `src/react-app/screens/admin/SendClips.tsx` (new), `src/react-app/screens/admin/ClipUpload.tsx`, `src/react-app/screens/admin/FootballerClips.tsx`

**Intent**: The prototype's three steps. `ClipUpload` and the "Przerwać wgrywanie?" dialog go.

**Contract**:

- Recipient: "Do kogo trafią?" with the list of footballers; the empty state offers "Dodaj piłkarza". "Wyślij klipy" on a footballer's page comes here with them chosen.
- Files: the recipient with "Zmień", a field to choose files, later "Dodaj więcej plików", and dropping files anywhere on the tab from 768 px. A file dropped elsewhere in the panel must not open in the browser. Each file has its name, state, progress bar, "Ponów" after a failure and a button to remove it.
- States of a file: "Czeka", its percentage, "Gotowy", "Nie wgrał się", "Już jest w puli", or the reason for rejection.
- The button at the foot reads "Wgrywanie, gotowe 3 z 6" while files are on their way, then "Wyślij 6 klipów". With nothing ready and nothing on its way it reads "Wyślij" and is disabled. The total leaves out rejected files and those already in the pool.
- Sent: shown when no ready file is left and at least one clip was sent; when none was, the list stays with the failed files and their "Ponów". The number counts all clips sent since the last sent screen, also over several tries. "Wysłano 6 klipów", "<imię> ma je już w swoich klipach.", with the number of files that did not go and of clips without a picture, if any; "Zobacz klipy piłkarza" and "Wyślij kolejne". Files that failed are still listed after "Wyślij kolejne".
- When some confirmations stay unclear, the list stays, with "Nie udało się wysłać wszystkich klipów. Spróbuj ponownie."; clips already sent leave the list.
- Forms of "klip" come from `clipsText`.

#### 5. Documentation

**File**: `README.md`

**Intent**: The section "Clips" describes the old way.

**Contract**: Clips reach the footballer only after "Wyślij"; closing the page before that means uploading again; a file left behind by a closed page can remain in R2; an iPhone does not ask before closing the page.

### Success Criteria:

#### Automated Verification:

- Tests confirm that no file is confirmed before `publish()`, that `publish()` does nothing while a file is on its way, and that it confirms exactly the ready files, as one batch: `npm test`
- Tests confirm that a file added during a run is uploaded, that the limit of 100 counts the whole list, and that a removed file is stopped, asked to be deleted and never confirmed
- Tests confirm that an unclear confirmation leaves the file ready and the next `publish()` repeats only the confirmation, that a clear refusal makes it failed, and that a retried file goes with the others
- Tests confirm that adding, removing, repeating and clearing do nothing while files are published, and that clearing deletes three at a time and ignores a 401
- Tests confirm that the guard keeps Back in the app with and without screens open, survives `clear()` and `replace()`, and that without it Back works as before
- The queue's existing tests still pass, changed only where a file now waits for `publish()`
- Tests confirm that deleting an unconfirmed clip removes its file and picture and gives 204, and that an outage of orders deletes nothing
- In a scripted Chromium run, six files are uploaded, one is removed and five are sent; the footballer sees none before "Wyślij" and exactly five after it, and the bucket no longer holds the removed file
- In the same run, an upload goes on while "Zamówienia" and "Piłkarze" are open, a failed file succeeds after "Ponów", and a file already in the pool is not counted
- In the same run, changing the recipient, logging out and reloading with unsent files ask first, and "Pobierz" is disabled meanwhile
- In the same run, Back on each tab with unsent files asks and stays in the app, and a failed file alone neither blocks "Pobierz" nor makes Back ask
- In the same run, files that are all in the pool already leave "Wyślij" disabled, a sending in which every file is refused shows no sent screen, and one finished at the second try shows the number of all its clips
- In the same run, dropped files join the list, and a file dropped on another tab does not leave the app
- Screenshots at 390x844, 360x640 and 1280x800 of choosing the footballer, the files in every state, the sent screen and the full menu match the prototype's layout and show no covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On a computer, real clips sent from the live app reach the test footballer only after "Wyślij"
- On a phone, the four-part menu and sending clips are comfortable to use

---

## Testing Strategy

### Unit Tests:

- The Worker's routes against the fakes: orders, download links, the storage check, deleting an unconfirmed clip.
- The upload queue without a browser, as now.
- Edge cases: a missing clip, a missing name, odd file names, unclear confirmations, removing a file in each state.

### Integration Tests:

- Scripted Chromium runs against `npm run dev`, the fake server and local R2, as in S-03 and S-04. They are not committed as a suite.
- The download header is proved only on the real R2, by the smoke test.

### Manual Testing Steps:

1. As the test footballer, send an order with notes and a link.
2. As an administrator, open it in the live app, copy a name and download two clips.
3. Send three clips to the test footballer and check their app before and after "Wyślij".

## Performance Considerations

- The list of orders signs one link per order and reads all orders and accounts. This is fine for the present number of users; there is no paging.
- A pool signs one more link per clip. Signing is local. Pictures are about 12 KB and load lazily.

## Migration Notes

- No change in the database. Rolling the Worker back needs nothing.
- A panel left open during the deploy of Phase 5 keeps the old upload, which still works: the routes only gain behaviour.
- Until Phase 5 clips still appear to the footballer one by one, as today.

## References

- Research: `context/changes/order-review/research.md`
- Orders and their lock: `context/archive/2026-12-28-send-selection/plan.md`
- Prototype: version and copy named in "Implementation Approach"
- Patterns: `src/worker/routes/admin-clips.ts`, `src/react-app/screens/footballer/Reel.tsx`, `src/react-app/screens/FootballerScreen.tsx` (menu, stack of screens)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Orders and Download API

#### Automated

- [x] 1.1 Tests confirm that the list holds orders of several footballers, newest first, each with its footballer, number of clips, time and a signed picture of its first clip: `npm test` — 7892094
- [x] 1.2 Tests confirm that one order gives its notes and its clips with names in the stored order, that a clip gone from the pool has null name and picture, and that an account that is no longer a footballer gives a null name — 7892094
- [x] 1.3 Tests cover 401, 403 for a footballer, 404 for an unknown and a malformed ID, and 503 when orders, clips or accounts cannot be read, for every new route — 7892094
- [x] 1.4 Tests confirm that a download link carries the encoded name for Polish letters, quotation marks, brackets, a colon and a lone surrogate, that the link holds no `+`, and that a missing row or a missing file gives 404 — 7892094
- [x] 1.5 Tests confirm that no log line holds notes, names, keys or links — 7892094
- [x] 1.6 Tests confirm that the storage check names `r2_download` when the header does not come back and when the link is refused, logs the two differently, and deletes its object — 7892094
- [x] 1.7 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 7892094
- [x] 1.8 The deploy run succeeds, and its smoke test proves the download header on the real R2 — 7892094

### Phase 2: Dark Frame and Menu

#### Automated

- [x] 2.1 In a scripted Chromium run, every existing function works in the new frame: adding a footballer, a new password, uploading, watching and deleting a clip, and the question before leaving an upload — b7c1dc3
- [x] 2.2 In the same run, "Wyloguj" in "Profil" leads to a light login screen, and a footballer's screens look as before — b7c1dc3
- [x] 2.3 Screenshots at 390x844, 360x640, 768x1024 and 1280x800 of both tabs, an open pool and each dialog show no light surface, covered control or horizontal scrolling — b7c1dc3
- [x] 2.4 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — b7c1dc3
- [x] 2.5 The deploy run for the push succeeds — b7c1dc3

### Phase 3: "Zamówienia"

#### Automated

- [x] 3.1 In a scripted Chromium run, an order sent by a footballer appears first in "Zamówienia" after the tab is opened again, with its name, number of clips and day — 6e1e9ec
- [x] 3.2 In the same run, the order shows its notes with a working link, and every clip with its own name and picture; copying puts exactly that name on the clipboard, and a refused copy shows its message — 6e1e9ec
- [x] 3.3 In the same run, with the attachment header added to the local bucket's answer, "Pobierz" saves a file with the clip's bytes under its original name with Polish letters, the page stays, and two clips with one name give two different files — 6e1e9ec
- [x] 3.4 In the same run, a deleted file, an outage of each source and an expired session show the states above, and a clip that is gone shows the plain tile — 6e1e9ec
- [x] 3.5 In the same run, Back closes the preview, then the order, and keeps the list; choosing a tab from an order closes it — 6e1e9ec
- [x] 3.6 Screenshots at 390x844, 360x640 and 1280x800 of the list, the empty list, an order with long names and notes, and the preview match the prototype's layout and show no covered control or horizontal scrolling — 6e1e9ec
- [x] 3.7 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 6e1e9ec
- [x] 3.8 The deploy run for the push succeeds — 6e1e9ec

#### Manual

- [ ] 3.9 On a computer, a clip downloaded from an order in the live app opens and has its original name
- [ ] 3.10 In Safari on a Mac or an iPhone, "Pobierz" saves the clip and copying a name works

### Phase 4: "Piłkarze"

#### Automated

- [x] 4.1 Tests confirm that each clip in the administrator's list has its own signed picture, that a failed signing gives 503, and that the footballer's answer is unchanged: `npm test` — 963b87e
- [x] 4.2 In a scripted Chromium run, a footballer is added from the list and from the empty state, and gets a new password on their page — 963b87e
- [x] 4.3 In the same run, a clip is watched and deleted from the grid, the grid then lacks it, and a clip that is in an order cannot be deleted and says why — 963b87e
- [x] 4.4 In the same run, Back closes the preview, then the page; during an upload Back changes nothing, and the page's own button asks first — 963b87e
- [x] 4.5 In the same run, a preview opened during an upload closes by its button, Escape and Back while the upload goes on, and Back does not close a page that shows a new password — 963b87e
- [x] 4.6 In the same run, a pool of 100 clips opens with pictures loaded only as they come into view — 963b87e
- [x] 4.7 Screenshots at 390x844, 360x640 and 1280x800 of the list, the empty list, a page with clips, without clips and with a missing picture match the prototype's layout, apart from what this plan leaves out, and show no covered control or horizontal scrolling — 963b87e
- [x] 4.8 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 963b87e
- [x] 4.9 The deploy run for the push succeeds — 963b87e

### Phase 5: "Wyślij klipy"

#### Automated

- [x] 5.1 Tests confirm that no file is confirmed before `publish()`, that `publish()` does nothing while a file is on its way, and that it confirms exactly the ready files, as one batch: `npm test` — fd4c800
- [x] 5.2 Tests confirm that a file added during a run is uploaded, that the limit of 100 counts the whole list, and that a removed file is stopped, asked to be deleted and never confirmed — fd4c800
- [x] 5.3 Tests confirm that an unclear confirmation leaves the file ready and the next `publish()` repeats only the confirmation, that a clear refusal makes it failed, and that a retried file goes with the others — fd4c800
- [x] 5.4 Tests confirm that adding, removing, repeating and clearing do nothing while files are published, and that clearing deletes three at a time and ignores a 401 — fd4c800
- [x] 5.5 Tests confirm that the guard keeps Back in the app with and without screens open, survives `clear()` and `replace()`, and that without it Back works as before — fd4c800
- [x] 5.6 The queue's existing tests still pass, changed only where a file now waits for `publish()` — fd4c800
- [x] 5.7 Tests confirm that deleting an unconfirmed clip removes its file and picture and gives 204, and that an outage of orders deletes nothing — fd4c800
- [x] 5.8 In a scripted Chromium run, six files are uploaded, one is removed and five are sent; the footballer sees none before "Wyślij" and exactly five after it, and the bucket no longer holds the removed file — fd4c800
- [x] 5.9 In the same run, an upload goes on while "Zamówienia" and "Piłkarze" are open, a failed file succeeds after "Ponów", and a file already in the pool is not counted — fd4c800
- [x] 5.10 In the same run, changing the recipient, logging out and reloading with unsent files ask first, and "Pobierz" is disabled meanwhile — fd4c800
- [x] 5.11 In the same run, Back on each tab with unsent files asks and stays in the app, and a failed file alone neither blocks "Pobierz" nor makes Back ask — fd4c800
- [x] 5.12 In the same run, files that are all in the pool already leave "Wyślij" disabled, a sending in which every file is refused shows no sent screen, and one finished at the second try shows the number of all its clips — fd4c800
- [x] 5.13 In the same run, dropped files join the list, and a file dropped on another tab does not leave the app — fd4c800
- [x] 5.14 Screenshots at 390x844, 360x640 and 1280x800 of choosing the footballer, the files in every state, the sent screen and the full menu match the prototype's layout and show no covered control or horizontal scrolling — fd4c800
- [x] 5.15 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — fd4c800
- [x] 5.16 The deploy run for the push succeeds — fd4c800

#### Manual

- [ ] 5.17 On a computer, real clips sent from the live app reach the test footballer only after "Wyślij"
- [ ] 5.18 On a phone, the four-part menu and sending clips are comfortable to use
