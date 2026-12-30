# Remove a Clip Implementation Plan

## Overview

The footballer can remove a clip they do not want and undo it with one tap in the clip's place (S-13, MS-09, FR-012). A removed clip leaves their library. An order already sent does not change: the team still makes the reel with that clip.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, with the file's content and a link to the SQL editor, then go on with Phase 1.

- Supabase, SQL editor: run the whole of `sql/006-clip-removal.sql` (text in Phase 1) once, **before Phase 1 is pushed to `main`**. It must return one row: `rls` true, `open_grants` 0, `clips_grants` `DELETE, INSERT, SELECT`, `clips_updates` `removed_at`.

The code that runs today works after this SQL. If the new code went live first, the storage check would fail and nobody could remove a clip.

## Current State Analysis

- Only an administrator deletes clips, for good, and never one that is in an order (`deleteClip`, `src/worker/clips/clips.ts:328`).
- `watchableClips` gives the footballer their whole pool. `poolClips` gives the administrator the same rows. `adminOrder` reads names from all rows of `clips`.
- An order cannot be changed, also with the Worker's own key. `placeOrder` accepts any clip of the pool.
- The player's list keeps its order and length while watching (`relink`, `src/react-app/lib/watching.ts:102`). A clip that is gone keeps its place and shows "Tego klipu już nie ma." (`Player.tsx`, `broken`).
- In a sent reel, the footballer's screens look clips up in the pool, so a clip outside the pool shows as "Tego klipu już nie ma" (`Reel.tsx`).

## Desired End State

A bin above the pencil removes the clip at once, without a question. Its place says "Klip usunięty" with "Cofnij". The clip is gone from "Klipy", from the saved clips and from picking. Undo brings it back with its bookmark and note. Sent reels look the same as before on both sides, and the administrator sees the clip in the pool marked "Usunięty przez piłkarza".

Verified by the tests, the smoke test on the real database and scripted browser runs.

### Key Discoveries:

- **The user departed from the research's recommendation** (2026-12-30): removing a clip does not touch a sent order. What `research.md` says about marking the clip in the order, counting the remaining clips, hiding its note from the team and asking first does not apply. This replaces the decision of 2026-12-24; the PRD is updated with this plan.
- `adminOrder`, `listAdminOrders`, `downloadLink` and `watchLink` need **no change**, because the row stays. Tests must pin that down.
- The SQL below was run on a local PostgreSQL 16 after 001 to 005, with permissive default privileges. It returned the expected row. As `service_role`: `removed_at` was set with the word `now` and set back to null, both returning the row's ID; a clip that does not exist returned no row; changing `original_name` was refused; insert and delete worked.
- `Marks.ticket` counts confirmations and lists on one clock (`src/react-app/lib/marks.ts`), and `clip-notes.ts` already shares it. Removals can too.

## What We're NOT Doing

- No change to a sent order, its counts or its texts, and no mark in the administrator's order that the footballer removed a clip.
- No dialog before removing and no notification to the team.
- No list of removed clips. "Cofnij" lasts until the list is taken in anew: when the app is opened again, after "Obejrzyj od początku", after opening a clip from "Klipy", or when new clips bring the welcome back. The user approved this.
- No removal without internet and no queue: a removal that waited could surprise the footballer much later.
- No return of the pick after undo: a clip that was picked for an unsent reel has to be picked again.
- No automatic deletion of files. An administrator can delete a removed clip for good as today, unless it is in an order.
- No new text when an administrator sends the same file again. "Już jest w puli" is true, and the pool shows the mark.
- No bin in the preview opened from a sent reel, as in the prototype.

## Implementation Approach

The server first, then the administrator's mark, then the footballer's button, so that nothing can be removed before both can handle it. Each phase is pushed to `main` and is safe to be live.

