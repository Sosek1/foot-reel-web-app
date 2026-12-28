# Send Selection Implementation Plan

## Overview

A footballer saves clips while watching, picks which of them go into a reel, adds optional notes and sends (S-04; FR-006, FR-007, the order part of FR-008, US-01). The result is a locked order.
Nothing they chose may be lost: not by closing the app, not by a missing connection, not by a repeated send.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, with the file's content and a link to the SQL editor, then go on with Phase 1, which does not need it.

- Supabase, SQL editor: run the whole of `sql/002-marks-orders.sql` (text in Phase 2) once, **before Phase 2 is pushed**. It must return one row: `rls` true, `open_grants` 0, `orders_grants` `INSERT, SELECT`.

After the change, whenever convenient: select the clips already in the pool once more in the upload, so they get pictures. Nothing has to be deleted.

Before a real footballer gets an account, outside this change: a staging address and the paid Supabase plan (research, sections 8 and 9). No real footballer is assumed to have an account yet.

**Changed during implementation (user, 2026-12-28): sent clips stay saved.** The plan first un-saved a clip once it was sent, as the prototype does. Now it keeps its bookmark and gets a small badge "W rolce". The API says it for every clip (`inReel`), worked out from the orders, with no change to the tables.

## Current State Analysis

- `GET /api/clips` gives the logged-in footballer's `{id, url}` in a fixed order (`src/worker/clips/clips.ts:watchableClips`). Its guard covers `/api/clips/*`; `/api/orders` needs its own (`src/worker/index.ts`).
- `Watch.tsx` owns the pool, the place and the memory on the phone. A list fetched again changes only links (`relink`), so saved clips need their own state.
- The sound button lies beside the scrolled area, so a swipe that starts on it does nothing (`Player.tsx`, research section 5).
- `deleteClip` removes the file, then the row, and asks about nothing else.
- There are no pictures of clips. The upload queue is a tested module without React or network (`src/react-app/lib/upload.ts`).
- `test/fake-tables.ts` knows only `clips` and `eq` filters.

## Desired End State

On a phone, the footballer taps the bookmark on a clip and it stays saved, also after closing the app or losing the connection. "Zrób rolkę" shows the saved clips as pictures; they pick some,
write what the reel should be like and send. "Rolki" shows what is saved and what was sent. A sent order cannot be changed, also by the Worker's own database key. An administrator cannot delete a clip that was sent.

### Key Discoveries:

- The table's default privileges in Supabase can give `service_role` everything on a new table. Granting select and insert alone would not lock an order: the SQL must first revoke all from `service_role` too.
  Tried on a local Postgres with such defaults: update, delete and truncate on `orders` are then refused.
- A plain insert whose key already exists fails with `23505`, and one for a clip outside the footballer's pool with `23503`. So saving a mark needs no reading first and no new `Prefer` header.
- Deleting a clip takes its mark with it (`on delete cascade`, tried).
- The prototype changed after the research. The confirmation dialog is gone; the step before sending is the screen "Jaka ma być ta rolka?" with notes and a link. This plan follows version `1798494762-e6b6`,
  copied to `/mnt/project-files/prototyp/send-selection/Main.dc.html`. Later changes to the prototype are not part of this plan.

## What We're NOT Doing

- No number of reels: one order is one reel (user, 2026-12-28; the PRD is changed). No column for it either; one with a default can be added later.
- No notes on a single clip, no "Klipy" tab, no removing of clips by the footballer. All three are drawn in the prototype and stay parked.
- No administrator's view of orders (S-05), no stages (FR-010, FR-011).
- No changing, cancelling or deleting of a sent order. Rarely needed; it can be done by hand in Supabase.
- No automatic sending of an order that did not go through. The footballer repeats it.
- The end of the clips stays a screen, as now, with the prototype's content. The prototype draws it as a drawer.
- No pictures in the administrator's list. No staging, no change of the Supabase plan.
- No closing of the narrow gap in which an order arrives while an administrator is deleting one of its clips. The order then shows a plain tile.
- No draft shared between phones: saved clips are shared, the picks and notes of an unsent order are not.
- No router: only the phone's Back is handled (Phase 4). No browser test suite.
- No grouping of saved clips into new ones and ones already in a reel, in "Rolki" or in picking, and no finer design of the badge. **Later**, after the user has thought it through in the design (user, 2026-12-28).

## Implementation Approach

Saved clips are rows on the server, written one by one, with a copy on the phone of only those taps that the server has not confirmed. An order is a single row that carries its own list of clips, inserted once under
an ID made on the phone. The rules of both live in plain tested modules; the screens only carry them out.

| Phase | Skill |
|---|---|
| 1. Pictures | `/10x-tdd` for the API and the queue, `/10x-implement` for making the picture |
| 2. Saves and orders API | `/10x-tdd` |
| 3. Saving clips | `/10x-tdd` for `marks.ts`, then `/10x-implement` |
| 4. New reel | `/10x-tdd` for `draft.ts`, then `/10x-implement` |
| 5. "Rolki" tab | `/10x-implement` |

