# First Deploy Implementation Plan

## Overview

Put the existing skeleton on a public HTTPS address on Cloudflare Workers and make every code push
to `main` deploy it through GitHub Actions. Vulnerable dependencies are updated first, and one
routing line is fixed so API addresses work when opened in a browser.

## Current State Analysis

- One Worker, `foot-reel`, serves the React app and the Hono API (`wrangler.json:3`, `:11-14`). It
  has no bindings and has never been deployed. `npm run check` ends with a deploy dry run.
- `npm audit` lists 20 findings (2 critical, 9 high, 9 moderate). The update to clear them was
  tested in a scratch copy with no source changes (`research.md`, section 2).
- There is no workflow, no pinned Node version and no test runner.
- `main` is not protected and chain steps push straight to it, so the workflow is the only gate.
- The Cloudflare account also holds an old, unused project that must stay untouched.
- The GitHub repository is public.

## Desired End State

`https://foot-reel.<account subdomain>.workers.dev` shows the skeleton with "API: ok" on a real
iPhone and a real Android phone. A code push to `main` that passes lint, types and build is live
without anyone deploying by hand; a push that fails any of them is not. A push that changes only
documents does not deploy. `npm audit` reports 0 vulnerabilities. The old project is unchanged.

### Key Discoveries:

- `npm run check` type-checks, builds and dry-runs (`package.json`); `npm run deploy` does not
  build. Vite writes `dist/foot_reel/wrangler.json` and `.wrangler/deploy/config.json`, which
  Wrangler follows, so checking and deploying belong in the same job.
- `wrangler` 4.177.0 needs Node >= 22.19.0. Everything was tested on 22.24.0.
- Wrangler deploys to whichever Worker has the configured name, so an existing `foot-reel` on the
  account would be overwritten.
- With `WRANGLER_OUTPUT_FILE_PATH` set, Wrangler writes one JSON object per line; the entry with
  `type: "deploy"` carries the deployed addresses in `targets` (read in the 4.177.0 package).
- A browser opening `/api/health` directly gets the React page, not the API. Tested fix:
  `"run_worker_first": ["/api/*"]` (`research.md`, section 3).

## What We're NOT Doing

- No custom domain, preview deployments, staging environment or branch protection.
- No R2 bucket, Supabase, login or other bindings (S-01, S-02).
- No major upgrades (Hono 5, Vite 8, Cloudflare Vite plugin 2) and no move to the `cf` CLI.
- No test runner and no E2E setup.
- No token limited to one Worker. The user chose the template token, knowing it can also reach the
  old project.
- No change to the old project: its Worker, files and container stay as they are.

## Implementation Approach

Change one thing at a time so that a failure has one possible cause: first the dependencies,
checked locally; then the workflow with the first deploy; then the routing fix, whose visible effect
on the live address proves that a later push redeploys.

The workflow calls the repository's own npm scripts with the locked Wrangler, with no third-party
deploy action, because the token can write to every Worker and R2 bucket on the account.

No phase has logic to drive test-first, so all three go through `/10x-implement`.

## Critical Implementation Details

- **State sequencing**: the user's checks and both GitHub secrets (Phase 2, change 1) come before
  the workflow file is pushed, because that push itself starts the first deploy.
- **Debug & observability**: the repository and its Actions logs are public. Never print, commit or
  ask for the token or the account ID in the thread; the user enters both directly in GitHub. Do not
  write account billing or usage details into the repository.

## Phase 1: Dependencies and Node Version

### Overview

Clear the known vulnerabilities and fix the Node version used locally and in CI.

### Changes Required:

#### 1. Dependencies

**File**: `package.json`, `package-lock.json`

**Intent**: Apply the update set tested in research, then a plain audit fix.

**Contract**: Exact versions `hono` 4.13.28, `vite` 7.3.8, `@cloudflare/vite-plugin` 1.72.4,
`wrangler` 4.177.0, `typescript-eslint` 8.77.0, installed with `npm i -E`. Then `npm audit fix`
without `--force`. The Vite plugin and Wrangler move together.

If a new advisory has appeared since research, take the smallest non-major fix. If only a major
version fixes it, stop and ask the user.

#### 2. Worker binding types

**File**: `worker-configuration.d.ts`

**Intent**: Regenerate the types, which go out of date with the new Wrangler.

**Contract**: Output of `npm run cf-typegen`; not edited by hand.

#### 3. Node version

**File**: `.nvmrc` (new)

**Intent**: One place that states the Node version, read by CI and by local version managers.

**Contract**: The single line `22.24.0`.

### Success Criteria:

#### Automated Verification:

- Clean install from the lockfile succeeds: `npm ci`
- No known vulnerabilities: `npm audit`
- Generated types are current: `npx wrangler types --check`
- Types, build and dry run pass: `npm run check`
- Lint passes: `npm run lint`
- Local API answers: with `npm run dev` running, `curl http://localhost:5173/api/health` returns `{"status":"ok"}`

**Implementation Note**: This phase has no manual checks. Commit and push it, then go on to Phase 2.

---

## Phase 2: Automatic Deploy and First Deploy

