# Reel Delivery Implementation Plan

## Overview

An administrator uploads the finished reel to a sent order, and the footballer watches it in "Rolki" and in that order (S-07, MS-01, MS-02). The footballer's two screens that change also take the prototype's layout. A reel can be replaced and removed after the footballer has seen it.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, with the file's content and a link to the SQL editor, then go on with Phase 1.

- Supabase, SQL editor: run the whole of `sql/003-reels.sql` (text in Phase 1) once, **before Phase 1 is pushed to `main`**. It must return one row: `rls` true, `open_grants` 0, `reels_grants` `DELETE, INSERT, SELECT`.

If the code went live first, every list of orders would answer 503, because it reads `reels` too.

## Current State Analysis

- A clip goes from the browser straight to R2 through a signed link, and a row is written by a separate confirmation (`src/worker/clips/clips.ts:61`, `:90`). The same bucket, method, file type and CORS policy fit a reel.
- An order is locked: the Worker may only add and read it (`sql/002-marks-orders.sql`), and the deploy's check fails if an update is allowed (`src/worker/routes/storage-check.ts`, `checkOrders`). The reel needs a table of its own.
- `toOrder` gives the footballer an ID, clips, notes and time (`src/worker/orders/orders.ts:13`). `adminOrder` joins names and pictures (`src/worker/orders/admin-orders.ts:65`).
- "Rolki" lists all orders under "Wysłane do montażu" and fetches them when the tab opens (`Reels.tsx`, `useOrders`). `FootballerScreen` keeps a copy of the opened order.
- The clips' upload lives in `AdminScreen`, above the tabs, with its warnings before closing the page, Back and logging out (`AdminScreen.tsx:51-82`). These look only at clips.

## Desired End State

In an order, an administrator chooses an MP4 of up to 100 MB, watches it beside the footballer's name and presses "Wyślij". The footballer then finds it in "Rolki" under "Gotowe" and at the top of that order, with sound and a full screen. An order without a reel says "W montażu" from the moment it was sent. The administrator can replace the reel or remove it; a removed one disappears for the footballer and the order is "W montażu" again. No footballer can reach another's reel, by the app or by an ID.

Verified by the tests, the smoke test on the real database, and the scripted runs in each phase.

### Key Discoveries:

- A foreign key on both `footballer_id` and `order_id` makes the database refuse a reel whose footballer is not the order's (`research.md`, section 3). The SQL below was run on a local PostgreSQL 16 after 001 and 002, and returned the expected row.
- "The newest counts" lets a replacement go in before the old one is cleaned up. But a row left by a failed cleanup would **come back into view** if only the newest were deleted, so removing has to take the older ones first.
- The clips' queue hashes each file in memory and belongs to one footballer and one tab (`src/react-app/lib/upload.ts`). A reel needs neither the hash nor the queue, only its watched PUT and its picture.
- A video whose picture cannot be decoded may still play its sound: `videoWidth` is then 0. An error event alone does not catch it.
- Playwright's Chromium may lack H.264. Test files for the scripted runs should be VP9 or AV1 in an MP4, made with `ffmpeg`; a file it cannot decode serves as the unplayable one.

## What We're NOT Doing

- No "Udostępnij" and no "Pobierz rolkę" (S-08), and no empty place or dead button for them.
- No state set by hand, and no "rolka gotowa" or "do montażu" in the administrator's list of orders (S-09). "W montażu" means only "sent, without a reel".
- No change to the menu, no button "Nowa rolka" in the header, no notes on single clips and no "Klipy" screen: other roadmap items.
- No reel above 100 MB (user, 2026-12-29), no multipart upload, no `.mov`, no reading of the codec's name from the file.
- No history of reels: a replaced one is deleted. No notification, no "new" mark, no comments from the footballer on a reel, no reel without an order.
- No timeline in the footballer's full screen, as in the prototype.
- No redesign of the administrator's screens: the user is designing them now.
- No change to `.github/workflows/deploy.yml`; its comment that lists the checks may stay behind.

## Implementation Approach