One thread carries all phases, and each is safe to be live when pushed. By the project instructions the only wait is the SQL. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

**API contract** (JSON; an error body is `{ "error": "<code>" }`). All routes are the footballer's, with the ID only from the session, and also answer 401, 403 and 503 `storage_unavailable`.

| Route | Success | Errors |
|---|---|---|
| `GET /api/clips` | 200 `{clips: [{id, url, picture, marked, inReel}]}` | — |
| `PUT /api/clips/:id/mark` | 204, also when already saved | 404 `not_found` |
| `DELETE /api/clips/:id/mark` | 204, also when not saved | 404 for a malformed ID |
| `GET /api/orders` | 200 `{orders: [{id, clipIds, notes, createdAt}]}`, newest first | — |
| `PUT /api/orders/:id` `{clipIds, notes}` | 200 `{order}`, also when repeated | 400 `invalid_input`, 409 `clips_gone`, 409 `id_taken` |

Changed for the administrator: `POST …/clips/uploads` answers 201 `{id, url, pictureUrl}`, or 200 `{duplicate: true, pictureUrl}` in place of 409; `DELETE …/clips/:clipId` can answer 409 `ordered`.

**Rules of an order**

- At least one clip, no repeats, every ID a UUID (lower-cased). Notes are text of at most 1000 characters after trimming, counted as `string.length` on the phone and on the server, and may be empty.
- Every clip must be in the footballer's pool. If one is not, nothing is stored and the answer is `clips_gone`.
- The first content that reached the server under an ID is the order. A repeat answers with the stored one, whatever the repeat carries.
- Sending changes no saved clip. A clip in any order of the footballer has `inReel`; it can be picked and sent again.
- "Saved and new" means saved and not `inReel`. The bar, the welcome, the end screen and the dot on "Rolki" count only these, and are as with nothing saved when there are none. Picking shows every saved clip, those in a reel with the badge; "Wszystkie" picks all of them.

## Critical Implementation Details

- **State sequencing, setup**: a push of Phase 2 before the SQL is run breaks the footballer's list on the live address. Do not push it without the user's confirmation of the three values.
- **State sequencing, order**: look for the order by ID first. If it is this footballer's, return it; if someone else's, `id_taken`. Otherwise check the pool, insert, and on `23505` read again. Saved clips are not touched.
- **State sequencing, deleting a clip**: ask whether it is in an order before the file is touched. If that cannot be answered, delete nothing.
- **State sequencing, one request at a time**: marks and the order go through one queue on the phone. The order goes right after the request in progress, ahead of waiting taps and also when the queue is stopped;
  it is tried once and then leaves the queue. Only taps are repeated by themselves.
- **State sequencing, a late list after an order**: on success the phone marks the order's clips `inReel` at once, and a `GET /api/clips` asked for before that does not take the badge away.
- **State sequencing, an attempted draft**: a draft whose sending got no clear answer may already be an order. Ask `GET /api/orders` when the app opens with one.
- **Debug & observability**: never log notes, file names, keys or links. Notes are the footballer's own words.

## Phase 1: Pictures of Clips

### Overview

Every uploaded clip gets a small JPEG, and a file selected again gives a picture to a clip that is already in the pool. Footballers see nothing new yet.

### Changes Required:

#### 1. Storage

**File**: `src/worker/clips/storage.ts`, `src/worker/clips/clips.ts`, `src/worker/routes/admin-clips.ts`

**Intent**: Keep a picture beside each clip's file and hand out links for it.

**Contract**: Key `footballers/<footballer id>/<clip id>.jpg`. `signPut` takes the content type, so a link for a picture accepts only `image/jpeg` and one for a clip only `video/mp4`. `prepareUpload` answers as in the contract above;
for a file already in the pool `pictureUrl` belongs to the existing clip. `GET /api/clips` gives a signed `picture` for every clip without checking that it exists. Wherever a clip's file is deleted
(deleting a clip, a rejected file, a real duplicate) its picture is deleted too, before the row. No change to the table.

#### 2. Upload queue

**File**: `src/react-app/lib/upload.ts`, `src/react-app/lib/upload-steps.ts`, `src/react-app/screens/admin/ClipUpload.tsx`

**Intent**: Send a picture with each clip without ever endangering the upload.

**Contract**: A new step makes and sends the picture, between the file's arrival and its confirmation. For a duplicate it runs too, and the file is still shown as skipped. It is given 15 seconds in all; a failure, a stop or a timeout changes
no file's result. Making it: a muted `<video>` with the local file, a frame at half of the length, drawn with its proportions kept and the longer side at most 640 px, JPEG quality about 0.7. Object URLs are released.
The upload's summary adds "bez miniatury: 3" when added or skipped files got no picture, and nothing when all did.

#### 3. Documentation

**File**: `README.md`

**Intent**: Say what pictures are and how older clips get theirs.

