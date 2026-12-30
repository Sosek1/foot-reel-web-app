# "Klipy" Screen Implementation Plan

## Overview

The footballer gets a "Klipy" tab: a grid of all their clips with four filters, "Nowe", "Zapisane", "W rolkach" and "Wszystkie" (S-11, MS-07). Tapping a clip starts watching at it. "Nowe" means not watched yet, which the app does not know today, so the server starts to remember which clips were watched.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, with the file's content and a link to the SQL editor, then go on with Phase 1.

- Supabase, SQL editor: run the whole of `sql/004-clip-views.sql` (text in Phase 1) once, **before Phase 1 is pushed to `main`**. It must return one row: `rls` true, `open_grants` 0, `views_grants` `INSERT, SELECT`.

If the code went live first, `GET /api/clips` would answer 503 and the footballer would see no clips at all.

## Current State Analysis

- `GET /api/clips` gives `marked` and `inReel` for each clip (`src/worker/clips/clips.ts`, `watchableClips`). `FootballerScreen` keeps both current between lists, in `saved` and `inReel`, and passes them to its tabs.
- Nothing records a watched clip. `Memory.ids` (`src/react-app/lib/watching.ts`) is the whole pool as of the last "Oglądaj" on this phone; it serves only the welcome and the place to start from.
- `Watch` is always mounted beneath the tabs and owns the list on screen, the place and the welcome. Others reach it through `WatchControl`: `refresh`, `reload`, `freshen` (`Watch.tsx`). It cannot be told where to start.
- Tabs other than "Oglądaj" are unmounted when left (`FootballerScreen.tsx`).

## Desired End State

The menu has four icons: "Oglądaj", "Klipy", "Rolki", "Profil". "Klipy" opens on "Nowe" and shows the filters with counts, a grid of three columns and "Zrób rolkę". A saved clip has the yellow bookmark and a used one the badge "W rolce", in every filter. A tap on a clip starts watching at it, and once it plays it is no longer new, also on another phone and after weeks away. Watching and choosing work as before.

Verified by the tests, the smoke test on the real database and the scripted browser run of Phase 3.

### Key Discoveries:

- The SQL below was run on a local PostgreSQL 16 after 001, 002 and 003. It returned the expected row; deleting a clip as `service_role` took its view along, deleting a view directly was refused, and a view of a clip that does not exist was refused by the foreign key.
- `watchableClips` fails the whole answer when any list cannot be read. The new list follows the same rule.
- `takeIn(clips, index, null)` (`Watch.tsx`) already sets a place, removes the welcome and moves the scroll. "Obejrzyj od początku" uses it.
- Links are signed anew with each list, so a new list makes the browser load every picture again. Fetching at each opening of the tab would make the grid flicker. `freshen` fetches only when links are over 50 minutes old.
- Four menu buttons and four filters with three-digit counts fit at 360 px (`research.md`).

## What We're NOT Doing

- No removing of a clip (S-13), no notes (S-12), no filter by match (FR-009, parked), no date of the reel on a tile.
- No change to the welcome ("Masz 3 nowe klipy") or to where "Oglądaj" starts. Those still mean clips that arrived since the last "Oglądaj", so the number can differ from "Nowe". Bringing the words together belongs to S-15.
- "Zapisane" does not leave out clips already in a reel (user, 2026-12-30). Its count can therefore be higher than the bar "Zapisane: 2" over the clips, which stays as it is, as do the dot on "Rolki" and the picking screen.
- No welcome for new clips after a tap in the grid (user, 2026-12-30). The tap counts the whole pool as seen, so "Masz 3 nowe klipy" does not come back for those clips; the ones not watched stay in "Nowe".
- No way to mark a clip as new again, no "watched" sign on a tile, no message when a view could not be sent.
- No watched status for the administrator.
- No marking of clips watched before this change: they start as new, unless saved or in a reel. No real footballer has an account yet.
- No fetch of the list at each opening of the tab. New clips arrive as today: on opening the app and on coming back after 5 minutes.
- No return to the grid with the phone's Back after a tap on a clip; the way back is the menu, as in the prototype.
- No prototype icon for a used clip: the app's badge "W rolce" stays the one sign everywhere.

## Implementation Approach

The server comes first, then the phone starts to report views, and the tab comes last, so "Nowe" has real data when it appears. Each phase is pushed to `main` and is safe to be live: the first two change nothing on screen.