The API comes first and is proved on the real database by the smoke test. The footballer's screens come before the administrator's, so that no reel can be sent before the footballer can see it. Each phase is pushed to `main`, and is safe to be live: after Phase 2 there are no reels yet, and every order reads "W montażu".

Phase 1 goes through `/10x-tdd`. Phase 2 goes through `/10x-implement`. In Phase 3 the upload's logic (changes 1 and 2) goes test-first, the rest through `/10x-implement`. One thread carries all phases. The only wait is the SQL. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`, lines 195-240 (footballer), 300-311 (administrator), 328-360 (full screen). It is a source of layout and texts; where it differs from this plan, the plan wins.

## Critical Implementation Details

- **State sequencing**: on confirmation the new row goes in first, then its file is looked for once more, then older reels are cleaned up. On removal the older reels go first, oldest to newest, and the chosen one last; for each, the file, then the picture, then the row. Any other order can show an old reel again or leave a file nobody can see.
- **Starting with sound**: the full screen gets the link the order already has, and does not ask for one between the tap and the start, because Safari may refuse sound after waiting.
- **Logs**: names, notes, keys and links never reach a log.

## Phase 1: Database and API

### Overview

The table and every route, used by no screen yet. Through `/10x-tdd`.

### Changes Required:

#### 1. Table

**File**: `sql/003-reels.sql` (new)

**Intent**: Store whose reel it is and for which order, and let the database refuse a mismatch.

**Contract**: Exactly this file, with a first comment that says: run once, after 002, before the code goes live, and what it must return.

```sql
alter table public.orders add constraint orders_footballer_id unique (footballer_id, id);

create table public.reels (
  id uuid primary key,
  footballer_id uuid not null,
  order_id uuid not null,
  original_name text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now(),
  foreign key (footballer_id, order_id) references public.orders (footballer_id, id)
);
create index reels_order on public.reels (footballer_id, order_id, created_at desc);

alter table public.reels enable row level security;
revoke all on public.reels from anon, authenticated, service_role;
grant select, insert, delete on public.reels to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.reels'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'reels'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'reels'
      and grantee = 'service_role') as reels_grants;
```

#### 2. Access to the table

**File**: `src/worker/reels/table.ts` (new), `test/fake-tables.ts`

**Intent**: The only place that talks to `reels`, in the style of `orders/table.ts`.

**Contract**: `createReelsTable(env)` offers: find by ID; one order's reels and one footballer's reels, newest first (`created_at` descending, then `id` descending); insert, which answers `inserted`, `taken` (23505), `unknown_order` (23503) or a table error; delete by footballer and ID; `probe`. The fake learns the table with its key, its foreign key on both columns and the missing update grant, and refuses to delete an order that has a reel.

#### 3. Rules

**File**: `src/worker/reels/reels.ts` (new), `src/worker/clips/storage.ts`, `src/worker/clips/clips.ts`

**Intent**: Prepare, confirm, watch, take back and remove a reel. The footballer always comes from the stored order, never from the request.

**Contract**:

- Keys: `footballers/<footballer>/reels/<order>/<reel>.mp4` and `.jpg`. The order is in the key, so a file uploaded for one order cannot be confirmed for another.
- Input: a name ending in `.mp4` of at most 255 characters, and a size from 1 byte to `MAX_SIZE`, the clips' 100 MiB, shared and not copied.
- Prepare writes nothing and gives `{ id, url, pictureUrl }`.
- Confirm is safe to repeat. A row already there under the ID and for this order is the answer; one for another order gives `not_found`. Otherwise `head` decides: no file gives `not_uploaded`, a size outside the limits deletes the file and gives `file_rejected`. The size stored comes from the bucket. After the row is in, `head` is asked again before anything older is touched: a file taken back meanwhile means that the new row is deleted, the answer is `not_uploaded` and the older reels stay; when this `head` cannot be answered, the answer is 503, nothing is cleaned up, and a repeat finishes. Then, or when the row was found, older reels of the order are cleaned up; a failure there is logged and does not change the answer. "Older" means the rows after this one in the table's order, never all the others.
- Take back removes an unconfirmed file and picture; for a confirmed reel it answers `in_use` and removes nothing. A row that a late confirmation added meanwhile is deleted too, as in `discardUpload`.
- Remove deletes the named reel and every older one of that order. A newer one stays. Without a row it answers as deleted. After a failure, repeating finishes the job.
- The order's reel is the newest one.

