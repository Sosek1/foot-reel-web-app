---
date: 2026-12-28T19:41:29+00:00
researcher: Claude (Opus 5.6)
git_commit: b427ead
branch: claude/project-thread-yb5oq3 (from main)
repository: foot-reel-web-app
topic: "clip-upload: how many clips get from the administrator's browser into a footballer's pool"
tags: [research, r2, upload, supabase, hono, cloudflare-workers]
status: complete
last_updated: 2026-12-28
last_updated_by: Claude (Opus 5.6)
---

# Research: uploading many clips to a footballer's pool

## Research question

S-02 / FR-002: an administrator picks a footballer and uploads many ready clips at once into that
footballer's pool (`context/foundation/roadmap.md`, S-02). How do the files travel, what records them, what
goes wrong on the way, and what must exist before implementation?

Tags such as [cors] refer to `research/knowledge-base.md` and `research/web-findings.md`. "Tried" marks the
local experiment below. It ran against Cloudflare's local simulator, not real R2.

## Summary

1. **Each clip goes from the browser straight to R2 with one presigned PUT link.** The Worker signs the
   links with `aws4fetch`. Multipart upload is unnecessary for the clip sizes known today.
2. **A clip joins the pool only after the Worker has seen the file in R2.** The browser reports each
   finished file, the Worker checks it with `head()` and then writes a row in Supabase. A broken upload
   never appears in the pool.
3. **This slice brings the first database table, `clips`.**
4. **Uploading the same file twice can be recognised** by its R2 `ETag`, which equalled the file's MD5 (tried).
5. **From the user:** an R2 bucket with a CORS policy, S3 keys, the table's SQL run once, and a few real clips.
   Expected extra cost at this scale: none, or cents a month.

## Findings

### The files

- The engine writes 1080x1920, 50 fps, H.264 `yuv420p` with AAC in MP4. One 10-second window was 7.5 MB in one
  measured render and 8.3 MB in another
  (`ai-reel-montage`, `context/archive/2026-11-21-ball-following-crop/research.md:311-313`), about 6.0-6.7 Mbit/s.
  Extrapolated, a 60-second clip is 45-50 MB. Both are under the 100 MB that Cloudflare suggests for one PUT [upload].
- The switch to one file per window is planned in the engine but not built (`multi-window-reel`, phases 6-8).
  Names will look like `01_06m10s-07m10s.mp4`. They carry no match name, so **clips from two matches can share a
  name**. A name must not identify a clip.
