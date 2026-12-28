<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Clip Upload Implementation Plan

- **Plan**: `context/changes/clip-upload/plan.md`
- **Mode**: Deep (checked in this context; the codebase is too small to need a sub-agent)
- **Date**: 2026-12-28
- **Verdict**: REVISE; SOUND after the fixes
- **Findings**: 0 critical, 4 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Existing paths ✓, line references ✓, brief↔plan ✓, Progress↔phases ✓ (34 of 34 criteria match).

Checked by running:

- The plan's SQL on a local PostgreSQL 16 with stand-in roles and `auth.users`: it runs and returns `rls` true, `open_grants` 0.
- `aws4fetch` 1.0.20 signs a PUT for an `.eu.` R2 address with `content-type;host` and a lifetime of 3600 s.
- The live address can be read from the log of the last deploy run, as Phase 1 assumes.

Not checked: real R2 and real Supabase, which the container cannot reach.

## Findings

### F1 — No check proves that the Worker can write to the real table

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 1, changes 2, 5 and 6
- **Detail**: "Every deploy proves by itself that the real R2 and the real table work", but the storage check only reads
  `clips`. Tried on PostgreSQL: with the insert grant missing, the setup query still returns `rls` true and `open_grants` 0, and
  the read succeeds, while saving a clip fails with `42501`. Implementation does not wait for the manual rows, so S-03 could
  be built on a pool nobody can fill. Also, the smoke test's `curl` gives up after 10 s, before a hanging step can be named in `failed`.
- **Fix**: The storage check also inserts a row with a random, non-existent footballer ID and expects `23503`, then deletes by a
  random ID. Nothing is ever stored. Its `curl` gets a longer limit (60 s).
  - Strength: Proves insert, delete, the columns and the link to accounts on every deploy. Tried: `23503` with the grant, `42501` without.
  - Tradeoff: One refused insert in the database log per deploy.
  - Confidence: HIGH — run on PostgreSQL 16; the plan already treats `23503` as the code for an unknown footballer.
  - Blind spot: The code as passed on by the real Supabase API is not tried.
- **Decision**: FIXED in plan

### F2 — Clips uploaded together land in the pool in random order

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 2 (List)
- **Detail**: "Newest first, then by name", but every row has its own `created_at` to the microsecond, so the name never
  decides. With three uploads at a time, the order is the one in which files finished. Names such as `01_06m10s-07m10s.mp4` carry
  the order of the match, and it would be lost, also for S-03.
- **Fix A ⭐ Recommended**: Record which selection a clip came from (`batch_id uuid not null`, made by the browser, kept by "Ponów
  nieudane", sent when confirming). Newest selection first, by its earliest `created_at`; by name within it.
  - Strength: Clips from one match stay together and in order; the table is not created yet, so the column costs no second manual SQL.
  - Tradeoff: One more column and one more input to check.
  - Confidence: HIGH — the browser already knows the selection.
  - Blind spot: Files selected again after a closed tab form a new selection.
- **Fix B**: Order by day of upload (Europe/Warsaw), newest first, then by name.
  - Strength: No new column.
  - Tradeoff: Two matches uploaded on one day are mixed.
  - Confidence: HIGH — a change in sorting only.
  - Blind spot: None significant.
- **Decision**: FIXED in plan via Fix A

### F3 — The upload's own rules have no lasting test

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 2; `vitest.config.ts`
- **Detail**: Three at a time, one hash at a time, skipping, three attempts at an unclear confirmation, repeating the failed ones and
  stopping on leaving are testable logic. Phase 3 checks part of it in a one-off script that is not kept, and never checks a lost
  confirmation or stopping. The project's rule sends testable logic through `/10x-tdd`. Vitest includes only `src/worker/**`.
- **Fix**: Keep the queue in `src/react-app/lib/upload.ts` free of React and the network, with its steps passed in, and build it first,
  through `/10x-tdd`. Add `src/react-app/lib/**/*.test.ts` to Vitest. Add a success criterion for the rules above.
  - Strength: The riskiest browser code is guarded on every deploy, without a browser test suite.
  - Tradeoff: Phase 3 uses two skills in one thread, which the project instructions allow.
  - Confidence: HIGH — such a module needs neither DOM nor new packages.
  - Blind spot: `XMLHttpRequest` itself stays covered only by the scripted run.
- **Decision**: FIXED in plan

### F4 — A stalled upload never ends

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2
- **Detail**: `XMLHttpRequest` has no time limit by default. When a connection goes silent without being cut, the file keeps its
  slot, the batch does not end and "Ponów nieudane" does not help. The plan covers only a cut connection.
- **Fix**: Abort a file after 60 seconds without progress or an answer and count it as failed. Cover it in the queue's tests or the scripted run.
- **Decision**: FIXED in plan

### F5 — An unconfirmed file stays in R2 where nobody can see or remove it

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: What We're NOT Doing; Critical Implementation Details (deleting)
- **Detail**: The plan says such files "cost storage only", yet orders deletion so as never to leave "footage that nobody can see or
  remove". A tab closed between sending and confirming leaves up to three such files. They show identifiable people, but no link to them exists.
- **Fix A ⭐ Recommended**: Accept it, and say in the README that such files can remain and that a footballer's folder in the bucket is
  the place to remove everything about them.
  - Strength: No code that deletes footage by itself.
  - Tradeoff: Full removal needs a visit to Cloudflare.
  - Confidence: HIGH — rare, private and small.
  - Blind spot: None significant.
- **Fix B**: Remove files without a row, older than a day, when a pool is opened.
  - Strength: Cleans up by itself.
  - Tradeoff: A wrong or incomplete answer from the table would delete good clips, for good.
  - Confidence: MEDIUM — simple code with a costly failure.
  - Blind spot: Behaviour after restoring an older database copy.
- **Decision**: ACCEPTED via Fix A; the README note is in the plan