#### 4. Routes for the administrator

**File**: `src/worker/routes/admin-orders.ts`, `src/worker/orders/admin-orders.ts`, `src/worker/admin-orders.test.ts`, `src/react-app/lib/api.ts`

**Intent**: Serve the rules behind the present guard, and show the reel in one order.

**Contract**: Under `/api/admin/orders`:

| Route | Success | Refusals |
|---|---|---|
| `POST /:id/reel/uploads` with `{ name, size }` | 201 `{ id, url, pictureUrl }` | 400, 404, 503 |
| `DELETE /:id/reel/uploads/:reelId` | 204 | 404, 409 `in_use`, 503 |
| `PUT /:id/reel/:reelId` with `{ name }` | 200 `{ reel }` | 400, 404, 409 `not_uploaded`, 422 `file_rejected`, 503 |
| `GET /:id/reel/:reelId/link` | 200 `{ url }` | 404, 503 |
| `DELETE /:id/reel/:reelId` | 204 | 404 for an unknown order, 503 |

IDs are checked and lower-cased first; a malformed one gives 404. One order gains `reel: { id, name, size, createdAt, picture } | null`. The app's `AdminOrder` type gains it too, and the present test that compares a whole order expects it. The list of orders does not change.

#### 5. Routes for the footballer

**File**: `src/worker/orders/orders.ts`, `src/worker/routes/orders.ts`, `src/react-app/lib/draft.ts`, `src/react-app/lib/draft.test.ts`, `src/worker/orders.test.ts`

**Intent**: Tell which orders have a reel, and give a link to it only to its owner.

**Contract**: `GET /api/orders` gives each order `reel: { id, picture } | null`; when `reels` cannot be read the whole answer is 503. `PUT /api/orders/:id` always answers `reel: null`: it confirms the order and does not look for a reel. `GET /api/orders/:id/reel/link` gives `{ url }` of the newest reel, found by the session's footballer **and** the order; another footballer's order, an unknown one, a malformed ID and an order without a reel all give the same 404. The app's `Order` type gains `reel`, so the orders made in `draft.test.ts` and the whole orders compared in `orders.test.ts` do too.

#### 6. Check after the deploy, documentation

**File**: `src/worker/routes/storage-check.ts`, `README.md`

**Intent**: Prove the table on the real database without storing anything.

**Contract**: `reels_table` is named when the table cannot be read, when an insert for an order that does not exist is not refused with `unknown_order`, or when deleting nothing is refused. README: the new SQL file and its expected row, the new check's name, the reels' place in the bucket, and that before deleting an account the reels of its orders have to be removed first, then the orders, the clips and the account.

### Success Criteria:

#### Automated Verification:

- Tests confirm the way of a reel: prepared, uploaded, confirmed, then given in the administrator's order and in the footballer's list and link: `npm test`
- Tests confirm that another footballer gets 404 for the link and never sees the reel in the list, and that a reel uploaded for one order cannot be confirmed, watched or removed through another, also of the same footballer
- Tests cover 401 and 403 for the wrong role, 404 for unknown and malformed IDs, 400 for a wrong name or size, exactly 100 MiB accepted and one byte more refused, and 503 for each source that cannot be read, for every new route
- Tests confirm that a repeated confirmation gives the same reel, and that one repeated after a replacement or a removal gives `not_uploaded` and changes nothing
- Tests confirm that a replacement shows only the new reel and deletes the old file, picture and row, that with a failed cleanup the new one is still shown, and that a file taken back during the confirmation leaves the old reel in place and no row for the new one
- Tests confirm that removing a reel with a leftover older one brings neither back, that a failure half-way never shows the older one, and that repeating finishes
- Tests confirm that taking back an unconfirmed file deletes it, and that a confirmed reel is left alone with `in_use`
- Tests confirm that the storage check names `reels_table` for a missing table and a missing grant, and that no log line holds names, notes, keys or links
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds, and its smoke test proves the table on the real database

