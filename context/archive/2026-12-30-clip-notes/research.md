---
date: 2026-12-30T11:56:11+00:00
researcher: Claude (Opus 5.6)
git_commit: 246165de1e9cadc4c7098d350905ae5b7ce01e04
branch: claude/project-thread-5w2dlh (at main)
repository: foot-reel-web-app
topic: "clip-notes: a footballer's note on one clip, read by the administrator with the order"
tags: [research, footballer, administrator, clips, orders, notes, postgres]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude (Opus 5.6)
---

# Research: a note on a single clip

## Research question

S-12 / MS-08, FR-008: the footballer adds and changes a note on a clip, and the administrator reads it with the order. What does the
prototype show, where should the note live, how does it get into a locked order, and how do we avoid a note that the team never sees?

The code was read at the commit above. The SQL was run on a local PostgreSQL 16, after 001-004. Nothing was tried on a phone, on
Supabase itself or in a browser. Design facts come from the user's live prototype, version `1798571074-bcd8`
(https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV, `project/Main.dc.html`, called `Main` below). It is newer than the copies in
the project files; the parts about notes that were compared (saving, sending, the drawer) are the same in `prototyp/order-review/`.

## Summary

1. **Nothing stores a clip's note today.** `orders.notes` is one text for the whole reel. One SQL file is needed, run by hand before
   the code goes live.
2. **Recommended storage: two places.** A table `clip_notes` holds the current note, which can change. A new column on `orders` holds
   a copy of the notes made at sending, which cannot. Tried locally: orders stay impossible to change and existing orders stay valid.
3. **The roadmap's open question has an answer in the prototype:** the order keeps its own copy, so a later change does not reach it.
   This also fits the PRD ("a sent order is locked"). The user still decides.
4. **The Worker should make the copy when it stores the order.** Then no change is needed to what the phone sends or to `draft.ts`.
   It works only if the footballer is never told "saved" before the server has the note, so saving should be a direct request with
   a visible failure, not a background queue like the bookmark's.
5. **Two ways a note could still go unseen,** both with a remedy: a note on a clip that is never sent (the prototype saves the clip
   together with its note), and a note changed after sending (say so in the drawer).
6. **The administrator needs one line** under the file name in the order.

## Findings

### What the prototype shows

- **Button** in the right-hand column over the clip, above the bookmark: a pencil in a square. Label "Dodaj notatkę", or "Zmień
  notatkę" when there is one.
- **The note itself** over the lower left of the clip, at most three lines. Tapping it opens the drawer too.
- **Drawer** from the bottom (`Main:590-592`): title "Uwagi do montażu", text "Pomogą lepiej pokazać tę akcję w rolce.", a field of
  four rows with "Na przykład: zwolnij przed strzałem", and the button "Zapisz". The clip pauses while it is open (`Main:839`).
- **Saving** (`Main:775-779`): the text is trimmed. An empty one removes the note. **A note that is not empty also saves the clip**
  (bookmark). Removing the bookmark leaves the note.
- **Closing without "Zapisz"** drops the change, without a question.
- **Icon on pictures** (the same pencil): "Klipy", picking, the picked clips above "Jaka ma być ta rolka?", and a sent reel.
- **Preview**: the button and the note when opened from picking; the note without the button when opened from an order.
- **Administrator's order**: the note in grey under the file name, on phone and laptop (`Main:530`, `Main:106`).
- **Sending** (`Main:801`): the order gets a copy of the notes of its clips. The same step **clears those notes from the clips**, and
  their bookmarks. The app already departs from the second part: sent clips stay saved, by the user's change of 2026-12-28
  (`context/archive/2026-12-28-send-selection/plan.md:18`).
- Not drawn: a failed save, saving in progress, a length limit, a hint on a clip that was already sent.

### Where the note lives

| Way | For | Against |
|---|---|---|
| **A. Table `clip_notes`** (recommended) | independent of the bookmark; goes with a deleted clip; same pattern as `clip_marks` and `clip_views` | one more table |
| B. Column on `clip_marks` | no new table | removing the bookmark deletes the row (`src/worker/clips/table.ts`, `createMarksTable`), and with it the note |
| C. Column on `clips` | no new table | the Worker would need the right to update `clips`, which it does not have now (`sql/001-clips.sql`) |

### How the note gets into the order

An order is one row, written once: `service_role` may only select and insert (`sql/002-marks-orders.sql`), and the smoke test proves that an
update is refused (`src/worker/routes/storage-check.ts:122-135`).