Phase 1 goes through `/10x-tdd`. In Phase 3 change 1 goes test-first and the rest through `/10x-implement`. Phases 2 and 4 go through `/10x-implement`. One thread carries all phases. The only wait is the SQL. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`: the bin over the clip (line 80) and in the preview (line 342). It is a source of the icon and its place only; its dialog and "na stałe" do not apply.

**Definitions**, used in all phases:

- *Removed*: the clip's `removed_at` is not null.
- *Pool*: the footballer's clips that are not removed.
- *Known clips*: the pool together with the removed clips.

## Critical Implementation Details

- **Two lists, not a flag**: `GET /api/clips` gives removed clips in a field of their own, so a page that is still open with older code never shows them as ordinary clips.
- **Known clips and the pool are used for different things**: bookmarks, views, notes, links and sent reels take the known clips; "Klipy", saved clips, picking, `draft.keep`, places and where watching starts take the pool. Mixing them up either brings a removed clip back or empties a sent reel.
- **Late lists**: a list asked for before a removal or an undo was confirmed may arrive after it and must change neither. After undo the newest list may still have the clip among the removed ones, without its place in the pool, so the list is fetched again.
- **Sound after undo**: the clip starts after an answer from the server, so a phone may refuse sound. `play` in `Player.tsx` already falls back to playing muted.

## Phase 1: The server remembers a removal and its undo

### Overview

One column, two routes, and the removed clips kept apart in the footballer's list.

### Changes Required:

#### 1. The column

**File**: `sql/006-clip-removal.sql` (new)

**Intent**: Remember when a clip was removed, and let the Worker change that one column and nothing else of a clip.

**Contract**: Exactly this text, as tested:

```sql
-- Run once in Supabase's SQL editor, after 005 and before the code that reads `removed_at` goes
-- live. It must return one row: rls true, open_grants 0, clips_grants "DELETE, INSERT, SELECT",
-- clips_updates "removed_at".

begin;
alter table public.clips add column removed_at timestamptz;
revoke all on public.clips from anon, authenticated, service_role;
grant select, insert, delete, update (removed_at) on public.clips to service_role;
commit;

select
  (select relrowsecurity from pg_class where oid = 'public.clips'::regclass) as rls,
  (select count(*) from information_schema.role_column_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee = 'service_role') as clips_grants,
  (select string_agg(column_name, ', ' order by column_name)
    from information_schema.role_column_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee = 'service_role' and privilege_type = 'UPDATE') as clips_updates;
```

#### 2. Table client

**File**: `src/worker/clips/table.ts`

**Intent**: Set and clear the date.

**Contract**: `StoredClipRow` gains `removed_at: string | null`. `setRemoved(footballerId, clipId, removed)` updates that one row with the word `now` or null, asks for the row's ID back, and gives `"done" | "not_found" | TableError`; no returned row is `"not_found"`. `tryRename(clipId)` gives `"refused" | "allowed" | TableError`, like `tryUpdate` in `src/worker/orders/table.ts`.

#### 3. The rule and the routes

**Files**: `src/worker/clips/clips.ts`, `src/worker/routes/clips.ts`

**Intent**: Remove and undo, both safe to repeat, and tell the phone which clips are removed.

**Contract**:

- `PUT /api/clips/:id/removed` and `DELETE /api/clips/:id/removed`: 204 when done, also when repeated; 404 for a bad ID or a clip that is not the footballer's; 503 when the table is out. The rule reads the row first and writes nothing when it is already so, which keeps the first date. The footballer comes only from the session.
- `watchableClips` gives `{ clips, removed }`, both `WatchableClip[]` in today's order, and `GET /api/clips` answers with exactly that. `removed` holds every removed clip, with links, bookmark, note, view and `inReel` like the others.
- `Clip` gains `removedAt: string | null`, so `poolClips` gives it for each clip. The administrator's pool still holds all clips.
- Bookmarks, views and notes of a removed clip are still accepted.

#### 4. New orders

**File**: `src/worker/orders/orders.ts`

**Intent**: A removed clip cannot enter a new order.

**Contract**: `placeOrder` takes only clips of the pool; a removed one gives `clips_gone`. The repeat of an order that is already stored is still answered with that order.

#### 5. The check after a deploy, and the fake

**Files**: `src/worker/routes/storage-check.ts`, `test/fake-tables.ts`, `README.md`

**Intent**: The smoke test proves the column and its narrow right; tests get both.

**Contract**: `clips_removal` is named when `setRemoved` for a clip that does not exist is not `not_found`, or when `tryRename` is not `refused`. In the fake, new clips have `removed_at: null`; an update of `clips` with any other column is denied (42501) unless a fault allows it; `now` becomes the fake's own time; an update with `Prefer: return=representation` answers with the changed rows. README, "Storage": the SQL file with its expected row, and the new check's name.

### Success Criteria:

#### Automated Verification:

- A clip is removed and restored; repeating either gives 204, and a repeated removal keeps the first date
- Another footballer's clip, a clip that does not exist and a bad ID get 404, and a table that is out gives 503
- `GET /api/clips` gives a removed clip only in `removed`, with its bookmark, view, note and `inReel`; after undo it is in `clips` at its old place with all of them
- A new order with a removed clip gets `clips_gone`, and the repeat of a stored order still succeeds after one of its clips was removed
- The administrator's order and list of orders are the same before and after the removal of a clip in the order, with its name, picture, note, download and count
- The administrator's pool gives `removedAt`; a removed clip outside orders can be deleted for good, and one in an order is still refused
- The storage check names `clips_removal` when the column cannot be written and when a clip's name can be changed
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- The user ran `sql/006-clip-removal.sql` and it returned `rls` true, `open_grants` 0, `clips_grants` `DELETE, INSERT, SELECT`, `clips_updates` `removed_at`

**Implementation Note**: The SQL is the one gate: do not push this phase before the user confirms its result.

---

## Phase 2: The administrator sees what was removed

### Overview

A mark on the clip in the footballer's pool and in its preview, in the style the screens have now.

### Changes Required:

#### 1. The pool

**Files**: `src/react-app/screens/admin/FootballerClips.tsx`, `src/react-app/lib/api.ts`

**Intent**: Show which clips the footballer no longer has.

**Contract**: `Clip` gains `removedAt: string | null`. A removed clip's picture is dimmed and carries "Usunięty przez piłkarza" at its foot, in at most two lines. The tile's name becomes "Podgląd: <name>, usunięty przez piłkarza".

#### 2. The preview

**File**: `src/react-app/screens/admin/AdminClipPreview.tsx`

**Intent**: Say when it was removed, next to the button that deletes it for good.

**Contract**: Only when opened from the pool, one more line under size and date: "Usunięty przez piłkarza, 30 grudnia, 14:05", with the time from `sentAt` (`src/react-app/lib/notes.ts`). "Usuń" works as today.

### Success Criteria:

#### Automated Verification:

- Scripted run: exactly the removed clips carry the mark in the pool, and it goes after undo and a new visit
- Scripted run: the preview of a removed clip plays and shows the date; deleting it for good works, and is refused with today's message when it is in an order
- Scripted run: the order with a removed clip shows no mark and still plays and downloads it
- Screenshots at 390 and 1280 px are saved in `/mnt/project-files/clip-removal/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