#### Manual Verification:

- The user ran `sql/003-reels.sql` and it returned `rls` true, `open_grants` 0, `reels_grants` `DELETE, INSERT, SELECT`

**Implementation Note**: The manual row comes before the push to `main`. If the user has not answered yet, finish and commit the phase, push it to the thread's own branch, which deploys nothing, ask once more, and wait.

---

## Phase 2: The Footballer Watches the Reel

### Overview

"Rolki" and the order in the prototype's layout. Through `/10x-implement`. Reels for the scripted runs are added through the API of Phase 1.

### Changes Required:

#### 1. "Rolki"

**File**: `src/react-app/screens/footballer/Reels.tsx`, `src/react-app/screens/footballer/ClipTile.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Separate what waits from what is ready, and learn of a new reel without a restart.

**Contract**:

- "W montażu": orders without a reel, as today's rows. "Gotowe": orders with one, as a gallery of three tiles in a row, 9:16, 8 px apart, rounded, with a play icon and the day the **order** was sent on a dark gradient at the foot; `aria-label` "Rolka z <dzień>". Each section is shown only when it has orders, in this sequence, newest order first. Section headings are larger, as drawn.
- A tile shows the reel's picture; if that is missing, the first clip's; if that is missing too, a plain tile.
- `FootballerScreen` holds the orders and fetches them, and "Rolki" and the opened order read them from there: the tab can change to "Oglądaj" beneath an open order (`Watch.tsx:233-237`). They are fetched when "Rolki" opens, after an order was sent, when a reel's link answers 404, and when the page becomes visible again with "Rolki" or an order open: the footballer is likely to come back from the message saying that the reel is ready. If only that fetch fails, the list on the screen stays.

#### 2. The opened order

**File**: `src/react-app/screens/footballer/Reel.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: The prototype's sequence: the reel, "Z tych klipów", "Twoje uwagi".

**Contract**:

- Title "Rolka z <dzień>". The line with the number of clips and the time goes, as drawn.
- With a reel: the player of change 3. Without: the same frame with the first clip's picture dimmed, "W montażu" and "Skontaktujemy się z Tobą, gdy rolka będzie gotowa.".
- "Z tych klipów": one row scrolled sideways, tiles of 96x171 px, a tap opens the present read-only preview; a clip that is gone keeps its plain tile. "Twoje uwagi": aligned left, with links as today.
- "Zrób kolejną rolkę" and its line stay at the foot.
- The screen uses the newest known copy of the order, not the one from the moment of opening.

#### 3. Player

