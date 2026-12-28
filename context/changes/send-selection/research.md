---
date: 2026-12-28T21:42:31+00:00
researcher: Claude (Opus 5.6)
git_commit: 9baee92
branch: main
repository: foot-reel-web-app
topic: "send-selection: marking clips, stating the number of reels and sending a locked order without ever losing a selection"
tags: [research, marks, orders, supabase, scroll-snap, thumbnails, staging]
status: complete
last_updated: 2026-12-28
last_updated_by: Claude (Opus 5.6)
---

# Research: marking clips and sending an order

## Research question

S-04 / FR-006, FR-007, US-01: a footballer marks clips, states how many reels they want and sends. The selection becomes a locked order; a new
one can be placed from the same clips. Marks are saved as they are made and never lost. How is this stored, how does it survive a bad
connection, how does it fit the swipe and the user's prototype, and is a staging address needed?

## Summary

1. **Marks go to the server on each tap**, one small idempotent request per clip, and wait on the phone until the server confirms.
   The phone alone is not enough: Safari may delete its storage after 7 days without a tap on the site [itp].
2. **An order is one row in one insert**, with an ID made on the phone before sending. A repeated send cannot create a second order,
   and the database key is not allowed to change or delete orders. Tried on Postgres 16.
3. **An administrator can today delete a clip that is in a sent order**, file first. This has to be refused in this slice, or an order loses its clips.
4. **A swipe that begins on a button over the clip does nothing.** Measured; the present sound button is laid out this way. The button column has to move inside the scrolled area.
5. **The prototype shows pictures of clips, and the app has none.** Twelve videos used as pictures took 7-14 s on a simulated 10 Mbit/s and tens of
   megabytes. A small JPEG made during upload is about 12 KB.
6. **The prototype and the PRD disagree on the number of reels.** The prototype makes one reel from each order; FR-007 asks for a number. The user decides.
7. **A staging address costs nothing extra** within free limits, but needs manual setup by the user. It need not block the implementation.
   The bigger risk to "never lost" is Supabase Free, which has no automatic backups and pauses quiet projects.

## Detailed findings

### 1. What exists

- `clips` belongs to a footballer and has no mark or order (`sql/001-clips.sql:1-10`). The API's key has select, insert and delete on it, not update (`:13`).
- `GET /api/clips` gives `{id, url}` in a fixed order (`src/worker/clips/clips.ts:136`). Its guard covers everything under `/api/clips` (`src/worker/index.ts:21`);
  a new path such as `/api/orders` needs its own line.
- The footballer's ID comes only from the session (`src/worker/routes/clips.ts:12`). New routes should keep to it.
- The screen remembers the place in localStorage, per account (`Watch.tsx:65`). A list fetched again changes only links (`watching.ts`, `relink`), so marks need their own state beside the clips.
- The menu has "Oglądaj" and "Profil"; other tabs lie over the player, which stays mounted (`FootballerScreen.tsx`).
- `test/fake-tables.ts` knows only `/rest/v1/clips` and `eq` filters. It has to learn the new tables, their keys and the chosen `Prefer` header.
- `POST /api/storage-check` proves only the `clips` table (`src/worker/routes/storage-check.ts:45`). It should prove the new ones too, so a deploy without the new SQL fails its smoke test.
- UI parts present: alert, button, card, dialog, input, label. No drawer; `dialog.tsx` can serve the confirmation.

### 2. Saving marks

Recommended table `clip_marks (footballer_id, clip_id, created_at)`, primary key on the first two, with a foreign key on **both** columns to `clips`.
`clips` then needs `unique (footballer_id, id)`. Tried on Postgres 16:

| Tried | Result |
|---|---|
| The same mark twice, ignoring duplicates | one row, no error |
| The same, merging duplicates | refused: it needs the update grant |
| A mark on a clip that is not this footballer's | refused by the foreign key |
| Deleting a marked clip, with `on delete cascade` | the mark goes too |

