---
date: 2026-12-30T12:56:33+00:00
researcher: Claude (Opus 5.6)
git_commit: 3cdd05306b787b79a8881a6a0fe832d14163410a
branch: claude/project-thread-h9p1d0 (at main)
repository: foot-reel-web-app
topic: "clip-removal: the footballer removes a clip they do not want"
tags: [research, footballer, administrator, clips, orders, notes, postgres, r2]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude (Opus 5.6)
---

# Research: the footballer removes a clip

## Research question

S-13 / MS-09, FR-012: the footballer removes a clip. Is a removed clip hidden or deleted completely (PRD Open Question 3)? What does
that mean for undo, for a clip in a sent order and for its note? What has to change in the code?

The code was read at the commit above. The SQL was run on a local PostgreSQL 16 after 001-005. Nothing was run on Supabase, in a
browser or on a phone. Design facts come from the user's live prototype, still at version `1798571074-bcd8`
(https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV, `project/Main.dc.html`, called `Main` below).

## Summary

1. **Hide, do not delete** (answer to the open question, recommended). A date `removed_at` on the clip's row. The file, bookmark, view
   and note stay, so undo is exact. Deleting cannot be undone: R2 calls deletion irreversible and has no versioning [r2-delete] [r2-s3].
2. **Hiding is also needed for the team, not only for undo.** The team montages outside the app from downloaded files. Once the row is
   deleted, the order shows neither the file's name nor its picture, so nobody can tell which file to leave out.
3. **Undo or final: the PRD and the prototype disagree.** Hiding allows both; the user decides. Recommended: undo, in place of the clip.
   If the prototype's text "na stałe" stays while the file is kept, the text is untrue.
