# Note on a Clip Implementation Plan

## Overview

The footballer can add, change and remove a note on a single clip, and the administrator reads it under that clip in the order (S-12, MS-08, FR-008). The team always sees the newest note, also in an order already sent, and sees when a note changed after sending.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, with the file's content and a link to the SQL editor, then go on with Phase 1.

- Supabase, SQL editor: run the whole of `sql/005-clip-notes.sql` (text in Phase 1) once, **before Phase 1 is pushed to `main`**. It must return one row: `rls` true, `open_grants` 0, `notes_grants` `DELETE, INSERT, SELECT, UPDATE`.

If the code went live first, `GET /api/clips` and the administrator's order would answer 503.

## Current State Analysis

- Nothing stores a clip's note. `orders.notes` is one text for the whole reel and stays as it is.
- `GET /api/clips` joins four lists and fails whole when one cannot be read (`watchableClips`, `src/worker/clips/clips.ts`). `adminOrder` (`src/worker/orders/admin-orders.ts`) does the same with three.
- `FootballerScreen` keeps what changes between lists (`saved`, `inReel`, `watched`) and passes it down. Its stack `Over` draws each screen on an opaque background; an open screen hides the menu, makes what lies beneath inert and pauses the player through `covered`. `ClipPreview` does not pause when covered.
- Under "Jaka ma być ta rolka?" the app says "Po wysłaniu nie zmienisz już klipów ani uwag.", which will no longer be true for notes on clips.

## Desired End State

A pencil button above the bookmark opens a drawer with one field. A saved note shows over the clip, and a small pencil marks the clip's picture everywhere. The administrator reads the note under the file name; when it changed after sending, a line says so with the date.

Verified by the tests, the smoke test on the real database and scripted browser runs.

### Key Discoveries:

- **The user departed from the research's recommendation** (2026-12-30): a changed note reaches an order already sent. So the order keeps **no copy** of the notes. The section of `research.md` on copying notes into `orders` does not apply, and `orders` does not change.
- The SQL below was run on a local PostgreSQL 16 after 001 to 004. It returned the expected row; as `service_role` a second upsert replaced the text and the date, a note for a clip that does not exist was refused by the foreign key, and deleting the clip took the note along.
- An administrator cannot delete a clip that is in an order (`deleteClip`), so a sent clip does not lose its note that way.
- `Marks.ticket` counts confirmations and lists on one clock (`src/react-app/lib/marks.ts`). Notes can share it, so a late list is told from a fresh one without another request.

## What We're NOT Doing

- No copy of the notes in the order and no history of earlier texts. A clip in two orders shows one note in both.
- No sign when a note was **removed** after sending: it just disappears (user, 2026-12-30). One added after sending gets the same line as a changed one.
- No notification to the team, and no sign on the administrator's list of orders.
- No saving without internet and no queue: the text waits in the open drawer.
- No question when the drawer is closed with unsaved text; the change is dropped, as in the prototype. The same happens in the rare case that an earlier, unclear send turns out to have arrived while the drawer is open over picking, because the "sent" screen then replaces it.
- No clearing of notes or bookmarks after sending, unlike the prototype.
- No links made of web addresses in a clip's note, no note on the "sent" screen, no notes on clips that were not sent for the administrator.
- No change to the PRD. Its "a sent order is locked" still holds for the clips and the notes on the whole reel; notes on clips are the user's exception, recorded here.
- No removing of a clip (S-13). That slice has to decide what happens to the note of a clip in a sent order, because the cascade would take it.

## Implementation Approach

The server first, then the administrator's screen, then the footballer's, so that no note can be written before the team can read it. Each phase is pushed to `main` and is safe to be live.