**Contract**: The "Clips" section: selecting the same files again adds missing pictures; clips without one show a plain tile.

### Success Criteria:

#### Automated Verification:

- Tests confirm that a link for a picture is a signed PUT for `image/jpeg` at the clip's own key, and that a repeated file gets 200 `duplicate` with the link of the clip already in the pool: `npm test`
- Tests confirm that the picture is deleted with the clip, with a rejected file and with a real duplicate, and that the row stays when deleting the picture fails
- Tests confirm that a picture that fails, hangs or is stopped leaves the file "added", that a skipped file stays "skipped", and that files without a picture are counted
- Tests confirm that each item of `GET /api/clips` has a signed `picture`, and that no log line holds a key or a link
- With `npm run dev`, the fake server and local R2, a scripted Chromium run uploads generated 1080x1920 clips, finds a JPEG of at most 640 px and under 100 KB for each, and gives a picture to a clip whose picture was removed by selecting its file again
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- Pictures are made in Safari on a Mac, or the upload there still succeeds without them

---

## Phase 2: Saves and Orders API

### Overview

The two tables, the routes and the protection of ordered clips. No screen uses them yet.

### Changes Required:

#### 1. Tables

**File**: `sql/002-marks-orders.sql` (new)

**Intent**: Saved clips that can belong only to the clip's own footballer, and orders that nobody can change.

**Contract**: Tried on a local Postgres. The user runs exactly this:

```sql
alter table public.clips add constraint clips_footballer_id unique (footballer_id, id);

create table public.clip_marks (
  footballer_id uuid not null,
  clip_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

create table public.orders (
  id uuid primary key,
  footballer_id uuid not null references auth.users (id),
  clip_ids uuid[] not null check (cardinality(clip_ids) > 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.clip_marks enable row level security;
alter table public.orders enable row level security;
revoke all on public.clip_marks, public.orders from anon, authenticated, service_role;
grant select, insert, delete on public.clip_marks to service_role;
grant select, insert on public.orders to service_role;

select
  (select bool_and(relrowsecurity) from pg_class
    where oid in ('public.clip_marks'::regclass, 'public.orders'::regclass)) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name in ('clip_marks', 'orders')
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'orders'
      and grantee = 'service_role') as orders_grants;
```

#### 2. Table clients

**File**: `src/worker/clips/table.ts`, `src/worker/orders/table.ts` (new), a shared file for the client, time limit and failure log if it avoids repeating them

**Intent**: The only places that talk to the new tables, in the pattern of `createClipsTable`.

**Contract**: Marks: list, insert (`23505` counts as saved, `23503` as `not_found`), delete one. Orders: find by ID, list newest first, insert, and "is this clip in any order" through the array's contains filter.
Lists are read page by page as today.

#### 3. Rules and routes

**File**: `src/worker/orders/orders.ts` (new), `src/worker/routes/orders.ts` (new), `src/worker/routes/clips.ts`, `src/worker/clips/clips.ts`, `src/worker/index.ts`

**Intent**: The API contract and the rules of an order, as above.

**Contract**: `/api/orders` and `/api/orders/*` are behind `requireUser("footballer")`. If saved clips cannot be read, `GET /api/clips` answers 503: a list that shows nothing saved would look like a loss.
`deleteClip` gives `ordered` when the clip is in any order of that footballer. `GET /api/clips` reads the orders too, for `inReel`, and answers 503 when it cannot.

#### 4. Deleting an ordered clip

**File**: `src/react-app/screens/admin/DeleteClipDialog.tsx`

**Intent**: Say why it did not work, instead of "Nie wiemy, czy klip został usunięty".

**Contract**: On `ordered`: "Tego klipu nie można usunąć, bo piłkarz wysłał go do montażu." and only a button that closes the dialog. Other failures as today.

#### 5. Live check, fakes and documentation

**File**: `src/worker/routes/storage-check.ts`, `.github/workflows/deploy.yml`, `test/fake-tables.ts`, `test/fake-auth-server.ts`, `README.md`, `CLAUDE.md`

**Intent**: The deploy proves the new tables, and local work goes on without Supabase.

**Contract**: The storage check gains `marks_table` and `orders_table`. Both are read, and an insert for a non-existent footballer must fail with `23503`; a delete of a random mark must succeed; an update of a random order must be refused with `42501`.
Nothing is stored. The smoke test also requires 401 from `/api/orders` without a login and a list from it with one. The fake knows three tables with their keys, foreign keys, cascade and missing grants, and the filters in use.
README: tables, the second SQL file, orders. `CLAUDE.md`: staging is to be set up before a real footballer gets an account.

### Success Criteria:

#### Automated Verification:

- Tests cover saving and un-saving, each repeated, a clip of another footballer (404), a malformed ID and `marked` in the list: `npm test`
- Tests confirm that a repeated order gives the same answer and one row, that a repeat with other content gives the stored order, and that another footballer's ID gives 409 without its content
- Tests confirm 400 for no clips, a repeated clip, a malformed ID and 1001 characters, that 1000 pass, and 409 `clips_gone` with nothing stored for a clip outside the pool
- Tests confirm that an order leaves every save as it was, that its clips then have `inReel` and others do not, and that the same clips can be ordered again
- Tests confirm that an ordered clip is not deleted, neither its file, its picture nor its row, also when orders cannot be read, and that a saved but unsent clip can be deleted
- Tests cover 401, 403 for an administrator and each 503 of every new route, and that no log line holds notes, keys or links
- Tests confirm that the storage check names `marks_table` and `orders_table`, also when an order could be updated
- `sql/001-clips.sql` and `sql/002-marks-orders.sql` run on a local Postgres with Supabase's default grants, give the three expected values, and refuse update and delete on `orders`
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run succeeds and its smoke test proves both tables on the real Supabase

#### Manual Verification:

- The SQL returned `rls` true, `open_grants` 0 and `orders_grants` `INSERT, SELECT`

**Implementation Note**: The manual row comes before the push. If the user has not answered yet, finish and commit the phase, push it to the thread's own branch, which deploys nothing, ask once more, and wait. Push to `main` after the confirmation.

---

## Phase 3: Saving Clips While Watching

### Overview

The bookmark on each clip, saved at once and never lost.

### Changes Required:

#### 1. Rules of saving

**File**: `src/react-app/lib/marks.ts` (new, with tests)

**Intent**: Decide what is shown as saved, what is sent and what waits. No React, network, storage or clock inside: they are passed in, as in `upload.ts`.

**Contract**:

- A tap shows at once and is stored on the phone before its request goes. Each waiting tap has its own localStorage key with the account and clip ID, so two open tabs do not overwrite each other. It is removed after a 2xx, unless the footballer tapped again meanwhile.
- One request at a time. Several taps on one clip end in the last wanted state.
- Shown = the server's list with waiting taps over it. A list that was asked for before a tap was confirmed does not undo that tap.
- A network failure or a 5xx keeps the tap and stops the queue. It starts again on `online`, on the page becoming visible, on the next tap, on opening the app, and every 30 seconds while the page is visible.
- 404 drops the tap: the clip is gone. 401 and 403 keep the taps for the next login and go to `onRefused`.
- "Not saved yet" is true when a request failed or has taken over 3 seconds. Without localStorage everything works while the page is open.

`api()` gets a way to send `keepalive`, used for marks only.

#### 2. Shared state

**File**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/Watch.tsx`

**Intent**: Saved clips are needed by the player now and by the reel screens in Phases 4 and 5.

**Contract**: `FootballerScreen` holds the marks and the newest list of clips, which `Watch` reports. `Watch` stays the owner of the order of clips, the place and the welcome.

#### 3. Player

**File**: `src/react-app/screens/footballer/Player.tsx`

**Intent**: The bookmark in the right-hand column, and a swipe that works also when it starts on a button.

**Contract**: The column (bookmark, then sound) lies inside the scrolled area with `position: sticky`, does not move with the clips, and its taps do not reach the pause. The bookmark has `aria-label="Zapisz klip"` and `aria-pressed`, 48x48 px, filled when on.
A clip that is `inReel` shows a small badge "W rolce" under the column, saved or not. Both are hidden on the welcome, the end screen and a clip that is gone. While something is not saved yet, a small `role="status"` text at the top says "Zapiszemy, gdy wróci internet", or "Jeszcze nie zapisano. Spróbujemy ponownie." when the server failed;
in Phase 4 it lies below the bar. The column lies above the dark gradient, and the player is its own layer (`isolate`), so nothing of it shows over the other tabs.

#### 4. Welcome, end and restart

**File**: `src/react-app/screens/footballer/Welcome.tsx`, `src/react-app/screens/footballer/Watch.tsx`, `src/react-app/lib/watching.ts`

**Intent**: Explain saving, and stop announcing the same clips twice (F8 of the last review).

**Contract**: The welcome adds "Zapisz te, z których chcesz mieć rolkę." and keeps the hint about swiping. When the footballer continues and has saved and new clips, its title is "Masz 6 zapisanych klipów"; new clips still come first in the title.
"Obejrzyj od początku" stores the list it takes in as seen, exactly as "Oglądaj" does.

### Success Criteria:

#### Automated Verification:

- Tests cover each rule of saving above, among them quick taps on one clip, a tap during a request, a late list, two instances over one storage, and storage that throws: `npm test`
- Tests confirm that after "Obejrzyj od początku" the clips it took in are not new on the next visit, and that clips added later are
- In a scripted Chromium run with touch, a saved clip stays saved after a reload, on a second device, and after a tap made offline followed by closing the page and opening it online
- In the same run, 20 quick taps on different clips give one request at a time and the right final list
- In the same run, a swipe started on the bookmark and on the sound button moves by one clip and presses nothing, a tap on them does not pause, and sound still carries over to the next clip
- In the same run, a 401 while saving leads to login, and after logging in the tap is saved
- Checks 3.2, 3.3, 3.4, 3.6 and 3.7 of `swipe-browsing` still pass in a scripted run
- Screenshots at 390x844 and 360x640 of a saved clip, an unsaved one, "not saved yet" and the welcome with saved clips show no covered or dimmed control
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On an iPhone, a swipe started on the bookmark changes the clip, and a tap saves it without pausing
- On an Android phone, the same
- On an iPhone, a clip saved in airplane mode is saved on the server after the app is opened again with a connection

---

## Phase 4: New Reel

### Overview

From saved clips to a sent order: the bar, picking, preview, notes, sending.

### Changes Required:

#### 1. Rules of the unsent order

**File**: `src/react-app/lib/draft.ts` (new, with tests)

**Intent**: Keep the picks and notes until the server has the order, and never make two orders from one.

**Contract**:

- One draft per account on the phone: `{id, clipIds, notes, attempted}`, stored on every change. Picks start empty. `clipIds` keep the order of the pool.
- A clip that stops being saved or leaves the pool leaves the draft.
- Sending stores `attempted` first, then uses the shared one-at-a-time queue, ahead of waiting taps. An unclear answer keeps the draft and its ID; nothing is sent again by itself.
- Success drops the draft; the next one gets a new ID. If the stored order differs from the draft, because it was changed after an attempt that had in fact arrived, the stored order is shown as sent and the extra picks and changed notes stay as a new draft.
- `clips_gone`: fetch the list again, drop the missing clips, keep the rest and the notes. `id_taken`: take a new ID and let the footballer send again.
- 401 and 403 keep the draft and go to `onRefused`; after the next login it waits as an attempted one. 400 keeps it too, with "Nie udało się wysłać.".
- An attempted draft whose ID is in `GET /api/orders` counts as sent.

#### 2. Entry points

**File**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/` (`Player.tsx`, `Welcome.tsx`, a new bar)

