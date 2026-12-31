# Who Waits for a Reel: Implementation Plan

## Overview

The footballers list shows who waits for a reel, and a footballer's page holds their waiting orders, ready reels and clips. The separate "Zamówienia" tab goes. On a computer the panel gets the prototype's side column, path, table and search. Roadmap S-16 (MS-01, MS-02, MS-06, and MS-08 for what must stay).

## Current State Analysis

- `GET /api/admin/footballers` gives ID, name and e-mail only. No request gives an administrator one footballer's orders. All needed data is in the tables, so no SQL is needed.
- Orders are reached only through `AdminOrders.tsx`. That list includes orders of an account whose role was changed by hand, shown as "Nieznany piłkarz".
- `AdminScreen` shows a footballer's page *or* an order in one layer (`AdminScreen.tsx:212-263`), never an order over the page.
- `Footballers.tsx` and the recipients in `SendClips.tsx` each fetch the list on mount and never again.
- From 768 px the menu is a 220 px column and every screen is at most 720 px wide (`AdminFrame.tsx:36, 66`).

## Desired End State

An administrator opens the panel and sees at once who waits: a yellow dot, "1 zamówienie", those footballers first. A tap opens the footballer with their waiting orders; a tap on one opens the order, and Back returns to the same place on the page. Every order that exists can be reached this way. On a computer the same is done from a table with search and from the side column.

Verified by Worker tests, unit tests and scripted browser runs against the fake server at 360, 390, 768, 1024 and 1280 px.

### Key Discoveries:

- `listOrders` (`src/worker/orders/orders.ts:40`) already joins one footballer's orders with the reel that counts, newest first.
- An order can have two reel rows for a while, so ready orders are counted, not rows of `reels`.
- `test/fake-tables.ts:79-90` lets every row through for a filter it does not know, so a wrong count of removed clips would pass today.
- `back.replace` (`src/react-app/lib/back.ts:106`) does not handle a close that is still on its way, which `clear` does. The side column makes that case reachable.
- The prototype is `/mnt/project-files/prototyp/wersja-1798571074-bcd8/`: `Main.dc.html` lines 22-65 (computer), 453-489 (phone), 549 (menu), 845-846, 897-900, 921-923 (rules), and `motyw.css` (sizes).

## Decisions of the User (2026-12-31)

| Question | Decision |
|---|---|
| Where does "Ustaw nowe hasło" go? | A quieter button under the footballer's details, on both layouts |
| Orders of an account that is no longer a footballer's | A row "Nieznany piłkarz" at the end of the list, only when such an account has orders. It opens the orders, reels and clips, without sending clips or setting a password |
| Does the number of clips include those the footballer removed? | No. 20 sent and 3 removed is "17 klipów"; the grid still shows 20 tiles, 3 of them marked |
| Order among those who wait | Alphabetical |
| Phases | The four below |

Told to the user with the phases: search finds "Zając" for "zajac"; the side column starts hidden on a narrow screen; the order's look, clip filters and the sending screen wait for their own slices.

## What We're NOT Doing

- Filters and signs on the administrator's clip tiles (S-18), the order's own look and dropping a reel's file (S-17), the sending screen (S-19).
- The new-footballer window, the profile, the clip preview as a centred window, and the remaining empty states (S-20). E-mail links (S-21).
- Sorting by how long someone waits, and dates on the list.
- Search on the phone: the prototype has none.
- shadcn's `sidebar` component: it brings 726 lines and three more components for one hidden column.
- A list of all orders, counting in the database, SQL changes, and any change to the footballer's screens.
- Live updates. The list refreshes at the moments named in Phase 2.

## Implementation Approach

Four phases, each pushed to `main` and safe to be live by itself. The API only adds fields and a route at first. "Zamówienia" goes in Phase 3, in the same push that opens every order from a footballer's page. The old list request goes one deploy later, in Phase 4, so that a page opened before Phase 3 keeps working in between.

Phase 1 goes through `/10x-tdd`. In Phases 2, 3 and 4 the first change goes test-first, the rest through `/10x-implement`. One thread carries all phases. Rows under Manual need a phone or a tablet: they stay unticked and are listed as not checked in the closing message.