Phase 1 goes through `/10x-tdd`. In Phase 3 change 1 goes test-first and the rest through `/10x-implement`. Phases 2 and 4 go through `/10x-implement`. One thread carries all phases. The only wait is the SQL. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`, lines 77-81 (note and button over the clip) and 366-368 (drawer). It is a source of layout and texts; where it differs from this plan, the plan wins.

**Definitions**, used in all phases:

- *Note*: the text with whitespace trimmed at both ends, 1 to 300 characters, counted as JavaScript's `length` in the Worker and the field alike. An empty text means no note.
- *Changed after sending*: the note's `updated_at` is later than the order's `created_at`. It is judged for each order separately.

## Critical Implementation Details

- **One clock**: a note's date is compared with `orders.created_at`, which the database sets. So the Worker never sends its own time: PostgreSQL reads the word `now` as the time of the write, also in an upsert (run on a local PostgreSQL 16, not through PostgREST). If Supabase refuses it, stop and say so; do not fall back to the Worker's clock.
- **The date moves only with the text**: a phone repeats a save whose answer was lost, perhaps after the order was sent. Storing the same text again must not touch `updated_at`, or the team would see a change that never was.
- **No text in logs**: `failed()` in `src/worker/db.ts` already logs only codes. Keep the note out of every other log, as the test "never logs notes, keys or links" does for orders.
- **Late lists**: a list asked for before a save was confirmed may arrive after it, and must not bring the old note back.
- **Blocking Back**: call `back.block(true)` before the request and `back.block(false)` before `back.close()`, as `send` in `FootballerScreen` does; a blocked `close` does nothing.

## Phase 1: The server keeps notes and hands them out

### Overview

A table of notes, one route to write them, and the notes in the footballer's list and the administrator's order.

### Changes Required:

#### 1. The table

**File**: `sql/005-clip-notes.sql` (new)

**Intent**: One current note for each clip, inside the footballer's own pool by the foreign key, gone with the clip.

**Contract**: Exactly this text, as tested:

```sql
-- Run once in Supabase's SQL editor, after 004 and before the code that reads `clip_notes` goes
-- live. It must return one row: rls true, open_grants 0,
-- notes_grants "DELETE, INSERT, SELECT, UPDATE".

create table public.clip_notes (
  footballer_id uuid not null,
  clip_id uuid not null,
  note text not null check (note <> ''),
  updated_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

alter table public.clip_notes enable row level security;
revoke all on public.clip_notes from anon, authenticated, service_role;
grant select, insert, update, delete on public.clip_notes to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clip_notes'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_notes'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_notes'
      and grantee = 'service_role') as notes_grants;