So `PUT` and `DELETE /api/clips/:id/mark` need no reading first, and both are safe to repeat. "Which clips are marked" can travel in the answer of `GET /api/clips`.

On the phone:

- Show the tap at once. Write the wanted state to localStorage (per account) before the request and remove it after a 2xx.
- **Send one request at a time.** Order is then kept for quick taps on one clip. It also avoids parallel session renewals: five parallel requests with an
  expiring token made five renewals (`context/archive/2026-12-28-footballer-login/research.md:87`), and a token may be reused for only 10 seconds.
- Shown state is the server's list with the waiting taps laid over it, so a late list never undoes a tap.
- Try again on `online`, on the page becoming visible, on the next tap and on the next opening. A 401 keeps the waiting taps for the next login.
- A 404 means the clip was deleted: drop the tap.
- `keepalive` on the request helps when the page closes straight after a tap [beacon]. It is an addition, not the guarantee.
- **What remains at risk:** taps made without a connection, on a phone that never opens the app again with one. The footballer should see that something is not saved yet.

Rejected: only localStorage (lost after 7 idle days or on another phone); one saved list per footballer (two phones overwrite each other); saving only on sending (against the roadmap).

### 3. The order

supabase-js cannot put two inserts in one transaction: each request is its own [tx].

| Option | Atomic | Cost |
|---|---|---|
| **A. One `orders` row with `clip_ids uuid[]` (recommended)** | yes, one insert | no foreign key to clips; the Worker checks them |
| B. `orders` and `order_clips` through a database function | yes | a second place with logic, against "rules in TypeScript, not in SQL" (`CLAUDE.md`) |
| C. The same two tables, two requests | no | a failure between them leaves an empty order |

Recommended columns: `id`, `footballer_id`, `reels`, `clip_ids`, `created_at`. FR-008 (notes) and FR-010 (stage) can be added later without rewriting rows.

- **Locked:** grant only select and insert. Tried: update and delete are refused with "permission denied". FR-010 will need update on the stage column only.
- **Never sent twice, never lost:** the phone creates the order's ID and stores the whole order before sending. A lost answer is followed by the same request with the same ID.
  Tried: the second insert fails on the key, and the first row stays. The Worker then reads that row and answers as for the first send, only if it belongs to the same footballer.
- **Checks in the Worker:** at least one clip, no repeats, every clip in the footballer's pool, `reels` a whole number within a limit. A clip missing from the pool must refuse
  the order and name the clip, not drop it in silence.
- The order carries its own list of clips. It does not depend on marks having reached the server.
- **After sending**, the prototype un-marks the sent clips and keeps the rest. That is a second request. If it fails, the order stands and marks remain, which loses nothing.
  Remove only marks older than the order, so that a late repeat does not remove a new mark.
- The footballer needs `GET /api/orders` for the "Rolki" tab. S-05 can use the same table.

### 4. Deleting a clip that was ordered

`deleteClip` removes the file and then the row, without asking about anything else (`src/worker/clips/clips.ts:168`). With option A an order would keep an ID that leads nowhere.
With a foreign key the database would refuse the row **after the file is already gone**. Either way the check must come before the file is touched.

Recommended: refuse with 409 when the clip is in any order, and say so in `DeleteClipDialog.tsx`, which now treats every failure as unclear (`:41`). A marked but unsent clip can still be deleted; its mark goes with it.
A narrow gap remains if an order arrives between the check and the deletion. Checking the clips again after the insert does not close it fully; at one footballer and one administrator it can be accepted.

### 5. The gesture

Swiping is native scrolling with snapping (`Player.tsx:300-307`). The sound button lies beside the scrolled area, not in it (`:420-433`).

Measured in Chromium with touch, 390x844, one 400 px swipe starting on a 48x48 button:

| Button | Screen moved | Button pressed |
|---|---|---|
| beside the scrolled area, as now | no | no |
| inside it, `position: sticky` | yes, by one clip | no |
| inside it, a plain tap | no | yes |