Phase 1 goes through `/10x-tdd`. In Phase 2 changes 1 and 2 go test-first, the rest through `/10x-implement`. Phase 3 goes through `/10x-implement`. One thread carries all phases. The only wait is the SQL. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`, lines 109-127. It is a source of layout and texts; where it differs from this plan, the plan wins.

**Definitions**, used in all phases:

| Filter | Holds | Count shown |
|---|---|---|
| Nowe | clips not watched, not saved and not in any reel | yes |
| Zapisane | every clip with a bookmark, also one already in a reel | yes |
| W rolkach | every clip in any sent order | yes |
| Wszystkie | the whole pool | no |

All keep the pool's order. A clip that is saved and in a reel is in both filters. *Watched* means that the clip played on screen with no welcome over it.

## Critical Implementation Details

- **When a clip counts as watched**: the `playing` event is not enough. A clip already plays, muted, behind the welcome, and no new `playing` comes when the welcome goes. Use `timeupdate` of the current clip: no welcome, playing wanted, `currentTime` above 0. There is no shortest time: a clip swiped away quickly counts too, if it had started. Only a clip that never started, for example because it failed to load, stays new.
- **Sound after a skipped welcome**: a welcome mutes all three videos while the sound setting stays on, and only the welcome's own button unmutes them (`Player.tsx`, `begin`). Starting at a tapped clip removes the welcome without that button, so the player itself has to match the videos to the setting when a welcome goes away. Otherwise the icon says "sound on" over a silent clip.
- **Starting inside the tap**: a phone allows sound only from the tap itself. `show` therefore may not wait for a request before it changes the state.

- **One identity for `onList`**: in `Watch`, `fetchList` depends on `onList`, and an effect loads the list whenever that chain changes. A function made anew at each render would fetch the list for ever. Whatever replaces `onList={setLatest}` must be a `useCallback` with stable dependencies.

## Phase 1: The server remembers watched clips

### Overview

A table of views, a route to record one, and `watched` in the footballer's list.

### Changes Required:

#### 1. The table

**File**: `sql/004-clip-views.sql` (new)

**Intent**: One row for each clip a footballer watched, kept inside the footballer's own pool by the foreign key, gone with the clip.

**Contract**: Exactly this text, as tested:

```sql
-- Run once in Supabase's SQL editor, after 003 and before the code that reads `clip_views` goes
-- live. It must return one row: rls true, open_grants 0, views_grants "INSERT, SELECT".

create table public.clip_views (
  footballer_id uuid not null,
  clip_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

alter table public.clip_views enable row level security;
revoke all on public.clip_views from anon, authenticated, service_role;
grant select, insert on public.clip_views to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clip_views'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_views'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_views'
      and grantee = 'service_role') as views_grants;