```

#### 2. Table client

**File**: `src/worker/clips/table.ts`

**Intent**: `createNotesTable` beside `createMarksTable`, following it.

**Contract**: `list(footballerId)` gives `{ clip_id, note, updated_at }` page by page; `find(footballerId, clipId)` gives that row or null; `put(footballerId, clipId, note)` is an upsert on `footballer_id,clip_id` that sends the word `now` as `updated_at`, and gives `"saved" | "not_found" | TableError` (23503 is `"not_found"`); `delete` gives `"deleted" | TableError`; `probe()`.

#### 3. The rule and the route

**Files**: `src/worker/clips/clips.ts`, `src/worker/routes/clips.ts`

**Intent**: Store, replace or remove a note, and tell the phone the current ones.

**Contract**: `PUT /api/clips/:id/note` with `{ "note": string }`, read with `bodyOf`. 204 when stored or removed, also when repeated; 400 `invalid_input` for anything but a string or for more than 300 characters after trimming; 404 for a bad ID, and for a clip outside the footballer's own pool when the text is not empty; 503 when the table is out. The rule reads the stored note first and writes nothing when the text is the same. `updated_at` is set at each write, by the database's clock. The footballer comes only from the session. `WatchableClip` gains `note: string`, empty when there is none; `watchableClips` reads notes with the other lists and fails like them.

#### 4. The administrator's order

**File**: `src/worker/orders/admin-orders.ts`

**Intent**: Give each clip of an order its current note, and say whether it is newer than the order.

**Contract**: `AdminOrderClip` gains `note: string` and `noteChangedAt: string | null`: the note's `updated_at` when it was changed after sending, otherwise null. Compare times, not texts. Notes that cannot be read fail the whole answer with 503. A clip that is no longer in the pool has an empty note.

#### 5. The check after a deploy, and the fake

**Files**: `src/worker/routes/storage-check.ts`, `test/fake-tables.ts`, `README.md`

**Intent**: The smoke test proves the new table; tests get it too.

**Contract**: `notes_table` is named when the table cannot be read, when a `put` for a clip that does not exist is not `not_found`, or when a `delete` of nothing is not allowed. The fake knows `clip_notes` with its key, foreign key and cascade, and the upsert (a POST with `on_conflict` and `Prefer: resolution=merge-duplicates`); a plain second insert still answers 23505. It stores `now` as its own time, as PostgreSQL does. README, "Storage": the table, the SQL file with its expected row, and the new check's name.

### Success Criteria:

#### Automated Verification:

- A note is stored, replaced and removed; repeating the same text keeps its date; 300 characters pass and 301 do not; only whitespace removes the note
- Another footballer's clip and a bad ID get 404, and another footballer's notes are never shown
- `GET /api/clips` gives `note` for each clip, and both it and the administrator's order answer 503 when notes cannot be read
- The administrator's order gives the current note, and `noteChangedAt` only when the note is newer than the order; a clip in two orders shows one note in both
- A deleted clip takes its note along, and no note text reaches a log
- The storage check names `notes_table` for each way in which the table can fail
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- The user ran `sql/005-clip-notes.sql` and it returned `rls` true, `open_grants` 0, `notes_grants` `DELETE, INSERT, SELECT, UPDATE`

**Implementation Note**: The SQL is the one gate: do not push this phase before the user confirms its result.

---

## Phase 2: The administrator reads notes in the order

### Overview

The note stands under the file name, in the style the screen has now.

### Changes Required:

#### 1. The clip's row

**Files**: `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/lib/api.ts`

**Intent**: Show the note where the team looks for the file, and mark one that changed after sending.

**Contract**: `AdminOrder["clips"]` gains `note` and `noteChangedAt`. `ClipRow` shows the note directly under the file name and above "Pobierz", as "Uwagi do całej rolki" looks: `text-sm`, `text-muted-foreground`, `whitespace-pre-line`, `wrap-anywhere`. Plain text. Under it, only when `noteChangedAt` is set, a line in `text-xs font-medium text-foreground`: "Zmieniona po wysłaniu, 30 grudnia, 14:05", with the time from `sentAt` (`src/react-app/lib/notes.ts`).

#### 2. An order left open

**File**: `src/react-app/screens/admin/AdminOrder.tsx`

**Intent**: The team edits outside the app, so an order open for hours must show the newest notes on return.

**Contract**: `load` runs again whenever the page becomes visible. What is on the screen stays until the answer comes, and also when it fails, with the "nieaktualne" message the screen has now.

### Success Criteria:

#### Automated Verification:

- Scripted run: an order shows a note under the right file name, with the date line only for a note changed after sending, and nothing extra for a clip without a note
- Scripted run: a note of 300 characters, one with line breaks and one with HTML in it show as plain text and do not push the buttons off the row
- Scripted run: a note changed while the order is open shows after the page is hidden and visible again, without opening the order anew
- Screenshots at 390 and 1280 px are saved in `/mnt/project-files/clip-notes/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

---

## Phase 3: The footballer writes a note while watching

### Overview

The button, the note over the clip and the drawer, in the player.

### Changes Required:

#### 1. The notes of one account

**File**: `src/react-app/lib/clip-notes.ts` (new), with `clip-notes.test.ts`. `lib/notes.ts` is something else: how an order's notes read.

**Intent**: Hold the current notes between lists, and let only the server's confirmation change them.

**Contract**: `createClipNotes({ ticket, send, onRefused })`, without React or network, where `ticket` is the marks' own:

- `list(notes, ticket)` takes the server's notes. It ignores a list older than the newest one taken, and keeps a note confirmed after that list was asked for.
- `save(clipId, text)` trims, sends, and answers `"saved" | "offline" | "failed" | "gone"`: no connection is `offline`, 404 is `gone`, any other failure `failed`. 401 and 403 also call `onRefused`. The note changes only on `saved`.
- `subscribe` and `snapshot`: a map from clip ID to note, without empty ones, the same object until it changes.

#### 2. The visible area

**Files**: `src/react-app/lib/use-visible-area.ts` (new), `src/react-app/screens/footballer/ReelNotes.tsx`

**Intent**: Share `useVisibleArea`, which keeps a screen above the phone's keyboard.

**Contract**: Moved unchanged. It measures only while the component that uses it is mounted.

