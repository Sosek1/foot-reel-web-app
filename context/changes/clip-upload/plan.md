# Clip Upload Implementation Plan

## Overview

An administrator opens a footballer, selects up to 100 ready MP4 clips and uploads them at once into that
footballer's pool. The files go from the browser straight to Cloudflare R2. The administrator can also
watch and delete clips already in the pool. Roadmap item S-02 (FR-002).

## Current State Analysis

- Everything under `/api/admin/*` is already behind `requireUser("admin")` (`src/worker/index.ts:13`).
- Accounts live in Supabase Auth. There is no table, no R2 binding and no S3 key (`wrangler.json`).
- `src/worker/accounts/footballers.ts` can tell a footballer from other accounts (`isFootballer`, `:43`), but
  exports no function that only checks this.
- `AdminScreen` is a list with dialogs and there is no router (`src/react-app/screens/AdminScreen.tsx`).
- Tests run in plain Node against a fake Supabase Auth (`test/fake-auth.ts`), which `npm run dev` can use
  too (`test/fake-auth-server.ts`). It has no tables.
- The deploy's smoke test logs in as a test footballer, not as an administrator
  (`.github/workflows/deploy.yml`). The project's container cannot reach Cloudflare or Supabase.
- The repository and its Actions logs are public.

## Desired End State

On the live address the administrator opens a footballer from the list, selects many MP4 files, sees the
progress of each, and finds them in that footballer's pool. A broken upload never appears in the pool.
Selecting the same files again uploads only the missing ones. Any clip can be watched and permanently
deleted. Every deploy proves by itself that the real R2 and the real table work.

### Key Discoveries:

"Tried" was run on 2026-12-28 in a scratch copy under `npm run dev`, with `aws4fetch` 1.0.20 and local R2.
The other experiments are in `research.md`, "What was tried".

- Tried: the Vite dev server serves the local S3 address at `/cdn-cgi/local/r2/s3/<bucket>` when the binding has
  `local_dev.experimental_s3_credentials`. Upload from the page, a signed link in `<video>` and range requests
  all work, so the whole feature can be exercised without an account.
- Tried: the Worker itself can `fetch` a signed link, so it can check its own keys.
- Tried: the browser computes SHA-256 of 100 MB in 0.3 s. It cannot compute MD5, so R2's `ETag` cannot be
  predicted before an upload.
- Tried: `x-amz-checksum-sha256` works in local R2, but Cloudflare's S3 page does not confirm it for a single PUT
  and lists SHA-256 as unsupported for whole objects. This plan does not use it. It also does not sign
  `Content-Length`, which the documentation does not cover. Only documented behaviour of R2 is relied on.
- Tried: types, build and the deploy dry run pass with the `eu` binding and `local_dev` in `wrangler.json`.
- New tables need explicit grants, for `service_role` too (`research/knowledge-base.md`, [grants]).
- Sign-up in Supabase is on by the user's choice (archived `footballer-login/reviews/impl-review.md`, F5), so the
  table must be closed to ordinary keys from the start.

## What We're NOT Doing

- No footballer's view of the clips; that is S-03. The footballer's screen does not change.
- No deleting of many clips at once and no undo. Offered to the user, who approved one at a time.
- No match name on a clip and no filtering (FR-009 is parked).
- No resuming of a half-sent file and no upload in the background. A closed tab stops the upload.
- No files other than `.mp4`, none above 100 MB, no more than 100 in one selection. No check of the codec or of the
  index position; the preview shows whether a clip plays.
- No automatic removal of files that were uploaded but never confirmed. They are rare and
  invisible, and are removed by hand in Cloudflare; code that deletes footage by itself could delete good clips if the table answered wrongly.
- No router. The pool is a view held in the state of `AdminScreen`, because `react-router` needs a newer React.
- No recognition of the same file across two footballers. Each pool is separate.
- No change in the engine. `+faststart` belongs to `ai-reel-montage`.
- No browser test suite, and no migration tool: one SQL file run by hand.