4. **A clip in a sent order was already decided once**, on 2026-12-24: it will not be in the reel, at any stage
   (`context/foundation/shape-notes.md:212`; the PRD's non-functional requirements say the same). The roadmap asks again. Recommended: keep that
   decision, and mark the clip in the administrator's order as removed, with its name.
5. **The note** stays stored but is not shown while the clip is removed. It comes back with undo.
6. One SQL file has to be run by the user in Supabase before the first push.

## Findings

### What the prototype shows

- A bin button, "Usuń klip", at the **top** of the right-hand column, above the pencil and the bookmark: over the clip (`Main:284`) and in the
  preview opened from picking (`Main:161`, `Main:567`). The preview opened from an order has no such column (`podgladEdycja`).
- A dialog (`Main:604`): "Usunąć ten klip?", "Zniknie z Twoich klipów na stałe. Nie da się go przywrócić.", "Anuluj", "Usuń". The clip
  pauses under it (`Main:839`).
- After "Usuń" (`usunKlip`, `Main:724-732`): the bookmark, the pick and the note go; the next clip takes the place, or the previous one after
  the last; with none left, the empty screen. The preview closes.
- Sent orders are not touched: they keep the clip and their own copy of the note. The administrator's pool no longer lists the clip.
- Not drawn: undo, a failed or slow removal, a warning on a clip that is in a reel, and anything for the administrator.

### What the app does today

- Only an administrator deletes clips: file, picture, then row (`deleteClip`, `src/worker/clips/clips.ts:328`). A clip in any order is refused with 409
  `ordered`. That was the user's choice in S-04, "an order would lose its clips"; it was about administrators.
- The database takes the bookmark, view and note along with a deleted row (`on delete cascade`, `sql/002`, `004`, `005`). `orders.clip_ids`
  is a plain array without a foreign key, so an order keeps the ID.
- An order cannot be changed, also with the Worker's own key (`sql/002-marks-orders.sql`). Taking a clip out of `clip_ids` is therefore not
  a way; what is removed has to be worked out when an order is read.
- Both sides already survive a missing clip: the administrator sees a tile "Tego klipu już nie ma" without name or note
  (`admin-orders.ts:112-114`, `AdminOrder.tsx:177-179`), the footballer the same tile in the reel (`Reel.tsx:82`).

### Hidden or deleted

| | Hidden (recommended) | Deleted |
|---|---|---|
| Undo (FR-012) | yes, with bookmark and note | no |
| Order | the name stays, so the team knows which file to leave out | an unnamed tile |
| An order sent at the same moment | harmless: the clip shows as removed whenever the order is read | the order points at nothing |
| Half-done removal | not possible, one write | file gone, row left, until repeated |
| Footballer asks for real deletion | needs an extra step by the team | done |
| Storage | the file keeps taking space, at most 100 MiB a clip (`MAX_SIZE`) | freed |

Space is not an argument at this scale: R2 gives 10 GB-month free, then $0.015 per GB-month, rising to $0.0185 for new subscriptions from
2027-01-01 and existing ones from 2027-03-15 [r2-price]. A hundred removed clips of the largest size are about 10 GB, so under $0.20 a month.

Real deletion remains possible by the administrator's existing delete button, for a clip that is not in an order. That needs the clip to stay
visible in the administrator's pool. Deleting old removed files by themselves would need a scheduled job; not recommended now.

### Where the removal is stored

| Way | For | Against |
|---|---|---|
| **A. Column `clips.removed_at`** (recommended) | arrives with the rows that the four places below already read; no extra request that can fail | the Worker needs the right to update that one column |
| B. Table `clip_removals`, like `clip_views` | same pattern as before | one more list to read, and to fail on, in every one of those places |

In S-12 a column on `clips` was turned down because the Worker may not update `clips`. PostgreSQL can grant a single column. Run locally:

```sql
alter table public.clips add column removed_at timestamptz;
revoke all on public.clips from service_role;
grant select, insert, delete, update (removed_at) on public.clips to service_role;
```

| Tried as `service_role` | Result |
|---|---|
| table grants / columns it may update | DELETE, INSERT, SELECT / `removed_at` |
| insert without the new column, as today's code does | accepted |
| set to `now` where it is null, then repeat | first: one row; repeat: no row, so the first date stays |
| the word `now` read from JSON into the column | the time of the write |
| set back to null | works; bookmark and note are still there |
| changing `original_name` | permission denied |
| inserting the same content again while the clip is hidden | refused, `clips_footballer_sha256` |

- **The `revoke` is needed.** `sql/001-clips.sql` never revoked anything from `service_role`. With permissive default privileges, set by hand in the
  local run, it holds UPDATE on the whole table, and a table-level grant is not narrowed by a column-level one [pg]. What production holds
  was not checked. Put the three statements in one transaction, so that running code never meets a table without grants.
- **SQL first, then code.** Today's code works after the SQL. New code that filters or updates the column fails without it.
- The storage check should prove both: `removed_at` can be updated (for a clip that does not exist) and `original_name` cannot.

### What changes in the Worker

The rule: *a removed clip is not in the footballer's pool*.

| Place | Today | Change |
|---|---|---|
| `watchableClips` (`clips.ts:205`), through `listClips` | all clips | leave out removed ones |
| `placeOrder` (`orders.ts:85-88`) | all clips are allowed | a removed one gives `clips_gone`; the phone already handles that |
| `adminOrder` (`admin-orders.ts:112`) | name, picture and note, or nothing | removed: name, picture and date of removal, without the note |
| `listAdminOrders` (`admin-orders.ts:71-76`) | first clip's picture, count of all | see "Counts" below; it reads no clips today |
| `poolClips` (`clips.ts:172`) | all clips | keep removed ones, marked |
| `prepareUpload` (`clips.ts:70`) | the same file again is a duplicate, shown as "Już jest w puli" (`SendClips.tsx:27`) | the same, or the screen says that the footballer removed it |

- `listClips` serves both the footballer and the administrator, so the filter belongs in `watchableClips`, not in `listClips`.
- **Re-upload.** A hidden clip keeps its content's hash, so the administrator is told "Już jest w puli" although the footballer does not see it.
  It must not come back by itself: that would undo the footballer's decision.
- Routes behind the footballer's guard, for example `PUT /api/clips/:id/removed` and `DELETE` for undo. Both safe to repeat, 404 for another
  footballer's clip or a bad ID, 503 when the table is out. The answer must tell "no such clip" from "already removed", since both update no row.
- Bookmarks, views and notes sent late from another phone still find the row and are accepted. Harmless: the clip stays hidden.
- `test/fake-tables.ts` needs `removed_at`, the `is.null` filter, answers that return rows after an update, and a grant for one column.

### A clip in a sent order

| Way | Effect |
|---|---|
| **1. Leaves the library; the order marks it as removed** (recommended) | follows the decision of 2026-12-24. The team sees "Usunięty przez piłkarza" with the name and date, and no download button |
| 2. Refused, as for administrators | simplest, but the footballer cannot remove a clip they regret, against the PRD |
| 3. Leaves the library, the reel is made with it | matches the prototype, against the PRD |

- **Nobody is notified.** There are no notifications (PRD Non-Goals). The team may have downloaded or cut the clip already. The app can
  promise only that the team *sees* the removal, as the note's drawer already words it (`NoteDrawer.tsx:105`). The administrator's order refreshes on
  opening and on return to the page.
- **A finished reel does not change.** The dialog should say so for a clip that is in a reel.
- **Counts.** "4 klipy, do montażu" would count a removed clip. An order whose every clip is removed would wait for ever, since orders
  cannot be deleted. Counting correctly means reading clips in `listAdminOrders`, or the removed ones alone. Recommended: count and
  show the remaining clips, and "wszystkie klipy usunięte" when none remain, which no longer counts as waiting.
- The footballer's own order view needs no new data: a clip outside the pool already gets the tile "Tego klipu już nie ma". "Usunięty klip"
  would be truer, but the phone cannot tell who removed it without being told.

### Undo

Guidance found: confirm only actions with serious consequences, not routine ones, and offer undo as well, because some mistakes get past any
dialog [nng]. FR-012's own reason is the same: a clip is easily removed by accident while swiping.

| Way | For | Against |
|---|---|---|
| **1. The clip's place stays, with "Klip usunięty" and "Cofnij"** (recommended) | no time limit; fits the player, see below; no new screen | lost once the list is taken in anew, for example after the app is reopened |
| 2. The same, plus a "Usunięte" filter in "Klipy" | undo at any time | a fifth filter in a row that is already tight at 360 px, and a list the prototype lacks |
| 3. A short message with "Cofnij" | common pattern | disappears before a slow reader; the player's indexes shift twice |
| 4. The prototype: a dialog, final | no undo to build | against FR-012 |

With way 1 the dialog can go, since a mistake costs one tap. Keeping it for clips in a sent reel is worthwhile: the team may act on
the removal before it is undone.

### What changes on the phone

- **The player's list never shrinks while watching, by design.** `relink` keeps a clip that is gone and its place (`lib/watching.ts:102`), and the player
  already has a state for such a clip: "Tego klipu już nie ma.", no buttons but sound (`Player.tsx:587`). Way 1 is a third
  value beside `failed` and `gone`, driven by a set from `FootballerScreen` rather than by a failed video.
- **Taking the clip out of the list, as drawn, costs more.** The clip at index `i` always uses video element `i % 3` (`elementClips`,
  `lib/watching.ts:41`). After a removal each later clip moves by one, so all three elements load anew, including the next clip that was
  already preloaded. It also has to grow `jump`, or the pause and the scroll position belong to the wrong clip.
- **A removed clip in place must not play or count as watched**: `shouldPlay` and the three videos' visibility depend on `broken` today.
- **A late list must not bring the clip back**, nor hide it again after undo. The same problem was solved for bookmarks and notes with
  tickets (`lib/marks.ts`, `ticket`; `lib/clip-notes.ts`). A small module of the same kind, test-first.
- **Filter once.** `pool` in `FootballerScreen.tsx:237` feeds "Klipy", "Rolki", picking and the previews. Leaving removed clips out there
  covers them all. `places` then renumbers the later clips; numbers show only where a picture is missing and to screen readers.
- **The unsent order** loses the clip by itself: `draft.keep` drops picks outside the pool (`FootballerScreen.tsx:254`, `lib/draft.ts`). After undo
  it has to be picked again.
- **The place on the phone**: a removed clip is skipped on the next start (`startAt`, `lib/watching.ts:49`). If it is restored after the
  remembered list was written without it, the welcome calls it a new clip. With way 1 that needs a "Cofnij" from a second phone or tab.
- **"Klipy" opens the player from the newest server list** (`Watch.tsx:236`). A clip removed since that list was fetched has to be left out
  there too.
- **Offline**: recommended like notes, not like bookmarks: ask the server, show a failure, promise nothing. A removal that waits on the
  phone could reach the team much later than the footballer believes.
- **Dialog**: put it in the `Over` stack like the note's drawer (`FootballerScreen.tsx:375`). That gives the phone's Back and the pause under it.
  The administrator's `DeleteClipDialog` is a plain `Dialog` that knows nothing of either. No AlertDialog component exists in the app.
- **Four buttons in the column** (bin, pencil, bookmark, sound), 48 px each. The note at the lower left and "W rolce" are not in the
  way. The bin lies furthest from the thumb and from the bookmark, as drawn. Check at 360x640.

### What changes for the administrator

- `AdminOrder.tsx`: a row for a removed clip: dimmed picture, name with the copy button, "Usunięty przez piłkarza, <date>", no "Pobierz".
- `FootballerClips.tsx`: a mark on removed clips; the preview's delete button works as today, and is refused for a clip in an order.
- `AdminOrders.tsx`: the count, see above.

### Tests

Vitest, test-first: the two routes, the pool, `placeOrder`, both administrator answers, the storage check, the module for late lists. A scripted
Chromium run for the player: remove and undo in the middle, first and last clip, the only clip, a failed removal, Back on the dialog.

## For the plan

Decisions for the user, each with a recommendation:

1. **Undo or final?** Recommended: undo with "Cofnij" in the clip's place, without a dialog; the row is hidden and the file kept.
2. **A clip in a sent order.** Recommended: it can be removed, with a dialog first; the order marks it "Usunięty przez piłkarza". This is the
   decision of 2026-12-24.
3. **Its note.** Recommended: hidden with the clip and back with undo. The team does not need a wish about a clip that is out.
4. **Undo of a clip in a sent order.** Recommended: it returns to the order as well, because the order never changed.
5. **An order left without clips.** Recommended: possible, and shown to the administrator as "wszystkie klipy usunięte".
6. **Does the administrator see removed clips in the pool?** Recommended: yes, marked. Otherwise "Już jest w puli" on a re-upload has no
   explanation, and nobody can delete the file for good.

Needed from the user during implementation: running one SQL file in Supabase, before the first push.

## Open questions

- What `service_role` may do on `clips` in production. The proposed SQL sets it either way.
- Whether a footballer who asks for deletion of their footage must get it removed from storage within some time. Legal, not researched. Way 1 of
  storage keeps the file until an administrator deletes it, and a clip in an order cannot be deleted in the app at all.
- Four buttons, a note and "W rolce" together on a small phone: to be seen on screenshots.

## Sources

- [r2-delete] https://developers.cloudflare.com/r2/objects/delete-objects/ ("Deleting objects from a bucket is irreversible.")
- [r2-s3] https://developers.cloudflare.com/r2/api/s3/api/ (GetBucketVersioning and PutBucketVersioning: not implemented)
- [r2-price] https://developers.cloudflare.com/r2/pricing/
- [pg] https://www.postgresql.org/docs/16/sql-grant.html (notes on column privileges)
- [nng] https://www.nngroup.com/articles/confirmation-dialog/
- The user's prototype, version `1798571074-bcd8`
- Archived changes: `2026-12-28-clip-upload`, `2026-12-28-send-selection`, `2026-12-30-clip-library`, `2026-12-30-clip-notes`