#### 3. The drawer

**File**: `src/react-app/screens/footballer/NoteDrawer.tsx` (new)

**Intent**: Write one note without leaving the clip.

**Contract**: A sheet at the foot of the visible area over a dimmed, see-through background, with `role="dialog"`, `aria-modal` and its title as the name. It is never taller than that area: what stands above the button scrolls, and the button stays in view.

- Title "Uwagi do montażu", text "Pomogą lepiej pokazać tę akcję w rolce.", a `Textarea` of four rows with the current note, `maxLength` 300 and "Na przykład: zwolnij przed strzałem", and "Zapisz", 48 px high.
- For a clip already in a reel, one more line: "Ten klip jest już w rolce. Zespół zobaczy zmianę, ale mógł go już zmontować."
- Saving: the field and button are disabled and the button reads "Zapisywanie…". Unchanged text closes the drawer without a request, unless a save from this drawer ended as `offline` or `failed`: the server may have stored it, so every later "Zapisz" sends.
- Failure (`role="alert"`): "Brak internetu." or "Nie udało się zapisać.", each followed by "Tekst nadal tu jest."; the button reads "Spróbuj ponownie". When the clip is gone: "Tego klipu już nie ma.", and the button closes the drawer.
- Closing the drawer after a save that ended as `offline`, `failed` or `gone` fetches the list again (`refresh`), so that the phone shows what the team reads.
- Closed by a tap outside, Escape or the phone's Back, without a question. The field takes the focus on opening; on closing it returns to the button that opened the drawer.

#### 4. The player

**Files**: `src/react-app/screens/footballer/Player.tsx`, `Watch.tsx`

**Intent**: Open the drawer from the clip, and show its note.

**Contract**: Both take `notes` and `onNote(clipId)`. In the column, above the bookmark, a 48 px button with lucide's `SquarePen`, named "Dodaj notatkę", or "Zmień notatkę" when there is one; it is there exactly when the bookmark is. The note stands at the lower left, clear of the column and the menu, at most three lines, and a tap on it opens the drawer. Both lie inside the scrolled area like the bookmark and stop the click from pausing the clip. `Watch` hands the ticket of each list on: `onList(clips, ticket)`, still with one identity.

#### 5. Wiring

**File**: `src/react-app/screens/FootballerScreen.tsx`

**Intent**: One set of notes for each account, and the drawer as one more screen of the stack.

**Contract**: `Over` gains `{ kind: "note"; clipId }`, drawn without the opaque background, so the clip shows behind it. Every layer of the stack gets `isolate`: `ClipPreview` has `z-10` inside its layer and would otherwise lie over the drawer. The phone's `WatchableClip` (`src/react-app/lib/watching.ts`) gains `note: string`. `onList` passes the notes and the ticket on. After `saved` with a text that is not empty, the clip is saved with `marks.tap` unless it already is; an empty text leaves the bookmark alone. Back is blocked while saving. After a save the drawer closes only when it is still the top screen: `check` may have replaced the stack with the "sent" screen meanwhile, which must stay.

### Success Criteria:

#### Automated Verification:

- Tests of `clip-notes.ts`: a late list does not bring back an old note, a list asked for after the save does replace it, a failed save changes nothing, removal, 401 and 404
- Scripted run: adding, changing and removing a note; a saved note that is not empty also saves the clip, and removing the note leaves the clip saved
- Scripted run: with the connection cut the drawer stays open with the text and the message, and "Spróbuj ponownie" saves it once the connection is back; when only the answer was lost, putting the old text back is sent too, and closing shows the server's note
- Scripted run: Back, Escape and a tap outside close the drawer and drop the change; while a save hangs none of them closes it; a "sent" screen that replaced the drawer during a save stays open
- Scripted run: the clip pauses under the drawer and stays visible behind it, then plays on; a swipe that starts on the note or its button moves the clips
- Scripted run: with a visible area of 360x280, as above a keyboard, and with the line about the reel and an error shown, the field can be reached and "Zapisz" stays in view
- Screenshots at 360x640 and 390 px, with a long note and the badge "W rolce", show nothing overlapping; they are saved in `/mnt/project-files/clip-notes/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- On a real iPhone the keyboard does not cover the field or "Zapisz", and the screen returns to its place after it closes

---

## Phase 4: Notes in the grids and in the preview

### Overview

A sign on every picture whose clip has a note, and the note in the preview.

### Changes Required:

#### 1. The icon

**Files**: `src/react-app/screens/footballer/ClipTile.tsx`, `Library.tsx`, `NewReel.tsx`, `ReelNotes.tsx`, `Reel.tsx`

**Intent**: Show at a glance which clips have a note, before sending above all.

**Contract**: `NoteIcon` in `ClipTile.tsx`: `SquarePen`, white with a shadow, `aria-hidden`, ignoring taps. It takes the lower left corner; where the clip also has "W rolce", it stands above the badge. In "Klipy" and in picking the tile's name gains ", z notatką". In a sent reel it shows the clip's current note, like the administrator's order.

#### 2. The preview

**Files**: `src/react-app/screens/footballer/ClipPreview.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Read and change the note where the clip is looked at before sending, and in a sent reel, since a change reaches the team.