**Intent**: Lead to the new reel from where the footballer is.

**Contract**: While something is saved and new: a bar at the top of the player, inside the scrolled area like the column of buttons, with up to three pictures, "Zapisane: 4" and "Zrób rolkę"; "Zrób rolkę" as the second button of the welcome; and on the end screen the title "Czas na rolkę", up to four pictures and
"Zrób rolkę" above "Obejrzyj od początku". With nothing saved and new, the end screen says so and to watch again. The menu is hidden in the new reel, and the player stays mounted and paused under it.

#### 3. The phone's Back

**File**: `src/react-app/lib/back.ts` (new), `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Back closes the top screen instead of leaving the app in the middle of an order.

**Contract**: Each opened screen (picking, the preview, notes; in Phase 5 a sent reel) adds one entry to the browser's history, without changing the address. Back closes the top one, and the screens' own back and close buttons go the same way.
Tabs add none. While an order is being sent, Back leaves the screen as it is. The sent screen takes the place of picking and notes, so Back from it leads to watching, or to "Rolki" when the reel was started there (impl review F10), never to a sent draft. After a reload the app opens as usual, and entries left from before open nothing.

#### 4. Picking and preview

**File**: `src/react-app/screens/footballer/NewReel.tsx`, `ClipTile.tsx`, `ClipPreview.tsx` (new)

**Intent**: Screens "Nowa rolka" and "Podgląd zapisanego klipu".

**Contract**: Three tiles in a row; a tap picks or un-picks (`aria-pressed`), a separate small button opens the preview. "Wszystkie" / "Odznacz" at the top, and "Kontynuuj" once something is picked, otherwise "Wybierz klipy, które chcesz wysłać do montażu".
A tile of a clip that is `inReel` has the badge "W rolce", and so has the preview. A tile without a picture is plain with "Klip 3", its place in the pool. Links older than 50 minutes are fetched again when the screen opens. The preview is a full-screen dialog with one `<video>`, tap to pause, a close button and the bookmark; un-saving there also un-picks. It plays with sound only if sound is on in the player.
With nothing saved: "Nie masz zapisanych klipów" and "Oglądaj klipy".

#### 5. Notes, sending and sent

**File**: `src/react-app/screens/footballer/ReelNotes.tsx`, `ReelSent.tsx` (new), `src/react-app/components/ui/textarea.tsx` (shadcn)

**Intent**: Screens "Jaka ma być ta rolka?" and "Wysłane do montażu".

**Contract**: The picked clips, "4 klipy do montażu", an optional text field with a limit of 1000 characters and the prototype's hint about a link, "Po wysłaniu nie zmienisz już klipów ani uwag." and "Wyślij do montażu". The field and going back are blocked while sending, and a
double tap sends once. After a network failure: "Brak internetu. Klipy i uwagi są zapisane." and "Spróbuj ponownie"; after a 5xx the same with "Nie udało się wysłać.". After `clips_gone`, back to picking with "Niektórych klipów już nie ma. Sprawdź wybór i wyślij ponownie."
After success: "4 klipy poszły do montażu", "Gdy rolka będzie gotowa, dostaniesz link.", the notes and "Oglądaj dalej". The phone's keyboard must not cover the button.

### Success Criteria:

#### Automated Verification:

- Tests cover each rule of the draft above, among them a changed draft after a lost answer, a reload during sending, an attempted draft whose order had arrived, an order sent while the queue is stopped, no sending by itself once online, and a late list after an order: `npm test`
- Tests confirm the texts for 1, 2, 5, 12, 22 and 25 clips
- In a scripted Chromium run with touch, a footballer saves six clips, picks four, writes notes with a link and sends; the server has one order with these four and the notes, all six stay saved, four of them with "W rolce", and the bar counts two
- In the same run, an answer lost after the server stored the order, followed by "Spróbuj ponownie" and in another case by a reload, leaves exactly one order
- In the same run, sending offline keeps picks and notes also after a reload, and sending succeeds once online; a tap saved offline just before still reaches the server after the order; a 401 while sending leads to login and keeps picks and notes
- In the same run, a double tap on "Wyślij do montażu" gives one order, a clip deleted meanwhile leads back to picking, and the same clips can be sent again
- In the same run, the preview plays, un-saving in it un-picks, and closing it returns to the same scroll position; a swipe started on the top bar moves by one clip and presses nothing; a missing picture shows the plain tile
- In the same run, Back closes the preview, then notes, then picking, and keeps the picks and notes; during sending it changes nothing, and from the sent screen it leads to watching
- Screenshots at 390x844 and 360x640 of the bar, the welcome, both end screens, picking, the preview, notes, no connection and sent match the prototype's layout and show no covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On an iPhone and on an Android phone, the test footballer sends an order from start to end, and Back closes one screen at a time
- On both phones, the keyboard does not cover "Wyślij do montażu"

---

## Phase 5: "Rolki" Tab

### Overview

What waits and what was sent, always at hand.

### Changes Required:

#### 1. Tab and list

**File**: `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/Reels.tsx` (new)

**Intent**: Screens "Rolki, zapisane i wysłane" and "Rolki, jeszcze żadnej".

**Contract**: A third tab between "Oglądaj" and "Profil", with a dot while something is saved and new. On top, while something is saved or a draft was attempted: the card "Nowa rolka" with the number of saved and new clips (or "Wszystkie zapisane były już w rolce"), up to four pictures, "Oglądaj dalej" and "Zrób rolkę".
For an attempted draft the card says "Ta rolka nie została jeszcze wysłana." and its button "Spróbuj ponownie" opens the notes screen. Below, "Wysłane do montażu", newest first: a picture, "4 klipy" and the date, like "27 grudnia, 21:36", in the phone's time.
With nothing at all: "Nie masz jeszcze rolki" and "Oglądaj klipy". Loading and failure ("Nie udało się pobrać rolek.", "Spróbuj ponownie") do not hide the card. The list is fetched each time the tab opens.

#### 2. Sent order

**File**: `src/react-app/screens/footballer/Reel.tsx` (new), `ReelSent.tsx`

**Intent**: Screen "Wysłana rolka z historii".

**Contract**: Number of clips and date, the notes, the clips with a read-only preview, and "Zrób kolejną rolkę" with "Możesz użyć też tych samych klipów.", which leads to picking when something is saved and to watching otherwise. No clip here loses its bookmark.
Back leads to the tab, as in Phase 4. Links in notes (`http` and `https` only) open in a new tab with `noopener noreferrer`; everything else is plain text, never HTML. A clip no longer in the pool is a plain tile without a preview. The sent screen gains "Zobacz moje rolki".

#### 3. Documentation

**File**: `README.md`

**Intent**: Describe saving, orders and what is kept only on the phone.

**Contract**: The section on the footballer.

### Success Criteria:

#### Automated Verification:

- Tests confirm that only `http` and `https` addresses in notes become links, also with `javascript:` and HTML in the text: `npm test`
- In a scripted Chromium run, the tab shows the empty state, then saved clips, then the sent order with its clips, notes and link, also after logging in on a second device
- In the same run, an order that failed is offered with "Spróbuj ponownie" after a reload, and one that had in fact arrived shows as sent and is not offered again
- In the same run, a failed list shows its message and works after "Spróbuj ponownie", and another footballer's orders are never shown
- In the same run, moving between the tabs keeps the clip and its place, and the clip is paused meanwhile
- Screenshots at 390x844 and 360x640 of the full, empty and failed tab and of a sent reel match the prototype's layout and show no covered control or horizontal scrolling; the administrator's and login screens look as before
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- On a phone, the test footballer finds the sent reel in "Rolki" and its link opens

---

## Testing Strategy

### Unit Tests:

- The Worker's routes against the fakes, `marks.ts`, `draft.ts`, the upload queue, texts and links in notes.
- Edge cases: lost answers, late lists, repeated sends, two tabs, clips deleted in between, storage that throws.

### Integration Tests:

- Scripted Chromium runs with touch against `npm run dev`, the fake server and local R2, as in S-03. They are not committed as a suite.
- Both SQL files on a local Postgres. The real Supabase is proved by the smoke test.

### Manual Testing Steps:

1. As the test footballer on an iPhone, save three clips, one of them in airplane mode, close the app and open it again with a connection.
2. Pick two, add notes with a link and send. Check "Rolki".
3. As an administrator, try to delete one of the sent clips.

## Performance Considerations

- A picture is about 12 KB, so a grid of forty is about 0.5 MB. Pictures outside the screen load lazily.
- `GET /api/clips` signs two links per clip and reads three tables in parallel. Signing is local; no request to R2 is added.
- The start of the next clip (under one second on LTE) must not get worse; Phase 3 measures it again.

## Migration Notes

- Existing clips keep working without pictures. Selecting the same files again adds them.
- An app left open during a deploy ignores the new fields. A selection of files started in an old administrator's tab may show repeated files as failed instead of skipped; reloading fixes it.
- Rolling back the Worker needs no change in the database: the old version ignores the new tables. It would, however, let an administrator delete ordered clips.

## References

- Research: `context/changes/send-selection/research.md`
- Prototype: artifact `1e35a7ee-e32f-4173-a3f9-ee6d26d97d78`, version `1798494762-e6b6`, page "Przeglądanie"; copy in `/mnt/project-files/prototyp/send-selection/Main.dc.html`
- Pattern for a queue without React: `src/react-app/lib/upload.ts`; for a table client: `src/worker/clips/table.ts`
- F8: `context/archive/2026-12-28-swipe-browsing/reviews/impl-review.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Pictures of Clips

