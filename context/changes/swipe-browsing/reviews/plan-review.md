<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Swipe Browsing Implementation Plan

- **Plan**: `context/changes/swipe-browsing/plan.md`
- **Mode**: Deep (claims checked by the reviewer directly, without a sub-agent)
- **Date**: 2026-12-28
- **Verdict**: REVISE, SOUND after the fixes
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

Paths 7/7 ✓, symbols 5/5 ✓ (`listClips`, `signGet`, `requireUser`, `onRefused`, `.dark`), brief↔plan ✓, Progress↔phases ✓ (7, 10 and 19 rows, identical titles).

Checked against the code: the guard with `/api/clips/*` also covers `/api/clips`; `requireUser` already sends `no-store` and the 401, 403 and 503 of the contract; `listClips` puts
the newest batch first; local R2 has a signed address (`.dev.vars.example`). The iOS rules quoted in the plan match WebKit's article. Nothing was run on a phone.

## Findings

### F1 — A page left open never shows that new clips came

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Rules of watching; Phase 3, "Welcome, end and other states"
- **Detail**: The brief promises that the footballer never misses new clips. Phones keep a page open for days, but the welcome shows only "on every opening of the app", the list is fetched
  on return only when older than 50 minutes, and new clips "do not move the footballer". Someone who finished the pool and returns to the open page after an upload still sees "To już wszystkie klipy".
- **Fix A ⭐ Recommended**: When the page becomes visible after at least 5 minutes hidden, fetch the list. If it has new clips, show the welcome at the first new one; otherwise change nothing.
  - Strength: The same rule as on opening the app, so the user's choice "start with new clips" holds everywhere.
  - Tradeoff: A footballer who left mid-pool for 5 minutes is taken to the new clips; the old ones follow from the first, as already decided.
  - Confidence: HIGH — uses the tested start rule.
  - Blind spot: How often iOS keeps the page rather than reloading it.
- **Fix B**: Leave as planned: new clips show after the page is closed and opened again.
  - Strength: Nothing to build.
  - Tradeoff: New clips can stay unnoticed for days.
  - Confidence: HIGH.
  - Blind spot: None significant.
- **Decision**: FIXED (Fix A, chosen by the user)

### F2 — A list fetched while watching moves the playing clip to another video element

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Rules of watching; Critical Implementation Details, "video elements"; Phase 2 contract
- **Detail**: The clip at index `i` uses element `i % 3`, and a fetched list may add or remove clips before the current one. With 10 clips added at the top, index 11 becomes 21 and element 2 becomes 0, so
  the clip being watched starts loading again in another element. This contradicts "the current clip stays" and "never replace the `src` of a loaded clip". The scroll position would also have to jump,
  and the fetch is triggered exactly when a clip becomes current, that is in the middle of a swipe.
- **Fix**: While watching, the order of clips does not change. A fetched list only gives new links to known clips. Added and deleted clips are taken in at a welcome or at "Obejrzyj od początku".
  A clip that fails and is gone from the fetched list shows "Tego klipu już nie ma."
  - Strength: Removes the whole class of problem and one rule from Phase 2.
  - Tradeoff: A clip deleted by an administrator leaves an open page a little later.
  - Confidence: HIGH — follows from the arithmetic.
  - Blind spot: None significant.
- **Decision**: FIXED (approved by the user)

### F3 — The welcome invites a swipe, but swiping there is not defined

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, "Welcome, end and other states"
- **Detail**: The welcome says "Przesuń w górę, żeby zobaczyć następny klip.", yet only the button is described. In the prototype the welcome covers the gesture layer, so a swipe does nothing. If swiping
  scrolled the clips behind it, the pool would never count as seen, because that happens only on tapping "Oglądaj".
- **Fix**: A swipe up on the welcome does exactly what the button does: it closes the welcome and starts the clip behind it. The clips do not scroll while the welcome is shown.
- **Decision**: FIXED (approved by the user)

### F4 — Any pause by the phone turns the sound off

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details, "sound"
- **Detail**: "The element pauses without us asking" also describes a phone call, unplugged headphones or the page being hidden. The plan would then mute everything and start playing again.
- **Fix**: Treat it as refused sound only within 1 second after we start a clip with sound while the page is visible. Any other pause shows the Play sign and keeps the sound setting.
- **Decision**: FIXED (approved by the user)

### F5 — The place is overwritten before "Oglądaj"

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, "Welcome, end and other states"
- **Detail**: The place is saved "each time a clip becomes current", and the clip behind the welcome is current. Opening and closing the app would overwrite the real place, and on a first visit
  leave a record without a pool, after which every clip would count as "new".
- **Fix**: Save nothing before the first "Oglądaj" of a visit.
- **Decision**: FIXED (approved by the user)

### F6 — The prototype changed after the plan was written

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing; References
- **Detail**: The artifact differs from the copy in the project's files. Version `1798490757-0224` has a bookmark instead of the plus, a new "Nowa rolka" screen, and a button with which a footballer deletes their own clip.
  The screens of this slice (welcome, clip states, empty, end, menu) are the same apart from texts about saving. Deleting is FR-012, parked in the roadmap.
- **Fix**: Name deleting among the things not done here, and note that the copy is older than the artifact.
- **Decision**: FIXED (approved by the user)
