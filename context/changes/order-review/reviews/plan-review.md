<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Order Review Implementation Plan

- **Plan**: context/changes/order-review/plan.md
- **Mode**: Deep (code checked in the review's own context, without a sub-agent)
- **Date**: 2026-12-29
- **Verdict**: REVISE; SOUND after the fixes (all seven approved by the user on 2026-12-29)
- **Findings**: 0 critical, 5 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths: all existing files named in the plan are there. Symbols (`readAll`, `clips.list`, `listFootballers`, `createBack`, `linkParts`, `sentAt`, `clipsText`, `ClipPicture`, `deleteClip`, `watchableClips`) found. Brief and plan agree.
Progress matches the success criteria word for word in all five phases (45 rows before the fixes).

Claims checked in the code and confirmed: everything under `/api/admin/*` is behind the guard (`index.ts`); `Layout` is used only by `AdminScreen`, and `FootballerScreen` takes only its type; confirming is separate and repeatable (`clips.ts`, `confirmUpload`);
the fakes can answer a list of all orders without a new query form; a failed smoke test comes after the deploy, so the new version stays live (`deploy.yml`).
Nothing was run in Safari, on a phone or against the real R2.

## Findings

### F1 — A preview opened during an upload cannot be closed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, "Footballer's page" and "Deleting from the preview"
- **Detail**: While an upload runs, Back is blocked. In `lib/back.ts` a block stops `close()` for every screen, and the preview closes the same way by its button, Escape and Back. Today a clip can be watched during an upload; in Phase 4 the administrator would be stuck in the preview until the upload ends. The same page now also shows a new password, which is seen only once, and Back would close the page under it.
- **Fix**: Block Back only while the footballer's page itself is on top, and also while the password dialog is open. Add a check: during an upload a preview opens and closes, and the upload goes on.
- **Decision**: FIXED

### F2 — In "Wyślij klipy" the phone's Back leaves the app and loses the files

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 5, "The upload above the tabs"
- **Detail**: Phase 4 blocks Back during an upload because the page is a screen on the stack. Phase 5 moves the upload to a tab, where the stack is empty, so Back leaves the app. The plan relies on `beforeunload`, which Safari on iOS does not handle [ios]. Files not yet sent are not in the pool, so all of them would have to be uploaded again; today the finished ones stay.
- **Fix A ⭐ Recommended**: While there are unsent files, Back with no screen open asks "Porzucić niewysłane pliki?" instead of leaving
  - Strength: One question, the same as for the other ways of losing files; works where `beforeunload` does not.
  - Tradeoff: `createBack`, shared with the footballer, gains a guard entry, with tests.
  - Confidence: MEDIUM — the same mechanism as the present screens; the edge swipe in Safari is not tried.
  - Blind spot: Closing the tab or the browser on an iPhone still cannot be stopped.
- **Fix B**: Leave it, and describe it in the README
  - Strength: Nothing to build.
  - Tradeoff: One wrong swipe on an iPhone loses the whole upload without a question.
  - Confidence: HIGH — no code changes.
  - Blind spot: None significant.
- **Decision**: FIXED (Fix A)

### F3 — Adding and removing files during the sending is not decided

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5, "Upload queue" and "Removing a file that was never confirmed"
- **Detail**: The queue has a state `publishing`, but `add`, `remove` and `clear` do not say what they do in it. The dangerous case is removing: `confirmUpload` checks the file and then adds the row, while the new deletion of an unconfirmed file deletes the file when there is no row. If the two meet, the footballer gets a clip in the pool that has no file.
- **Fix**: While files are being published, `add`, `remove`, `retry` and `clear` do nothing, and their buttons, the change of recipient and logging out are disabled. It lasts seconds. Add a test.
- **Decision**: FIXED

### F4 — The download link can fail for a reason that is not R2's

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, "Download link" and "Proof on the real bucket"
- **Detail**: The header holds spaces. `aws4fetch` signs them as `%20` but writes them into the link as `+` (run in this review). Whether the real R2 reads `+` as a space is not known; if not, it refuses the link with 403. The storage check would then report `r2_download`, and the plan would give up the download, although R2 supports it.
- **Fix**: Write spaces as `%20` in the finished link (a real plus is already `%2B`), and let the check's log tell a refused link (its status) from a missing header. Only a 200 without the header leads to the plan's way out.
- **Decision**: FIXED

### F5 — "Wyślij klipy" does not say what happens with nothing to send

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5, "Screen"
- **Detail**: Three cases are open. When all chosen files are already in the pool or rejected, the button has no text. When every confirmation is refused, "no ready file is left" shows "Wysłano 0 klipów". When a sending needs a second try, the number on the sent screen could be only that of the second try.
- **Fix**: With nothing ready the button reads "Wyślij" and is disabled. The sent screen appears only when at least one clip was sent; otherwise the list stays with the failed files. Its number counts all clips sent since the last sent screen.
- **Decision**: FIXED

### F6 — One failed file blocks downloads in orders

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5, "The upload above the tabs"
- **Detail**: "Unsent" includes failed files, and "Pobierz" is disabled while anything is unsent. A failed file left on the list after a sending would block all downloads, although nothing would be interrupted.
- **Fix**: Failed files alone neither disable "Pobierz" nor make the page ask when closed. Changing the recipient and logging out still ask.
- **Decision**: FIXED

### F7 — Logging out can overtake the deletion of dropped files

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5, "Upload queue", `clear()`
- **Detail**: `clear()` asks the server to delete up to 100 files, and logging out right after it ends the session those requests need. The files would stay in R2, unseen, and a late 401 could stop something else.
- **Fix**: Deletions go three at a time, and their 401 or 403 is ignored. Logging out waits for them, at most 5 seconds.
- **Decision**: FIXED

## Sources

- [ios] https://developer.apple.com/forums/thread/744732 (title only: "Safari on iOS doesn't handle beforeunload")
