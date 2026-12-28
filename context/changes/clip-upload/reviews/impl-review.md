<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Clip Upload Implementation Plan

- **Plan**: `context/changes/clip-upload/plan.md`
- **Scope**: Full plan (3 of 3 phases), checked in this context; the change is small enough not to need sub-agents
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-28
- **Verdict**: APPROVED after the fixes (NEEDS ATTENTION before them)
- **Findings**: 0 critical, 1 warning, 2 observations

## Verdicts

Before the fixes.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (three manual rows open) |

## Evidence

- `npm ci`, `npm audit` (0 vulnerabilities), `npm test` (149 passed), `npm run check` and `npm run lint` pass on c8b393e.
- The deploy runs for 234d05b and cae7bcd succeeded; their smoke test covers the real R2, table and CORS policy.
- A scripted Chromium run under `npm run dev` with the fake server and local R2: 5 clips uploaded and listed in
  number order, the same 5 plus one new gave 1 added and 5 skipped, deletion works. A generated H.264 clip
  (270x480) plays in the preview; the implementation had tried only VP9.
- The order of steps when confirming and deleting, the closed table and the silence about keys, links and
  names in logs match the plan.
- Manual rows: the user confirmed uploading and deleting on the live address (3.11, 3.14). Open: 1.9 (the SQL's
  answer), 3.12 (playing on a computer and a phone), 3.13 (skipping repeats on the live address).

## Findings

### F1 — An API call on a silent connection holds the upload for good

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/api.ts, `api`
- **Detail**: The 60-second limit guards only the PUT. The calls before and after it (`prepare`, `confirm`) had none, so a
  connection that goes silent without being cut keeps its slot, the batch does not end and "Ponów nieudane" never shows. This is
  the case plan review F4 meant to close. Reproduced: with unanswered `POST /uploads`, the page still showed "Wgrywanie…"
  after its clock moved 4 minutes. The delete dialog, which cannot be closed while it waits, had the same problem.
- **Fix**: Give every call in `api.ts` a 60-second limit, longer than the Worker's own limits for one confirmation together (55 s).
  The result is the existing "network" one, so a confirmation is repeated and other steps count as failed.
- **Decision**: FIXED, test-first

### F2 — An older answer can replace a newer list of clips

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/FootballerClips.tsx, `load`
- **Detail**: The list reloads after each deletion and at the end of a batch. When answers came out of order the older one won, so a
  deleted clip came back, or new clips were missing, until the next reload. Reproduced by holding the first of two answers.
- **Fix**: Ignore an answer that is not to the latest request.
- **Decision**: FIXED

### F3 — During a large upload the files being sent are out of sight

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/admin/ClipUpload.tsx
- **Detail**: The list of files shows about nine rows and does not follow the upload, so after the ninth file percentages
  are seen only by scrolling. The counts above it keep moving, but do not say how many files there are in all.
- **Fix**: Show the total in the summary and keep the current files in view.
- **Decision**: SKIPPED — the plan is met and nothing is lost; a candidate for `/10x-ui`

## Checks after the fixes

- `npm test` (150 passed), `npm run check` and `npm run lint` pass. The new test for F1 failed before the fix.
- The scripted run passes: with the limit shortened to 2 s in the page, unanswered calls end as 6 failed files, and a late list
  answer is ignored. The list's order of answers has no lasting test, because the project has no component or browser tests.