#### Automated

- [x] 1.1 Tests confirm that a link for a picture is a signed PUT for `image/jpeg` at the clip's own key, and that a repeated file gets 200 `duplicate` with the link of the clip already in the pool: `npm test` — 6765785
- [x] 1.2 Tests confirm that the picture is deleted with the clip, with a rejected file and with a real duplicate, and that the row stays when deleting the picture fails — 6765785
- [x] 1.3 Tests confirm that a picture that fails, hangs or is stopped leaves the file "added", that a skipped file stays "skipped", and that files without a picture are counted — 6765785
- [x] 1.4 Tests confirm that each item of `GET /api/clips` has a signed `picture`, and that no log line holds a key or a link — 6765785
- [x] 1.5 With `npm run dev`, the fake server and local R2, a scripted Chromium run uploads generated 1080x1920 clips, finds a JPEG of at most 640 px and under 100 KB for each, and gives a picture to a clip whose picture was removed by selecting its file again — 6765785
- [x] 1.6 Types, build, dry run and lint pass: `npm run check && npm run lint` — 6765785
- [x] 1.7 The deploy run for the push succeeds — 6765785

#### Manual

- [ ] 1.8 Pictures are made in Safari on a Mac, or the upload there still succeeds without them

### Phase 2: Saves and Orders API

