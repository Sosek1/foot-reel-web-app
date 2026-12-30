<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Remove a Clip Implementation Plan

- **Plan**: context/changes/clip-removal/plan.md
- **Mode**: Deep (claims checked in this context, without a sub-agent; by reading, nothing was run)
- **Date**: 2026-12-30
- **Verdict**: REVISE → SOUND after the fixes
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths ✓ (all files to change exist, the three new ones do not), symbols ✓ (`watchableClips`, `poolClips`, `placeOrder`, `tryUpdate`, `relink`, `Marks.ticket`, `sentAt`, `broken`, `draft.keep`), brief↔plan ✓, Progress↔phases 34/34 ✓.

Riskiest claims, all confirmed in the code:

- The administrator's order, list, download and preview need no change: each reads the row or the order, and the row stays (`admin-orders.ts`, `downloadLink`, `watchLink`).
- `listClips` sorts before anything is left out, so a restored clip returns to its old place, provided the split is made after the sort.
- A removed clip keeps its video element, because the list on screen keeps its length (`elementClips`, `relink`); undo loads nothing anew.
- The screen that is live now survives Phase 1: it reads only `clips`, and treats `clips_gone` already.
- `memory.ids` still holds a clip removed and restored in its place, so the welcome does not call it new.

## Findings

### F1 — A removal that fails late tells nobody

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 4; Phase 4, change 1
- **Detail**: While the answer is on the way the bin is only disabled and the clip plays on. On a dead connection `api` gives up after 60 seconds (`TIME_LIMIT_MS`, `src/react-app/lib/api.ts`). In that time the footballer sees nothing happen, swipes on, and the message "goes with the next swipe". A closed preview shows no message at all. They believe that the clip is removed, and it is not.
- **Fix**: The bin and "Cofnij" show a spinner while they wait. When the clip is no longer on screen as its attempt fails, `FootballerScreen` shows a short message over whatever is open, for 6 seconds: "Klip nie został usunięty. Brak internetu." or "Klip nie został usunięty. Spróbuj ponownie."; for undo "Klip nie został przywrócony." with the same endings.
  - Strength: One place covers the player, the preview and the other tabs.
  - Tradeoff: One more small message, and a scripted run for it.
  - Confidence: HIGH — the outcome already reaches the caller of `set`.
  - Blind spot: Its place next to the bookmark's own message has to be seen on a screenshot.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F2 — An older list can replace a newer one

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2
- **Detail**: The removals ignore a list older than the newest one, but `FootballerScreen.latest` and `Watch.newest` take every list in the order of arrival (`onList`, `fetchList`). After an undo the list is fetched again, once. If an older list, asked for before the undo, arrives after that one, the restored clip is missing from "Klipy" and picking again, and nothing fetches a third time. The planned run holds a list back until after the undo, not until after the fetch that follows it. When that one fetch fails, the clip stays missing until the links are 50 minutes old (`freshen`).
- **Fix**: `latest` and `newest` ignore a list with an older ticket than the one they hold, and whoever asked for it gets the newer list. A failed fetch after an undo is owed, and the next `freshen` repeats it. Run 3.6 also holds a list back until after that fetch.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F3 — Two states in the player are left open

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 4
- **Detail**: (a) A removal can answer `gone`, when an administrator deleted the clip meanwhile. The plan names texts for no internet and for other failures only, so the footballer would be told to try again, for ever. (b) The column loses its buttons over a removed clip, but the note's text at the lower left is not in the column and is not mentioned; it would stay over "Klip usunięty" and open the note.
- **Fix**: On `gone` the clip shows today's "Tego klipu już nie ma." The note's text is hidden over a removed clip, as in Phase 4.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F4 — "Nie ma jeszcze Twoich klipów" after all were removed

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 2
- **Detail**: When every clip is removed and the list is taken in anew, "Oglądaj" (`Watch.tsx`) and "Klipy" (`Library.tsx`) say that there are no clips *yet*. That is untrue, and reads like a loss.
- **Fix**: One text for both cases, without a condition: "Nie masz teraz żadnych klipów" and "Nowe pojawią się tutaj po wgraniu."
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F5 — Two tiles of a sent reel can have one name

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 2
- **Detail**: `places` takes the pool, so a removed clip has no number. `Reel.tsx` then falls back to its place in the order, and "Klip 2" may stand for two clips. It is read by a screen reader, and shown where a picture is missing.
- **Fix**: In a sent reel a clip without a number is named "Klip usunięty z biblioteki".
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F6 — The shape notes still hold the old rule

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: `context/foundation/shape-notes.md:37`, `:160`, `:191`, `:212`
- **Detail**: The PRD was changed with the plan, the shape notes were not. They say that a removed clip is in no reel "at any stage of an order". `CLAUDE.md` tells every thread to read them first, and `/10x-prd` generates the PRD from them.
- **Fix**: Mark the four places as changed by the user on 2026-12-30, with this triage.
- **Decision**: FIXED in shape-notes.md (user, 2026-12-30: all six)