- The engine does not set `+faststart` (`shell/video.py:304`, `_join_command`). Tried with an ffmpeg file made
  without the flag: the index (`moov`) is at the end. The phone then has to fetch the end before playing, which works
  against S-03's one-second goal. The fix is one ffmpeg flag in the engine, or `ffmpeg -c copy -movflags
  +faststart` on existing clips, which left the sample file's size unchanged.

### The route of a file

| | Presigned PUT to R2 | Through the Worker | Multipart to R2 |
|---|---|---|---|
| Fits `CLAUDE.md` ("never through the API") | yes | **no** | yes |
| Largest file | 5 GiB | 100 MB on Free and Pro [workers] | about 5 TiB |
| Needs S3 keys and CORS | yes | no | yes |
| After a dropped connection | that clip restarts | that clip restarts | continues |
| Code | small | smallest | most |

Recommended: presigned PUT. Multipart belongs to full match recordings, which are out of scope.

Proposed flow, all behind the existing guard `app.use("/api/admin/*", requireUser("admin"))`
(`src/worker/index.ts:13`):

1. The browser sends the list of names, sizes and types for one footballer.
2. The Worker checks the input and that the ID belongs to a **footballer**. `isFootballer` and `getUserById` are in
   `src/worker/accounts/footballers.ts:43` and `:87`, but no exported function does only this check. It then returns
   a clip ID and a link for each file.
3. The object key is made by the Worker, for example `footballers/<footballer id>/<clip id>.mp4`. The original name
   is stored as text only.
4. The browser uploads a few files at a time and shows progress. This needs `XMLHttpRequest`, because `fetch` has
   no upload progress [xhr]. `src/react-app/lib/api.ts` stays for API calls.
5. After each file the browser reports it. The Worker rebuilds the key from the footballer and clip IDs, checks the
   object with `head()`, and inserts the row. Repeating the call must give the same result, because an answer can be lost.

What the link should be tied to (tried, see below): key, `Content-Type` and `Content-Length`. The same link can
otherwise overwrite its file until it expires; adding `If-None-Match: *` stops that, but then a retry after a lost
answer gets 412, which the page must treat as "already there", and the CORS policy must allow that header too.

### What was tried

Scratch copy, Wrangler 4.177.0, `aws4fetch` 1.0.20, local R2 with its experimental S3 address, Chromium.

| Case | Result |
|---|---|
| Right type and size | 200; `head()` returned the size, type and an `ETag` equal to the file's MD5 |
| Different `Content-Type` | 403 `SignatureDoesNotMatch` |
| Link changed to another key | 403 |
| `Content-Length` signed, smaller file sent | 403 |
| Same link used twice, second file different | 200 twice; **the second file replaced the first** |
| Signed `If-None-Match: *`, used twice | 200, then 412 |
| Link after its lifetime | 403 `ExpiredRequest` |
| 40 files of 1.8 MB from a page on another port | 40 of 40 stored, one at a time and four at a time |
| Signing 100 links in Node | 56-72 ms of CPU |

- Signing cost is far below the 30 s of Workers Paid; it would exceed the 10 ms of the free plan. The user reported
  Workers Paid (archived `first-deploy/research.md:160`).
- Local speed says nothing about real uploads. Forty clips of 8 MB are 320 MB: about 2 minutes at 20 Mbit/s.
- `aws4fetch` has no dependencies (65 KB unpacked). Its last release is from August 2024.

### Interruptions

- Closing the tab stops the uploads. Finished clips stay in the pool. The person selects the same files again, and
  those already there should be skipped.
- Skipping: compare name **and** size before upload, and enforce one `ETag` per footballer when the row is written.
  Name alone is not enough, as shown above.
- A link that expires in the queue fails in a way page code cannot read [cors]. Ask for links in small batches just
  before use, or once more after a failure.
- A 401 or 403 during an upload must leave the screen as `AdminScreen.tsx:30-37` does.
- A file uploaded but never reported stays in R2 without a row. It is invisible and costs storage only. Cleaning it up
  can wait.

### Data

- Table `clips`, minimum: `id`, `footballer_id`, `object_key`, `original_name`, `size_bytes`, `etag`, `created_at`.
  `footballer_id` refers to the Supabase Auth user. Unique on `(footballer_id, etag)`.
- Enable RLS with no policies and grant rights to `service_role` explicitly; without the grant the API answers
  `42501` [grants]. Keep the data client apart from the login client, which carries a user's session.
- R2 alone could list the pool by key prefix, without a table. Rejected: S-04 has to link marks and orders to clips,
  and two sources of truth would then need joining.
- The repository has no migrations and the container cannot reach Supabase. The simplest route, as for the first
  administrator, is one SQL file kept in the repository and run by the user in the SQL editor **before** the code is live.

### Fit with the existing code

- `AdminScreen` is one list with dialogs and there is no router. S-01 decided to add one when a role gets a second
  screen (archived `footballer-login/plan.md:61`). A footballer's clips are that second screen, though a view held in
  state would also do. `react-router` 8.5.5 needs React 19.2.7 or newer; the project has 19.2.1 (same plan, `:48`).
- Tests run in plain Node with a fake for Supabase Auth only (`test/fake-auth.ts`). S-02 needs a fake for the table API
  and for the R2 binding. `aws4fetch` ran in Node.
- Local R2 lets the whole upload be exercised in a browser without an account. Its CORS answer is `*`, so it **cannot
  show a wrong CORS policy**. Because the container cannot reach R2, check the real preflight in the deploy's smoke test.
- The deploy token can already write to R2 (archived `first-deploy/plan.md:57`). If the binding names a bucket that does
  not exist, expect the deploy to fail (inference), so the bucket comes first. List the new secrets in `secrets.required`.
- The repository is public: no keys, no real clips in it.

## Decisions for the plan

These belong to the user. None blocks planning.

| Topic | Recommendation | Alternative |
|---|---|---|
| Wrong clip or wrong footballer | administrator can delete a clip in this slice, because a clip in the wrong pool breaks the rule that a footballer never sees another's material; it goes slightly beyond FR-002 | delete by hand in Cloudflare and Supabase |
| Where files are kept | bucket with the `eu` jurisdiction; footage shows identifiable people. **Cannot be changed later** | location hint only |
| Accepted files | `.mp4` only, up to 100 MB each, up to 100 at once | also `.mov`; may not play on Android |
| Same file again | skip and say so | store twice |
| Match of a clip | do not ask now; FR-009 is parked | optional match name per upload, useful later for filtering |

Technical choices for the plan to make: link lifetime (suggested 1 hour), number of parallel uploads (suggested 3-4),
whether to check the codec and `moov` position in the browser, router or state.

## Needed from the user before implementation

| What | Cost |
|---|---|
| R2 bucket, for example `foot-reel-clips`, jurisdiction `eu`, not public | 10 GB a month free, shared with anything the old project keeps in R2. That is about 1,200 ten-second clips or 200 one-minute clips. Beyond it $0.0185 per GB a month from 2027: 50 GB would cost about $0.74 |
| CORS policy on it: origin of the live address, `PUT`, `Content-Type` | none |
| R2 API token "Object Read & Write" limited to this bucket; its two keys and the account's S3 address saved as Worker secrets | none |
| The `clips` table SQL, supplied by the implementation, run once in Supabase | none on the free plan |
| A few real clips: 5-10 from the engine, with sizes and lengths as they will really be | none |

R2 is already active on the account, as the user reported (archived `first-deploy/research.md:160`), so no new
subscription should be needed. The keys are never pasted in the chat or the repository.

## Open questions

- **Behaviour of real R2** for a signed `Content-Length` and `If-None-Match` is untested, and the documentation read
  does not cover signing the length. The `head()` size check must therefore not depend on it. Owner: implementation. Block: no.
- **Is an `ETag` equal to the MD5 on real R2?** Seen locally only. Deduplication needs only that equal files give equal
  values. Owner: implementation. Block: no.
- **Real clips:** length and size are extrapolated from two 10-second renders. Files above 100 MB would reopen the
  multipart choice. Owner: user. Block: no.
- **`+faststart` in the engine:** a separate change in `ai-reel-montage`, best before S-03. Owner: user. Block: no.
- **Supabase Free pauses after a week of inactivity** [supaprice]. Decide on Pro (from $25 a month) before the real
  footballer gets access, as S-01 already noted. Block: no.

## Historical context

- `context/foundation/tech-stack.md`: clips live in R2, travel as links, never through the API; business rules in TypeScript.
- `context/archive/2026-12-28-footballer-login/plan.md:59-61`: tables, per-footballer data and a router were left to later slices.
- `context/archive/2026-12-24-first-deploy/research.md:166`: R2 links and CORS were left to S-02 and S-03.
