---
date: 2026-12-28T23:39:09+00:00
researcher: Claude (Opus 5.6)
git_commit: ef09f41
branch: main
repository: foot-reel-web-app
topic: "order-review: the administrator sees each sent order with its footballer, clips and notes, and starts the montage outside the app"
tags: [research, orders, admin, prototype, r2, downloads]
status: complete
last_updated: 2026-12-28
last_updated_by: Claude (Opus 5.6)
---

# Research: orders seen by the administrator

## Research question

S-05 / FR-003, US-01: how does the administrator see each sent order with the footballer, the chosen clips and the notes, and start the
montage from it outside the app? What exists, what is missing, and where do the prototype, the PRD and the roadmap disagree?

## Summary

1. **Everything FR-003 needs is already stored.** No new table and no SQL for the user to run, as long as stages stay out.
2. **Three things are missing in the API:** a list of all orders, one order with the names and pictures of its clips, and, if wanted, a link that downloads.
   Watching a clip already works for the administrator.
3. **The prototype goes further than the PRD.** Its order has "Dodaj gotową rolkę": the finished reel is uploaded, shown to the footballer and makes the order "gotowa".
   The PRD rules that out for the first version and the roadmap parks it. The user decides; recommended: not in this change.
4. **"Starting the montage" is a file name to copy in the prototype.** This works only for someone who has the original files, and names can repeat inside one pool.
   Recommended: keep the copying and add a download of each clip.
5. **A download needs a check on the real R2.** The local bucket ignores the parameter that makes a link download, and Cloudflare's documentation does not mention it.
6. **The administrator's screens are light, with a header and no menu; the prototype is dark with a four-part menu.** Recommended: only a switch between "Piłkarze" and "Zamówienia" now.

## Detailed findings

### 1. What is stored

`orders` holds `id`, `footballer_id`, `clip_ids`, `notes`, `created_at` (`sql/002-marks-orders.sql:14`).

| The administrator needs | Where it is |
|---|---|
| The footballer's name | not in a table: in the account, read through `listFootballers` (`src/worker/accounts/footballers.ts:45`) |
| Name of a clip's file | `clips.original_name`, as it was on the disk it was uploaded from (`sql/001-clips.sql:4`) |
| Picture and video | R2, under keys made of the two IDs only (`src/worker/clips/storage.ts`, `clipKey`, `pictureKey`) |
| Notes and time | in the order |

- An account with orders cannot be deleted (`footballer_id` references `auth.users`), so an order has an account. Its role could be changed by hand in Supabase, and then `listFootballers` leaves it out.
  Such an order should still be listed, with a stand-in for the name.
- A clip in an order cannot be deleted in the app (`src/worker/clips/clips.ts:226`). A narrow gap was accepted in S-04, and rows can be removed by hand, so a missing clip still needs a plain tile.
- **The sequence of the clips is not the footballer's choice.** Before sending, picks are put in the pool's order (`src/react-app/lib/draft.ts`, `keep`). The screen must not suggest that it is the wanted sequence of the reel.
- The Worker's key may only add and read orders (`sql/002-marks-orders.sql:26`), and the deploy's smoke test proves that a change is refused (`src/worker/routes/storage-check.ts`, `checkOrders`).

### 2. The API

`/api/orders` belongs to footballers; an administrator got 403 there (tried locally). Everything under `/api/admin/*` is already behind the administrator's guard (`src/worker/index.ts:17-18`).

Recommended, reading only:

| Route | Answer | Made of |
|---|---|---|
| `GET /api/admin/orders` | all orders, newest first: ID, footballer (ID, name), number of clips, time, picture of the first clip | orders, accounts, one signed link per order |
| `GET /api/admin/orders/:id` | one order: footballer, time, notes, and per clip its ID, name and picture, or that it is gone | `find`, the footballer's pool, accounts |

- `createOrdersTable` has `find` for one order and `list` for one footballer (`src/worker/orders/table.ts:31-48`). A list of all is the same query without the filter, through `readAll`.
- The picture in the list needs no reading of `clips`: its key follows from the order. If there is no picture, `ClipPicture` shows a plain tile.
- For one order, reading the footballer's whole pool with the existing `clips.list` is enough, as `placeOrder` does. A filter by many IDs would be a new form for `test/fake-tables.ts`, which knows `eq` and `cs`.
- Names come from Supabase Auth and orders from its tables, so either can be out. Recommended: 503 and "Spróbuj ponownie" for both, as in the existing lists, and no order without its footballer's name.
- Watching: `GET /api/admin/footballers/:id/clips/:clipId/link` exists and signs a link at the moment of the click (`src/worker/routes/admin-clips.ts`). `WatchClipDialog` takes that path and can be used as it is.
- Signed links last one hour (`src/worker/clips/storage.ts`, `LINK_LIFETIME_S`). A screen left open for longer keeps pictures already loaded; watching and downloading should therefore ask for a link on each click.
- Notes and names must stay out of the logs, as in `src/worker/db.ts`.