### Overview

Prepare access, add the workflow and get the first version live.

### Changes Required:

#### 1. Access, done by the user

**File**: none (Cloudflare dashboard and GitHub repository settings)

**Intent**: Make sure the first deploy cannot overwrite anything, and give GitHub what it needs.
Give the user these steps with direct links and wait for confirmation of each.

**Contract**:

1. Cloudflare, Workers & Pages: no Worker named `foot-reel` is on the list, and the account has a
   `workers.dev` subdomain. If the name is taken, stop and agree a new name before going on.
   The user also confirms that the subdomain may be public: it is part of the live address and
   appears in the public Actions logs. If not, stop and agree what to do; do not simply change it,
   because the old project's address may use it.
2. Cloudflare, Account API tokens: create a token from the "Edit Cloudflare Workers" template,
   limited to this one account. This needs the Super Administrator role or token provisioning
   rights. The template's "Workers Routes" permission is scoped to a domain; remove it, since this
   Worker uses no routes and the account has no domain.
3. GitHub, repository settings, Actions: Actions are enabled.
4. GitHub, repository Actions secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

#### 2. Deploy workflow

**File**: `.github/workflows/deploy.yml` (new)

**Intent**: Check and deploy every code push to `main`, then confirm that the live API answers.

**Contract**:

- Triggers: `push` to `main` with `paths-ignore` of `context/**`, `.claude/**` and `**/*.md`; and
  `workflow_dispatch` for a manual run, which skips deploying unless the ref is `main`.
  No `pull_request` or `pull_request_target`.
- `permissions: contents: read`. A `concurrency` group for production without
  `cancel-in-progress`, so a running deploy finishes. A job timeout of 10 minutes.
- One job on `ubuntu-latest`: `actions/checkout@v7`, `actions/setup-node@v7` with
  `node-version-file: .nvmrc` and the npm cache, then `npm ci`, `npm run lint`, `npm run check`,
  `npm run deploy`, smoke test. Any failing step stops the job.
- The two secrets are environment variables of the deploy step only, not of the job.
- Smoke test: read the address from the `deploy` entry's `targets` in Wrangler's output file (it can
  be a bare hostname, so add `https://` when the scheme is missing), then request `/api/health` with retries for about a minute (a new address can take a moment) and
  require `status` to equal `ok`. Also request `/` and require 200 and HTML, so a broken page does
  not end green. A missing address is a failure, not a skip. Write the address to the job summary.

If the push of a file under `.github/workflows/` is refused, give the user the file to add
through GitHub's web editor on `main`.

#### 3. If the first deploy fails

**File**: none

**Intent**: Keep the response to a failed first deploy predictable.

**Contract**: Read the failing step's log. A permission or authentication error means correcting the
token or the secret and re-running the failed job; it is not a reason to change the code. A failed
smoke test leaves the new version live, because the check runs after the deploy. If the thread
cannot download run logs, the user reads the failing step (and check 2.3) in GitHub.

### Success Criteria:

#### Automated Verification:

- The workflow run for the push concludes with `success`, including the smoke test: `gh api repos/Sosek1/foot-reel-web-app/actions/runs`
- A push that changes only files under `context/` starts no new run
- The run's log shows both secrets only as `***`

#### Manual Verification:

- Before the first deploy, no Worker named `foot-reel` existed on the account
- Both secrets are saved in GitHub and the token is limited to this one account
- The live address opens in a browser and shows "API: ok"
- The old project is still on the account's Worker list, with no new deployment
- Opening `/api/health` on the live address in a browser shows the page, not JSON (the state before Phase 3)

**Implementation Note**: After the automated checks pass, stop and wait for the user to confirm the
manual ones before Phase 3. The push that records this phase's progress changes only `context/`, so
it is also the check that documents do not deploy.

---

## Phase 3: API Addresses, Redeploy and Phones

### Overview

Fix opening API addresses in a browser. Pushing that fix is the proof of redeploy: the live
behaviour has to change without a manual deploy.

### Changes Required:

#### 1. Worker-first routing for the API

**File**: `wrangler.json`

**Intent**: Send every `/api/*` request to the API, also when a person opens the address directly.
Login links in S-01 may depend on this.

**Contract**: `"run_worker_first": ["/api/*"]` under `assets`. All other paths keep serving the app.
The state before the push is manual check 2.8.

#### 2. Smoke test of the routing

**File**: `.github/workflows/deploy.yml`

**Intent**: Check the routing on the live address from GitHub, because the thread's container cannot
reach `workers.dev`, and repeat it on every later deploy.

**Contract**: The smoke test gains three requests with header `Sec-Fetch-Mode: navigate`:
`/api/health` returns 200 and JSON, `/api/nope` returns 404, `/some/page` returns 200 and HTML. Same
retries as the existing requests, since the previous version can answer for a moment. Pushed in the
same commit as change 1.

#### 3. Documentation

**File**: `README.md`, `CLAUDE.md`

**Intent**: Tell people and agents that a push to `main` now goes to production, and how to undo it.