```

#### 2. Table client

**File**: `src/worker/clips/table.ts`

**Intent**: `createViewsTable` beside `createMarksTable`, following it.

**Contract**: `list(footballerId)` gives clip IDs, read page by page; `insert(footballerId, clipId)` gives `"seen" | "not_found" | TableError`, where an existing row (23505) is `"seen"` and a missing clip (23503) is `"not_found"`; `probe()`. No delete.

#### 3. The list and the route

**Files**: `src/worker/clips/clips.ts`, `src/worker/routes/clips.ts`

**Intent**: Tell the phone which clips were watched, and record one.

**Contract**: `WatchableClip` gains `watched: boolean`: there is a row in `clip_views`, nothing else (the phone adds saved and used clips). `watchableClips` reads views together with the other lists, and fails like them. `PUT /api/clips/:id/view` answers 204, also when repeated, 404 for a clip that is not in the footballer's own pool or a bad ID, 503 when the table is out. The footballer comes only from the session.

#### 4. The check after a deploy, and the fake

**Files**: `src/worker/routes/storage-check.ts`, `test/fake-tables.ts`, `README.md`

**Intent**: The smoke test proves the new table; tests get it too.

**Contract**: `views_table` is named when the table cannot be read or an insert for a clip that does not exist is not refused with `not_found`. The fake knows `clip_views` with its key, foreign key and cascade from `clips`, and refuses `update` and `delete`. README, "Storage": the table, the new SQL file with its expected row, and the new check's name.

### Success Criteria:

#### Automated Verification:

- A view is recorded once however often it is sent, and only for the footballer's own clip
- `GET /api/clips` gives `watched` for each clip, and 503 when views cannot be read
- A deleted clip takes its view along, and another footballer's views are never shown
- The storage check names `views_table` for each way in which the table can fail
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- The user ran `sql/004-clip-views.sql` and it returned `rls` true, `open_grants` 0, `views_grants` `INSERT, SELECT`

**Implementation Note**: The SQL is the one gate: do not push this phase before the user confirms its result.

---

## Phase 2: The phone reports what was watched

### Overview

A clip that plays is recorded at once on the phone and sent in the background. Nothing changes on screen.

### Changes Required:

#### 1. The queue of views

**File**: `src/react-app/lib/views.ts` (new), with `views.test.ts`

**Intent**: Remember watched clips and send each until the server has it, apart from the queue of saves, so that a view never delays a bookmark or an order and never shows a message.

**Contract**: `createViews({ account, storage, send, onRefused })`, without React or network, in the manner of `lib/marks.ts`:

- `see(clipId)` does nothing for a clip already known as watched, here or by the server. Otherwise the clip counts as watched at once, is kept under `foot-reel-view:<account>:<clipId>`, and is sent.
- `list(watchedIds)` takes the server's IDs. Watched only grows: a late list never makes a clip new again.
- One request at a time. After no connection or a 5xx, sending stops until `resume()` or the next `see`; the clip stays kept. 204 and 404 forget it from storage; 401 and 403 stop sending and call `onRefused`. Any other answer is handled as a 5xx.
- `subscribe`, `snapshot` (the set of watched IDs, the same object until it changes), `start`, `stop`. Blocked or full storage is not an error.

#### 2. The rule of the filters

**File**: `src/react-app/lib/library.ts` (new), with `library.test.ts`

**Intent**: The table of definitions above as one plain function.

**Contract**: `type LibraryFilter = "new" | "saved" | "inReel" | "all"` and `library(pool, { watched, saved, inReel })`, which gives the clips of each filter in the pool's order.

#### 3. Noticing that a clip plays

**Files**: `src/react-app/screens/footballer/Player.tsx`, `Watch.tsx`, `src/react-app/lib/watching.ts`

**Intent**: Report the clip on screen once it plays (see Critical Implementation Details).

**Contract**: `Player` and `Watch` take `onWatched: (clipId: string) => void`. It may be called many times for one clip; `see` makes that harmless and causes no render. The phone's `WatchableClip` gains `watched: boolean`.

#### 4. Wiring

**File**: `src/react-app/screens/FootballerScreen.tsx`

**Intent**: One queue for each account, beside the saves, retried on the same occasions: `online`, the page becoming visible, every 30 seconds while visible.

**Contract**: `send` is `PUT /api/clips/:id/view` with `keepalive`. Each list the server gives goes to `views.list`, through an `onList` that keeps one identity (see Critical Implementation Details), and `watched` is available to the tabs.

### Success Criteria:

#### Automated Verification:

- Tests of `views.ts`: repeated `see`, a late list, no connection then `resume`, 404, 401, a reload with unsent views, blocked storage
- Tests of `library.ts`: a clip that is saved and in a reel is in both filters and not in "new"; an unsaved clip that was watched is only in "all"; the pool's order stays
- Scripted run: no view is sent behind the welcome; after "Oglądaj" one is sent for the clip on screen, and one after each swipe; a looping clip sends no second one; opening the app asks for the list once
- Scripted run: a clip whose file fails sends none; a view made without a connection arrives after it is back, with no message on screen
- Scripted run: a tap on the bookmark is sent at once while a view hangs
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

---

## Phase 3: The "Klipy" tab

### Overview

The grid with filters, and watching from a chosen clip.

### Changes Required:

#### 1. Watching from a given clip

**Files**: `src/react-app/screens/footballer/Watch.tsx`, `Player.tsx`

**Intent**: Let the grid start watching at the tapped clip, with the whole pool around it.

**Contract**: `WatchControl` gains `show(clipId: string): void`. It takes in the **newest list** the server gave, which is the one the grid shows, at that clip and without a welcome, and remembers that pool as seen with this place, as "Oglądaj" does. No request comes first. An ID that is not in the newest list does nothing. The player forgets an earlier failure of the clip it starts at, in `broken` and in `failures`, and loads it again. When a welcome goes away in any way, the player matches the videos' muting to the sound setting. With reduced motion the clip waits for a tap, as any other.

#### 2. The screen

**File**: `src/react-app/screens/footballer/Library.tsx` (new)

**Intent**: The prototype's screen with the app's own parts.

**Contract**:

- Header "Klipy", with a small "Zrób rolkę" (its touch area at least 44 px high) whenever there is at least one clip, also when none is saved: picking then explains what to do. Header and filters stay in place while the grid scrolls.
- Filters as buttons with `aria-pressed`, at least 44 px high: "Nowe 12", "Zapisane 4", "W rolkach 5", "Wszystkie". Zero is shown.
- Grid of three columns, 9:16, 2 px apart. `ClipPicture` for the picture, a yellow bookmark in the upper right corner of a saved clip, `InReelBadge` in the lower left of a used one. The tile is one button named "Klip 7", with ", zapisany" and ", w rolce" added where true. The number is the place in the pool, as elsewhere.
- Without a list: `NoList`, and neither filters nor "Zrób rolkę".
- Empty states:

  | When | Title | Text | Action |
  |---|---|---|---|
  | no clips at all, any filter | Nie ma jeszcze Twoich klipów | Pojawią się tutaj po wgraniu. | none |
  | Nowe | Nie ma nowych klipów | Wszystko już obejrzane. Kolejne pojawią się tutaj po wgraniu. | Pokaż wszystkie |
  | Zapisane | Nie masz zapisanych klipów | Zapisz najlepsze podczas oglądania, a potem zrób z nich rolkę. | Oglądaj klipy |
  | W rolkach | Nic jeszcze nie poszło do rolki | Klipy wysłane do montażu znajdziesz tutaj. Możesz użyć ich ponownie. | Oglądaj klipy |

  "Pokaż wszystkie" chooses "Wszystkie"; "Oglądaj klipy" goes to "Oglądaj".

#### 3. The tab

**File**: `src/react-app/screens/FootballerScreen.tsx`

**Intent**: The second item of the menu, between "Oglądaj" and "Rolki".

**Contract**: `tab` gains `"library"`; the icon is `Grid3x3`, the label "Klipy". Opening it calls `freshen()`. A tap on a tile calls `show` and goes to "Oglądaj". The filter, "Nowe" at first, and the scroll place live in `FootballerScreen`, so they last while the app is open; choosing another filter starts at the top. The place is the distance from the top, or the end of the grid when "Nowe" is now shorter than that. A return with new clips still leads to the welcome, as it does from "Rolki".

### Success Criteria:

#### Automated Verification:

- Scripted run: the four filters show the right clips and counts for a pool with new, watched, saved, used, and both saved and used clips
- Scripted run: a tap on a tile plays that clip without the welcome, a swipe goes to its neighbour in the pool, and back in "Klipy" the clip is gone from "Nowe"
- Scripted run: a tap while the welcome still waits, and one on a clip that came after watching began, both start at the right clip; a clip that failed before is loaded again after a tap on its tile
- Scripted run: with sound turned on and then a new welcome, a clip started from the grid is not muted while the icon says that sound is on
- Scripted run: every empty state and its action; loading and failure of the list; "Zrób rolkę" with nothing saved opens the empty picking screen
- Scripted run: the filter and the scroll place are kept after a visit to another tab
- Screenshots at 360 and 390 px, with three-digit counts, show nothing cut off or overlapping; they are saved in `/mnt/project-files/clip-library/`
- `npm test`, `npm run check` and `npm run lint` pass
- After the push, the deploy and its smoke test are green

#### Manual Verification:

- On a real iPhone the grid scrolls smoothly and nothing hides under the notch or the menu
- On a real iPhone a clip starts soon after a tap on its tile

---

## Testing Strategy

### Unit Tests:

- Worker: recording, repeating, someone else's clip, a bad ID, the list with `watched`, each fault of the table, the cascade
- Phone: the queue of views and the rule of the filters

### Integration Tests:

- The smoke test after each deploy, on the real database
- Scripted Chromium runs against the dev server with the fakes. Test clips are VP9 or AV1 in an MP4, made with `ffmpeg`: Playwright's Chromium may lack H.264

### Manual Testing Steps:

1. On an iPhone, open "Klipy" and scroll through "Wszystkie".
2. Tap a clip; it should start at once. Turn on sound, go back to "Klipy" and tap another.
3. Check that both are gone from "Nowe", also after logging in on another device.

## Performance Considerations

One more query in `GET /api/clips`, run together with the others. A view changes the state once for each new clip, not on each `timeupdate`. Pictures in the grid load lazily.

## Migration Notes

- SQL first, then the code. The table is new and empty and changes nothing that exists.
- Going back is safe: older code does not read the table.

## References

- Research: `context/changes/clip-library/research.md`
- Similar table, route and check: `clip_marks` in `sql/002-marks-orders.sql`, `src/worker/clips/table.ts`, `src/worker/routes/storage-check.ts`
- Similar queue: `src/react-app/lib/marks.ts`
- Similar grid: `src/react-app/screens/footballer/NewReel.tsx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The server remembers watched clips