**File**: `src/react-app/screens/footballer/ReelPlayer.tsx` (new), `src/react-app/screens/footballer/ReelFullScreen.tsx` (new), `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Play the reel in place, and on the full screen after a tap.

**Contract**:

- In place: 9:16, height `min(54dvh, 480px)`, rounded, the whole picture visible. The link is asked for when the order opens. It starts muted and repeats; with reduced motion it does not start by itself. A sound button (`aria-pressed`, "Włącz dźwięk" / "Wyłącz dźwięk") lies in the corner. A tap elsewhere opens the full screen. It stops while any screen lies over it or the page is hidden, and with it its sound, and goes on by itself afterwards, unless reduced motion is on. Whenever it stands still for another reason (a refused start, as on an iPhone saving its battery, reduced motion, a call), a play sign lies over the frame or the picture instead of the spinner; the tap then opens the full screen, which starts it.
- Full screen: a new kind in the stack of screens, closed by its button and by Back; it takes the link and the sound setting with it, starts from the beginning and repeats; a tap pauses and resumes. The reels' sound setting is shared by both, is held in `FootballerScreen` and lasts until the page is closed. It is separate from the clips' setting, which `Player.tsx` owns, so the clips' player does not change. When sound is refused, it plays muted and the button shows it.
- Loading: a spinner over the reel's picture. A video that fails, or loads for 15 s without progress as in `Player.tsx`, gets one new link by itself, then "Nie udało się odtworzyć rolki" with "Spróbuj ponownie". When the link answers 404, the reel was removed: the frame turns to "W montażu" and an open full screen says "Tej rolki już nie ma". 401 and 403 leave the app as elsewhere.
- A replaced reel (another ID) loads anew.

#### 4. The promise after sending

**File**: `src/react-app/screens/footballer/ReelSent.tsx`, `README.md`

**Intent**: "dostaniesz link" stops being true.

**Contract**: "Gdy rolka będzie gotowa, skontaktujemy się z Tobą." README's list for the footballer: the two states, where the reel plays, that it is only watched for now.

### Success Criteria:

#### Automated Verification:

- In a scripted Chromium run, an order without a reel is under "W montażu" and shows the frame with its text, and after a reel is added it moves to "Gotowe" once the page becomes visible again, without a reload
- In the same run, the reel plays in place muted, the sound button turns sound on, a tap opens the full screen with the same setting, Back closes it, nothing plays under an open screen, and a refused start and reduced motion show the play sign
- In the same run, another footballer sees no trace of that reel
- In the same run, a removed reel, a replaced one, a link that expired, an outage and a missing picture show the states above
- In the same run, making and sending a reel, the preview of clips and "Zrób kolejną rolkę" work as before
- Screenshots at 390x844 and 360x640 of "Rolki" with both sections, one section and none, and of the order in both states with long notes and many clips, match the prototype's layout, apart from what this plan leaves out, and show no covered control or horizontal scrolling of the page
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

---

## Phase 3: The Administrator Adds the Reel

### Overview

Choosing, checking, sending, replacing and removing, as one separate part of the order's screen. After this phase a reel can really reach a footballer.

### Changes Required:

#### 1. Shared sending

**File**: `src/react-app/lib/sending.ts` (new), `src/react-app/lib/upload.ts`, `src/react-app/lib/upload-steps.ts`

**Intent**: Use the clips' tested ways for a reel instead of copying them.

**Contract**: The PUT with its one-minute stall limit, the picture with its 15 seconds, and the check of a file's name and size move out of the queue and are used by both. The clips behave as before; their tests pass unchanged.

#### 2. The reel's upload

**File**: `src/react-app/lib/reel-upload.ts` (new), `src/react-app/lib/reel-upload.test.ts` (new), `src/react-app/lib/use-reel-upload.ts` (new)

**Intent**: Carry one reel to one order, without React or the network inside.

**Contract**: At most one upload at a time in the whole panel, bound to its order's ID. States: `sending` with a percentage, `publishing`, `unclear`, `failed`, `sent`.

- `start(orderId, file)`: prepares, sends the file, then the picture, then confirms. A missing picture changes nothing. Nothing is hashed. It does nothing while another upload is unfinished. What a `failed` upload left, also for another order, is taken back first.
- An unclear confirmation is repeated with the clips' pauses, then becomes `unclear`; `retry()` from there repeats only the confirmation. `retry()` from `failed` takes back what arrived and starts again under a new ID.
- `cancel()`: stops, takes back what arrived and ends when that has, and answers whether the reel was stopped. It does nothing while `publishing`, and then answers that it was not. From `unclear` the answer `in_use` means that the reel had arrived: the state becomes `sent`.
- 401 and 403 stop it and leave the panel, as for clips.

#### 3. The upload above the tabs

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/DiscardDialog.tsx`, `src/react-app/screens/admin/AdminOrder.tsx`

**Intent**: Looking elsewhere in the panel neither stops nor forgets the reel, and leaving asks first.

**Contract**: `sending`, `publishing` and `unclear` count as unfinished: closing the page asks, Back with no screen open asks, "Pobierz" on clips is disabled with "Najpierw dokończ wysyłanie rolki.". While `publishing`, Back with no screen open does nothing and "Wyloguj" is disabled. Logging out asks also for a `failed` reel, and waits for the taking back at most 5 seconds. Changing the recipient of clips concerns only clips. With only a reel at stake the question is "Porzucić wgrywanie rolki?" and "Nie trafi do piłkarza."; for `unclear`: "Jeśli już dotarła do piłkarza, zostanie u niego.". With clips and a reel, one question covers both and drops both. The question follows the upload while it is open, because a reel starts `publishing` by itself: then "Porzuć" is disabled and the text is "Rolka jest właśnie wysyłana do piłkarza."; on `unclear` it shows that state's text; on `sent` it closes when nothing else is at stake, without leaving, and otherwise asks only about the clips. Logging out goes on only when `cancel()` stopped the reel or the reel had already arrived.