#### Automated

- [x] 2.1 Tests cover saving and un-saving, each repeated, a clip of another footballer (404), a malformed ID and `marked` in the list: `npm test` — a706836
- [x] 2.2 Tests confirm that a repeated order gives the same answer and one row, that a repeat with other content gives the stored order, and that another footballer's ID gives 409 without its content — a706836
- [x] 2.3 Tests confirm 400 for no clips, a repeated clip, a malformed ID and 1001 characters, that 1000 pass, and 409 `clips_gone` with nothing stored for a clip outside the pool — a706836
- [x] 2.4 Tests confirm that an order leaves every save as it was, that its clips then have `inReel` and others do not, and that the same clips can be ordered again — a706836
- [x] 2.5 Tests confirm that an ordered clip is not deleted, neither its file, its picture nor its row, also when orders cannot be read, and that a saved but unsent clip can be deleted — a706836
- [x] 2.6 Tests cover 401, 403 for an administrator and each 503 of every new route, and that no log line holds notes, keys or links — a706836
- [x] 2.7 Tests confirm that the storage check names `marks_table` and `orders_table`, also when an order could be updated — a706836
- [x] 2.8 `sql/001-clips.sql` and `sql/002-marks-orders.sql` run on a local Postgres with Supabase's default grants, give the three expected values, and refuse update and delete on `orders` — a706836
- [x] 2.9 Types, build, dry run and lint pass: `npm run check && npm run lint` — a706836
- [x] 2.10 The deploy run succeeds and its smoke test proves both tables on the real Supabase — 4e5d46c

#### Manual

- [x] 2.11 The SQL returned `rls` true, `open_grants` 0 and `orders_grants` `INSERT, SELECT` — confirmed by the user 2026-12-28

### Phase 3: Saving Clips While Watching

#### Automated

