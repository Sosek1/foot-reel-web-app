---
date: 2026-12-29T17:14:39+00:00
researcher: Claude (Opus 5.6)
git_commit: f130ecb
branch: main
repository: foot-reel-web-app
topic: "reel-delivery: an administrator uploads the finished reel to a sent order and the footballer watches it next to that order"
tags: [research, reels, orders, r2, upload, supabase, video]
status: complete
last_updated: 2026-12-29
last_updated_by: Claude (Opus 5.6)
last_updated_note: "Section 7 rewritten: the user named the prototype as the target for the footballer's views; decision 4 added"
---

# Research: the finished reel reaches the footballer

## Research question

S-07 / MS-01, MS-02 (`context/foundation/roadmap.md`): how does an administrator upload the assembled reel to a sent order, and how
does the footballer watch it next to that order? How large are real reels and do they fit the clips' limit? Can a wrong reel be
replaced or removed? What keeps a reel from the wrong footballer?

"Tried" and "measured" mean local experiments in this session: PostgreSQL 16 and desktop Chromium. Nothing here ran against the real
Supabase or R2, or on a phone. Tags such as [upload] refer to the sources at the end.

## Summary

1. **The route of a clip fits a reel:** a signed link, straight to R2, then a confirmation that writes a row. The same bucket, file
   type and method are used, so no new secret, bucket or CORS rule is needed.
2. **A new table `reels` is needed, with one SQL file run by the user before the code goes live.** An order cannot carry the reel: the
   Worker may not change orders, and each deploy checks that it cannot.
3. **The database itself can refuse a reel whose footballer is not the order's.** Tried: a foreign key on both columns does it.
4. **No finished reel was available to measure.** By calculation the 100 MB limit holds about 2 minutes at the engine's
   bitrate, but only 34 seconds at 25 Mbit/s. Recommended for reels: 500 MB, still in one PUT.
5. **A reel should not go through the clips' queue.** That queue reads the whole file into memory to hash it (about twice the
   file's size, measured), takes many files, and belongs to the "Wyślij klipy" tab.
6. **Replacing and removing are both cheap to build if each upload is a new row and a new file.** Whether to offer them is the user's
   decision at planning; recommended: both.

## Detailed findings

### 1. What exists

| Needed | Today |
|---|---|
| Signed upload, check in R2, signed watching | `createStorage`: `signPut`, `head`, `signGet`, `delete` (`src/worker/clips/storage.ts`). Links last one hour |
| Upload to an order | nothing; `adminOrderRoutes` has two GET routes (`src/worker/routes/admin-orders.ts`) |
| Reel in the footballer's answer | nothing; `toOrder` gives ID, clips, notes and time (`src/worker/orders/orders.ts:13`) |
| Guards | `/api/admin/*` and `/api/orders/*` are guarded by role (`src/worker/index.ts`); the footballer's ID comes from the session |
| Place in the footballer's app | "Rolki" lists orders under "Wysłane do montażu"; `Reel.tsx` shows one order |
| Place in the administrator's app | `AdminOrder.tsx`, below the number of clips and the date |

- The PRD still lists delivery of reels under Non-Goals. The roadmap records the user's decision of 2026-12-29 that brings it in.
- After sending, the footballer reads "Gdy rolka będzie gotowa, dostaniesz link." (`ReelSent.tsx`). This stops being true.

### 2. Size of a reel

The user plans to assemble reels in Claude Motion (`context/foundation/shape-notes.md`, last section). Its instructions, read today, say it
exports MP4, films normally run 10-30 s and more than 300 s will not load [motion]. They state no bitrate or resolution. The export is
reported to need a Team or Enterprise plan [magichour]; not checked for the user's account.

Calculated length that fits, at a constant total bitrate:

| Bitrate | Where it comes from | 100 MiB | 500 MiB |
|---|---|---|---|
| 6.5 Mbit/s | the engine's clips: 48.3 and 50.1 MB for 60 s, measured earlier (`ai-reel-montage`, `context/changes/multi-window-reel/research.md:127-128`) | 129 s | 645 s |
| 14 Mbit/s | example of a high-quality export | 60 s | 300 s |
| 25 Mbit/s | Instagram's upper limit for a Reel, as reported by [ayrshare] | 34 s | 168 s |