With a column of two or more buttons at the thumb's place this would be felt as "the swipe sometimes does not work". Recommended: put the column inside the scrolled area, sound included,
and stop its clicks from reaching the pause (`onClick={toggle}`). Not tried on an iPhone. A double tap for marking would delay or clash with the tap that pauses, and the prototype has none.

### 6. The prototype

Seen at version `1798493160-aa5a`. The page "Przeglądanie" says:

- **Saving:** a bookmark in the right-hand column, "Zapisz klip", filled when on. The app calls marks "zapisane".
- **A bar at the top** while anything is saved: up to three small round pictures, "Zapisane: 4", "Zrób rolkę".
- **"Nowa rolka":** a grid of saved clips, three in a row. The footballer picks which of them to send; "Wszystkie" / "Odznacz"; a bar "Wybrane: 4", "Wyślij". A small button opens a clip.
- **Confirmation:** "Wysłać 4 klipy do montażu?", "Powstanie z nich jedna rolka. Po wysłaniu nie zmienisz już tego wyboru."
- **After sending:** the order with its clips and "Zrób kolejną rolkę. Możesz użyć też tych samych klipów."
- **Without a connection:** "Brak internetu, wybór jest zapisany", "Ponów". The picked set therefore has to be kept on the phone as well.
- **"Rolki" tab:** the unsent set and the sent orders. The welcome and the end of clips also lead to "Zrób rolkę".

So there are two steps: saving while watching, then picking what goes into this order. Both fit the storage above: marks are the first, `clip_ids` the second.

Outside this slice's scope in the roadmap, although drawn: removing a clip (FR-012; the prototype says it cannot be undone, the PRD says it can), notes (FR-008), and the "Klipy" tab, which the user left out in S-03.

### 7. Pictures of clips

Measured in desktop Chromium with twelve generated 10-second clips of 7.7 MB, on a grid three wide:

| Way | 10 Mbit/s, 160 ms: first / last picture | Data |
|---|---|---|
| `<video preload="metadata">` with `#t=0.1`, `+faststart` | 2.7 s / 14.0 s | up to 57 MB sent by the server |
| the same without `+faststart` | 3.0 s / 7.2 s | up to 106 MB |
| JPEG 360x640 | not timed | about 12 KB each (one generated frame) |

The data column counts what the server handed over, so it includes some that the phone would not receive. An iPhone may also show nothing at all in the video variant [frame].

| Option | For | Against |
|---|---|---|
| **A. The administrator's browser makes a JPEG during upload (recommended)** | no new service; worked in Chromium from a local file in 88 ms; the bucket's CORS already allows a PUT with `content-type` | clips already in the pool have none until uploaded again; not tried in Safari |
| B. Cloudflare Media Transformations, stored in R2 | covers existing clips | open beta, cannot run locally [mediabind], clips must be under 100 MB [media] |
| C. Videos as pictures | nothing to build | the numbers above |
| D. No pictures, "Klip 3" | fastest | the footballer cannot recognise a clip |

A needs a picture address beside each clip's link, and a plain tile where the picture is missing. A failed picture must not fail the upload. `signPut` takes only MP4 today (`src/worker/clips/storage.ts`).

### 8. F8 of the last review

"Obejrzyj od początku" takes in new clips but only "Oglądaj" marks them as seen (`Watch.tsx:190-208`), so they are announced once more. Recommended: let the restart count as "Oglądaj". It is one rule and
this slice changes the end screen anyway. Related: the place on the phone is also subject to the 7-day deletion [itp], so an iPhone owner back after a week may be welcomed as if for the first time. Marks are not affected.

### 9. Staging

Production is deployed on each push to `main`, and its smoke test runs afterwards (`.github/workflows/deploy.yml`). Unfinished phases can be kept unreachable, as so far. What staging adds is a place to try sending on a phone without real data.