**Contract**: `ClipPreview` takes `note`, `onNote` and `covered`. The button stands above the bookmark, or alone where saving cannot be changed; the note at the lower left as in the player. While covered the clip pauses, and afterwards it plays on unless the footballer had paused it.

#### 3. The sentence before sending

**File**: `src/react-app/screens/footballer/ReelNotes.tsx`

**Intent**: Say what is still true once notes on clips can change.

**Contract**: "Po wysłaniu nie zmienisz już klipów ani uwag do całej rolki. Uwagi do klipów możesz zmienić."

### Success Criteria:

#### Automated Verification:

- Scripted run: the icon shows on exactly the clips with a note in "Klipy", in picking, above "Jaka ma być ta rolka?" and in a sent reel, and changes at once after a save
- Scripted run: a note can be added and changed in the preview opened from picking and from a sent reel; the preview pauses under the drawer and Back closes only the drawer
- Scripted run: a note changed from a sent reel shows in the administrator's order with the date line
- Screenshots at 360 and 390 px of each place, with the badge "W rolce", show nothing overlapping; they are saved in `/mnt/project-files/clip-notes/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

---

## Testing Strategy

### Unit Tests:

- Worker: the route with each limit, the repeat that keeps the date, someone else's clip, both lists with notes, each fault of the table, the cascade, the logs
- Phone: the rule of late lists and the outcomes of a save

### Integration Tests:

- The smoke test after each deploy, on the real database
- Scripted Chromium runs against the dev server with the fakes. Test clips are VP9 or AV1 in an MP4, made with `ffmpeg`: Playwright's Chromium may lack H.264

### Manual Testing Steps:

1. On an iPhone, open a clip, tap the pencil, write a note and save it.
2. Check that the keyboard covers neither the field nor "Zapisz", and that the screen is whole again afterwards.
3. Send a reel with that clip, change the note, and read the order as an administrator.

## Performance Considerations

One more list read beside the four in `GET /api/clips`, and one beside the three in the administrator's order, both in parallel. Saving a note takes two short requests to the database.

## Migration Notes

SQL first, then the code. The table is new and empty and changes nothing that exists. Going back is safe: older code does not read the table, and the notes stay in it.

## References

- Related research: `context/changes/clip-notes/research.md` (its advice to copy notes into the order was not taken)
- Similar table, route and check: `clip_marks` in `sql/002-marks-orders.sql`, `src/worker/clips/table.ts`, `src/worker/routes/storage-check.ts`
- Similar rule for late lists: `src/react-app/lib/marks.ts`
- Similar screen above the keyboard: `src/react-app/screens/footballer/ReelNotes.tsx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The server keeps notes and hands them out

#### Automated

