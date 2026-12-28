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
URL and a secret key. Run the tests with `npm test`.

### Without Supabase

A fake Auth server stands in for the real one, with the accounts `admin@example.com` /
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
list. If you set a new password for it, update the repository secret `SMOKE_PASSWORD`.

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