| Option | Result |
|---|---|
| Worker Preview from a `previews` block | the block passes through the Vite build; `wrangler preview` stopped only at the missing token. Open beta |
| **Second Worker through a Wrangler environment (recommended)** | build with `CLOUDFLARE_ENV=staging` and a dry run gave `foot-reel-staging` with its own bucket. A permanent address |

Both need a second bucket and a second Supabase project; with production's they would touch real data. The user chose the template deploy token (`context/archive/2026-12-24-first-deploy/plan.md:46`), which should be able to create the second Worker. Not tried.

**Recommendation:** implement S-04 without staging, using the existing test footballer on the live address, and set staging up before a real footballer gets an account. This assumes that none has one yet; the user can confirm.

## What the user has to set up

| What | Needed for | Cost |
|---|---|---|
| Run `sql/002-….sql` once in Supabase's SQL editor, before the phase that uses it is pushed | S-04 | none |
| Choose Supabase Free or Pro | before a real footballer | Free: 0, no automatic backups, paused after a quiet week. Pro: from $25 a month, daily backups, no pausing |

Only for staging:

| What | Cost |
|---|---|
| Second Supabase project: run both SQL files, add a test administrator and footballer | 0 on Free, which allows 2 active projects; about $10 a month if added to a Pro organisation |
| Second R2 bucket (EU) with a CORS policy for the staging address, and its token | 0 within the 10 GB a month shared by the account |
| Four secrets on the staging Worker | 0; it shares the $5 Workers Paid plan already in use |

A quiet week is likely between matches. A daily scheduled query from the Worker might prevent the pause ("a few user requests per day is typically enough" [pausing]), but it gives no backups.

## Decisions for the plan

1. **Number of reels.** A: a number in the confirmation, starting at 1 (recommended: meets FR-007 and keeps the prototype's flow). B: as in the prototype, one order is one reel, and FR-007 is changed in the PRD. The table is the same for both.
2. **Pictures of clips.** Recommended: JPEG made on upload; clips already in the pool are uploaded again.
3. **Deleting an ordered clip.** Recommended: refused.
4. **Marks after sending.** Recommended: as in the prototype, sent clips are un-marked and the rest stay.
5. **Staging.** Recommended: not for S-04, but before a real footballer.
6. **Supabase plan.** Recommended: Pro before a real footballer, because of backups.
7. **Removing a clip by the footballer, and notes.** Recommended: stay parked.
8. **F8.** Recommended: include.

## Code references

- `src/worker/clips/clips.ts:168` - deletion, file before row
- `src/worker/clips/table.ts:34` - the pattern for a table client: time limit, no retries, errors without details
- `src/worker/index.ts:17-22` - guards by path
- `src/react-app/screens/footballer/Player.tsx:298-456` - scrolled area and the buttons beside it
- `src/react-app/screens/footballer/Watch.tsx:52-270` - list, memory, welcome, restart
- `src/react-app/lib/api.ts:37` - `isUnclear`: a request that may or may not have worked

## Historical context

- S-02 made confirming an upload safe to repeat for the same reason: answers get lost (`context/archive/2026-12-28-clip-upload/plan.md:105`).
- S-03 left the right-hand column and the gesture free for marking (`context/archive/2026-12-28-swipe-browsing/plan.md:35`).
- S-01 left the paid Supabase plan to be decided before the real footballer gets access (`context/archive/2026-12-28-footballer-login/plan-brief.md:80`).

## Not verified

- Anything on a real iPhone or Android: the button column inside the scrolled area, sending on closing the page, making pictures in Safari. Checks 3.14-3.19 of S-03 are open too.
- The real Supabase project. SQL behaviour was tried on a local Postgres 16, without its HTTP API.
- A real staging deploy, and whether the user's Supabase organisation has room for a second free project.

## Sources

Links for [itp], [beacon], [frame] are in `research/web-findings.md`; [tx], [supaprice], [pausing], [media], [mediabind] and Cloudflare pages in `research/knowledge-base.md`.