## Implementation Approach

The browser takes each file through four steps: compute its SHA-256, ask the API for a link, PUT the file to R2,
confirm it. The API writes the row only at the last step, after seeing the file in R2.

Phase 1 goes through `/10x-implement`, phase 2 through `/10x-tdd`. Phase 3 starts with the upload queue through `/10x-tdd`; the rest of it
goes through `/10x-implement`. One thread carries all three. Every phase is
safe to be live: until phase 3 nothing in the app leads to the new routes.

The only wait for the user is the setup in Phase 1. By the project instructions, later phases do not stop at their
manual checks: leave those rows unticked and list them as not checked in the closing message.

**API contract** (JSON; an error body is `{ "error": "<code>" }`). All paths start with `/api/admin/footballers/:id/clips`.
Every route also answers 401, 403 and 503 `auth_unavailable` from the guard, and 503 `storage_unavailable`.

| Route | Success | Errors |
|---|---|---|
| `GET /` | 200 `{clips: [{id, name, size, createdAt}]}` | — |
| `POST /uploads` `{name, size, sha256}` | 201 `{id, url}` | 400 `invalid_input`, 404 `not_found`, 409 `duplicate` |
| `PUT /:clipId` `{name, sha256, batchId}` | 200 `{clip}` | 400 `invalid_input`, 409 `not_uploaded`, 409 `duplicate`, 422 `file_rejected` |
| `GET /:clipId/link` | 200 `{url}` | 404 `not_found` |
| `DELETE /:clipId` | 204, also when the clip is already gone | — |

A malformed `:id` or `:clipId` answers 404. Outside this group: `POST /api/storage-check`, for any logged-in user (Phase 1).

**Rules**

- *The same file* means the same SHA-256 in the same footballer's pool. A changed name does not hide a repeat, and two
  different files with one name are both kept. A deleted clip can be uploaded again.
- The largest file is 104,857,600 bytes (100 x 1024 x 1024), that size included. An empty file is refused.
- The name must end in `.mp4` in any letter case and have at most 255 characters. It is stored as text and never used in a key.
- The object key is `footballers/<footballer id>/<clip id>.mp4`, built only by the Worker, so it needs no column.
- Clips selected together form a batch: the browser gives each selection a random UUID. The pool shows the newest batch first, by its
  earliest `created_at`, and sorts by name within it. Files repeated with "Ponów nieudane" keep their batch.
- Links last 1 hour, for upload and for preview.

## Critical Implementation Details

- **State sequencing**: the bucket and all secrets must exist before the Phase 1 push. A binding to a missing bucket or
  a missing `secrets.required` entry stops the deploy.
- **State sequencing, confirming**: first look for the row by clip and footballer ID; if it exists, return it. Only then call
  `head()` and insert. On a unique violation (`23505`) look for the row by ID again before calling it a duplicate. Without this order,
  repeating a confirmation whose answer was lost would delete the file of a good clip. A real duplicate deletes the object just uploaded.
- **State sequencing, deleting**: delete the object first, then the row. If the second step fails the clip stays on the list and
  deleting again finishes the job. The other order could leave footage that nobody can see or remove.
- **Debug & observability**: never log or print keys, signed links, file names or cookies. Log the operation with the error's name, status
  and code, as `logUnavailable` does. A signed link works for anyone who has it.

## Phase 1: Setup, Bindings and Live Check

### Overview

The user creates the bucket, keys and table. The Worker gets access to them, and the deploy proves it on the real services
while the user is still at hand.

### Changes Required:

#### 1. Setup done by the user

**File**: none (Cloudflare and Supabase dashboards)

**Intent**: Everything the user has to do for this change, in one place. Give these steps in Polish with direct links and the live
address already filled in (it is in the log of the last deploy run), then wait for confirmation. Prepare the rest of the phase meanwhile.

**Contract**:

1. Cloudflare, R2, Create bucket: name `foot-reel-clips`, "Specify jurisdiction": European Union. The jurisdiction cannot be changed
   later. Public access stays off.