| Way | Effect |
|---|---|
| **1. Copy in the order's row** (recommended) | what the administrator reads is what was sent; one insert, so an order never arrives without its notes |
| 2. Administrator reads the current note | a change reaches a sent order, but the team may already have cut the clip and nothing tells them. A clip in two orders shows one note in both. Contradicts "locked" and the app's own text "Po wysłaniu nie zmienisz już klipów ani uwag." (`ReelNotes.tsx`) |
| 3. Separate table of an order's notes | the same as 1, but two inserts that can come apart |

**Who makes the copy.** Recommended: the Worker, in `placeOrder` (`src/worker/orders/orders.ts:63-102`), reading `clip_notes` beside the
pool it already reads.

- The body of `PUT /api/orders/:id` and the rules in `lib/draft.ts` stay as they are. A page opened before the release sends the notes too.
- A repeat after a lost answer returns the stored order (`orders.ts:81-83`), so its notes do not change.
- When the notes cannot be read, the order must fail with 503, as for the pool, and not be stored without them.
- The other way, the phone sending the notes with the order, would be needed if notes waited in a queue on the phone: an order goes
  *ahead* of waiting bookmarks (`lib/marks.ts:108-123`), so the server would not know a waiting note yet.

### Saving from the drawer

Bookmarks and views wait on the phone and are sent later. A note has a "Zapisz" button and a place to show a problem, so
recommended:

- `PUT /api/clips/:id/note` with `{note}`. The drawer stays open until the server confirms. On failure the text stays and the drawer
  says so, with "Spróbuj ponownie". Without internet a note cannot be saved, unlike a bookmark; that is the price.
- While saving, block closing, also by the phone's Back (`back.block`, `lib/back.ts:97-100`). Otherwise an order could be sent while the note is on its way.
- After the confirmation, save the clip with the existing `marks.tap`.
- Empty after trimming means deletion. Repeating either request is harmless.
- **Limit**: the order's notes have 1000 characters, checked in the Worker and in the field (`orders.ts:9`, `ReelNotes.tsx`). For one clip
  300 is recommended: the note is a hint, and the clip shows three lines. The database need not know the limit.
- Never log the text. The existing rule and test cover order notes (`orders.test.ts:349`); extend both.

### The database change

Run locally as one file after 001-004:

```sql
create table public.clip_notes (
  footballer_id uuid not null,
  clip_id uuid not null,
  note text not null check (note <> ''),
  created_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);
alter table public.orders add column clip_notes jsonb not null default '{}'
  check (jsonb_typeof(clip_notes) = 'object');
alter table public.clip_notes enable row level security;
revoke all on public.clip_notes from anon, authenticated, service_role;
grant select, insert, update, delete on public.clip_notes to service_role;
```

`orders.clip_notes` maps a clip's ID to its note and leaves out clips without one. Observed as `service_role`:

| Tried | Result |
|---|---|
| row level security, open grants | true, 0 |
| grants on `clip_notes` / `orders` | DELETE, INSERT, SELECT, UPDATE / INSERT, SELECT (as before) |
| an order stored before the change | reads as `{}` |
| an insert without the new column, as today's code does | accepted |
| an update of `orders.clip_notes` | permission denied |
| two upserts of one note | the second text stays |
| a note for a clip that does not exist | refused by the foreign key |
| deleting the clip | its note goes; the copy in the order stays |

- An upsert needs the update right as well as insert and select [pg]. In PostgREST it is asked for with
  `Prefer: resolution=merge-duplicates` and `on_conflict` [upsert]; supabase-js offers it as `upsert`. Not run against Supabase.
- **SQL first, then the code.** The new code would store orders with a column that does not exist, and every order would fail.
  Today's code keeps working after the SQL.

### What changes in the code

**Worker**

- `clips/table.ts`: a client for `clip_notes` (list, put, delete, probe). `clips/clips.ts`: the rule, and `note` in `watchableClips`
  (`:200-235`), which reads four lists today and fails whole when one cannot be read.
- `routes/clips.ts`: one route. It is the first one there with a body; `routes/body.ts` reads it.
- `orders/table.ts`, `orders/orders.ts`: the column, the copy, and the notes in the answer. The name must not be mixed up with `notes`.
- `orders/admin-orders.ts:84-117`: `note` on each clip, also on one that is no longer in the pool.
- `routes/storage-check.ts`: prove the new table, and insert the test order with the new column, so that a missing column is named.
- `test/fake-tables.ts`: the table, its cascade and the upsert, which the fake does not know (a second insert answers 23505).
- README: the SQL file, its expected row and the new name in the storage check.