Sizes and texts not repeated here are read from the prototype at the lines given.

## Critical Implementation Details

- **A refresh nobody asked for never leaves the screen.** `onRefused` on a 401 or 403 replaces the whole panel, which would lose a password that is shown once, or files not sent yet. Coming back to the browser tab after copying a password is exactly when a refresh runs. So a background refresh that is refused counts as a failed one, and only the first load and "Spróbuj ponownie" may leave. The open order follows the same rule from Phase 3: today its refresh in `AdminOrder.tsx:75-84` leaves.
- **Unknown accounts travel apart from `footballers`,** so that they can never be offered as recipients of clips.
- **The page stays mounted under an order,** `inert`, so that its tab and scroll position survive. `covered` on the page then means an order as well as a preview.
- **An order is opened only from a page.** Its Back always has a footballer's page beneath it.

## Phase 1: The API

### Overview

The list says how much waits, how much is ready and how many clips there are. One footballer's orders can be read. Nothing on the screens changes.

### Changes Required:

#### 1. The fake tables

**File**: `test/fake-tables.ts`

**Intent**: Let a test catch a count that includes removed clips.

**Contract**: `matching` understands `is.null`. A filter of an unknown form on a column throws instead of letting every row through; `select`, `order`, `offset`, `limit`, `on_conflict` and `columns` are not filters.

#### 2. Narrow reads

**File**: `src/worker/orders/table.ts`, `src/worker/clips/table.ts`

**Intent**: Read only what counting needs, across all footballers.

**Contract**: Orders: `id` and `footballer_id` of every order. Clips: `id` and `footballer_id` of every clip with `removed_at is null`. Both through `readAll`, ordered by `id`. Reels use the existing `listAll`.

#### 3. The footballers list with counts

**File**: `src/worker/accounts/footballer-list.ts` (new), `src/worker/routes/admin-footballers.ts`

**Intent**: Join accounts with counts, and find orders whose account is no longer a footballer's.

**Contract**: `GET /api/admin/footballers` answers `{ footballers: { id, name, email, waiting, reels, clips }[], unknown: { id, waiting, reels, clips }[] }`. `waiting` counts orders without a reel, `reels` orders with at least one, `clips` clips not removed. `footballers` keeps today's Polish order. `unknown` holds each owner of an order who is not in `footballers`, ordered by ID, and is empty when there is none. If any source cannot be read the answer is 503 with that source's error, as in `admin-orders.ts`. `listFootballers` and the answer to adding a footballer stay as they are.

#### 4. One footballer's orders

**File**: `src/worker/orders/admin-orders.ts`, `src/worker/routes/admin-footballers.ts`

**Intent**: Everything the page shows about orders, in one request.

**Contract**: `GET /api/admin/footballers/:id/orders` answers `{ orders: { id, createdAt, notes, clipCount, pictures, reel }[] }`, newest first, built on `listOrders`. `pictures` are links to the first four clips' pictures in the order's own sequence for a waiting order, and only the first clip's for one with a reel, because a reel's picture may be missing. `reel` is `{ id, picture }` or null. A malformed ID gives 404 and the ID is lower-cased, as for clips. The account is not checked: an unknown one with orders gives them, and an ID with no orders gives an empty list. Unreadable tables or storage give 503.

### Success Criteria:

#### Automated Verification:

- Counts are right for no orders, for waiting and ready together, for an order with two reels, and after a reel is removed
- A clip the footballer removed is not counted, and the same test fails when the filter is taken out
- Counts are right with more than 1000 orders and more than 1000 clips
- An account whose role was changed is in `unknown` with its counts and not in `footballers`, and one without orders is in neither
- Each unreadable source (accounts, orders, reels, clips) gives 503 for the list
- One footballer's orders hold only theirs, newest first, with at most four pictures when waiting and one when ready
- The orders of an unknown account are given, and a malformed ID gives 404
- The new route gives 401 without a session and 403 to a footballer
- No log holds a name, a note or a link
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

---

## Phase 2: The Footballers List

### Overview

The list shows who waits and refreshes itself. The "Zamówienia" tab still works as before.

