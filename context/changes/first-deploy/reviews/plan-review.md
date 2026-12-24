<!-- PLAN-REVIEW-REPORT -->
# Plan Review: First Deploy Implementation Plan

- **Plan**: `context/changes/first-deploy/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-24
- **Verdict**: SOUND
- **Findings**: 0 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

5/5 existing paths ✓, npm scripts and config keys ✓, brief↔plan ✓, Progress↔phases ✓.

Checked by running, in a scratch copy on Node 22.24.0:

- Phase 1 as written: `npm ci`, `npm audit` (0 findings), `wrangler types --check`, `npm run lint` and
  `npm run check` all pass, with no source changes.
- Phase 3 routing with `Sec-Fetch-Mode: navigate`, on the local dev server: `/api/health` 200 JSON,
  `/api/nope` 404, `/some/page` 200 HTML.

Checked by reading:

- Wrangler 4.177.0 puts the `workers.dev` address in the `deploy` entry's `targets` as a bare
  hostname, as the plan expects.
- `actions/checkout@v7` and `actions/setup-node@v7` exist.

Not checked: a real deploy, the account, and whether Actions are enabled (the Actions settings
cannot be read from the container).

## Findings

### F1 — The live checks cannot run from the thread

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 2 (smoke test); Phase 3, automated checks 3.3-3.5
- **Detail**: The plan says `*.workers.dev` "may be" outside the container's allowed hosts. A request
  to a `workers.dev` hostname was refused by the container's network settings, so 3.3-3.5 would fall
  to the user. The workflow's smoke test, which can reach the address, asks only `/api/health`, so a
  deploy with a broken page would also end green.
- **Fix**: Let the workflow check the live address. In Phase 2 the smoke test also requires `/` to
  return 200 and HTML. In Phase 3 it gains the three requests from 3.3-3.5, in the same push as the
  routing fix. The "before" state is recorded by the user opening `/api/health` in a browser during
  the Phase 2 manual checks and seeing the page.
  - Strength: No network change or extra user step after Phase 3, and every later deploy repeats the checks.
  - Tradeoff: A few more lines in the workflow.
  - Confidence: HIGH — the three answers were reproduced locally.
  - Blind spot: Whether the thread can download run logs. If not, the user reads the failing step (and 2.3) in GitHub.
- **Decision**: FIXED in plan

### F2 — Every pushed phase becomes production

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2 (documentation)
- **Detail**: Implementation threads push each phase to `main` before its manual checks. After this
  change, that puts half-finished work live. It is harmless now, but the real footballer uses the
  app from S-04. The plan documents that a push deploys, not what follows for later threads.
- **Fix**: Add one rule to `CLAUDE.md` in Phase 3: a phase pushed to `main` must be safe to be live,
  with unfinished features unreachable. Reconsider a preview or staging address when planning S-04.
  - Strength: Later plans account for it without adding staging now.
  - Tradeoff: Relies on threads following the rule; nothing enforces it.
  - Confidence: HIGH — follows from the project's per-phase push rule.
  - Blind spot: None significant.
- **Decision**: FIXED in plan

### F3 — Token steps miss two details of the form

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, change 1, step 2
- **Detail**: The template includes "Workers Routes Write", scoped to a domain, and the account has
  none. An account token can be created only by a Super Administrator or a member with token
  provisioning rights. The user could get stuck on either.
- **Fix**: State the role, and say that the routes permission can be removed, since this Worker uses no routes.
- **Decision**: FIXED in plan

### F4 — The account's subdomain becomes public

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 1, step 1
- **Detail**: The live address contains the account's `workers.dev` subdomain, and Wrangler and the job
  summary print it in public Actions logs. The subdomain may contain a name the user does not want there.
- **Fix**: In step 1 the user also confirms the subdomain may be public. If not, stop and agree what to
  do. Do not simply change it: the old project's address may use it.
- **Decision**: FIXED in plan

## Sources

- https://developers.cloudflare.com/fundamentals/api/reference/template/
- https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/index.md
- https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/