**Footballer's screens**

- `FootballerScreen` holds the notes and passes them down, as it does `saved` and `inReel`. They cannot travel inside the player's own
  clips: a list fetched again renews only links there (`relink`, `lib/watching.ts`).
- **A late list must not bring back an old note.** A list asked for before a save can arrive after it. `lib/marks.ts` solves this with
  tickets (`:159-167`); notes need the same small rule. It belongs in `lib/`, test-first.
- `Player.tsx`: the button in the column (`:387-425`) and the note at the lower left, both inside the scrolled area, so that a swipe that
  starts on them still works. The badge "W rolce" hangs under the column at the right and is not in the way.
- The drawer is one more screen of the `Over` stack (`FootballerScreen.tsx:96-102`). That gives Back, and pauses the clip in the
  player, for nothing. But each screen is drawn on an opaque background, so the drawer needs a transparent one to show the clip
  behind it, and `ClipPreview` does not pause when covered: it has no such property.
- There is no drawer component in the app. A plain sheet in that stack is enough; a library would bring its own closing, which has to
  be reconciled with `lib/back.ts`.
- **Keyboard**: it shrinks only the visual viewport on iOS, and on Chrome for Android since 108, so a sheet fixed to the bottom is covered
  [chrome]. `ReelNotes.tsx` already has `useVisibleArea` for this; move it to `lib/` and share it. On iOS 26.0 the visual viewport was
  reported to stay slightly too small after the keyboard closes [ios26], so measure only while the drawer is open.
- **Icon on pictures**: `Library`, `NewReel`, the strip in `ReelNotes`, and `Reel` (there from the order's copy). "W rolce" already takes the lower
  left corner and the preview button the lower right one in picking, so put the icon above the badge.
- `ClipPreview`: editable from picking. From a sent reel it shows the order's note, not the current one.

**Administrator's screen**

- `AdminOrder.tsx`, `ClipRow` (`:193-306`): the note under the file name, in the style of "Uwagi do całej rolki" (`text-sm`,
  `text-muted-foreground`, `whitespace-pre-line`, `wrap-anywhere`). Plain text, never HTML.
- A clip that is gone has no `ClipRow` (`:168-171`); its note should show there as well.
- Notes on clips that were not sent stay invisible to the administrator. FR-008 speaks of notes to a selection.

### Neighbouring slices

- **S-13 (removing a clip)**: the current note goes with the clip by itself; the copy in an order stays.
- **S-15 (look)**: the prototype marks used clips with an icon, the app with "W rolce". Left to S-15.

### Tests

Vitest covers the Worker and `src/react-app/lib` only. Test-first: the route, the copy in the order (also on a repeat, on a failure to read
notes, and after a later change), the administrator's answer, the storage check, and the rule for late lists. The drawer, Back and
the keyboard need a scripted Chromium run, and a real phone for the iOS keyboard.

## For the plan

Decisions for the user, each with a recommendation:

1. **Does a note changed after sending reach the sent order?** Recommended: no, as in the prototype. The drawer on a clip that is already
   in a reel then says that a change counts for the next reel.
2. **Does the note stay on the clip after sending?** The prototype clears it. Recommended: it stays, like the bookmark: it describes the
   play, not the reel, and clearing would lose the text for a second reel. The price: an old note goes along with the next order
   unless changed, but its icon shows during picking.
3. **Does saving a note also save the clip?** Recommended: yes, as in the prototype. Only saved clips can be sent.
4. **Saving without internet.** Recommended: not possible; the text stays in the open drawer until it goes through.
5. **Length limit.** Recommended: 300 characters.

Needed from the user during implementation: running one SQL file in Supabase, before the first push.

## Open questions

- How the drawer and the keyboard behave on a real iPhone. Not checked.
- Whether three buttons and three lines of a note cover too much of the play on a small phone. To be seen on screenshots at 360x640.

## Sources

- [pg] https://www.postgresql.org/docs/19/sql-insert.html (privileges of `ON CONFLICT DO UPDATE`)
- [upsert] https://dev.to/voboda/upserts-with-postgrest-or-supabase-3ep2 (its supabase-js syntax is of an older version)
- [chrome] https://developer.chrome.com/blog/viewport-resize-behavior.md
- [ios26] https://developer.apple.com/forums/thread/800125 (users' reports; no confirmed fix on the page)
- The user's prototype, version `1798571074-bcd8`
- Archived changes: `2026-12-28-send-selection`, `2026-12-28-order-review`, `2026-12-30-clip-library`
