<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: First Deploy Implementation Plan

- **Plan**: `context/changes/first-deploy/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-28
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 3 observations

## Triage

All five findings were fixed on 2026-12-28. The verdicts below describe the state before the fixes.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

## Evidence

Run in the review container on Node 22.24.0, at 6a7d9b7:

- `npm ci`, `npm audit` (0 vulnerabilities), `npx wrangler types --check`, `npm run check` and
  `npm run lint` (0 errors, 3 warnings) pass. `npx tsc -b`, the real type check, also passes.
- Local dev server with `Sec-Fetch-Mode: navigate`: `/api/health` 200 JSON, `/api/nope` 404,
  `/some/page` 200 HTML.

Read from GitHub:

- Both deploy runs (a424a54, 578886b) concluded with `success`, including the smoke test.
- The document-only pushes after each of them started no run.
- Both secrets appear in the two run logs only as `***`.

Every planned file change is in place and nothing outside the plan was changed. The manual rows
(2.4-2.8, 3.6-3.8) rest on the user's confirmation.

Checked on the live address, after the user allowed the host:

- `/api/health` 200 JSON, `/api/nope` 404, `/some/page` 200 HTML, all with `Sec-Fetch-Mode: navigate`.
- The page loads in Chromium emulating an Android phone, shows "API: ok", and "Check again" works.
- The live script file has the same hashed name as the one built here from `main`.

## Findings

### F1 — The type check before deploy checks no files

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: package.json:38, used by .github/workflows/deploy.yml:30
- **Detail**: `check` runs plain `tsc`. The root `tsconfig.json` has `"files": []` and only
  `references`, which plain `tsc` does not follow. In a scratch copy with a type error in both the
  app and the Worker, `npm run check` and `npm run lint` exited 0, while `tsc -b` reported both
  errors. So a push with type errors would go live, against the plan's desired end state, README and
  `CLAUDE.md`. The script came from the template; this change made it the production gate.
- **Fix**: In `check`, replace `tsc` with `tsc -b`, as `build` already does. The current code passes it.
- **Decision**: FIXED — a type error in the Worker now fails `npm run check`

### F2 — The smoke test does not prove that the new version answers

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml:56-83
- **Detail**: Each check accepts the first good answer, and good answers look the same in every
  version. If the previous version still answers for a moment after a deploy, a broken new version
  can end green. The delay is inferred, not observed. The Phase 3 run itself is not in doubt,
  because the routing it checked did not exist in the previous version.
- **Fix**: Pass the commit SHA at deploy (`wrangler deploy --var`), return it from `/api/health`, and
  require it in the smoke test.
  - Strength: A green run then proves that this commit's API is live.
  - Tradeoff: Touches the Worker, its types and the workflow; the public API shows a commit that is already public.
  - Confidence: MEDIUM — the mechanism is standard but was not run here.
  - Blind spot: How long the previous version really keeps answering.
- **Decision**: FIXED — `/api/health` returns the commit and the smoke test requires it

### F3 — A blank page would pass the smoke test

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml:68-71
- **Detail**: The page check looks only at status and content type. Because unknown paths fall back to
  the app's HTML, a missing script file also returns 200 HTML, so an app that never starts passes.
- **Fix**: Take the `/assets/*.js` path from the page and require it to return a JavaScript content type.
- **Decision**: FIXED — the smoke test requires the script file; a simulated missing file fails it

### F4 — A manual run on another branch can displace a waiting deploy

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml:15-16
- **Detail**: All branches share the group `production`, and GitHub keeps one waiting run per group. A
  manual run on another branch would cancel a waiting `main` run and then skip its own deploy, so
  the newest commit would not ship. Inferred from GitHub's documented behaviour, not reproduced.
- **Fix**: `group: production-${{ github.ref }}`. Only `main` deploys, so its deploys stay one at a time.
- **Decision**: FIXED — the group is now per branch

### F5 — Retries can take longer than the comment says

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml:55-63
- **Detail**: Twelve tries of up to 10 seconds plus 5 seconds of sleep are up to 3 minutes per check,
  not about one. Several hanging checks could reach the 10-minute job limit, which hides the clear
  error message.
- **Fix**: Stop retrying a check after 60 seconds in total.
- **Decision**: FIXED — each check stops retrying after about 60 seconds

## Noted, no decision needed

- The Cloudflare token can write to every Worker and R2 bucket on the account. The user accepted this
  in the plan. Revisit it before R2 holds real clips.
- The smoke test accepts only `workers.dev` addresses, so a change that adds a custom domain must update it.
