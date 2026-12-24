# First Deploy — Plan Brief

> Full plan: `context/changes/first-deploy/plan.md`
> Research: `context/changes/first-deploy/research.md`

## What & Why

Put the existing skeleton on a public HTTPS address and deploy every code push to `main`
automatically. It comes first on the roadmap so that account and deployment problems show now and
not on the deadline, and so that later screens can be checked on real phones.

## Starting Point

One Worker with a React page and a health route; it builds and passes a deploy dry run but has never
been deployed. There is no workflow, and `npm audit` lists 20 findings.

## Desired End State

The app opens at `foot-reel.<account subdomain>.workers.dev` on an iPhone and an Android phone. A
code push to `main` that passes the checks is live without a manual step. The old project on the same
Cloudflare account is unchanged.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Deploy tool | GitHub Actions | Runs our own checks before deploying | Research |
| Token | Template token for all Workers and R2 | User's choice: fewer steps, accepting that it reaches the old project | Plan |
| Overwrite risk | User checks the name `foot-reel` is free before the first deploy | Wrangler deploys to whichever Worker has that name | Plan |
| Third-party deploy action | None, only the repository's npm scripts | The token is broad, so fewer parties handle it | Plan |
| Dependencies | Tested non-major updates | 20 findings to 0 with no source changes | Research |
| Node | 22.24.0 in `.nvmrc` | The version everything was tested on | Plan |
| Document-only pushes | Do not deploy | Every chain step pushes documents to `main` | Plan |
| Proof of redeploy | The `/api/*` routing fix is pushed after the first deploy | Its effect is visible on the live address | Plan |

## Scope

**In scope:**

- Dependency update, Node version, deploy workflow with a smoke test
- First deploy, API routing fix, deployment notes in README and `CLAUDE.md`

**Out of scope:**

- Custom domain, staging, preview deployments, branch protection
- R2, Supabase, login, a test runner, major version upgrades
- Any change to the old project

## Architecture / Approach

Push to `main` → GitHub Actions: install, lint, types and build, deploy, check the live
page, API and routing → one Worker serving the app and the API on `workers.dev`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Dependencies and Node Version | 0 known vulnerabilities, fixed Node version | A new advisory that needs a major upgrade |
| 2. Automatic Deploy and First Deploy | The live address and the workflow | Wrong token or secret; a taken Worker name |
| 3. API Addresses, Redeploy and Phones | Working API links, proven redeploy, phone check | Container cannot reach `workers.dev`, so the workflow does the live checks |

All three phases go through `/10x-implement`, in one thread.

**Prerequisites:** none for Phase 1. Phase 2 needs the user to create the token and two GitHub secrets.
**Estimated effort:** one session, with waits for the user in Phases 2 and 3.

## Open Risks & Assumptions

- The token stored in GitHub can change the old project's Worker and files if it leaks. Accepted by the user.
- Whether Actions are enabled, and whether a project thread may push a workflow file, is not verified. The plan has a fallback for the second.
- The smoke test runs after the deploy, so a failure is reported but the faulty version stays live until rolled back.

- Phases pushed to `main` go live before their manual checks. A rule in `CLAUDE.md` covers it; staging is reconsidered at S-04.
- The account's `workers.dev` subdomain becomes public. The user confirms this before the first deploy.

## Success Criteria (Summary)

- The app opens on an iPhone and an Android phone and shows "API: ok".
- A code push to `main` changes the live app without a manual deploy; a document push does not.
- The old project is unchanged.