### 3. The prototype

Read from its source, version `1798500893-134c` (2026-12-28), page "Administrator". It has no comments. It is newer than the version S-04 was built from.

- **"Zamówienia":** one list, newest first. Each row has a picture of the first clip, the footballer's name, "4 klipy, do montażu" or "4 klipy, rolka gotowa", the day, an arrow.
- **"Brak zamówień":** "Nie ma jeszcze zamówień. Pojawią się tutaj, gdy piłkarz wyśle wybrane klipy."
- **"Zamówienie":** the footballer's name as the title; "4 klipy", "27 grudnia, 21:36"; the button "Dodaj gotową rolkę", then its progress, then "Gotowa rolka. Widać ją u piłkarza" with "Podmień";
  "Uwagi do całej rolki" with links as separate rows; then a row per clip: a picture that opens the preview, the file name with a copy button ("Skopiowano" for 1.5 s) and the note on that clip.
- **"Laptop, zamówienie":** the same screen. From 768 px the menu moves to the left side (220 px), the content is at most 720 px wide and the preview is a 430 px column.
- The board "Zamówienie" is titled "Zamówienie, rolka dodana" and shows the finished state. A separate board, "Zamówienie do montażu", shows it before the reel is added.
- Drawn nowhere on the order: loading, a failed list, a clip that is gone, downloading a clip.

### 4. Where the prototype, the PRD and the roadmap differ

| Topic | Prototype | PRD and roadmap | Recommendation |
|---|---|---|---|
| Finished reel | uploaded in the order, shown to and downloaded by the footballer | PRD Non-Goals: "No delivery of finished reels"; withdrawn in the challenge round; parked in the roadmap | leave out; if wanted, a new slice through the PRD |
| State of an order | "do montażu" / "rolka gotowa", decided by whether a reel was added | FR-010 and FR-011 parked, with stages: sent, in montage, ready | leave out; show no state |
| Note on one clip | a line under the file name | parked (part of FR-008); not stored at all | leave out |
| Starting the montage | copy a file name | "start the montage from it outside the app", without saying how | copy and download, see 5 |
| Files | names such as `IMG_4821.MOV` | the app takes only `.mp4` (`src/worker/clips/clips.ts`, `validNewClip`) | nothing to do |
| Menu | Piłkarze, Wyślij klipy, Zamówienia, Profil | not described; the app has only the list of footballers | only Piłkarze and Zamówienia, see 6 |

**What leaving the state out means:** the list does not tell which orders are already done. The PRD says the administrator sees "what waits for montage", but keeps this as nice-to-have.
With one footballer and few orders the date is enough. If the user wants it now, there are two ways, both needing SQL run by the user before the deploy:

- a separate table, for example one row when an order is done. The order itself stays impossible to change, and the smoke test stays true. Recommended of the two;
- a column on `orders` with permission to update only that column. The smoke test's `tryUpdate` changes `notes`, so it should still be refused; not tried.

### 5. Getting the clips to the montage

- **Names can repeat.** The pool is unique by content, not by name (`sql/001-clips.sql:9`). Tried locally: two different files with one name were both accepted, and the list showed the same name twice.
  The engine's PRD names clips by number and time in the match, for example `01_06m10s-07m10s.mp4` (`ai-reel-montage`, FR-007), so files of two matches differ only by the times. A copied name may then point at the wrong clip.
- **A name helps only the person who has the files.** Another member of the team, or another computer, has nothing to search in.

| Option | For | Against |
|---|---|---|
| A. Only copy the name, as drawn | smallest; nothing new in the API | needs the originals at hand; repeated names |
| **B. Copy the name and "Pobierz" on each clip (recommended)** | always the right file, on any computer | one more link type, with the check below |
| C. One file with all clips | one click | the Worker would have to pack large files, against "never through the API" (`CLAUDE.md`), or the browser would, which also needs a new CORS rule |

How a download would work, and what is not certain:

- The `download` attribute is ignored for a file from another address; the answer has to carry `Content-Disposition: attachment` [download].
- The usual way is a signed `response-content-disposition` in the link. Tried with a signed link on the local bucket: the link is accepted (206) and a changed value is refused (403), **but the header does not come back**, so the browser opens the video instead.
- Cloudflare's page of supported operations [r2api] does not mention the parameter. One author describes using it on R2 [nadel]; another project notes that the documentation neither confirms nor denies it [ff].
- So it can be proved only on the real bucket. `POST /api/storage-check` already sends a small file through a signed link after each deploy (`src/worker/routes/storage-check.ts:29`) and could check this header at the same time.
- Recommended order of work: build the screen with watching and copying first, and the download as a last, separate phase. If R2 ignores it, the browser's own menu in the opened video still saves the file, under the clip's ID as a name.
- File names hold Polish letters, quotation marks and colons, so the header needs the encoded form (`filename*=UTF-8''…`).
- Copying should happen straight in the click, with a name that is already on the screen: Safari can refuse it after waiting for a request [clip]. A refusal should be shown, not hidden as in the prototype.

