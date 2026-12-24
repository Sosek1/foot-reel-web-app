---
date: 2026-12-24T15:22:13+00:00
researcher: Claude (claude-opus-5-6)
git_commit: aed206c2e8b9a0b255499da6577c2b4393d481bd
branch: main
repository: Sosek1/foot-reel-web-app
topic: "First deploy of the skeleton to Cloudflare Workers, with redeploy on merge"
tags: [research, deploy, cloudflare-workers, github-actions, dependencies]
status: complete
last_updated: 2026-12-24
last_updated_by: Claude (claude-opus-5-6)
---

# Research: First deploy to Cloudflare Workers

## Research Question

What does it take to put the existing skeleton on a public HTTPS address, redeploy it when `main`
changes, and clear the vulnerable dependencies first, without touching the old project on the same
Cloudflare account (`change.md`, roadmap F-01)?

## Summary

1. **The skeleton is deployable as it is.** Build and `wrangler deploy --dry-run` pass. Nothing has
   been deployed and no account was contacted in this research.
2. **The dependency update is safe and small.** Five direct bumps plus `npm audit fix` took
   `npm audit` from 20 findings to 0 in a scratch copy, with no source changes, and types, lint,
   build and dry run passed. No major version change is needed.
3. **GitHub Actions fits the chosen flow** and is the only option examined here that visibly runs
   our own checks before deploying. It needs two repository secrets.
4. **Token scope is what protects the old project.** Cloudflare can now limit a token to a single
   Worker, but such a token cannot create the Worker. The first deploy therefore needs a wider
   permission than every later one.
5. **One config gap:** opening an `/api/...` address directly in a browser returns the React page,
   not the API. `run_worker_first: ["/api/*"]` fixes it (tested).
6. **Every chain step pushes to `main`**, so without a path filter each document commit deploys.

## Detailed Findings

### 1. What gets deployed

- One Worker named `foot-reel` with static assets and no bindings (`wrangler.json:3`, `:11-14`).
  Dry run after the update: 74.84 KiB upload, 19.15 KiB gzipped, 11 asset files.
- `vite build` writes `dist/foot_reel/wrangler.json`, and `.wrangler/deploy/config.json` redirects
  Wrangler to it. The deploy job must therefore build before `wrangler deploy`, in the same job or
  with both paths carried over. `npm run check` already builds (`package.json`, `check`).
- `package.json`'s `deploy` script does not build.
- Neither `workers_dev` nor routes are set. Wrangler's default is `workers_dev: true` when there are
  no routes [config], so the address will be `foot-reel.<account subdomain>.workers.dev` [workers-dev].
- Cloudflare recommends a route or custom domain over `workers.dev` for production [workers-dev].
  The account has no domain, so `workers.dev` is the available address for the first version.

### 2. Dependencies

Baseline: 2 critical, 9 high, 9 moderate (`bootstrap-verification/verification.md`).
Tested in a scratch copy on Node 22.24.0 / npm 10.9.9:

| Package | Now | Tested | Newest |
| --- | --- | --- | --- |
| `hono` | 4.11.1 | 4.13.28 | 5.0.5 |
| `vite` | ^7.0.0 (7.3.6 installed) | 7.3.8 | 8.4.6 |
| `@cloudflare/vite-plugin` | 1.52.1 | 1.72.4 | 2.2.3 |
| `wrangler` | 4.136.1 | 4.177.0 | 4.177.0 |
| `typescript-eslint` | 8.48.0 | 8.77.0 | 8.77.0 |

```sh
npm i -E hono@4.13.28 vite@7.3.8 @cloudflare/vite-plugin@1.72.4 wrangler@4.177.0 typescript-eslint@8.77.0
npm audit fix        # without --force
npm run cf-typegen   # the committed types are out of date for the new wrangler
```