#### Automated

- [x] 1.1 A view is recorded once however often it is sent, and only for the footballer's own clip — c008abe
- [x] 1.2 `GET /api/clips` gives `watched` for each clip, and 503 when views cannot be read — c008abe
- [x] 1.3 A deleted clip takes its view along, and another footballer's views are never shown — c008abe
- [x] 1.4 The storage check names `views_table` for each way in which the table can fail — c008abe
- [x] 1.5 `npm test`, `npm run check` and `npm run lint` pass — c008abe
- [x] 1.6 After the push, the deploy and its smoke test are green — c008abe

#### Manual

- [x] 1.7 The user ran `sql/004-clip-views.sql` and it returned `rls` true, `open_grants` 0, `views_grants` `INSERT, SELECT` — c008abe

### Phase 2: The phone reports what was watched

#### Automated

- [x] 2.1 Tests of `views.ts`: repeated `see`, a late list, no connection then `resume`, 404, 401, a reload with unsent views, blocked storage — 82637e4
- [x] 2.2 Tests of `library.ts`: a clip that is saved and in a reel is in both filters and not in "new"; an unsaved clip that was watched is only in "all"; the pool's order stays — 82637e4
- [x] 2.3 Scripted run: no view is sent behind the welcome; after "Oglądaj" one is sent for the clip on screen, and one after each swipe; a looping clip sends no second one; opening the app asks for the list once — 82637e4
- [x] 2.4 Scripted run: a clip whose file fails sends none; a view made without a connection arrives after it is back, with no message on screen — 82637e4
- [x] 2.5 Scripted run: a tap on the bookmark is sent at once while a view hangs — 82637e4
- [x] 2.6 `npm test`, `npm run check` and `npm run lint` pass — 82637e4
- [x] 2.7 After the push, the deploy and its smoke test are green — 82637e4