2. The bucket's Settings, CORS policy, with the live address, without a path or a final slash:

   ```json
   [{ "AllowedOrigins": ["https://ADRES"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
   ```
3. R2, API Tokens, an account token: "Object Read & Write", limited to `foot-reel-clips`, no expiry. The secret is shown once.
4. Workers & Pages, `foot-reel`, Settings, Variables and Secrets: three secrets. `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` from step 3;
   `R2_S3_URL` is the bucket's S3 API address from its Settings, which ends in `/foot-reel-clips` and must contain `.eu.`. None is pasted in the thread.
5. Supabase, SQL editor: run the whole of `sql/001-clips.sql`, pasted into the thread. It must return one row with `rls` true and `open_grants` 0.

Menu names may have changed; if one does not match, check the current documentation.

#### 2. Table

**File**: `sql/001-clips.sql` (new)

**Intent**: The first table, closed to everyone but the Worker's secret key.

**Contract**: An account with clips cannot be deleted in Supabase until its clips are, so footage is never left without an owner.

```sql
create table public.clips (
  id uuid primary key,
  footballer_id uuid not null references auth.users (id),
  original_name text not null,
  size_bytes bigint not null,
  sha256 text not null,
  batch_id uuid not null,
  created_at timestamptz not null default now(),
  constraint clips_footballer_sha256 unique (footballer_id, sha256)
);
alter table public.clips enable row level security;
revoke all on public.clips from anon, authenticated;
grant select, insert, delete on public.clips to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clips'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee in ('anon', 'authenticated')) as open_grants;
```

#### 3. Configuration

**File**: `package.json`, `wrangler.json`, `worker-configuration.d.ts`, `.dev.vars.example`

**Intent**: Connect the Worker to the bucket, in production and locally.

**Contract**: `aws4fetch` exactly 1.0.20 (with `--legacy-peer-deps` if npm fails as it did in S-01). Binding `CLIPS`, bucket `foot-reel-clips`,
`jurisdiction: "eu"`, `local_dev.experimental_s3_credentials` with the dummy pair `local-key` / `local-secret`. The three secrets join
`secrets.required`. Types regenerated. The example file holds the local values, with `R2_S3_URL` as
`http://localhost:5173/cdn-cgi/local/r2/s3/foot-reel-clips`.

#### 4. Storage and table clients

**File**: `src/worker/clips/storage.ts`, `src/worker/clips/table.ts` (new)

**Intent**: One place that signs links and one that talks to the table, both used by the check below and by Phase 2.

**Contract**: `storage.ts` builds the object key, signs a PUT that is tied to the key and `Content-Type: video/mp4` (`signQuery` and `allHeaders`),
signs a GET, and wraps `head` and `delete` of the binding. `table.ts` has its own client with the secret key and no user session, never the login
client. Every call has the 10-second limit through `withTimeout`; any failure is `storage_unavailable`.

#### 5. Storage check

**File**: `src/worker/routes/storage-check.ts` (new), `src/worker/index.ts`

**Intent**: Let the deploy prove that the keys, the bucket and the table are right, which the container cannot do.

**Contract**: `POST /api/storage-check` behind `requireUser()`, open to any role because the smoke test logs in as a footballer. It signs a PUT with the
same function the clips use, sends a few bytes to `checks/<random id>.mp4`, finds them through the binding, deletes them, and reads one row of
`clips`. Then it proves that the table can be written without storing anything: inserting a row with a random, non-existent footballer ID must fail
with `23503`, and deleting by a random clip ID must succeed. Any other outcome is `clips_table`. Answers 200 `{status: "ok"}`, or 503 `{error: "storage_unavailable", failed}` with `failed` one of `r2_keys`, `r2_bucket`, `clips_table`.
It returns no data, address or link, and deletes its object also when a later step fails.

#### 6. Smoke test

**File**: `.github/workflows/deploy.yml`

**Intent**: Run the check after each deploy, and test the CORS policy, which only a browser's request meets.