- Result: `npm audit` reports 0 vulnerabilities, also after a clean `npm ci` from the new lockfile.
- `npm run check` exits 0, before and after regenerating types. `npm run lint` exits 0 with
  warnings (3 before regenerating types, none of them errors).
- `wrangler types --check` passes on the current `main` and fails after the update until
  `cf-typegen` runs. It is not part of `npm run check`.
- `@cloudflare/vite-plugin` 1.72.4 requires `wrangler ^4.176.1`; update the two together.
- `wrangler` 4.177.0 requires Node >= 22.19.0. The repository pins no Node version.
- Hono 5, Vite 8 and plugin 2 are major versions that were not tested. The audit does not need them.
- Of the vulnerable packages, `hono` is the one the Worker imports (`src/worker/index.ts:1`).
  `npm audit --omit=dev` also lists `cross-spawn`, `semver`, `source-map-js`, `undici` and `zod`.
  Neither the Worker nor the React source imports them directly.
- Wrangler now prints a banner recommending the new `cf` CLI. Migration is out of scope here.

### 3. Routing between the app and the API

With a compatibility date of 2025-04-01 or later and SPA handling on, browser navigations do not
invoke the Worker [spa]. This project's date is 2025-10-08 (`wrangler.json:5`).

Measured locally on the updated copy, with header `Sec-Fetch-Mode: navigate`:

| Path | Current config | With `"run_worker_first": ["/api/*"]` |
| --- | --- | --- |
| `/api/health` | 200, HTML | 200, JSON |
| `/api/nope` | 200, HTML | 404 from Hono |
| `/some/page` | 200, HTML | 200, HTML |

The app's own `fetch("/api/health")` returns JSON in both. Impact today: a person who opens the
health address on a phone sees the page, not the API. Later it would affect any API address opened
as a link, such as a login callback. The fix is one line under `assets`.

A request without the navigate header to `/some/page` returned 404 under the current config and
200 HTML with the new line, so a smoke test must not assume browser behaviour from plain `curl`.

### 4. How to deploy on merge