- The current limit is 100 MiB, set in two places: `src/worker/clips/clips.ts:16` and `src/react-app/lib/upload.ts:7`. A typical 30 s reel fits
  at each bitrate above. A longer reel in high quality does not.
- One PUT takes up to 5 GiB. Cloudflare recommends multipart above about 100 MB, because a failed PUT starts again from zero [upload].
  500 MiB takes about 3.5 minutes at 20 Mbit/s. For one file sent by a team member, starting again is acceptable; multipart would
  need new routes and a wider CORS policy.
- **Recommended: 500 MB for reels only**, clips unchanged.
- Cost: the free 10 GB hold about 200 reels of 50 MB, less what clips take (price: archived `clip-upload/research/knowledge-base.md`).

### 3. Data

Shape tried on PostgreSQL 16 after `sql/001` and `sql/002`, with default privileges set as in Supabase:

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
-- then: row level security on, revoke all, grant select, insert, delete to service_role
```

| Tried as `service_role` unless noted | Result |
|---|---|
| Reel for an order with its own footballer | accepted |
| Reel for that order with another footballer | refused by the foreign key |
| Reel for an order that does not exist | refused by the foreign key |
| Second reel for the same order | accepted; the newest counts |
| Update of a reel, update of an order | both refused, "permission denied" |
| Deleting an order that has a reel, as the owner | refused by the foreign key |
| Reading `reels` as `anon` | refused |

- **Why not a column on `orders`:** the Worker has only select and insert there (`sql/002-marks-orders.sql`), and `checkOrders` in
  `src/worker/routes/storage-check.ts` fails the smoke test if an update is allowed.
- **Why no unique `order_id`:** with it, a replacement needs either an update grant or a moment without a reel. With "newest counts", the new
  row goes in first and the old one is cleaned up after. If the cleanup fails, the old row stays unseen and can be deleted later.
- **Order of work for the user:** SQL first, then the push. If the code goes live first, reading orders fails, since the lists would read
  `reels` too. S-04 used the same order (archived `send-selection/plan.md`, "Setup").
- **Deleting an account by hand:** the README tells the user to delete rows of `orders` first. With a reel this is refused until the reel is removed,
  which prevents a file nobody can see. The README has to say so.

### 4. Upload

Proposed, all under the administrator's guard:

| Route | Does |
|---|---|
| `POST /api/admin/orders/:id/reel/uploads` | checks name and size, **reads the order and takes the footballer from it**, returns a new reel ID and links for the file and its picture |
| `PUT /api/admin/orders/:id/reel/:reelId` | rebuilds the key from the order, checks the file with `head`, writes the row, then removes older reels of that order |
| `GET /api/admin/orders/:id/reel/link` | link for the preview |
| `DELETE /api/admin/orders/:id/reel/:reelId` | removes the reel, or takes back an unconfirmed file |

- The request never names a footballer, so there is no wrong value to send. What stays possible is a human mistake: the right order with the wrong file.
- Key: `footballers/<footballer id>/reels/<reel id>.mp4`. It stays in the footballer's folder, which the README says to delete with an account, and
  no clip route can reach it, because `clipKey` allows only a clip's ID directly under that folder.
- **Confirmation must be safe to repeat**, as in `confirmUpload` (`src/worker/clips/clips.ts:90`): row first, then the file. A late repeat after a
  replacement finds no file and gets `not_uploaded`.
- **Removal order:** the file, then the row, as in `deleteClip`. A signed link otherwise keeps working for up to an hour; with the file gone it stops.
- **Memory.** Measured in Chromium, hashing as `upload-steps.ts` does: 100, 300, 500 and 1000 MB files took 218, 618, 1018 and 2018 MB at peak in the page's
  process, and a 2100 MB file could not be read. A reel needs no hash: it is not deduplicated. Sending the `File` with `XMLHttpRequest` does not load it whole into a buffer of ours.
- **What to reuse:** `put` and `frameOf` in `upload-steps.ts` (neither is exported) and the one-minute stall limit inside `createUpload` (`sendWatched`). The queue itself
  is bound to one footballer and to publishing in batches.
- **Leaving during an upload.** The open order is unmounted by Back and by a tab change. The clips' upload lives in `AdminScreen` for this reason, and
  the warnings before closing the page or leaving with Back look only at it (`unfinished`). The reel's upload has to live there too and join these
  warnings, including the lock on "Pobierz" (`uploading` in `AdminOrder.tsx`).
- **Picture:** `frameOf` takes the middle frame in the browser. If it fails, the first clip's picture can stand in.

### 5. Will it play on the footballer's phone?

- `.mp4` says nothing about the codec inside. H.264 plays in current browsers; HEVC is listed as supported on iPhone but only partially in Chrome on
  Android, Chrome on a computer and Firefox [caniuse]. An editor or an iPhone can produce HEVC in an MP4.
- **Recommended:** show the chosen file to the administrator before it is sent, from the local file. This catches the wrong file, and a file that the
  administrator's browser cannot play. It does not prove Android playback. Reading the codec name from the file would; that is optional.
- `.mov` stays out, as for clips.
- The index at the end of the file delays the start: 1.05-1.30 s against 0.45-0.67 s, measured for clips earlier (archived
  `swipe-browsing/research.md`). A tolerable wait for one reel. For S-08: [ayrshare] reports that Instagram requires the index at the front.

### 6. Watching

- **API:** add the reel to each order in `GET /api/orders` (its ID and picture, or null) and a route `GET /api/orders/:id/reel/link` that takes the footballer from the
  session. Asking for the link when the order opens avoids expired links in a list left open.
- `PUT /api/orders/:id` also answers with `toOrder`. A just-sent order has no reel, so the shared `Order` type must allow for that.
- If `reels` cannot be read, answer 503, as the other lists do. An order shown without its reel would look like a loss.
- **Freshness:** "Rolki" fetches when the tab opens or an order is sent (`Reels.tsx`, `useOrders`). `FootballerScreen` keeps a copy of the opened order, so a reel
  added meanwhile appears only after "Rolki" is opened again. Acceptable; the team writes to the footballer anyway.
- **Player:** `ClipPreview` retries once with a new link and falls back to muted when sound is refused, but it is tied to a clip, loops and has no timeline.
  `AdminClipPreview` has the browser's controls, but builds a clip's address itself. Neither fits unchanged. Recommended: a separate reel player in the look of
  the prototype (section 7), and an address passed into the administrator's preview.

### 7. The prototype

On 2026-12-29 the user named the prototype (page "Przeglądanie") as the target for the footballer's views, and said that they are now designing
the administrator's side. Read from the project's stored copy, `prototyp/order-review/Main.dc.html`, lines 195-311 and 356; the coordinator reports that it is
identical to the current version. Read as source, not looked at as a picture.

**Footballer: the target for this change**

| Screen | Drawn | Today | Difference to build |
|---|---|---|---|
| "Rolki" | rows under "W montażu"; under "Gotowe" a gallery, 3 tiles in a row, 9:16, 8 px apart, rounded, each with a play icon and the day on a dark gradient at its foot | rows under "Wysłane do montażu" | the gallery; the heading (decision 4); larger section headings |
| "Rolki", header | "Nowa rolka" button and a line under the header | neither | not needed for the reel; belongs to the footballer's remaining views |
| Order with a reel | reel at the top, 9:16, height `min(54dvh, 480px)`, plays in place; sound button in its corner; a tap opens the full screen | no reel; count and date, notes, then a grid of clips | the reel's block |
| Order without a reel | the same frame, a dimmed picture with "W montażu" and "Skontaktujemy się z Tobą, gdy rolka będzie gotowa." | nothing | the frame with the text |
| Order, below | "Z tych klipów": one row scrolled sideways, tiles of 96x171 px; then "Twoje uwagi", aligned left | grid of three, notes above it, centred | new order and layout of what exists |
| Order, buttons | "Udostępnij" and "Pobierz rolkę" | none | S-08; leave the place empty, with no dead buttons |
| Order, foot | no "Zrób kolejną rolkę" | the button is there | the plan has to say whether it stays; recommended: keep, because it works today |

- The colours and radii are the app's own: the dark values compared in `motyw.css` and `src/react-app/index.css` (background, card, primary, secondary, muted, radius) are equal. No new colour or component library is needed.
- The gallery and the reel's block need the reel's picture in `GET /api/orders`, as section 6 proposes. The date on a tile is the day the order was sent, not the day the reel arrived.
- The reel playing in place starts muted, as browsers allow without a tap. The sound button turns it on.
- In the prototype the full screen is the same preview as for clips, with the sound button in place of the bookmark and without a timeline. A reel of 10-30 s does not need one;
  for a longer reel the lack will be felt.
- Not drawn: loading, a reel that does not play, a reel without a picture.

**Administrator: provisional**

- Drawn now: "Dodaj gotową rolkę"; "Wgrywanie rolki" with percent and a 3 px bar; then a card with a picture that opens the reel, "Gotowa rolka", "Widać ją u piłkarza" and "Podmień".
- Replacing is drawn, removing and a check before sending are not. Nor are a failed upload and a rejected file.
- The design of this side may change while the change is being built. Recommended: put the reel on the order's screen as one separate component, with the upload's logic outside it, use the drawn
  look for now, and do not touch the rest of the administrator's screens. A new design then replaces only that component.

Outside this change, for the roadmap: a nicer login screen and the footballer's remaining views.

### 8. Tests and the deploy

- `test/fake-tables.ts` knows three tables and needs `reels` with its key, foreign key and missing update grant. `test/fake-r2.ts` works by key.
- `POST /api/storage-check` should name `reels_table`: a read, and an insert for an order that does not exist, refused by the foreign key.
  The comment in `deploy.yml` and the README list the names of the checks.
- Cases that matter most: another footballer's order ID gives 404 on the link; a reel is never shown on another order; a repeated or late confirmation; replacing
  when the cleanup fails; no names or links in the logs.

## Decisions for the plan

These belong to the user.

| # | Question | Recommendation | Alternative |
|---|---|---|---|
| 1 | Can a reel be replaced and removed after the footballer has seen it? | both; removing matters when the file shows another player | only "Podmień", as drawn: a wrong reel stays visible until the right one is ready |
| 2 | When does the footballer get it? | the administrator watches the chosen file, sees the footballer's name and presses send | straight after choosing the file, as drawn: one step less, no check |
| 3 | Largest reel | 500 MB | 100 MB, as for clips |
| 4 | What does an order without a reel say? The prototype has two states, "W montażu" and "Gotowe"; S-09 has three, with "wysłane" first | as in the prototype: "W montażu" from the moment of sending. S-09 then has less left to do | "Wysłane do montażu" until S-09 |

Settled without asking, open to change in the plan: one visible reel per order; `.mp4` only; older versions are deleted, not kept; no notification and no
"new" mark; no comments from the footballer on the reel.

## Needed from the user

- `sql/003-…` run once in Supabase's SQL editor before the push. Free of charge.
- Useful, not blocking: one real finished reel, to replace the calculation in section 2.

## Code references

- `src/worker/clips/clips.ts:61`, `:90`, `:270` - preparing, confirming and deleting a clip
- `src/worker/orders/admin-orders.ts:65` - one order for the administrator
- `src/worker/orders/orders.ts:13`, `:30` - an order as the footballer gets it
- `src/worker/routes/storage-check.ts` - the check after each deploy
- `src/react-app/lib/upload-steps.ts:17`, `:59` - the picture and the PUT
- `src/react-app/screens/AdminScreen.tsx:51-82` - where the clips' upload and its warnings live
- `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/screens/footballer/Reel.tsx`, `Reels.tsx`, `ReelSent.tsx` - screens that change

## Historical context

- S-05's research met "Dodaj gotową rolkę" in the prototype and the user left it out then (archived `order-review/plan-brief.md`).
- S-02 chose one PUT per file and named files above 100 MB as the reason to reopen that choice (archived `clip-upload/plan-brief.md`). Section 2 reopens it for
  reels and keeps one PUT.
- S-04 locked orders in the database on purpose (archived `send-selection/research.md`, section 3).

## Not verified

- The size, codec and index position of a real finished reel, from Claude Motion or any other tool.
- A PUT above 100 MB to the real R2, and playback of such a file on a phone.
- The SQL on the real Supabase; the smoke test will prove the table after the deploy.
- Sound after a tap in Safari on an iPhone, when the link is fetched between the tap and the start.

## Sources

Read on 2026-12-29 through a page-reading tool that paraphrases and can return stored copies.

- [upload] https://developers.cloudflare.com/r2/objects/upload-objects/ (stored copy of 2026-12-27)
- [caniuse] https://www.caniuse.com/hevc
- [ayrshare] https://ayrshare.com/docs/media-guidelines/instagram (a third party's summary of Instagram's rules)
- [magichour] https://magichour.ai/blog/can-claude-make-videos
- [motion] the instructions of the Motion artifact type, https://claude.ai/artifact/S4skLPbN9WeoFmuiTfaEFy