### Changes Required:

#### 1. A list that stays fresh

**File**: `src/react-app/lib/fresh.ts` and its test (new), `src/react-app/lib/use-fresh.ts` (new)

**Intent**: One place for the refresh rules that `AdminOrders.tsx:32-59` has inline, used by the footballers list here and the page's orders in Phase 3.

**Contract**: Without React, DOM or clock in `fresh.ts`. States: loading, failed, loaded; with `stale` when the last refresh over loaded data failed, and `retrying`. Only the newest answer counts. A failed refresh keeps the data. Each load is either asked for (first load, "Spróbuj ponownie") or in the background, and only one that was asked for calls `onRefused`. The hook also refreshes in the background when the document becomes visible.

#### 2. The words and the order of the list

**File**: `src/react-app/lib/footballers.ts` and its test (new), `src/react-app/lib/watching.ts`, `src/react-app/lib/api.ts`

**Intent**: The rules of the list, apart from the screen.

**Contract**: Waiting footballers first, otherwise the given order. "1 zamówienie", "2 zamówienia", "5 zamówień", "12 zamówień", "22 zamówienia". Clips by `clipsText`, or "Brak klipów" for none. Whether anyone waits looks at `footballers` only, never at `unknown`. `form` in `watching.ts` is exported. `api.ts` gets the type of a listed footballer (`Footballer` with the counts) and of an unknown one.

