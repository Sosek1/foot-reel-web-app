<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Reel Delivery

- **Plan**: context/changes/reel-delivery/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-29
- **Verdict**: NEEDS ATTENTION → APPROVED after the fixes
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

As found, before the fixes.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F1, F3, F4) |
| Scope Discipline | PASS |
| Safety & Quality | WARNING (F1, F2) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F5) |
| Success Criteria | PASS |

## Evidence

- `npm test` (426 tests, 428 after the fixes), `npm run check` and `npm run lint` pass. The deploy of phase 3 (`d9a0574`) succeeded.
- F1, F2 and F3 were reproduced in Chromium on the local app with the fake server and local R2, and the same script was run again after the fixes. F4, F5 and F6 come from reading the code; F6 has a unit test.
- Access was traced from route to key: whose reel it is comes only from the stored order and the session, and every refusal to a footballer is the same 404. The order of cleanup and removal matches the plan.
- The earlier scripted runs of phases 2 and 3 are not in the repository, so their ticks could not be checked again. Row 2.2 could not have noticed F1: the state at the end was right.
- Manual rows 3.13 and 3.14 (a real reel, an iPhone and an Android phone) are still open. The user tests them later.

## Findings

### F1 — The reel starts over whenever the footballer's screen changes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/use-reel-video.ts
- **Detail**: The effect that asks for the link depended on `onGone`, which is new on every render of `FootballerScreen`. Turning the sound on, opening and closing the full screen, and coming back to the app each asked for a new link and made a new video, which began again and was downloaded again. On an iPhone the sound could also have been refused, because the new video starts outside the tap. Reproduced: 5 links for one viewing, time back to 0 after "Włącz dźwięk".
- **Fix**: Keep the callbacks in a ref, as `Player.tsx` does, so that only another order asks for a link.
- **Decision**: FIXED. In the same run: 1 link, and the time goes on from 4.0 to 4.8 s across the tap.

### F2 — After sending or removing, one failed refresh leaves a false screen without a way out

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/admin/AdminOrder.tsx, OrderReel.tsx
- **Detail**: If the order could not be fetched again, the panel kept saying "Wysyłanie do piłkarza…" about a reel that had arrived, or "Widać ją u piłkarza" about a removed one, until the order was opened anew. Both reproduced.
- **Fix**: Say that the order could not be refreshed and may be out of date, with "Spróbuj ponownie"; a reel that arrived says "Rolka dotarła do piłkarza.".
- **Decision**: FIXED

### F3 — Logging out goes on although nobody knows whether the reel arrived

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/AdminScreen.tsx, `logOut`
- **Detail**: The action remembered the reel's state from the press of "Wyloguj". When the reel became `unclear` while the question was open and the server then did not answer for 5 s, the panel logged out. The plan allows it only once the reel was stopped or had arrived. Reproduced.
- **Fix**: Read the state at the moment of "Porzuć".
- **Decision**: FIXED

### F4 — Back drops a failed reel that its question does not mention

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/AdminScreen.tsx, Back's guard
- **Detail**: With clips on their way and a failed reel, the question spoke only of clips, but agreeing also dropped the reel and its "Spróbuj ponownie".
- **Fix**: Back leaves a failed reel alone.
- **Decision**: FIXED

### F5 — An older answer could bring a removed reel's card back

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/react-app/screens/admin/AdminOrder.tsx, `load`
- **Detail**: Fetches could overtake each other; `use-orders.ts` guards against that, this screen did not.
- **Fix**: The same counter.
- **Decision**: FIXED

### F6 — An ended session is not noticed when an upload is dropped

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/lib/reel-upload.ts, `cancel`
- **Detail**: 401 and 403 were handled only when cancelling from `unclear`. Otherwise "Przerwij" looked successful although the file stayed in the bucket.
- **Fix**: Leave the panel there too, with a test.
- **Decision**: FIXED

### F7 — Dropping an unclear replacement can still, very rarely, lose the old reel

- **Severity**: OBSERVATION
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Safety & Quality
- **Location**: src/worker/reels/reels.ts, `confirmReel` and `discardReel`
- **Detail**: If the file is deleted just after the confirmation's second look at it, the older reel is cleaned up and the new row is deleted too. The order is then "W montażu" and the reel has to be sent again. The plan review accepted this window of one storage call (its F2).
- **Fix**: Closing it needs a lock or a state in the table.
- **Decision**: ACCEPTED (known limit, already in the approved plan)

### F8 — A phone that pauses instead of refusing sound shows the play sign

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/react-app/screens/footballer/ReelPlayer.tsx, ReelFullScreen.tsx
- **Detail**: `Player.tsx` treats a pause within a second of a start with sound as a refusal and goes on muted. The reel's players show the play sign, and one tap goes on. It cannot be checked without a phone.
- **Fix**: Take over the rule from `Player.tsx` if the check on an iPhone (3.14) shows it.
- **Decision**: SKIPPED (waits for row 3.14)

### F9 — Small differences from the plan's wording

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: ReelFullScreen.tsx, use-reel-video.ts, OrderReel.tsx
- **Detail**: (a) The full screen loads over black, not over the reel's picture. (b) The 15 s limit counts for the video, not for the link, so on a dead connection the message can take about two minutes. (c) While a replacement is on its way or has failed, the card of the present reel is hidden.
- **Fix**: None now. (a) and (b) can go with the footballer's next screens, (c) with the user's new design of the administrator's side.
- **Decision**: SKIPPED
