<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Swipe Browsing Implementation Plan

- **Plan**: context/changes/swipe-browsing/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-28
- **Verdict**: NEEDS ATTENTION, all findings decided; seven fixed, one accepted
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS, manual rows pending |

By the project instructions this step runs without questions: each decision below is the recommended one, taken by the review thread.
"Reproduced" means seen in Chromium with touch emulation, against `npm run dev` with the API's answers replaced by the script.

The API (phase 1) has no findings: the guard covers the route, the ID comes only from the session, a failed signature fails the whole answer, and no link is logged.

Manual rows 3.14-3.19 need real phones and are still open. None was ticked without evidence.

## Findings

### F1 — A clip that breaks while playing is retried for ever

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx, `onPlaying`
- **Detail**: The count of failures was cleared each time the clip started, so a file damaged in the middle played, broke and started again
  without end, asking for the whole list each time. The plan allows one retry, then the message. Reproduced: five breaks, five lists, no message.
- **Fix**: Remember when the clip last failed. Within 10 minutes a second failure shows the message. Leaving the three elements still clears it.
- **Decision**: FIXED, test-first for the rule in `watching.ts`

### F2 — A late answer to "Obejrzyj od początku" pulls the footballer away

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/Watch.tsx, `restart`
- **Detail**: On a slow connection a footballer can tap the button and swipe back to the last clips. The answer then jumped to the first clip
  and overwrote the remembered place. Reproduced.
- **Fix**: Start again only if the end screen is still shown and no other list was taken in; otherwise take only the links.
- **Decision**: FIXED

### F3 — On a dead connection the message comes after about 90 seconds

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx, `reload`
- **Detail**: Between the two limits of 15 seconds the player waited for the list, which has a limit of 60. The check in the plan stalled only the clip,
  so it did not see this. Reproduced: 91 seconds of a spinner.
- **Fix**: Wait for the list for at most 15 seconds, then try the clip with its old link. The message now comes after about 46 seconds.
  It stays at 30 when only the clip stalls.
- **Decision**: FIXED

### F4 — A pause outlives leaving the clip

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx, `showing`
- **Detail**: Pausing the last clip, swiping to the end screen and back showed it still paused; the same next to a clip that had not started.
  With reduced motion the opposite: a clip started by hand started by itself on return. Both reproduced.
- **Fix**: Forget the pause whenever another place becomes current.
- **Decision**: FIXED

### F5 — "Sprawdź ponownie" fails in silence, and a second list can bring the welcome back

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/react-app/screens/footballer/Watch.tsx, `load`, `comeBack`
- **Detail**: Without a connection the empty pool stayed, as if it had been checked. And when a return to the page and the button both asked for the list,
  the later answer put a welcome over a clip already playing. `FootballerClips.tsx` guards against late answers. Both reproduced.
- **Fix**: Show "Nie udało się pobrać klipów." when the empty pool cannot be checked. An answer asked for before another list was taken in changes only links.
- **Decision**: FIXED

### F6 — New clips are missed when the phone wakes without a connection

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/Watch.tsx, `comeBack`
- **Detail**: If the list failed on a return after 5 minutes, the next look for new clips needed another 5 minutes away. Reproduced.
- **Fix**: Keep the look owed, so the next return makes it, however short the absence. Nothing is shown about the failure, as planned.
- **Decision**: FIXED

### F7 — A screen reader finds no clip, only buttons

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx, `<video>`
- **Detail**: The plan hides the clips other than the current one. All three were hidden.
- **Fix**: Hide only the others, and name the current one "Klip 3 z 12". Nothing changes on the screen.
- **Decision**: FIXED; checked in the page's markup, not with a screen reader

### F8 — Clips taken in by "Obejrzyj od początku" are announced as new once more

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Watch.tsx, `restart`
- **Detail**: Only "Oglądaj" marks the pool as seen, as the approved plan says. So clips that came in on a restart and were watched are "new" on the next visit.
  If such a clip is deleted after the footballer stopped at it, the next visit opens at the end screen.
- **Fix**: Let a restart count as "Oglądaj". It changes a rule the user approved, so it belongs to a plan, for example of S-04.
- **Decision**: ACCEPTED — matches the plan, rare, and nothing is lost

## Checks after the fixes

- `npm test` (183 passed), `npm run check` and `npm run lint` pass. The new tests for F1 failed before the fix.
- The scripted run failed for F1-F6 before the fixes and passes after them. It also goes through 8 clips and the end screen, turns the phone, and starts again.
- Not repeated, because this code did not change them: sound, start times at 10 Mbit/s, screenshots. The scripted run is not committed, as the plan decided.