- [x] 1.1 A note is stored, replaced and removed; repeating the same text keeps its date; 300 characters pass and 301 do not; only whitespace removes the note — 1a986d4
- [x] 1.2 Another footballer's clip and a bad ID get 404, and another footballer's notes are never shown — 1a986d4
- [x] 1.3 `GET /api/clips` gives `note` for each clip, and both it and the administrator's order answer 503 when notes cannot be read — 1a986d4
- [x] 1.4 The administrator's order gives the current note, and `noteChangedAt` only when the note is newer than the order; a clip in two orders shows one note in both — 1a986d4
- [x] 1.5 A deleted clip takes its note along, and no note text reaches a log — 1a986d4
- [x] 1.6 The storage check names `notes_table` for each way in which the table can fail — 1a986d4
- [x] 1.7 `npm test`, `npm run check` and `npm run lint` pass — 1a986d4
- [x] 1.8 After the push, the deploy and its smoke test are green — 240ecea

#### Manual

- [x] 1.9 The user ran `sql/005-clip-notes.sql` and it returned `rls` true, `open_grants` 0, `notes_grants` `DELETE, INSERT, SELECT, UPDATE` — 240ecea

### Phase 2: The administrator reads notes in the order

#### Automated

- [x] 2.1 Scripted run: an order shows a note under the right file name, with the date line only for a note changed after sending, and nothing extra for a clip without a note — 246d2fe
- [x] 2.2 Scripted run: a note of 300 characters, one with line breaks and one with HTML in it show as plain text and do not push the buttons off the row — 246d2fe
- [x] 2.3 Scripted run: a note changed while the order is open shows after the page is hidden and visible again, without opening the order anew — 246d2fe
- [x] 2.4 Screenshots at 390 and 1280 px are saved in `/mnt/project-files/clip-notes/` — 246d2fe
- [x] 2.5 `npm test`, `npm run check` and `npm run lint` pass — 246d2fe
- [x] 2.6 After the push, the deploy and its smoke test are green — 240ecea

### Phase 3: The footballer writes a note while watching

#### Automated

- [x] 3.1 Tests of `clip-notes.ts`: a late list does not bring back an old note, a list asked for after the save does replace it, a failed save changes nothing, removal, 401 and 404 — b41064b
- [x] 3.2 Scripted run: adding, changing and removing a note; a saved note that is not empty also saves the clip, and removing the note leaves the clip saved — b41064b
- [x] 3.3 Scripted run: with the connection cut the drawer stays open with the text and the message, and "Spróbuj ponownie" saves it once the connection is back; when only the answer was lost, putting the old text back is sent too, and closing shows the server's note — b41064b
- [x] 3.4 Scripted run: Back, Escape and a tap outside close the drawer and drop the change; while a save hangs none of them closes it; a "sent" screen that replaced the drawer during a save stays open — b41064b
- [x] 3.5 Scripted run: the clip pauses under the drawer and stays visible behind it, then plays on; a swipe that starts on the note or its button moves the clips — b41064b
- [x] 3.6 Scripted run: with a visible area of 360x280, as above a keyboard, and with the line about the reel and an error shown, the field can be reached and "Zapisz" stays in view — b41064b
- [x] 3.7 Screenshots at 360x640 and 390 px, with a long note and the badge "W rolce", show nothing overlapping; they are saved in `/mnt/project-files/clip-notes/` — b41064b
- [x] 3.8 `npm test`, `npm run check` and `npm run lint` pass — b41064b
- [x] 3.9 After the push, the deploy and its smoke test are green — 240ecea

#### Manual

- [ ] 3.10 On a real iPhone the keyboard does not cover the field or "Zapisz", and the screen returns to its place after it closes

### Phase 4: Notes in the grids and in the preview

#### Automated

- [x] 4.1 Scripted run: the icon shows on exactly the clips with a note in "Klipy", in picking, above "Jaka ma być ta rolka?" and in a sent reel, and changes at once after a save — c5d7f2b
- [x] 4.2 Scripted run: a note can be added and changed in the preview opened from picking and from a sent reel; the preview pauses under the drawer and Back closes only the drawer — c5d7f2b
- [x] 4.3 Scripted run: a note changed from a sent reel shows in the administrator's order with the date line — c5d7f2b
- [x] 4.4 Screenshots at 360 and 390 px of each place, with the badge "W rolce", show nothing overlapping; they are saved in `/mnt/project-files/clip-notes/` — c5d7f2b
- [x] 4.5 `npm test`, `npm run check` and `npm run lint` pass — c5d7f2b
- [x] 4.6 After the push, the deploy and its smoke test are green — 240ecea