---

## Phase 3: The footballer removes a clip while watching

### Overview

The bin, the clip's place with "Cofnij", and every other screen without the clip.

### Changes Required:

#### 1. The removals of one account

**File**: `src/react-app/lib/clip-removals.ts` (new), with `clip-removals.test.ts`

**Intent**: Know which clips are removed between lists, and let only the server's confirmation change that.

**Contract**: `createClipRemovals({ ticket, send, onRefused })`, without React or network, after the pattern of `clip-notes.ts`:

- `list(removedIds, ticket)` takes the server's removed clips. It ignores a list older than the newest one taken, and keeps a change confirmed after that list was asked for.
- `set(clipId, removed)` sends and answers `"done" | "offline" | "failed" | "gone"`: no connection is `offline`, 404 is `gone`, any other failure `failed`. 401 and 403 also call `onRefused`. Only `done` changes anything. A second call for a clip whose answer has not come sends nothing and gives the first call's answer.
- `subscribe` and `snapshot`: the set of removed clip IDs, the same object until it changes.

#### 2. The two lists

**Files**: `src/react-app/screens/footballer/Watch.tsx`, `src/react-app/screens/FootballerScreen.tsx`, `src/react-app/screens/footballer/Library.tsx`, `src/react-app/screens/footballer/Reel.tsx`

**Intent**: Keep removed clips known, and out of everything that offers clips.

**Contract**:

- `Watch.fetchList` reads `{ clips, removed }`, gives `marks.list` the bookmarks of all known clips, and hands both lists on with the ticket. `onList` keeps one identity and feeds notes and views from the known clips, and the removals.
- `refresh` answers with the known clips, and `relinked` uses them, so a removed clip keeps a fresh link. Wherever a list is taken in (`load`, `restart`, `show`, coming back), only clips that are not removed **now** are taken, by the removals' snapshot and not only by the list. That includes the list on screen when `restart` gets no new one.
- In `FootballerScreen`, `pool` is the newest list's `clips` without removed ones. `places`, `savedClips`, `fresh`, `draft.keep`, "Klipy", picking and the notes screen use it. "Rolki", `Reel`, `ReelSent`, `inReel` and the preview use the known clips.
- When a clip is restored but the newest list does not have it in `clips`, the list is fetched again, once for each such change and not in a loop when that fails. A fetch that failed is owed, and the next `freshen` repeats it whatever the age of the links.
- `latest` and `Watch.newest` hold their list's ticket and ignore a list with an older one. Whoever asked for the older list gets the newer one instead.
- When the footballer has no clips left, "Oglądaj" and "Klipy" say "Nie masz teraz żadnych klipów" and "Nowe pojawią się tutaj po wgraniu.", in place of "Nie ma jeszcze Twoich klipów" and its text. The words are true for a new account too, so there is no condition.
- In `Reel`, a clip without a number in `places` is named "Klip usunięty z biblioteki", not by its place in the order.
- `saveNote` does not bookmark a removed clip, whose note can still be changed from a sent reel.

#### 3. The clip's place

**File**: `src/react-app/screens/footballer/RemovedClip.tsx` (new)

**Intent**: One look for a removed clip, for the player and for the preview.

**Contract**: "Klip usunięty", then for a clip in a sent reel "W wysłanej rolce zostaje.", then the button "Cofnij", 48 px high, disabled and with a spinner while its answer is on the way. `role="status"`. On failure, `role="alert"`: "Brak internetu. Spróbuj ponownie." or "Nie udało się cofnąć. Spróbuj ponownie."; when the clip is gone, "Tego klipu już nie ma." without the button.

#### 4. The player

**Files**: `src/react-app/screens/footballer/Player.tsx`, `Watch.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Remove from the clip, and show its place without moving the others.

**Contract**:

- At the top of the column, above the pencil, a 48 px button with lucide's `Trash2`, named "Usuń klip". It is there exactly when the bookmark is, and stops the click from pausing the clip. While its answer is on the way it is disabled and shows a spinner in place of the bin; the clip plays on.
- Being removed outranks `broken`. A removed clip shows `RemovedClip`; it does not play, stall, fail or count as watched, its video and spinner are hidden, only the sound button stays in the column, and the note's text at the lower left is hidden. Swiping works as always, and the list keeps its length.
- After undo the clip plays, and an earlier failure of it is forgotten.
- After removal the focus goes to "Cofnij", and after undo to the bin, unless the footballer has swiped on.
- A failed removal shows `role="alert"` over the clip: "Brak internetu. Spróbuj ponownie." or "Nie udało się usunąć klipu. Spróbuj ponownie."; it goes with the next swipe or attempt. When the removal answers `gone`, the clip shows today's "Tego klipu już nie ma." instead.
- An answer can take up to 60 seconds. When an attempt fails and its clip is no longer on screen (swiped away, preview closed, another tab), `FootballerScreen` shows `role="alert"` at the top, over whatever is open, for 6 seconds: "Klip nie został usunięty." or, for undo, "Klip nie został przywrócony.", followed by "Brak internetu." or "Spróbuj ponownie." It does not cover the bookmark's own message and takes no taps. `gone` and a refused session show nothing here.
- After `offline`, `failed` or `gone` the list is fetched again, because the server may have done it.
- On the end screen, "Wszystkie zapisane były już w rolce." does not count removed clips.

### Success Criteria:

#### Automated Verification:

- Tests of `clip-removals.ts`: a late list neither brings a removed clip back nor hides a restored one, a list asked for afterwards replaces both, a failure changes nothing, a second call sends nothing, 401 and 404
- Scripted run: removing and undoing the first, a middle and the last clip and the only one; the other clips keep their places, and the neighbours are not loaded anew
- Scripted run: a removed clip is gone from "Klipy", "Zapisane", picking and an unsent reel; after undo it is back with its bookmark and note
- Scripted run: after removing a clip of a sent reel, its place says that it stays there, the reel still shows its picture under a name of its own, plays its preview and lets its note be changed, and the administrator's order is the same
- Scripted run: with the connection cut nothing is removed and the message shows; when only the answer was lost, the clip shows as removed after the list is fetched again; a failure that comes after a swipe or on another tab shows the short message
- Scripted run: a list held back until after a removal, another until after an undo, and a third until after the fetch that follows the undo, change nothing
- Scripted run: a removed clip is not played, not marked as watched, and is left out after "Obejrzyj od początku", after opening a clip from "Klipy" and after opening the app again; undo does not make the welcome call it new; with every clip removed the new empty text shows
- Screenshots at 360x640 and 390 px, with four buttons, a long note and "W rolce", and of the removed clip's place, show nothing overlapping; they are saved in `/mnt/project-files/clip-removal/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- On a real iPhone and Android phone, a clip is removed and restored while swiping, and the bin is not hit by accident