### 6. The administrator's screens today

- `AdminScreen` shows the list of footballers, or one footballer's pool in its place (`src/react-app/screens/AdminScreen.tsx:56`). There is no menu, no address per screen, and the phone's Back leaves the app.
- `Layout` is light, at most `max-w-3xl` wide, with a header holding the name and "Wyloguj". Only the footballer's part turns dark, by itself (`FootballerScreen.tsx`, `useLayoutEffect`).
- An upload lives in the open pool and leaving it asks first (`FootballerClips.tsx`, `kind: "leave"`). A switch that is visible only beside the two lists, and not inside a pool, cannot break an upload.

| Option | Result |
|---|---|
| **A. "Piłkarze" and "Zamówienia" as a switch in the present light layout (recommended)** | small; the order's content follows the prototype, its colours do not |
| B. The prototype's dark look and four-part menu for all administrator's screens | also touches uploading, accounts and a profile that does not exist; better as its own change with `/10x-ui` |

Ready to use: `linkParts` and `sentAt` (`src/react-app/lib/notes.ts`), `clipsText` (`lib/watching.ts`), `ClipPicture` (`screens/footballer/ClipTile.tsx`), `WatchClipDialog`, and `createBack` (`lib/back.ts`), which is not tied to the footballer.
`Reel.tsx` shows the same data, but its layout is a full dark phone screen, so only its parts carry over.

- **Back on the phone:** S-04 added it for the footballer because it left the app. Recommended for an opened order too; the rest of the administrator's screens can stay as they are.
- **New orders** are seen when the list is opened or refreshed. Notifications are a non-goal in the PRD. Recommended: fetch the list each time "Zamówienia" opens, as "Rolki" does.
- **First screen after login:** stays "Piłkarze", also in the prototype.

### 7. Tests

`src/worker/orders.test.ts` has the footballers, clips and faults needed for the new routes; the fakes need no new query form if the pool is read whole. Cases that matter: a footballer gets 403, orders of several footballers mixed by time,
a missing clip, a missing name, each source out, no notes or links in the logs.

## Questions for the plan

1. **The finished reel in the app** ("Dodaj gotową rolkę", drawn in the prototype)? Recommended: not in this change. If the user wants it, the PRD changes first and it becomes its own slice.
2. **Marking an order as done?** Recommended: no state now. The alternative is a small "zmontowane" mark in a separate table, with one SQL file for the user to run.
3. **Copy the file name, download the clip, or both?** Recommended: both, with the download as the last phase, checked on the real R2.
4. **How much of the prototype's look?** Recommended: a switch "Piłkarze" / "Zamówienia" in the present look; the dark redesign as a separate change.

Settled without asking, open to change in the plan: no notes on single clips; a repeated name needs no special mark once there is a download; the phone's Back closes an order; no stated sequence of clips.

## Code references

- `src/worker/orders/table.ts:31-48` - reading one order and one footballer's orders
- `src/worker/orders/orders.ts` - what an order looks like in an answer
- `src/worker/clips/clips.ts:209` - a link for watching one clip
- `src/worker/clips/storage.ts:43-61` - signing links
- `src/worker/index.ts:17-20` - the administrator's guard and routes
- `src/react-app/screens/AdminScreen.tsx:56` - where a second view would be chosen
- `src/react-app/screens/admin/WatchClipDialog.tsx` - the preview

## Historical context

- S-04 named its `orders` table as the source for S-05 and left the stage to be added later (`context/archive/2026-12-28-send-selection/research.md`, section 3). It expected an update grant on a stage column; section 4 above recommends a separate table.
- One order is one reel, by the user's decision (`context/foundation/prd.md`, FR-007).
- Notes on a single clip were left out of S-04 by the user (`context/archive/2026-12-28-send-selection/plan-brief.md`).

## Not verified

- `response-content-disposition` on the real R2, and a download in Safari on an iPhone or a Mac.
- Copying in Safari.
- The prototype was read as source, not looked at as a picture.
- The real number of orders and footballers; one footballer is assumed, as in the PRD.

## Sources

- [download] https://www.macarthur.me/posts/trigger-cross-origin-download
- [r2api] https://developers.cloudflare.com/r2/api/s3/api/ (stored copy of 2026-12-27)
- [nadel] https://www.bennadel.com/blog/4735-exploring-cloudflare-r2-and-request-authorization-using-aws-signature-v4.htm
- [ff] https://github.com/manucoffin/faster-fixes/issues/846 (stored copy of 2026-12-15)
- [clip] https://bugs.webkit.org/show_bug.cgi?id=222262 (title only: "Javascript Clipboard API write() does not work after await")
- Prototype: https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV
