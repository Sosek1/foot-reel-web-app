<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Reel Download

- **Plan**: context/changes/reel-download/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-29
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 5 observations

## Verdicts

As found, before the fixes.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F1) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (observations F2, F3, F5, F6) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (observation F4) |

## Evidence

- `npm test` (473 tests, 476 after the fixes), `npm run check` and `npm run lint` pass. The deploy of phase 2 (`1cb5288`) succeeded, with the new check of the bucket's policy.
- The buttons were run in Chromium after the fixes, alone on a page, with a stand-in for `navigator.share`, a stand-in for the API and a separate file server. Passed: the three layouts; one file with the right name, type and SHA-256; a second share without the network; the download; "Przerwij" and leaving the order close the connection and open nothing; an expired tap and a covered order ask for one more tap; too big, outage and a removed reel.
- Not run again here: the whole app with the player playing, the full screen and the administrator's download. The runs of phase 2 are not in the repository, so their ticks rest on that thread's word.
- Access was traced from route to key: whose reel it is comes only from the stored order and the session, and every refusal is the same 404. Logs hold only errors' names.
- Manual rows 2.12 and 2.13 (a real iPhone and a real Android phone) are still open. The user tests them later.

## Findings

### F1 — "Pobierz do Plików" disappears while its link is on the way

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/ReelSaving.tsx
- **Detail**: The plan wants the buttons disabled in `asking`. This one was drawn only in `failed`, so on an iPhone it vanished under the finger and came back when the download failed.
- **Fix**: Draw it in `asking` too, disabled.
- **Decision**: FIXED

### F2 — A screen reader hears nothing when the fetch starts

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/ReelSaving.tsx, `said`
- **Detail**: The pressed button is disabled and only its label changes. The plan keeps the percentage from being read at each step, not the start.
- **Fix**: One constant message in the status line, for screen readers only: "Pobieranie rolki. Możesz je przerwać."
- **Decision**: FIXED

### F3 — The file's name depends on how "en-CA" writes a date

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/worker/reels/reels.ts
- **Detail**: The order and the separators come from language data that a runtime update may change, and the tests run in Node, not in the Worker's runtime. Slashes would then get into the name.
- **Fix**: Put the name together from `formatToParts`.
- **Decision**: FIXED

### F4 — Some tests prove less than their rows say

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/react-app/lib/reel-save.test.ts, src/worker/reels.test.ts
- **Detail**: No test downloaded while the share window was open (1.8), stopped during a share, or cancelled before the link came. A failed share's log was not looked at (1.9). The newest of two stored reels was proven only for playing (1.1). The code was right in each case.
- **Fix**: Add these tests.
- **Decision**: FIXED

### F5 — A large reel takes a lot of memory on an iPhone

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/use-reel-save.ts, `readFile`
- **Detail**: The file is kept in parts and then put together, so the peak may reach about twice its size, up to 100 MB each. An old iPhone could reload the page. The plan names this risk, and nothing here measured it.
- **Fix**: None before a test on a phone. If it fails there, join the parts into a Blob every few MB.
- **Decision**: ACCEPTED. Try a reel close to 100 MB in row 2.12.

### F6 — The size in the answer is the stored one, although the bucket's is at hand

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/worker/reels/reels.ts, `ownReelDownload`
- **Detail**: If the two ever differed, sharing would fail each time. The stored size was taken from the bucket at confirmation, and no flow of the app writes the file again.
- **Fix**: Return the bucket's size.
- **Decision**: DISMISSED. The plan chose the stored size, and a file that changed after confirmation should not be shared silently.