| | GitHub Actions | Workers Builds (Cloudflare's Git integration) |
| --- | --- | --- |
| Matches `tech-stack.md` (`ci_provider: github-actions`) | yes | no |
| Checks before deploy | explicit steps in the workflow | through the build command; gating is not documented on the page read |
| Credentials | token and account id as GitHub secrets | Cloudflare generates and keeps the token |
| Token type | account-owned token per the docs [gha] | user token only for now [builds] |
| Included build time | not checked | 6,000 min/month on a paid plan [builds-price] |

**Recommendation: GitHub Actions**, as already chosen. Workers Builds is the fallback if storing a
token in GitHub is unwanted.

Facts for the workflow:

- Secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` [gha].
- Current releases by tag: `cloudflare/wrangler-action` v4.1.3, `actions/checkout` v7.0.1,
  `actions/setup-node` v7.2.0.
- `wrangler-action` uses the installed Wrangler when `wranglerVersion` is omitted, so `npm ci`
  first keeps CI on the locked version. It also exposes a `deployment-url` output. Running
  `npm run deploy` with the two secrets as environment variables needs no third-party action.
- The repository is public. Secrets other than `GITHUB_TOKEN` are not passed to `pull_request` runs
  from forks [gh-events]. Deploy on `push` to `main` only, and avoid `pull_request_target`.
- Set `permissions: contents: read`; unspecified permissions then become `none` [gh-syntax].
- A `concurrency` group without `cancel-in-progress` lets a running deploy finish and keeps the
  newest waiting one [gh-syntax].
- `main` is not protected and chain steps push straight to it, so the workflow is the only gate:
  `npm ci`, `npm run lint`, `npm run check`, then deploy.
- `paths-ignore` skips a run only when all changed paths match [gh-syntax]. Candidates:
  `context/**`, `.claude/**`, `**/*.md`.

### 5. The token and the old project

- The documented template "Edit Cloudflare Workers" grants, among others, write access to all Worker
  scripts, KV and R2 storage in the account [template]. A leaked or misused token of that kind could
  change the old project's Worker and files.
- Narrower roles exist [roles]: `Editor` on one Worker can deploy, roll back and set secrets for it.
  Creating a Worker needs `Admin` for the whole Workers product.
- `Editor` stays enough when R2 bindings are added later (S-02), according to the same page.

| Option | Steps for the user | Exposure of the old project |
| --- | --- | --- |
| A. Create the Worker once by hand, then a CI token with `Editor` on `foot-reel` only | first deploy or creation from the user's own login, then one token | none through the CI token |
| B. One token from the template | one token | full Worker and R2 write, stored in GitHub |

**Recommendation: A.** It also rules out a name clash in CI, because the token reaches one Worker.

Before the first deploy, check that no Worker on the account is called `foot-reel`. Wrangler deploys
to the Worker with the configured name, so a clash would put our code over the old one (inference
from how deploys are addressed by name, not tested).

### 6. Account limits that matter here

Facts supplied by the user from a read-only check of the account; not re-verified here:

- The account is on Workers Paid, with R2 and Observability on, and holds an old project to keep.
- Shared by all Workers: 10 million requests and 30 million CPU ms a month. Static asset requests
  are free. A Worker has 128 MB of memory and 30 s of CPU per request by default.

The skeleton makes one API call per page load (`src/react-app/App.tsx:17`), so these limits do not
constrain this change. Observability is on in `wrangler.json:7-9` and shares the account's allowance.
R2 facts (presigned links, CORS) belong to S-02 and S-03.

### 7. Checking and undoing a deploy

- Check: `GET /api/health` returns `{"status":"ok"}` (`src/worker/index.ts:5`), `/` loads on a real
  iPhone and Android phone and shows "API: ok", and the old project still answers.
- Undo: `wrangler rollback` or the dashboard, back to one of the 100 most recent versions. Bound
  resources are not rolled back [rollback].

## Code References

- `wrangler.json:3-14` - Worker name, compatibility date, observability, assets
- `package.json` - `check`, `lint`, `deploy`, `cf-typegen` scripts and pinned versions
- `src/worker/index.ts:5` - the health route
- `src/react-app/App.tsx:8-17` - the page's API check

## Historical Context (from prior changes)

- `context/changes/bootstrap-verification/verification.md` - audit baseline; its suggested fix
  versions for `hono`, the plugin and `typescript-eslint` are the ones tested here.
- `context/foundation/tech-stack.md` - auto-deploy on merge through GitHub Actions.

## Related Research

None.

## Decisions for the plan

1. Token option A or B (recommended: A). Owner: user.
2. Skip deploys for document-only pushes (recommended: yes).
3. Add `run_worker_first` in this change (recommended: yes, one line).
4. Which Node version to pin for CI (tested: 22.24.0; minimum 22.19.0).

## Not verified

- A real deploy, and whether a one-Worker `Editor` token is enough for this exact configuration.
  Fallback: option B.
- Whether the name `foot-reel` is free and the account's `workers.dev` subdomain is registered.
- Whether GitHub Actions is enabled in the repository, and whether a project thread may push files
  under `.github/workflows/`. This session could not read the Actions settings. There are no
  workflows today.
- Behaviour on real phones.

## Sources

Read on 2026-12-24, some from copies up to three months old.

- [gha] https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/
- [builds] https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- [builds-price] https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- [roles] https://developers.cloudflare.com/workers/authorization/workers/
- [template] https://developers.cloudflare.com/fundamentals/api/reference/template/
- [spa] https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/
- [config] https://developers.cloudflare.com/workers/wrangler/configuration/
- [workers-dev] https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- [rollback] https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/
- [gh-events] https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- [gh-syntax] https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- https://github.com/cloudflare/wrangler-action (README and `action.yml` at v4.1.3)