---

## Phase 4: Removing in the preview

### Overview

The same bin where clips are looked at before sending.

### Changes Required:

#### 1. The preview

**Files**: `src/react-app/screens/footballer/ClipPreview.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: Remove a clip found unwanted while picking, with the same undo.

**Contract**: `ClipPreview` takes `removed`, and `onRemove` only where saving can be changed, so not from a sent reel. The bin stands above the pencil. After removal the preview stays open with `RemovedClip` instead of the video, the note and the column; "Zamknij" and Back return to picking, where the clip is gone. After undo the clip plays. Waiting and failures look and read as in the player, also after the preview was closed. From a sent reel a removed clip plays as any other, also after its link was renewed.

### Success Criteria:

#### Automated Verification:

- Scripted run: removing in the preview takes the clip out of picking and out of the picked ones; "Cofnij" brings it back to picking, not picked, with its bookmark and note
- Scripted run: closing the preview after a removal leaves "Cofnij" in the clip's place in "Oglądaj"; removing the last saved clip shows picking's empty state
- Scripted run: a failed removal keeps the clip and shows the message, also when the preview was closed before the answer; Back closes only the preview
- Scripted run: the preview from a sent reel has no bin, and plays a removed clip also when its first link has expired
- Screenshots at 360x640 and 390 px are saved in `/mnt/project-files/clip-removal/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

---

## Testing Strategy

### Unit Tests:

- Worker: both routes with their repeats, someone else's clip, both lists, new and stored orders, the administrator's answers before and after, each fault of the table
- Phone: the rule of late lists and the outcomes of a removal

### Integration Tests:

- The smoke test after each deploy, on the real database
- Scripted Chromium runs against the dev server with the fakes. Test clips are VP9 or AV1 in an MP4, made with `ffmpeg`: Playwright's Chromium may lack H.264

### Manual Testing Steps:

1. On a phone, remove a clip while watching, swipe away and back, and tap "Cofnij".
2. Remove a clip that is in a sent reel, and look at the reel in "Rolki".
3. As an administrator, open that footballer's clips and the order.

## Performance Considerations

No more list reads than today: the column arrives with rows that are already read. Links are signed for removed clips too, which is computed in the Worker without a request. A removal takes two short requests to the database.

## Migration Notes

SQL first, then the code. The column is empty for every clip, so nothing changes until the first removal. Going back to older code is safe for the data, but it would show removed clips again, because it does not read the column.

## References

- Related research: `context/changes/clip-removal/research.md` (its advice on sent orders was not taken)
- Similar rule for late lists: `src/react-app/lib/clip-notes.ts`, `src/react-app/lib/marks.ts`
- Similar route and check: `noteClip` in `src/worker/clips/clips.ts`, `src/worker/routes/storage-check.ts`
- Similar state in the clip's place: `broken` in `src/react-app/screens/footballer/Player.tsx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The server remembers a removal and its undo

#### Automated

- [x] 1.1 A clip is removed and restored; repeating either gives 204, and a repeated removal keeps the first date — 213952e
- [x] 1.2 Another footballer's clip, a clip that does not exist and a bad ID get 404, and a table that is out gives 503 — 213952e
- [x] 1.3 `GET /api/clips` gives a removed clip only in `removed`, with its bookmark, view, note and `inReel`; after undo it is in `clips` at its old place with all of them — 213952e
- [x] 1.4 A new order with a removed clip gets `clips_gone`, and the repeat of a stored order still succeeds after one of its clips was removed — 213952e
- [x] 1.5 The administrator's order and list of orders are the same before and after the removal of a clip in the order, with its name, picture, note, download and count — 213952e
- [x] 1.6 The administrator's pool gives `removedAt`; a removed clip outside orders can be deleted for good, and one in an order is still refused — 213952e
- [x] 1.7 The storage check names `clips_removal` when the column cannot be written and when a clip's name can be changed — 213952e
- [x] 1.8 `npm test`, `npm run check` and `npm run lint` pass — 213952e
- [x] 1.9 After the push, the deploy and its smoke test are green — 40ea4ea