### Phase 3: The "Klipy" tab

#### Automated

- [x] 3.1 Scripted run: the four filters show the right clips and counts for a pool with new, watched, saved, used, and both saved and used clips — ebec25d
- [x] 3.2 Scripted run: a tap on a tile plays that clip without the welcome, a swipe goes to its neighbour in the pool, and back in "Klipy" the clip is gone from "Nowe" — ebec25d
- [x] 3.3 Scripted run: a tap while the welcome still waits, and one on a clip that came after watching began, both start at the right clip; a clip that failed before is loaded again after a tap on its tile — ebec25d
- [x] 3.4 Scripted run: with sound turned on and then a new welcome, a clip started from the grid is not muted while the icon says that sound is on — ebec25d
- [x] 3.5 Scripted run: every empty state and its action; loading and failure of the list; "Zrób rolkę" with nothing saved opens the empty picking screen — ebec25d
- [x] 3.6 Scripted run: the filter and the scroll place are kept after a visit to another tab — ebec25d
- [x] 3.7 Screenshots at 360 and 390 px, with three-digit counts, show nothing cut off or overlapping; they are saved in `/mnt/project-files/clip-library/` — ebec25d
- [x] 3.8 `npm test`, `npm run check` and `npm run lint` pass — ebec25d
- [x] 3.9 After the push, the deploy and its smoke test are green — ebec25d

#### Manual

- [ ] 3.10 On a real iPhone the grid scrolls smoothly and nothing hides under the notch or the menu
- [ ] 3.11 On a real iPhone a clip starts soon after a tap on its tile