#### 4. The reel on the order's screen

**File**: `src/react-app/screens/admin/OrderReel.tsx` (new), `src/react-app/screens/admin/AdminOrder.tsx`

**Intent**: One component with a narrow interface, so that the user's coming design of this side replaces only it.

**Contract**: It lies under the number of clips and the time, above the notes, and gets the order, the upload and callbacks. The order is fetched again after a reel was sent or removed, and after an upload was cancelled. It shows:

- No reel: "Dodaj gotową rolkę", which opens the choice of one MP4. For an account that is no longer a footballer's it is not offered.
- A wrong file: "To nie jest plik .mp4", "Większy niż 100 MB", "Pusty plik" or "Za długa nazwa", in the wording the clips use, and nothing else changes.
- On its way: "Wgrywanie rolki", the percentage, a 3 px bar and "Przerwij"; then "Wysyłanie do piłkarza…". When replacing, the footballer has the old one until the new one is confirmed.
- `failed`: "Nie udało się wgrać rolki." with "Spróbuj ponownie" and "Porzuć". `unclear`: "Nie wiemy, czy rolka dotarła do piłkarza." with "Spróbuj ponownie".
- With a reel: a card with its picture, which opens the preview, "Gotowa rolka", "Widać ją u piłkarza", "Podmień" and "Usuń". The picture falls back as in Phase 2.
- While a reel for another order is unfinished: adding and replacing are disabled with "Najpierw dokończ wysyłanie rolki w innym zamówieniu.".

#### 5. The check before sending

**File**: `src/react-app/screens/admin/ReelReview.tsx` (new), `src/react-app/screens/AdminScreen.tsx`

**Intent**: Catch a wrong file, a wrong footballer and a file that does not play, before anything leaves the computer.

**Contract**: A full screen over the panel, in the stack of screens, so Back closes it. It shows the chosen file from the disk with the browser's controls, "Dla: <imię i nazwisko>", the day and time of the order (`sentAt`), because one footballer can send two on one day, the file's name and size, and when replacing "Zastąpi obecną rolkę.". "Wyślij" works only once a frame has loaded with a width above 0. Otherwise: "Tego pliku nie da się tu odtworzyć, więc piłkarz też może go nie zobaczyć. Zapisz rolkę jako MP4 z kodekiem H.264.", and "Wyślij" stays disabled. "Wyślij" closes the screen and starts the upload. The address of the local file is released on closing.

#### 6. Preview and removal

**File**: `src/react-app/screens/admin/AdminClipPreview.tsx`, `src/react-app/screens/admin/DeleteReelDialog.tsx` (new), `README.md`

**Intent**: Watch what the footballer sees, and take it away.

**Contract**: The preview gets the path of its link and its wording from outside, and works for clips as before. The dialog: "Usunąć rolkę?", "<imię i nazwisko> przestanie ją widzieć, a zamówienie wróci do „W montażu”. Tego nie da się cofnąć.", "Usuń rolkę", "Anuluj"; after an unclear answer "Nie wiemy, czy rolka została usunięta. Spróbuj ponownie.". README, "Orders": adding, the limit, the check, replacing, removing, one upload at a time, and that a page closed during an upload can leave a file in R2 that the app does not see.

### Success Criteria:

#### Automated Verification:

- The clips' upload tests pass unchanged after the shared parts move out: `npm test`
- Tests confirm that a reel is confirmed only after its file arrived, that a missing picture does not stop it, and that a second upload does not start while one is unfinished
- Tests confirm that an unclear confirmation is repeated and then waits as `unclear`, that `retry()` then only confirms, that after a failure it starts anew under a new ID, that `start()` for another order takes back what a failed upload left, and that `cancel()` takes the file back, does nothing while publishing and says so, and turns `in_use` into `sent`
- In a scripted Chromium run, a reel is chosen, watched beside the right name and sent; the footballer sees nothing before "Wyślij" and the reel after it, in that order only
- In the same run, a replaced reel is the only one the footballer sees, a removed one is gone and the order is "W montażu" again, and the bucket holds neither old file
- In the same run, a file that is not MP4, is too large, empty or cannot be played is not sent and says why
- In the same run, the upload goes on while other tabs and orders are open, another order offers no second one, closing the page, Back and logging out ask first, and an open question cannot drop or log out once the reel is being published
- In the same run, "Przerwij" leaves no file in the bucket, and a failed upload succeeds after "Spróbuj ponownie"
- In the same run, sending, watching, downloading and deleting clips work as before
- Screenshots at 390x844, 360x640 and 1280x800 of every state of the reel, the check, the preview and the dialogs show no covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On a computer, a real finished reel sent from the live app to the test footballer's order plays in their app
- On an iPhone and an Android phone, the reel plays in place and on the full screen, with sound after a tap

---

## Testing Strategy

### Unit Tests:

- The Worker's routes against the fakes: the owner, the order, repeats, cleanup and removal after each possible failure.
- The reel's upload without a browser, as the clips' queue has.

### Integration Tests:

- Scripted Chromium runs against `npm run dev`, the fake server and local R2, as in earlier changes. They are not committed as a suite. Screenshots go to `/mnt/project-files/reel-delivery/`.
- The real table is proved by the smoke test.

### Manual Testing Steps:

1. As the test footballer, send an order; it reads "W montażu".
2. As an administrator, add a real reel to it, watch it in the check and send it.
3. As the footballer, watch it on a phone, in place and on the full screen, with sound.
4. Replace it, then remove it, and look at the footballer's app after each.

## Performance Considerations

- The footballer's list signs one more link per finished reel; signing is local. The video's own link is asked for only when an order opens.
- A 100 MB file is sent straight from the disk without being read into memory. An interrupted one starts from zero.

## Migration Notes

- SQL first, then the code. The table is new and empty, and the added constraint on `orders` cannot fail, because `id` is already unique.
- Rolling the Worker back needs no change in the database: the older code does not know `reels`. Footballers then see their orders without reels.
- An app left open during a deploy keeps working: answers only gain a field.

## References

- Research: `context/changes/reel-delivery/research.md`
- Similar implementation: `src/worker/clips/clips.ts:61`, `:90`, `:270`; `src/react-app/lib/upload.ts`; `src/react-app/screens/footballer/ClipPreview.tsx`
- Earlier decisions: `context/archive/2026-12-28-send-selection/plan.md`, `context/archive/2026-12-28-order-review/plan.md`
- Prototype: named in "Implementation Approach"

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Database and API

#### Automated

- [x] 1.1 Tests confirm the way of a reel: prepared, uploaded, confirmed, then given in the administrator's order and in the footballer's list and link: `npm test` — 71e1638
- [x] 1.2 Tests confirm that another footballer gets 404 for the link and never sees the reel in the list, and that a reel uploaded for one order cannot be confirmed, watched or removed through another, also of the same footballer — 71e1638
- [x] 1.3 Tests cover 401 and 403 for the wrong role, 404 for unknown and malformed IDs, 400 for a wrong name or size, exactly 100 MiB accepted and one byte more refused, and 503 for each source that cannot be read, for every new route — 71e1638
- [x] 1.4 Tests confirm that a repeated confirmation gives the same reel, and that one repeated after a replacement or a removal gives `not_uploaded` and changes nothing — 71e1638
- [x] 1.5 Tests confirm that a replacement shows only the new reel and deletes the old file, picture and row, that with a failed cleanup the new one is still shown, and that a file taken back during the confirmation leaves the old reel in place and no row for the new one — 71e1638
- [x] 1.6 Tests confirm that removing a reel with a leftover older one brings neither back, that a failure half-way never shows the older one, and that repeating finishes — 71e1638
- [x] 1.7 Tests confirm that taking back an unconfirmed file deletes it, and that a confirmed reel is left alone with `in_use` — 71e1638
- [x] 1.8 Tests confirm that the storage check names `reels_table` for a missing table and a missing grant, and that no log line holds names, notes, keys or links — 71e1638
- [x] 1.9 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 71e1638
- [x] 1.10 The deploy run for the push succeeds, and its smoke test proves the table on the real database — 71e1638