#### Manual

- [x] 1.10 The user ran `sql/006-clip-removal.sql` and it returned `rls` true, `open_grants` 0, `clips_grants` `DELETE, INSERT, SELECT`, `clips_updates` `removed_at` — 213952e

### Phase 2: The administrator sees what was removed

#### Automated

- [x] 2.1 Scripted run: exactly the removed clips carry the mark in the pool, and it goes after undo and a new visit — c597339
- [x] 2.2 Scripted run: the preview of a removed clip plays and shows the date; deleting it for good works, and is refused with today's message when it is in an order — c597339
- [x] 2.3 Scripted run: the order with a removed clip shows no mark and still plays and downloads it — c597339
- [x] 2.4 Screenshots at 390 and 1280 px are saved in `/mnt/project-files/clip-removal/` — c597339
- [x] 2.5 `npm test`, `npm run check` and `npm run lint` pass — c597339
- [x] 2.6 After the push, the deploy and its smoke test are green — 40ea4ea

### Phase 3: The footballer removes a clip while watching

#### Automated

- [x] 3.1 Tests of `clip-removals.ts`: a late list neither brings a removed clip back nor hides a restored one, a list asked for afterwards replaces both, a failure changes nothing, a second call sends nothing, 401 and 404 — 2d007c5
- [x] 3.2 Scripted run: removing and undoing the first, a middle and the last clip and the only one; the other clips keep their places, and the neighbours are not loaded anew — 2d007c5
- [x] 3.3 Scripted run: a removed clip is gone from "Klipy", "Zapisane", picking and an unsent reel; after undo it is back with its bookmark and note — 2d007c5
- [x] 3.4 Scripted run: after removing a clip of a sent reel, its place says that it stays there, the reel still shows its picture under a name of its own, plays its preview and lets its note be changed, and the administrator's order is the same — 2d007c5
- [x] 3.5 Scripted run: with the connection cut nothing is removed and the message shows; when only the answer was lost, the clip shows as removed after the list is fetched again; a failure that comes after a swipe or on another tab shows the short message — 2d007c5
- [x] 3.6 Scripted run: a list held back until after a removal, another until after an undo, and a third until after the fetch that follows the undo, change nothing — 2d007c5
- [x] 3.7 Scripted run: a removed clip is not played, not marked as watched, and is left out after "Obejrzyj od początku", after opening a clip from "Klipy" and after opening the app again; undo does not make the welcome call it new; with every clip removed the new empty text shows — 2d007c5
- [x] 3.8 Screenshots at 360x640 and 390 px, with four buttons, a long note and "W rolce", and of the removed clip's place, show nothing overlapping; they are saved in `/mnt/project-files/clip-removal/` — 2d007c5
- [x] 3.9 `npm test`, `npm run check` and `npm run lint` pass — 2d007c5
- [x] 3.10 After the push, the deploy and its smoke test are green — 40ea4ea

#### Manual

- [ ] 3.11 On a real iPhone and Android phone, a clip is removed and restored while swiping, and the bin is not hit by accident

### Phase 4: Removing in the preview

#### Automated

- [x] 4.1 Scripted run: removing in the preview takes the clip out of picking and out of the picked ones; "Cofnij" brings it back to picking, not picked, with its bookmark and note — ba01f0f
- [x] 4.2 Scripted run: closing the preview after a removal leaves "Cofnij" in the clip's place in "Oglądaj"; removing the last saved clip shows picking's empty state — ba01f0f
- [x] 4.3 Scripted run: a failed removal keeps the clip and shows the message, also when the preview was closed before the answer; Back closes only the preview — ba01f0f
- [x] 4.4 Scripted run: the preview from a sent reel has no bin, and plays a removed clip also when its first link has expired — ba01f0f
- [x] 4.5 Screenshots at 360x640 and 390 px are saved in `/mnt/project-files/clip-removal/` — ba01f0f
- [x] 4.6 `npm test`, `npm run check` and `npm run lint` pass — ba01f0f
- [x] 4.7 After the push, the deploy and its smoke test are green — 40ea4ea