- [x] 3.1 Tests cover each rule of saving above, among them quick taps on one clip, a tap during a request, a late list, two instances over one storage, and storage that throws: `npm test` — b6e54e2
- [x] 3.2 Tests confirm that after "Obejrzyj od początku" the clips it took in are not new on the next visit, and that clips added later are — b6e54e2
- [x] 3.3 In a scripted Chromium run with touch, a saved clip stays saved after a reload, on a second device, and after a tap made offline followed by closing the page and opening it online — b6e54e2
- [x] 3.4 In the same run, 20 quick taps on different clips give one request at a time and the right final list — b6e54e2
- [x] 3.5 In the same run, a swipe started on the bookmark and on the sound button moves by one clip and presses nothing, a tap on them does not pause, and sound still carries over to the next clip — b6e54e2
- [x] 3.6 In the same run, a 401 while saving leads to login, and after logging in the tap is saved — b6e54e2
- [x] 3.7 Checks 3.2, 3.3, 3.4, 3.6 and 3.7 of `swipe-browsing` still pass in a scripted run — b6e54e2
- [x] 3.8 Screenshots at 390x844 and 360x640 of a saved clip, an unsaved one, "not saved yet" and the welcome with saved clips show no covered or dimmed control — b6e54e2
- [x] 3.9 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — b6e54e2
- [x] 3.10 The deploy run for the push succeeds — d01f37d

#### Manual

- [ ] 3.11 On an iPhone, a swipe started on the bookmark changes the clip, and a tap saves it without pausing
- [ ] 3.12 On an Android phone, the same
- [ ] 3.13 On an iPhone, a clip saved in airplane mode is saved on the server after the app is opened again with a connection

### Phase 4: New Reel

#### Automated

- [x] 4.1 Tests cover each rule of the draft above, among them a changed draft after a lost answer, a reload during sending, an attempted draft whose order had arrived, an order sent while the queue is stopped, no sending by itself once online, and a late list after an order: `npm test` — 5d21beb
- [x] 4.2 Tests confirm the texts for 1, 2, 5, 12, 22 and 25 clips — 5d21beb
- [x] 4.3 In a scripted Chromium run with touch, a footballer saves six clips, picks four, writes notes with a link and sends; the server has one order with these four and the notes, all six stay saved, four of them with "W rolce", and the bar counts two — 5d21beb
- [x] 4.4 In the same run, an answer lost after the server stored the order, followed by "Spróbuj ponownie" and in another case by a reload, leaves exactly one order — 5d21beb
- [x] 4.5 In the same run, sending offline keeps picks and notes also after a reload, and sending succeeds once online; a tap saved offline just before still reaches the server after the order; a 401 while sending leads to login and keeps picks and notes — 5d21beb
- [x] 4.6 In the same run, a double tap on "Wyślij do montażu" gives one order, a clip deleted meanwhile leads back to picking, and the same clips can be sent again — 5d21beb
- [x] 4.7 In the same run, the preview plays, un-saving in it un-picks, and closing it returns to the same scroll position; a swipe started on the top bar moves by one clip and presses nothing; a missing picture shows the plain tile — 5d21beb
- [x] 4.8 In the same run, Back closes the preview, then notes, then picking, and keeps the picks and notes; during sending it changes nothing, and from the sent screen it leads to watching — 5d21beb
- [x] 4.9 Screenshots at 390x844 and 360x640 of the bar, the welcome, both end screens, picking, the preview, notes, no connection and sent match the prototype's layout and show no covered control or horizontal scrolling — 5d21beb
- [x] 4.10 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 5d21beb
- [x] 4.11 The deploy run for the push succeeds — d559a2b

#### Manual

- [ ] 4.12 On an iPhone and on an Android phone, the test footballer sends an order from start to end, and Back closes one screen at a time
- [ ] 4.13 On both phones, the keyboard does not cover "Wyślij do montażu"

### Phase 5: "Rolki" Tab

#### Automated

- [x] 5.1 Tests confirm that only `http` and `https` addresses in notes become links, also with `javascript:` and HTML in the text: `npm test` — 6ae4da7
- [x] 5.2 In a scripted Chromium run, the tab shows the empty state, then saved clips, then the sent order with its clips, notes and link, also after logging in on a second device — 6ae4da7
- [x] 5.3 In the same run, an order that failed is offered with "Spróbuj ponownie" after a reload, and one that had in fact arrived shows as sent and is not offered again — 6ae4da7
- [x] 5.4 In the same run, a failed list shows its message and works after "Spróbuj ponownie", and another footballer's orders are never shown — 6ae4da7
- [x] 5.5 In the same run, moving between the tabs keeps the clip and its place, and the clip is paused meanwhile — 6ae4da7
- [x] 5.6 Screenshots at 390x844 and 360x640 of the full, empty and failed tab and of a sent reel match the prototype's layout and show no covered control or horizontal scrolling; the administrator's and login screens look as before — 6ae4da7
- [x] 5.7 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 6ae4da7
- [x] 5.8 The deploy run for the push succeeds — 3d0b91c

#### Manual

- [ ] 5.9 On a phone, the test footballer finds the sent reel in "Rolki" and its link opens
