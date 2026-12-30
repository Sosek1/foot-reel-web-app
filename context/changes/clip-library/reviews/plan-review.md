<!-- PLAN-REVIEW-REPORT -->
# Plan Review: "Klipy" Screen

- **Plan**: context/changes/clip-library/plan.md
- **Mode**: Deep (code read in the review's own context, without a sub-agent)
- **Date**: 2026-12-30
- **Verdict**: SOUND (all findings settled 2026-12-30)
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

All existing files that the plan changes are there; `takeIn`, `freshen`, `begin`, `createMarksTable`, `watchableClips`,
`ClipPicture`, `InReelBadge` and `NoList` are as described; brief and plan agree; Progress matches the phases.

Riskiest claims, read against the code (nothing was run):

- **Sound after a skipped welcome**: confirmed. `Player.tsx:204-206` mutes, and only `begin` (`:293`) unmutes.
- **Starting inside the tap**: `show` and the change of tab land in one update, so the clip is no longer covered when it is told
  to play. If the phone refuses sound, `play` already mutes and goes on (`Player.tsx:115-131`).
- **Late answers after `show`**: `takeIn` raises `jumps`, so a list asked for earlier only renews links (`Watch.tsx:158`, `:232`).
- **SQL and storage check**: follow `clip_marks` exactly.

## Findings

### F1 — An unstable `onList` would fetch the list for ever

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 4 (Wiring)
- **Detail**: "Each list the server gives goes to `views.list`" means replacing `onList={setLatest}` with a function. `fetchList`
  depends on `onList`, `load` on `fetchList`, and an effect calls `load` whenever it changes (`Watch.tsx:132`, `:164`, `:166-169`).
  A function made anew at each render would fetch, render and fetch again without end, in production.
- **Fix**: Say in the contract that `onList` keeps one identity (`useCallback`), and add to 2.3 that opening the app asks for the
  list once.
- **Decision**: FIXED

### F2 — A clip that failed is not tried again from the grid

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 1
- **Detail**: A clip that failed stays in "Nowe", so it is a likely one to tap again. `Player` keeps it in `broken` and `failures`
  while one of the three elements holds it (`Player.tsx:168-180`), so after the tap the old error shows at once and nothing is
  loaded, even when the connection is back.
- **Fix**: In the contract of `show`: the player forgets the earlier failure of the clip it starts at and loads it again. Add this
  case to 3.3.
- **Decision**: FIXED

### F3 — A tap in the grid uses up the welcome for new clips

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 1
- **Detail**: `show` remembers the whole pool as seen, "as 'Oglądaj' does". But "Oglądaj" starts at the first new clip, and a tap
  can start anywhere. With "Masz 3 nowe klipy" waiting, a tap on an old clip means that the welcome never speaks of those three
  again, and "Oglądaj dalej" goes on from the old clip. New clips come first in the pool, so swiping forward does not reach them.
  They are then found only in "Klipy", under "Nowe". The brief does not say this.
- **Fix A ⭐ Recommended**: Keep it, and name the effect in the plan and the brief
  - Strength: No new rule. "Klipy" opens on "Nowe", so the footballer has just seen those clips.
  - Tradeoff: Someone who never returns to "Klipy" can miss them.
  - Confidence: HIGH — this is what the plan already builds.
  - Blind spot: No real footballer has used it yet.
- **Fix B**: A tap in the grid saves only the place, and the welcome comes back next time
  - Strength: New clips are announced until "Oglądaj" is used.
  - Tradeoff: The welcome can announce clips already watched from the grid, and it interrupts on each return after 5 minutes.
  - Confidence: MEDIUM — needs its own rule for a phone with no memory yet.
  - Blind spot: Overlaps with S-15, which is to bring the two meanings of "new" together.
- **Decision**: FIXED via Fix A (user)

### F4 — The plan promises that a fast swipe leaves a clip new

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details, "When a clip counts as watched"
- **Detail**: The rule is any progress on screen. Scrolling stops at every clip (`snap-always`) and neighbours are loaded ahead, so
  a clip that is swiped away quickly usually has played for a moment and counts. The user chose "when it starts to play", so the
  rule is right and the sentence is wrong. It could lead the implementer to add a time limit.
- **Fix**: Say that there is no shortest time, and that only a clip that never started stays new.
- **Decision**: FIXED

### F5 — Three small points left to the code

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, change 1; Phase 3, changes 2 and 3
- **Detail**: (a) The queue of views names 204, 404, 401, 403, 5xx and no connection, but not any other answer. (b) The scroll place
  is kept, but "Nowe" gets shorter while watching. (c) The small "Zrób rolkę" has no size for a finger; the prototype's is 32 px.
- **Fix**: (a) Any other answer is handled as a 5xx. (b) The same distance from the top is kept, or the end of the grid if it is now
  shorter. (c) It looks small, but its touch area is at least 44 px high.
- **Decision**: FIXED
