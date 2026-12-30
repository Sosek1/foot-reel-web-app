<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Remove a Clip Implementation Plan

- **Plan**: context/changes/clip-removal/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-30
- **Verdict**: NEEDS ATTENTION → APPROVED after the fixes (c250128)
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

As found, before the fixes.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Grounding

- Two sub-agents read the diff `4c74d1c..df07d81`, one against the plan and one for safety and patterns. The server, the SQL and the access rules have no findings.
- Before the fixes: 576 tests, `npm run check` and `npm run lint` pass, and the deploy of 40ea4ea is green. After the fixes the same three pass again.
- F1 to F7 were reproduced in Chromium at 390x844 with a mocked API, and the same runs pass after the fixes. The exceptions: F2's sent-reel preview, F7's undo in the preview and F6's expired link in the preview were fixed by reading.
- The scripted runs and screenshots of the implementation thread were not repeated as a whole.
- Row 3.11 (a real iPhone and Android phone) is unticked and was not checked here either.

## Findings

### F1 — A clip paused before its removal stays paused after undo

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx (the effect for an undone removal)
- **Detail**: The plan says that after undo the clip plays. The pause belongs to a showing of a clip, which a removal and its undo do not change. Pause, bin, "Cofnij" gave a frozen clip. The preview already did it right.
- **Fix**: Forget the pause of the restored clip on screen. With reduced motion it still waits for a tap, as any clip does.
- **Decision**: FIXED

### F2 — A removal that fails under the note's drawer tells nobody

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/FootballerScreen.tsx (`onScreen`)
- **Detail**: The drawer counted as looking at the clip, so the message went under the dimmed layer and was cleared as the drawer closed. A sent reel's preview had the same gap: it shows no removal messages.
- **Fix**: Neither counts as on screen, so the short message at the top is used.
- **Decision**: FIXED

### F3 — "Klip nie został usunięty" can be untrue, and the list may not be asked for again

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/FootballerScreen.tsx (`setClipRemoved`), src/react-app/screens/footballer/Watch.tsx
- **Detail**: When only the answer was lost, the message stayed for 6 seconds beside a list that showed the clip as removed. When the list could not be had either, nothing asked for it again until the links were old, and the phone kept offering a removed clip.
- **Fix**: After an unclear answer the list is owed, as after an undo, and the message goes as soon as the list shows the change.
  - Strength: Uses the mechanism the plan already has.
  - Tradeoff: The untrue message can still show for as long as the list takes to come.
  - Confidence: HIGH — both cases reproduced and run again.
  - Blind spot: None significant.
- **Decision**: FIXED

### F4 — Two messages lie on top of each other

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/Player.tsx, ClipPreview.tsx
- **Detail**: Without internet a clip can fail to play and then fail to be removed. Both messages were centred, and the second covered "Spróbuj ponownie".
- **Fix**: The removal's message stands below the clip's own one.
- **Decision**: FIXED

### F5 — An older list clears the list owed after an undo

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Watch.tsx (`fetchList`)
- **Detail**: A list asked for before the undo cleared the debt. If the one asked for after it then failed, the restored clip was missing from "Klipy" and picking.
- **Fix**: Remember the ticket at which the list became owed; only a later list clears it.
- **Decision**: FIXED

### F6 — A clip that an administrator deleted meanwhile

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/footballer/Player.tsx, ClipPreview.tsx
- **Detail**: When a removal answered 404, the player wrote "Tego klipu już nie ma." over the frozen frame. The preview played on and said nothing when the list could not be had. After an undo the preview also did not renew an expired link by itself a second time.
- **Fix**: Both hide the video of such a clip and show the text; an undo gives the preview its one automatic retry back.
- **Decision**: FIXED

### F7 — The focus misses "Cofnij" when the note's drawer is open

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/Player.tsx, ClipPreview.tsx
- **Detail**: The removal was confirmed while the clip lay under the drawer and could not take the focus, which was then lost as the drawer closed.
- **Fix**: The focus moves once nothing lies over the clip.
- **Decision**: FIXED

### F8 — No test pins the administrator's preview of a removed clip in an order

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/worker/clip-removal.test.ts
- **Detail**: The plan names `watchLink` among what tests must pin down. The code was right, but only the order, the lists and the download were tested.
- **Fix**: The same test compares the preview's link too.
- **Decision**: FIXED

### F9 — After a failed attempt the focus may leave the bin

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/Player.tsx, ClipPreview.tsx, RemovedClip.tsx
- **Detail**: The button is disabled while it waits, and some browsers then take the focus from it. Only someone with a keyboard would notice. Not reproduced.
- **Fix**: `aria-disabled` with a guard on the tap instead of `disabled`.
- **Decision**: SKIPPED (the plan asks for a disabled button, and the app is used by touch)