#### 3. One list for the panel

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/Footballers.tsx`, `src/react-app/screens/admin/SendClips.tsx`

**Intent**: The list, the choice of a recipient and the menu's dot show the same data.

**Contract**: `AdminScreen` holds the list and passes it down; `Footballers` and `Recipients` no longer fetch. It refreshes when "Piłkarze" or "Wyślij klipy" is opened, when a screen over the tabs closes, when the reel's state changes, when a removal of a reel is answered, when clips were sent or one was deleted, after a footballer was added, and on return to the browser tab. Adding with an unclear answer still shows the list anew, and the refresh after a new password still waits until its window is closed. Recipients stay alphabetical, with e-mail, and never include `unknown`.

#### 4. The rows

**File**: `src/react-app/screens/admin/Footballers.tsx`, `src/react-app/screens/admin/StaleNotice.tsx` (new)

**Intent**: The prototype's row (line 453-458).

**Contract**: Initials, the name with the number of clips under it, and for those who wait an 8 px `saved` dot with the number of orders. The e-mail is no longer shown here. The notice of a failed refresh is the one from `AdminOrders.tsx`, made a component, with the text "Nie udało się odświeżyć listy. To, co widać, może być nieaktualne." Loading, failed and empty states stay. An unknown account is not shown until Phase 3, because its page cannot open yet.

#### 5. The dot in the menu

**File**: `src/react-app/screens/admin/AdminFrame.tsx`

**Intent**: Seen from every tab that someone waits.

**Contract**: The `saved` dot on the icon of "Piłkarze" while anyone waits, with the button then named "Piłkarze, ktoś czeka na rolkę".

### Success Criteria:

#### Automated Verification:

- Unit tests of `fresh.ts` cover a late older answer, a failed refresh over data, a failed first load, a retry, and a 401 on a background refresh and on an asked-for load
- Unit tests of `footballers.ts` cover the order, the words for 0, 1, 2, 5, 12 and 22, and an unknown account that waits lighting no dot
- Scripted browser run: a new order appears after returning to the browser tab, and the mark goes after a reel is added to the last waiting order and comes back after it is removed
- Scripted browser run: with the session ended, returning to the browser tab while a new password is shown keeps the password on the screen
- Scripted browser run: a failed refresh keeps the rows with the notice, and "Spróbuj ponownie" clears it
- Scripted browser run: choosing a recipient, adding a footballer and deleting a clip work as before, and the numbers follow
- Screenshots at 390x844 and 360x640 next to the prototype: the list with and without someone waiting, a long name, and the menu's dot
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a phone the list is refreshed after coming back from another app

---

## Phase 3: The Footballer's Page

### Overview

The page holds orders, reels and clips, an order opens over it, and "Zamówienia" goes from the menu.

### Changes Required:

#### 1. Which tab opens, and an order's excerpt

**File**: `src/react-app/lib/footballers.ts` and its test

**Intent**: Two more rules that need no screen.

**Contract**: The starting tab is "Zamówienia" when something waits, else "Rolki" when there is a reel, else "Klipy", from the counts of the row that was opened. After sending clips it is always "Klipy". The excerpt is the notes without web addresses (by `linkParts`) on one line, or `clipsText` when nothing is left.

#### 2. Layers

**File**: `src/react-app/screens/admin/AdminFrame.tsx`, `src/react-app/screens/AdminScreen.tsx`

**Intent**: An order lies over the page instead of replacing it.

**Contract**: `over` becomes a list of layers, each with its own scrolling, and all but the top one `inert`, like the tab beneath. A footballer on the stack carries `id`, `name` and `email` that may be null, and a starting tab. An order carries its ID and the time it was sent. `covered` for the page is true under an order or anything over it. A layer takes the focus when it opens and gives it back to what opened it when it closes, as `AdminClipPreview.tsx` does; if that is gone, the focus goes to the layer that is then on top. The preview's link and pool data take "Nieznany piłkarz" for a missing name.

#### 3. The page

**File**: `src/react-app/screens/admin/FootballerPage.tsx` (from `FootballerClips.tsx`), with its sections in files of their own where that keeps each readable

**Intent**: The prototype's page on a phone (lines 460-489), with what MS-08 keeps.

**Contract**:
- Top row with "Wróć do piłkarzy" and the name as `h1`; under it initials, e-mail and "Wyślij klipy"; under that the quieter "Ustaw nowe hasło". Every button has at least 44 px to touch.
- Three tabs that stay at the top while scrolling. The chosen tab lives as long as the page.
- "Zamówienia": only waiting ones, newest first, with the first clip's picture, the number of clips and `sentAt`. Empty: "Nic nie czeka na montaż."
- "Rolki": orders with a reel as 9:16 tiles with the reel's picture (the first clip's as `fallback`) and `sentDay` of the order, named "Rolka z 28 grudnia". Empty: "Nie ma jeszcze gotowych rolek."
- "Klipy": today's grid with the marks of removed clips.
- Orders and clips load apart, and each has its own loading and failed state. Orders refresh by the rules of `fresh.ts`: when the order over the page closes, when the reel's state changes, when a removal is answered, and on return to the browser tab. The stale notice reads "Nie udało się odświeżyć zamówień. To, co widać, może być nieaktualne." It stands beneath the tabs, in "Zamówienia" and in "Rolki", and is not sticky here, so that it never covers the tabs.
- Without an account: "Nieznany piłkarz", "?" for initials, no e-mail, no "Wyślij klipy", no "Ustaw nowe hasło".
- The phone's Back is still held while a password is shown.

#### 4. The row "Nieznany piłkarz"

**File**: `src/react-app/screens/admin/Footballers.tsx`

**Intent**: No order without a way to it.

**Contract**: One row for each entry of `unknown`, after all footballers, with its clips and the number of waiting orders but no dot. It is also shown when there are no footballers at all, in place of the empty state.

#### 5. "Zamówienia" goes

**File**: `src/react-app/screens/admin/AdminOrders.tsx` (deleted), `AdminFrame.tsx`, `AdminScreen.tsx`, `AdminOrder.tsx`, `src/react-app/lib/watching.ts`, `src/react-app/lib/api.ts`, `README.md`

**Intent**: One way to an order.

**Contract**: The tab, its screen, `orderText` with its test, and `AdminOrderSummary` in the app are gone. The order's back button is named "Wróć do piłkarza". In `AdminOrder.tsx` only the first load and "Spróbuj ponownie" call `onRefused`; a refresh on return to the browser tab, after the reel's state changed or after a removal that is refused keeps the order with its stale notice. README's "Orders" describes the new way and the moments of refreshing. `GET /api/admin/orders` stays until Phase 4.

### Success Criteria:

#### Automated Verification:

- Unit tests cover the starting tab for each case, and the excerpt for notes with text, with text and an address, with an address only, and with none
- Scripted browser run: from an order opened far down the page, Back by the button and by the browser returns to the same tab and scroll position
- Scripted browser run: a reel added to an order moves it from "Zamówienia" to "Rolki" after closing it, and removing the reel moves it back
- Scripted browser run: "Nieznany piłkarz" appears after a role is changed, and its order, reel and clips open, with neither button on the page
- Scripted browser run: every order in the fake tables is reached from the list
- Scripted browser run: "Zobacz klipy piłkarza" after sending opens "Klipy", also for a footballer who waits
- Scripted browser run: a shown password survives the phone's Back and a return to the browser tab with the session ended, and deleting a clip refreshes the grid
- Scripted browser run: with orders unreadable the clips still show, and the other way round
- Scripted browser run: with an order open, files chosen for sending and the session ended, returning to the browser tab keeps the order with its notice and the files
- Scripted browser run: by keyboard, an order opened from the page takes the focus, and closing it returns the focus to its row
- Screenshots at 390x844 and 360x640 next to the prototype: the three tabs, their empty states, the stale notice, a reel without a picture, a long name and e-mail, and the unknown footballer
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On an iPhone in Safari and on an Android phone, the swipe or button Back from an order returns to the page where it was left

---

## Phase 4: The Computer Layout

### Overview

From 768 px the panel gets the side column, the path, the table with search and the page's panels. The phone does not change.

### Changes Required:

#### 1. Search, and jumping between footballers

**File**: `src/react-app/lib/footballers.ts` and its test, `src/react-app/lib/back.ts` and its test

**Intent**: The two rules under the new layout.

**Contract**: Search matches a part of "name e-mail", without regard to letter case, outer spaces and Polish letters in either direction, "ł" included. An unknown account matches by "Nieznany piłkarz". `replace` called while a close is on its way leaves exactly the new screen open (`clear` already handles this case for leaving none), with and without the guard. With one screen open the new entry is pushed only after the close has arrived: in Chromium a `pushState` right after `back()` ends on the entry beneath all screens, which the fake history in `back.test.ts` does not show.

#### 2. The frame

**File**: `src/react-app/screens/admin/AdminFrame.tsx`, with the column and the top bar in files of their own

**Intent**: The prototype's lines 22-36 on our own frame.

**Contract**:
- Below 768 px the floating menu, from 768 px the column and the top bar; the other one is not displayed and so not reachable by keyboard.
- Column, 256 px, in the `sidebar` colours: "Foot Reel / Administrator" and "Piłkarze", which open the list; all footballers in alphabetical order, with the dot and the hidden text "czeka na montaż" for those who wait; "Wyślij klipy"; at the foot the administrator's name and e-mail, which open the profile. The footballers scroll inside the column, and the open one is marked, also under an order. Unknown accounts are not in the column: the table leads to them.
- Top bar, 64 px: a button "Pokaż lub ukryj menu" with `aria-expanded`, the path, and one action on the right. "Dodaj piłkarza" on the list, "Wyślij klipy" on a footballer's page (disabled while files are being sent, absent for an unknown one), nothing elsewhere.
- The column starts shown from 1024 px and hidden from 768 to 1023 px. Once the button is used, that choice holds until the page is reloaded.
- The list and the footballer's page use the whole width with 24 px around. An order, sending and the profile keep 720 px.

#### 3. The path

**File**: `src/react-app/screens/AdminScreen.tsx`, `AdminOrder.tsx`, `AdminProfile.tsx`, `SendClips.tsx`

**Intent**: Say where one is, and lead back.

**Contract**: "Piłkarze", "Piłkarze > Kuba Nowak", "Piłkarze > Kuba Nowak > Zamówienie z 28 grudnia" ("Rolka z ..." once the order has a reel, following what the open order last loaded), "Wyślij klipy", "Profil". The last part is the `h1`. "Piłkarze" goes through `back.clear`, the footballer through `back.close`; the pressed part stops being a button, so the focus moves as for any closed layer. From 768 px the screens' own title and back rows are not displayed. At every width exactly one `h1` is displayed or read out, not counting those in `inert` layers: on the profile and after sending, the big text becomes an `h2` or a paragraph, and a phone gets a visually hidden `h1`.

#### 4. Moving from the column

**File**: `src/react-app/screens/AdminScreen.tsx`

**Intent**: One click from anywhere to a footballer.

**Contract**: The same steps as leaving a tab today (what was sent is tidied up), then "Piłkarze" with the footballer in place of all open screens, by `replace` when any is open. Files not sent yet stay as they are, as on a change of tab today. Clicking the open footballer closes what is over their page.

#### 5. The table

**File**: `src/react-app/screens/admin/Footballers.tsx`

**Intent**: The prototype's lines 38-50.

**Contract**: The search field "Szukaj piłkarza" and a real `table`: "Piłkarz" (initials, name, e-mail), "Czeka na montaż" (the dot with the number, or "Nic"), "Gotowe rolki", "Klipy". The whole row opens the footballer, and the name in it is a button for the keyboard. Same order as on the phone, unknown accounts last. Nothing found: "Nie ma takiego piłkarza." When the table itself is narrower than 560 px (a container query), "Gotowe rolki" and "Klipy" are not displayed. The window for adding is opened by the action in the top bar as well as from the phone's plus and the empty state.

#### 6. The page's panels

**File**: `src/react-app/screens/admin/FootballerPage.tsx` and its sections

**Intent**: The prototype's lines 56-65.

**Contract**: One tree for both layouts: below 768 px a section is displayed only when its tab is open, from 768 px all three are and the tabs are not. "Zamówienia" and "Gotowe rolki" side by side from 1024 px, one under the other below, and "Klipy" under them. A waiting order has up to four small pictures, `sentAt` and the excerpt; the panel scrolls inside itself above 216 px. Reels are a row that scrolls sideways. The grid fills the width with tiles of at least 112 px. "Ustaw nowe hasło" stands under the details.

#### 7. The old list request goes

**File**: `src/worker/orders/admin-orders.ts`, `src/worker/orders/table.ts`, `src/worker/routes/admin-orders.ts`, `src/worker/admin-orders.test.ts`

**Intent**: Nothing uses it since Phase 3.

**Contract**: `GET /api/admin/orders` without an ID, `listAdminOrders`, its type, the full `listAll` of orders and their tests are removed. The routes for one order and its reel stay.

### Success Criteria:

#### Automated Verification:

- Unit tests of search cover "zajac" for "Zając", "Łuk" and "luk" for "Łukasz", an e-mail, outer spaces, nothing found, and an unknown account
- Unit tests of `replace` cover a close on its way with one and with two screens open, with and without the guard
- Scripted run of `back.ts` in a real browser: `close` and `replace` called at once, with one and with two screens open, leave the new screen, and one Back closes it without leaving the app
- `GET /api/admin/orders` gives 404 to an administrator, and one order still opens
- Scripted browser run at 1280 px: from an order of one footballer to another through the column, then the browser's Back leads to the list
- Scripted browser run at 1280 px: files chosen for sending are still there after a jump through the column and a return
- Scripted browser run at 1280 px: each part of the path leads where it says, and the last part changes from "Zamówienie z" to "Rolka z" after a reel is added
- Scripted browser run at 1280 px: the column's dot goes after a reel is added, without reloading
- Scripted browser run at 768, 1024 and 1280 px, with the column shown and hidden: nothing overlaps or scrolls the page sideways, also with a name and an e-mail of 60 characters
- By keyboard alone at 1280 px: search, open a footballer, open an order, go back by the path; the focus is always visible
- Exactly one `h1` outside `inert` layers is displayed or read out on every screen at 390 and 1280 px
- Screenshots at 1280x800 and 768x1024 next to the prototype: list, nothing found, page, order, sending, profile; and at 390x844 the phone screens unchanged since Phase 3
- `npm test`, `npm run check` and `npm run lint` pass
- The deploy and its smoke test pass

#### Manual Verification:

- On a tablet held upright the column opens and closes, and the table can be read

---

## Testing Strategy

### Unit Tests:

- Worker: counts, unknown accounts, one footballer's orders, failures, access (Phase 1).
- App, without a browser: `fresh.ts`, `footballers.ts`, `back.ts`.

### Integration Tests:

- Scripted browser runs with Playwright against `npm run dev` and `test/fake-auth-server.ts` (README, "Without Supabase"). A change of role, more orders and missing data are set up through the fakes. The scripts are not kept in the repository, as in earlier changes.

### Manual Testing Steps:

1. On a phone, open the panel, go to another app and return: the list is current.
2. Open a waiting order from far down a page and go Back by the phone's gesture.
3. On an upright tablet, open and close the side column and read the table.

## Performance Considerations

The list costs one request per started 1000 rows of orders, reels and clips, plus the empty page that ends each read, and the accounts. That is fine for tens of thousands of clips; beyond that, counting in the database is the next step. The three reads and the accounts run at the same time. Hidden sections of the page load pictures lazily.

## Migration Notes

No data changes. After Phase 3 a page opened earlier still gets `GET /api/admin/orders`. After Phase 4 such a page shows "Nie udało się pobrać zamówień." until it is reloaded. Each phase can be reverted by itself, but Phase 3 not without Phase 4.

## References

- Related research: `context/changes/admin-footballers/research.md`
- Refresh pattern: `src/react-app/screens/admin/AdminOrders.tsx:32-59`, `src/react-app/screens/admin/AdminOrder.tsx:75-84`
- One footballer's orders: `src/worker/orders/orders.ts:40`
- Prototype: `/mnt/project-files/prototyp/wersja-1798571074-bcd8/`, live at https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The API

#### Automated

- [x] 1.1 Counts are right for no orders, for waiting and ready together, for an order with two reels, and after a reel is removed — 1805184
- [x] 1.2 A clip the footballer removed is not counted, and the same test fails when the filter is taken out — 1805184
- [x] 1.3 Counts are right with more than 1000 orders and more than 1000 clips — 1805184
- [x] 1.4 An account whose role was changed is in `unknown` with its counts and not in `footballers`, and one without orders is in neither — 1805184
- [x] 1.5 Each unreadable source (accounts, orders, reels, clips) gives 503 for the list — 1805184
- [x] 1.6 One footballer's orders hold only theirs, newest first, with at most four pictures when waiting and one when ready — 1805184
- [x] 1.7 The orders of an unknown account are given, and a malformed ID gives 404 — 1805184
- [x] 1.8 The new route gives 401 without a session and 403 to a footballer — 1805184
- [x] 1.9 No log holds a name, a note or a link — 1805184
- [x] 1.10 `npm test`, `npm run check` and `npm run lint` pass — 1805184
- [x] 1.11 The deploy and its smoke test pass — 1805184

### Phase 2: The Footballers List

#### Automated

- [x] 2.1 Unit tests of `fresh.ts` cover a late older answer, a failed refresh over data, a failed first load, a retry, and a 401 on a background refresh and on an asked-for load — 2536ff5
- [x] 2.2 Unit tests of `footballers.ts` cover the order, the words for 0, 1, 2, 5, 12 and 22, and an unknown account that waits lighting no dot — 2536ff5
- [x] 2.3 Scripted browser run: a new order appears after returning to the browser tab, and the mark goes after a reel is added to the last waiting order and comes back after it is removed — 2536ff5
- [x] 2.4 Scripted browser run: with the session ended, returning to the browser tab while a new password is shown keeps the password on the screen — 2536ff5
- [x] 2.5 Scripted browser run: a failed refresh keeps the rows with the notice, and "Spróbuj ponownie" clears it — 2536ff5
- [x] 2.6 Scripted browser run: choosing a recipient, adding a footballer and deleting a clip work as before, and the numbers follow — 2536ff5
- [x] 2.7 Screenshots at 390x844 and 360x640 next to the prototype: the list with and without someone waiting, a long name, and the menu's dot — 2536ff5
- [x] 2.8 `npm test`, `npm run check` and `npm run lint` pass — 2536ff5
- [x] 2.9 The deploy and its smoke test pass — 2536ff5

#### Manual

- [ ] 2.10 On a phone the list is refreshed after coming back from another app

### Phase 3: The Footballer's Page

#### Automated

- [x] 3.1 Unit tests cover the starting tab for each case, and the excerpt for notes with text, with text and an address, with an address only, and with none — d03c4a9
- [x] 3.2 Scripted browser run: from an order opened far down the page, Back by the button and by the browser returns to the same tab and scroll position — d03c4a9
- [x] 3.3 Scripted browser run: a reel added to an order moves it from "Zamówienia" to "Rolki" after closing it, and removing the reel moves it back — d03c4a9
- [x] 3.4 Scripted browser run: "Nieznany piłkarz" appears after a role is changed, and its order, reel and clips open, with neither button on the page — d03c4a9
- [x] 3.5 Scripted browser run: every order in the fake tables is reached from the list — d03c4a9
- [x] 3.6 Scripted browser run: "Zobacz klipy piłkarza" after sending opens "Klipy", also for a footballer who waits — d03c4a9
- [x] 3.7 Scripted browser run: a shown password survives the phone's Back and a return to the browser tab with the session ended, and deleting a clip refreshes the grid — d03c4a9
- [x] 3.8 Scripted browser run: with orders unreadable the clips still show, and the other way round — d03c4a9
- [x] 3.9 Scripted browser run: with an order open, files chosen for sending and the session ended, returning to the browser tab keeps the order with its notice and the files — d03c4a9
- [x] 3.10 Scripted browser run: by keyboard, an order opened from the page takes the focus, and closing it returns the focus to its row — d03c4a9
- [x] 3.11 Screenshots at 390x844 and 360x640 next to the prototype: the three tabs, their empty states, the stale notice, a reel without a picture, a long name and e-mail, and the unknown footballer — d03c4a9
- [x] 3.12 `npm test`, `npm run check` and `npm run lint` pass — d03c4a9
- [x] 3.13 The deploy and its smoke test pass — d03c4a9

#### Manual

- [ ] 3.14 On an iPhone in Safari and on an Android phone, the swipe or button Back from an order returns to the page where it was left

### Phase 4: The Computer Layout

#### Automated

- [x] 4.1 Unit tests of search cover "zajac" for "Zając", "Łuk" and "luk" for "Łukasz", an e-mail, outer spaces, nothing found, and an unknown account — ffe85f2
- [x] 4.2 Unit tests of `replace` cover a close on its way with one and with two screens open, with and without the guard — ffe85f2
- [x] 4.3 Scripted run of `back.ts` in a real browser: `close` and `replace` called at once, with one and with two screens open, leave the new screen, and one Back closes it without leaving the app — ffe85f2
- [x] 4.4 `GET /api/admin/orders` gives 404 to an administrator, and one order still opens — ffe85f2
- [x] 4.5 Scripted browser run at 1280 px: from an order of one footballer to another through the column, then the browser's Back leads to the list — ffe85f2
- [x] 4.6 Scripted browser run at 1280 px: files chosen for sending are still there after a jump through the column and a return — ffe85f2
- [x] 4.7 Scripted browser run at 1280 px: each part of the path leads where it says, and the last part changes from "Zamówienie z" to "Rolka z" after a reel is added — ffe85f2
- [x] 4.8 Scripted browser run at 1280 px: the column's dot goes after a reel is added, without reloading — ffe85f2
- [x] 4.9 Scripted browser run at 768, 1024 and 1280 px, with the column shown and hidden: nothing overlaps or scrolls the page sideways, also with a name and an e-mail of 60 characters — ffe85f2
- [x] 4.10 By keyboard alone at 1280 px: search, open a footballer, open an order, go back by the path; the focus is always visible — ffe85f2
- [x] 4.11 Exactly one `h1` outside `inert` layers is displayed or read out on every screen at 390 and 1280 px — ffe85f2
- [x] 4.12 Screenshots at 1280x800 and 768x1024 next to the prototype: list, nothing found, page, order, sending, profile; and at 390x844 the phone screens unchanged since Phase 3 — ffe85f2
- [x] 4.13 `npm test`, `npm run check` and `npm run lint` pass — ffe85f2
- [x] 4.14 The deploy and its smoke test pass — ffe85f2

#### Manual

- [ ] 4.15 On a tablet held upright the column opens and closes, and the table can be read
