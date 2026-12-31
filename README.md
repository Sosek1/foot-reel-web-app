# foot-reel-web-app

Web application for presenting cut football clips and assembled reels, together with the API that
exposes the montage engine. The engine itself is developed in
[ai-reel-montage](https://github.com/Sosek1/ai-reel-montage).

## Development

```bash
npm ci
npm run dev
```

The app and the API run on http://localhost:5173.

Login needs Supabase. Copy `.dev.vars.example` to `.dev.vars` (ignored by git) and fill in the project
URL and a secret key. The `R2_*` values in the example point at the local bucket; keep them as they
are. Run the tests with `npm test`.

### Without Supabase

A fake server stands in for Supabase Auth and the tables, with the accounts `admin@example.com` /
`admin-password` and `footballer@example.com` / `footballer-password`:

```bash
node test/fake-auth-server.ts
```

Point `.dev.vars` at it, then run `npm run dev` in a second terminal:

```
SUPABASE_URL="http://127.0.0.1:54321"
SUPABASE_SECRET_KEY="sb_secret_fake"
```

## Accounts

Nobody registers on their own. There are two roles.

- **Footballers** are added by an administrator on the "Piłkarze" screen. The app shows a generated
  password once. A forgotten password is replaced there with "Ustaw nowe hasło". That ends the
  footballer's sessions, although a phone already logged in keeps access for up to an hour.
  A footballer who knows their password can change it in their profile. That needs the current
  password and ends their other sessions, with the same hour of access left.
- **Administrators** are added in the Supabase dashboard: Authentication, Users, Add user with
  "Auto Confirm User" on, then this in the SQL editor, which must return exactly one row:

  ```sql
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', 'admin', 'name', 'NAME')
  where email = 'EMAIL'
  returning email, raw_app_meta_data;
  ```

One footballer account exists only for the deploy's smoke test, which logs in as it. It shows in the
list. If you set a new password for it, or change it in the app, update the repository secret
`SMOKE_PASSWORD`.

## Clips

An administrator chooses a footballer on "Wyślij klipy" and adds many files, straight from the
browser to R2. The footballer sees them only after "Wyślij", all at once.

- Accepted: `.mp4` files of up to 100 MB, at most 100 on the list.
- A file whose content is already in that footballer's pool is skipped, whatever its name.
- Each clip gets a small picture, made by the browser during the upload. When one cannot be made
  or sent, the clip is sent anyway and counted under "Bez miniatury". Choosing the same file again
  adds the missing picture; a clip without one shows a plain tile.
- A file removed from the list before sending is deleted from R2. A clip that already reached the
  footballer stays, also when the answer about it was lost: delete it on the footballer's page.
- Deleting a clip is permanent: the file, its picture and its row are removed.
- The upload lives in the open tab, and goes on while other parts of the panel are open. Closing
  the page before "Wyślij" means uploading again. The browser asks first, except on an iPhone.
- A file left behind by a closed page can remain in R2, unseen by the app. To remove everything
  about a footballer, also delete their folder `footballers/<footballer id>/` in the bucket.
- An account cannot be deleted in Supabase while it has clips or orders. The app does not delete
  orders, nor clips that are in one. First remove the reels of that footballer's orders, then delete
  their rows of `orders` in Supabase's dashboard, then the clips in the app, then the account.

A footballer sees their own clips one at a time on a dark full screen: swipe up for the next, down
for the previous.

- Order: as in the administrator's list, the newest batch first.
- A visit starts at the first clip that is new since "Oglądaj" was last tapped, otherwise where the
  footballer stopped. Only that phone remembers this.
- Clips start muted. The sound button applies until the page is closed.
- The bin removes a clip at once, while watching or in the preview opened while picking. "Cofnij" in
  its place brings it back, until the list is taken in anew. A sent order keeps the clip, and the
  administrator sees it in the pool as removed.
- Links to clips last one hour; the app fetches new ones by itself.
- A saved clip is a row on the server, so it is there on another phone too.
- An order is one reel: the clips picked and optional notes of up to 1000 characters. It cannot be
  changed or cancelled in the app; the Worker's database key can only add and read orders. Sending
  leaves the clips saved, and they are marked as already in a reel.
- A clip that was sent cannot be deleted by an administrator.
- "Rolki" lists what is saved and what was sent. A sent order is "W montażu" until it has a reel,
  then it is under "Gotowe". The reel plays at the top of its order, muted and repeating, and on the
  full screen with sound after a tap. Web addresses in the notes are links there.
- Under the reel the footballer saves or shares it. The file is the uploaded one, named
  `rolka-<day of the order>.mp4`.
  - iPhone and iPad: one button, "Zapisz lub udostępnij". The film gets to Photos through the share
    window; a plain download would land in Files.
  - Android and other devices that can share files: "Udostępnij" and "Pobierz rolkę". A downloaded
    film shows in the gallery, in the "Download" album.
  - Browsers that cannot share files: "Pobierz rolkę".
  - Outside iPhone and iPad a reel above 50 MB can be downloaded but not shared from the page.
- Kept only on the phone: where watching stopped, taps on the bookmark that the server has not
  confirmed yet, and the picks and notes of an order that was not sent.
- A clip that an administrator deletes leaves an open phone only at the next welcome or start from
  the beginning.

## Orders

The footballers list shows who waits for a reel, those first. A footballer's page has the orders
that wait under "Zamówienia", the orders with a reel under "Rolki" and their clips under "Klipy". An
order opens over the page and shows its notes and its clips. A picture opens the clip, a click
on a file name copies it, and "Pobierz" saves the file under the name it was uploaded with.
Orders of an account that is no longer a footballer's are reached through the row "Nieznany piłkarz"
at the end of the list.

From 768 px the panel has a side column with every footballer, a path at the top and, on the list, a
table with search.

"Dodaj gotową rolkę" in an order takes one MP4 of up to 100 MB. It is watched first, beside the
footballer's name, and reaches the footballer only after "Wyślij"; a file that this browser cannot
play cannot be sent. A file can also be dropped on the reel's place, one at a
time, and goes through the same check. A finished reel plays there muted, and a click opens it with a
time bar. "Podmień rolkę" (in the top bar from 768 px) replaces the reel and "Usuń" removes it, also after the footballer has
seen it, and the old file is deleted. One reel is uploaded at a time. A page closed during an upload
can leave a file in R2 that the app does not see. An order waits while it has no reel; the state
follows from the reel alone. The list and a page's orders are fetched again when they are come back
to, when the upload of a reel moves on, when a removal is answered and when the browser tab is
returned to. An open order is fetched again on the last two as well. A reel added on another device
shows at the next of these. A page's clips are fetched again whenever its orders are, and also after
clips were sent and after a try at deleting one. A failed refresh keeps what is on the screen, with a
notice.

"Klipy" on a footballer's page has the filters "Wszystkie", "Nowe", "Zapisane" and "W rolkach". The
last three hold what the footballer's own filters of those names hold; a clip the footballer removed
is only under "Wszystkie", marked. A tile shows whether the clip is saved, in a reel or has a note,
and the preview shows the whole note, so the team sees what the footballer watched, saved and wrote.

## Storage

Clips are files in the R2 bucket `foot-reel-clips`; the `clips` table in Supabase says whose they are.
Saved clips are in `clip_marks`, watched ones in `clip_views`, notes on clips in `clip_notes` and sent orders in `orders`. Finished reels are in the same bucket,
under `footballers/<footballer id>/reels/<order id>/`, and the `reels` table says for which order
each one is.

- **Bucket**: created with the European Union jurisdiction (it cannot be changed later), public access
  off, and this CORS policy under Settings, with the live address:

  ```json
  [{ "AllowedOrigins": ["https://ADDRESS"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
  ```

  `PUT` is for uploads. `GET` lets the page read a finished reel, to hand it to the phone's share
  window.

- **Worker secrets**: `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` of an R2 account token with "Object
  Read & Write" on that bucket only, and `R2_S3_URL`, the bucket's S3 API address from its Settings
  (it ends in `/foot-reel-clips` and contains `.eu.`). To replace leaked keys, create a new token, save
  its two values on the Worker, then delete the old token.
- **Tables**: [`sql/001-clips.sql`](sql/001-clips.sql), then
  [`sql/002-marks-orders.sql`](sql/002-marks-orders.sql), then
  [`sql/003-reels.sql`](sql/003-reels.sql), then [`sql/004-clip-views.sql`](sql/004-clip-views.sql),
  then [`sql/005-clip-notes.sql`](sql/005-clip-notes.sql), then
  [`sql/006-clip-removal.sql`](sql/006-clip-removal.sql),
  each run once in Supabase's SQL editor. All must return `rls` true and `open_grants` 0, the second
  also `orders_grants` `INSERT, SELECT`, the third `reels_grants` `DELETE, INSERT, SELECT`, the fourth
  `views_grants` `INSERT, SELECT`, the fifth `notes_grants` `DELETE, INSERT, SELECT, UPDATE`, the sixth `clips_grants`
  `DELETE, INSERT, SELECT` and `clips_updates` `removed_at`.

After each deploy the smoke test calls `POST /api/storage-check`, which names the part that does not
work (`r2_keys`, `r2_bucket`, `r2_download`, `clips_table`, `marks_table`, `views_table`, `orders_table`, `reels_table`, `notes_table` or `clips_removal`), and checks that the CORS policy allows the live address to upload and to read.

## Deployment

A push to `main` deploys to production through GitHub Actions
([`deploy.yml`](.github/workflows/deploy.yml)): lint, tests, types and build run first, then the deploy and
a smoke test of the live address. A push that changes only `context/`, `.claude/` or Markdown files
does not deploy.

- Runs and their logs: the [Actions tab](https://github.com/Sosek1/foot-reel-web-app/actions). The
  run summary shows the live address.
- Run by hand: Actions, "Deploy", "Run workflow" on `main`.
- Repository secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and `SMOKE_EMAIL` and
  `SMOKE_PASSWORD` of a test footballer whom the smoke test logs in as.
- A failed smoke test leaves the new version live, because it runs after the deploy.

To undo a deploy, first roll back in the Cloudflare dashboard (Workers & Pages, `foot-reel`,
Deployments, the menu next to the previous version, Rollback). Then revert the commit on `main`,
otherwise the next push brings the fault back.

Work runs through the 10x chain: see `CLAUDE.md` and the skills in `.claude/skills/`.