#### Manual

- [x] 1.11 The user ran `sql/003-reels.sql` and it returned `rls` true, `open_grants` 0, `reels_grants` `DELETE, INSERT, SELECT` — 71e1638

### Phase 2: The Footballer Watches the Reel

#### Automated

- [x] 2.1 In a scripted Chromium run, an order without a reel is under "W montażu" and shows the frame with its text, and after a reel is added it moves to "Gotowe" once the page becomes visible again, without a reload — 9c0c109
- [x] 2.2 In the same run, the reel plays in place muted, the sound button turns sound on, a tap opens the full screen with the same setting, Back closes it, nothing plays under an open screen, and a refused start and reduced motion show the play sign — 9c0c109
- [x] 2.3 In the same run, another footballer sees no trace of that reel — 9c0c109
- [x] 2.4 In the same run, a removed reel, a replaced one, a link that expired, an outage and a missing picture show the states above — 9c0c109
- [x] 2.5 In the same run, making and sending a reel, the preview of clips and "Zrób kolejną rolkę" work as before — 9c0c109
- [x] 2.6 Screenshots at 390x844 and 360x640 of "Rolki" with both sections, one section and none, and of the order in both states with long notes and many clips, match the prototype's layout, apart from what this plan leaves out, and show no covered control or horizontal scrolling of the page — 9c0c109
- [x] 2.7 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 9c0c109
- [x] 2.8 The deploy run for the push succeeds — 9c0c109

### Phase 3: The Administrator Adds the Reel

#### Automated

- [x] 3.1 The clips' upload tests pass unchanged after the shared parts move out: `npm test` — 2630fb5
- [x] 3.2 Tests confirm that a reel is confirmed only after its file arrived, that a missing picture does not stop it, and that a second upload does not start while one is unfinished — 2630fb5
- [x] 3.3 Tests confirm that an unclear confirmation is repeated and then waits as `unclear`, that `retry()` then only confirms, that after a failure it starts anew under a new ID, that `start()` for another order takes back what a failed upload left, and that `cancel()` takes the file back, does nothing while publishing and says so, and turns `in_use` into `sent` — 2630fb5
- [x] 3.4 In a scripted Chromium run, a reel is chosen, watched beside the right name and sent; the footballer sees nothing before "Wyślij" and the reel after it, in that order only — 2630fb5
- [x] 3.5 In the same run, a replaced reel is the only one the footballer sees, a removed one is gone and the order is "W montażu" again, and the bucket holds neither old file — 2630fb5
- [x] 3.6 In the same run, a file that is not MP4, is too large, empty or cannot be played is not sent and says why — 2630fb5
- [x] 3.7 In the same run, the upload goes on while other tabs and orders are open, another order offers no second one, closing the page, Back and logging out ask first, and an open question cannot drop or log out once the reel is being published — 2630fb5
- [x] 3.8 In the same run, "Przerwij" leaves no file in the bucket, and a failed upload succeeds after "Spróbuj ponownie" — 2630fb5
- [x] 3.9 In the same run, sending, watching, downloading and deleting clips work as before — 2630fb5
- [x] 3.10 Screenshots at 390x844, 360x640 and 1280x800 of every state of the reel, the check, the preview and the dialogs show no covered control or horizontal scrolling — 2630fb5
- [x] 3.11 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 2630fb5
- [x] 3.12 The deploy run for the push succeeds — d9a0574

#### Manual

- [ ] 3.13 On a computer, a real finished reel sent from the live app to the test footballer's order plays in their app
- [ ] 3.14 On an iPhone and an Android phone, the reel plays in place and on the full screen, with sound after a tap