**Contract**: While logged in as the test footballer, the storage check must answer 200; on failure print only `failed`. Its `curl` gets
60 seconds instead of 10, so a step that hangs can still be named. Separately, an unsigned
`OPTIONS` to `https://$CLOUDFLARE_ACCOUNT_ID.eu.r2.cloudflarestorage.com/foot-reel-clips/check` with `Origin` set to the live address, method `PUT` and
header `content-type` must succeed and name that origin in `access-control-allow-origin`. Existing retries apply. If pushing the workflow file is refused,
give the user the change to make in GitHub's web editor.

#### 7. Fakes and documentation

**File**: `test/fake-tables.ts`, `test/fake-r2.ts` (new), `test/fake-auth-server.ts`, `README.md`, `CLAUDE.md`

**Intent**: Tests and local work without accounts.

**Contract**: `fake-tables.ts` answers the part of Supabase's table API that `clips` uses: filters, order, ranges, insert, delete, code `23505` for both
unique rules and `23503` for an unknown footballer. It refuses requests without the secret key, returns at most 1000 rows, and has switchable faults like
`fake-auth.ts`. `fake-r2.ts` is an in-memory `head`, `put` and `delete`. The fake server serves both Auth and tables. README describes local setup, the
bucket, the three secrets and the SQL file; `CLAUDE.md` gains `sql/` in the layout.

### Success Criteria:

#### Automated Verification:

- Clean install passes and `npm audit` reports 0 vulnerabilities: `npm ci && npm audit`
- Tests cover the storage check: success, each value of `failed`, 401 without a cookie, and its object deleted in every case, and a table that can be read but not written reported as `clips_table`: `npm test`
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- With `npm run dev` and the fake server, the storage check answers 200 against local R2
- The deploy run succeeds and its smoke test passes the storage check on the real R2 and table
- The smoke test's preflight request to R2 is accepted for the live address

#### Manual Verification:

- The bucket `foot-reel-clips` exists with the EU jurisdiction, public access off and the CORS policy
- The three R2 secrets are saved on the Worker `foot-reel`
- The SQL returned one row with `rls` true and `open_grants` 0

**Implementation Note**: The manual rows are the user's setup and come before the push. If the smoke test names a failed part, tell the
user which setup step to correct. After it passes, go on to Phase 2.

---

## Phase 2: Clips API

### Overview

The five routes of the API contract, test-first.

### Changes Required:

#### 1. Footballer check

**File**: `src/worker/accounts/footballers.ts`

**Intent**: Never give a link for an administrator's or an unknown ID.

**Contract**: A new exported function that answers whether an ID belongs to a footballer, or `auth_unavailable`. `setFootballerPassword` uses the same
rule. Only `POST /uploads` needs it: the other routes find nothing for an ID that never had a link.

#### 2. Rules for clips

**File**: `src/worker/clips/clips.ts` (new)

**Intent**: Prepare, confirm, list, link and delete, on top of the two clients from Phase 1.

**Contract**: Follows "Rules" and "Critical Implementation Details".

- Prepare: checks the input (`sha256` is 64 lower-case hex characters), the footballer and an existing copy, then returns a new random ID and a link. It writes nothing.
- Confirm: `batchId` must be a UUID. Takes the size from `head()`, never from the browser. No object is `not_uploaded`. A size of 0 or above the limit deletes the object and is `file_rejected`.
  Repeating a successful confirmation gives the same 200.
- List: newest batch first, then by name in Polish order with numbers compared as numbers; reads all pages before sorting.
- Link and delete: find the clip by clip ID **and** footballer ID.

#### 3. Routes

**File**: `src/worker/routes/admin-clips.ts` (new), `src/worker/index.ts`

**Intent**: Expose the rules as in the API contract.

**Contract**: Mounted under the existing administrator's guard. Input is checked the way `newFootballer` does in `admin-footballers.ts:20`; unknown fields are ignored.

### Success Criteria:

#### Automated Verification:

- Tests cover every row of the API contract, and 401 and 403 for each route with no call to the table or R2: `npm test`
- Tests confirm that preparing writes no row, and that a clip appears in the list only after confirmation
- Tests confirm that a repeated confirmation answers 200, keeps one row and keeps the file
- Tests confirm that the same content under another name is `duplicate` when preparing and when confirming, and that the second object is deleted
- Tests confirm that two different files with the same name are both kept, and that the same file can go to two footballers
- Tests confirm the limits: 104,857,600 bytes pass, one byte more and an empty file do not, by the declared and by the real size
- Tests confirm that a link or deletion with another footballer's ID finds nothing and changes nothing
- Tests confirm that when deleting the row fails after the object is gone, the clip stays listed and a second deletion succeeds
- Tests confirm that clips of one batch are listed by name whatever order they were confirmed in, and the newest batch comes first
- Tests confirm that the pool lists more than 1000 clips, and that an R2 or table call that never answers gives 503 within 11 seconds
- Tests confirm that no log line contains a key, a link or a file name
- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The deploy run for the push succeeds

**Implementation Note**: This phase has no manual checks. Go on to Phase 3.

---

## Phase 3: Pool Screen

### Overview

The administrator opens a footballer's pool, uploads, watches and deletes.

### Changes Required:

#### 1. Opening a pool

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/FootballerClips.tsx` (new)

**Intent**: Give each footballer a view of their own, and make it clear whose pool is open.

**Contract**: Each entry of the list gets a "Klipy" button next to "Ustaw nowe hasło". The view has the footballer's name as its heading, "Wróć do listy",
the upload area and the clips with name, size, date, "Obejrzyj" and "Usuń". States: loading, empty, failed with a retry. A 401 or 403 leaves the screen
through the existing `refused` function (`AdminScreen.tsx:30`).

#### 2. Upload

**File**: `src/react-app/lib/upload.ts`, `src/react-app/lib/upload.test.ts` (new), `vitest.config.ts`, `src/react-app/screens/admin/` (new component)

**Intent**: Many files at once, with a clear result for each.

**Contract**: The queue in `upload.ts` knows neither React nor the network: hashing, the API calls, the PUT and the pauses are passed in, so it is built
test-first in Node. Vitest also includes `src/react-app/lib/**/*.test.ts`. If `tsc -b` needs the test excluded from the app's types, add it to
`tsconfig.node.json` rather than leaving it unchecked.

The file picker accepts many `.mp4` files. More than 100 selected: nothing is sent and a message says how many were selected. Files of a wrong type
or size are listed with the reason and the rest go on. Three files are in progress at a time, each going through all four steps; hashing is
one file at a time so memory holds one clip. The PUT uses `XMLHttpRequest` for progress and always sends `Content-Type: video/mp4`. A link is requested just
before its file, so none expires while waiting. A PUT with no progress and no answer for 60 seconds is aborted and counts as failed.

Each file shows one of: waiting, percent sent, added, skipped as already in the pool, failed. A summary counts added, skipped and failed. "Ponów nieudane" runs the failed
ones again from the start. A confirmation with no clear answer (`isUnclear`) is repeated up to 3 times with short pauses before the file counts as
failed. The list reloads when the batch ends.

Closing the tab during an upload triggers the browser's own warning. "Wróć do listy" during an upload asks first. Leaving the view for any reason stops the remaining files.

#### 3. Preview and deletion

**File**: `src/react-app/screens/admin/` (new components)

**Intent**: See what a clip is before removing it for good.

**Contract**: "Obejrzyj" asks for a link and plays it in a dialog, `<video controls playsinline>`, sized so that a vertical clip fits a phone's screen. If it cannot play, the dialog says so.
"Usuń" asks for confirmation with the clip's name and the footballer's name, and says that it cannot be undone. An unclear answer invites the administrator to try again, which is safe.

#### 4. Documentation

**File**: `README.md`

**Intent**: The team knows how the pool behaves.

**Contract**: A short "Clips" section: accepted files, skipped repeats, permanent deletion, the open tab, and that an account with clips cannot be deleted in Supabase.
Also that a file sent but never confirmed can remain in R2, unseen by the app, so removing everything about a footballer includes deleting their folder
`footballers/<footballer id>/` in the bucket.

### Success Criteria:

#### Automated Verification:

- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- Tests cover the upload queue: at most three files at a time and one hash at a time, skipping, an unclear confirmation repeated up to 3 times, repeating only the failed files in their batch, a stalled file, and stopping: `npm test`
- With `npm run dev`, the fake server and local R2, a scripted Chromium run uploads 40 generated files at once and all 40 appear in the pool
- In the same run, selecting the 40 files plus one new one adds only the new one and shows 40 as skipped
- In the same run, a cut connection marks files as failed and "Ponów nieudane" completes them, without repeats in the pool
- In the same run, 101 files, a `.mov` file and a file above the limit each show their message
- In the same run, a generated 1080x1920 clip plays in the preview, and a deleted clip disappears from the list and from local R2
- In the same run, a 401 during an upload returns to the login screen
- Screenshots at 1280 px and 390 px show no horizontal scrolling and no covered button, also during an upload
- The deploy run for the push succeeds

#### Manual Verification:

- On the live address, the administrator uploads several real clips from the engine and all appear in the pool
- A real clip plays in the preview on a computer and on a phone
- Selecting the same clips again skips them
- A clip deleted on the live address disappears from the pool and from the bucket

**Implementation Note**: The scripted run is a one-off check, not a committed test suite. Generate its files; never commit real clips. After the deploy, attach
the screenshots and finish. List the manual rows as not checked, above all the upload of real clips from a browser to the real R2.

---

## Testing Strategy

### Unit Tests:

- The upload queue in the browser code, with its steps passed in.
- Input checks, object keys, signed links (lifetime, signed headers, path), order of the list.

### Integration Tests:

- The Hono app through `app.request()` with fake Auth, tables and R2: every row of the API contract, repeated and competing confirmations, faults between two steps.
- After each deploy, the storage check and the preflight on the real services.

The fakes and local R2 are not the real services. Local R2 answers every origin, so only the smoke test's preflight can show a wrong CORS policy. What stays unproven until a
person tries it is a large real clip sent by a real browser to the real R2.

### Manual Testing Steps:

1. Log in as the administrator on the live address, open the test footballer and upload 5-10 real clips.
2. Watch one on a computer and one on a phone.
3. Select the same files again, then delete one clip.

## Performance Considerations

Forty clips of 8 MB are 320 MB, about 2 minutes at 20 Mbit/s; the line is the limit, not the app. Each file costs two API calls. An hour-long upload renews the session on its own,
with several requests at once, which Supabase allows for a short time.

## Migration Notes

There is no data to migrate. The SQL runs before the code that needs it. Rolling back the Worker leaves files and rows untouched; the bucket and secrets must stay while the
configuration names them. To replace leaked keys, create a new token, save its two values on the Worker, then delete the old token.

Costs: R2 gives 10 GB a month free, shared with the user's other project; 50 GB would cost about $0.74 a month.

## References

- Related research: `context/changes/clip-upload/research.md`
- Roadmap item: `context/foundation/roadmap.md`, S-02
- Requirements: `context/foundation/prd.md`, FR-002, Guardrails
- Similar implementation: `src/worker/routes/admin-footballers.ts:35`, `src/worker/accounts/footballers.ts:81`
- Smoke test to extend: `.github/workflows/deploy.yml`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Setup, Bindings and Live Check

#### Automated

- [x] 1.1 Clean install passes and `npm audit` reports 0 vulnerabilities: `npm ci && npm audit` — 234d05b
- [x] 1.2 Tests cover the storage check: success, each value of `failed`, 401 without a cookie, and its object deleted in every case, and a table that can be read but not written reported as `clips_table`: `npm test` — 234d05b
- [x] 1.3 Types, build, dry run and lint pass: `npm run check && npm run lint` — 234d05b
- [x] 1.4 With `npm run dev` and the fake server, the storage check answers 200 against local R2 — 234d05b
- [x] 1.5 The deploy run succeeds and its smoke test passes the storage check on the real R2 and table — 234d05b
- [x] 1.6 The smoke test's preflight request to R2 is accepted for the live address — 234d05b

#### Manual

- [x] 1.7 The bucket `foot-reel-clips` exists with the EU jurisdiction, public access off and the CORS policy — 234d05b
- [x] 1.8 The three R2 secrets are saved on the Worker `foot-reel` — 234d05b
- [ ] 1.9 The SQL returned one row with `rls` true and `open_grants` 0

### Phase 2: Clips API

#### Automated

- [x] 2.1 Tests cover every row of the API contract, and 401 and 403 for each route with no call to the table or R2: `npm test` — cb63128
- [x] 2.2 Tests confirm that preparing writes no row, and that a clip appears in the list only after confirmation — cb63128
- [x] 2.3 Tests confirm that a repeated confirmation answers 200, keeps one row and keeps the file — cb63128
- [x] 2.4 Tests confirm that the same content under another name is `duplicate` when preparing and when confirming, and that the second object is deleted — cb63128
- [x] 2.5 Tests confirm that two different files with the same name are both kept, and that the same file can go to two footballers — cb63128
- [x] 2.6 Tests confirm the limits: 104,857,600 bytes pass, one byte more and an empty file do not, by the declared and by the real size — cb63128
- [x] 2.7 Tests confirm that a link or deletion with another footballer's ID finds nothing and changes nothing — cb63128
- [x] 2.8 Tests confirm that when deleting the row fails after the object is gone, the clip stays listed and a second deletion succeeds — cb63128
- [x] 2.9 Tests confirm that clips of one batch are listed by name whatever order they were confirmed in, and the newest batch comes first — cb63128
- [x] 2.10 Tests confirm that the pool lists more than 1000 clips, and that an R2 or table call that never answers gives 503 within 11 seconds — cb63128
- [x] 2.11 Tests confirm that no log line contains a key, a link or a file name — cb63128
- [x] 2.12 Types, build, dry run and lint pass: `npm run check && npm run lint` — cb63128
- [x] 2.13 The deploy run for the push succeeds — cae7bcd

### Phase 3: Pool Screen

#### Automated

- [x] 3.1 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 412d45e
- [x] 3.2 Tests cover the upload queue: at most three files at a time and one hash at a time, skipping, an unclear confirmation repeated up to 3 times, repeating only the failed files in their batch, a stalled file, and stopping: `npm test` — 412d45e
- [x] 3.3 With `npm run dev`, the fake server and local R2, a scripted Chromium run uploads 40 generated files at once and all 40 appear in the pool — 412d45e
- [x] 3.4 In the same run, selecting the 40 files plus one new one adds only the new one and shows 40 as skipped — 412d45e
- [x] 3.5 In the same run, a cut connection marks files as failed and "Ponów nieudane" completes them, without repeats in the pool — 412d45e
- [x] 3.6 In the same run, 101 files, a `.mov` file and a file above the limit each show their message — 412d45e
- [x] 3.7 In the same run, a generated 1080x1920 clip plays in the preview, and a deleted clip disappears from the list and from local R2 — 412d45e
- [x] 3.8 In the same run, a 401 during an upload returns to the login screen — 412d45e
- [x] 3.9 Screenshots at 1280 px and 390 px show no horizontal scrolling and no covered button, also during an upload — 412d45e
- [x] 3.10 The deploy run for the push succeeds — cae7bcd

#### Manual

- [ ] 3.11 On the live address, the administrator uploads several real clips from the engine and all appear in the pool
- [ ] 3.12 A real clip plays in the preview on a computer and on a phone
- [ ] 3.13 Selecting the same clips again skips them
- [ ] 3.14 A clip deleted on the live address disappears from the pool and from the bucket