**Contract**: README gets a short "Deployment" section: what triggers a deploy and what does not,
where to see runs, how to run it by hand, the names of the two secrets, and how to undo: roll back
to the previous version in the Cloudflare dashboard at once, then revert the commit on `main`
(otherwise the next push brings the fault back). In `CLAUDE.md`, "Commands" replaces the manual
deploy line with the automatic one. `CLAUDE.md` also gets one rule: a phase pushed to `main` must be
safe to be live, with unfinished features unreachable; reconsider a preview or staging address when
planning S-04, the first slice the real footballer uses. No values of secrets, no account details.

### Success Criteria:

#### Automated Verification:

- Types, build, dry run and lint pass: `npm run check && npm run lint`
- The push of the fix starts a run that concludes with `success`
- The run's smoke test confirms `/api/health` with header `Sec-Fetch-Mode: navigate` returns JSON
- The run's smoke test confirms `/api/nope` with the same header returns 404
- The run's smoke test confirms `/some/page` with the same header returns 200 and HTML

#### Manual Verification:

- On a real iPhone, the live address loads and shows "API: ok", and "Check again" works
- On a real Android phone, the live address loads and shows "API: ok", and "Check again" works
- The user has found the previous version and its rollback option in the Cloudflare dashboard, without using it

**Implementation Note**: The container's network refuses `*.workers.dev`, so the live checks count
through the workflow run: a successful run whose smoke test contains the three requests proves
3.3-3.5. Then stop and wait for the user to confirm the manual checks.

---

## Testing Strategy

### Unit Tests:

- None. The change adds no logic and the project has no test runner yet.

### Integration Tests:

- The workflow's own smoke test after every deploy: `/api/health` and `/`, plus the routing from Phase 3.

### Manual Testing Steps:

1. Open the live address on a computer and see "API: ok".
2. Repeat on an iPhone and an Android phone, over mobile data, and tap "Check again".
3. Open `/api/health` directly on a phone after Phase 3 and see the API's answer, not the page.
4. Check that the old project is still on the Cloudflare Worker list, unchanged.

## Performance Considerations

None. The skeleton makes one API call per page load.

## Migration Notes

There is no data. Undoing a deploy means rolling back in the Cloudflare dashboard and then
reverting the commit. If the token leaks, delete it in Cloudflare first, then create a new one and
replace the GitHub secret; it can write to every Worker and R2 bucket on the account.

## References

- Related research: `context/changes/first-deploy/research.md`
- Roadmap item: `context/foundation/roadmap.md`, F-01
- Stack choice: `context/foundation/tech-stack.md`
- Audit baseline: `context/changes/bootstrap-verification/verification.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Dependencies and Node Version

#### Automated

- [x] 1.1 Clean install from the lockfile succeeds: `npm ci` — 59c6e46
- [x] 1.2 No known vulnerabilities: `npm audit` — 59c6e46
- [x] 1.3 Generated types are current: `npx wrangler types --check` — 59c6e46
- [x] 1.4 Types, build and dry run pass: `npm run check` — 59c6e46
- [x] 1.5 Lint passes: `npm run lint` — 59c6e46
- [x] 1.6 Local API answers: with `npm run dev` running, `curl http://localhost:5173/api/health` returns `{"status":"ok"}` — 59c6e46

### Phase 2: Automatic Deploy and First Deploy

#### Automated

- [x] 2.1 The workflow run for the push concludes with `success`, including the smoke test: `gh api repos/Sosek1/foot-reel-web-app/actions/runs` — a424a54
- [x] 2.2 A push that changes only files under `context/` starts no new run — a424a54
- [x] 2.3 The run's log shows both secrets only as `***` — a424a54

#### Manual

- [x] 2.4 Before the first deploy, no Worker named `foot-reel` existed on the account — a424a54
- [x] 2.5 Both secrets are saved in GitHub and the token is limited to this one account — a424a54
- [x] 2.6 The live address opens in a browser and shows "API: ok" — a424a54
- [x] 2.7 The old project is still on the account's Worker list, with no new deployment — a424a54
- [x] 2.8 Opening `/api/health` on the live address in a browser shows the page, not JSON (the state before Phase 3) — a424a54

### Phase 3: API Addresses, Redeploy and Phones

#### Automated

- [x] 3.1 Types, build, dry run and lint pass: `npm run check && npm run lint` — 578886b
- [x] 3.2 The push of the fix starts a run that concludes with `success` — 578886b
- [x] 3.3 The run's smoke test confirms `/api/health` with header `Sec-Fetch-Mode: navigate` returns JSON — 578886b
- [x] 3.4 The run's smoke test confirms `/api/nope` with the same header returns 404 — 578886b
- [x] 3.5 The run's smoke test confirms `/some/page` with the same header returns 200 and HTML — 578886b

#### Manual

- [x] 3.6 On a real iPhone, the live address loads and shows "API: ok", and "Check again" works — 578886b
- [x] 3.7 On a real Android phone, the live address loads and shows "API: ok", and "Check again" works — 578886b
- [x] 3.8 The user has found the previous version and its rollback option in the Cloudflare dashboard, without using it — 578886b
