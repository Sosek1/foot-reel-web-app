<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Send Selection Implementation Plan

- **Plan**: context/changes/send-selection/plan.md
- **Mode**: Deep (code checked in the review's own context, without a sub-agent)
- **Date**: 2026-12-28
- **Verdict**: REVISE; SOUND after the fixes (all nine approved by the user on 2026-12-28)
- **Findings**: 0 critical, 7 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths: all existing files named in the plan are there. Symbols (`watchableClips`, `deleteClip`, `signPut`, `prepareUpload`, `relink`, `createClipsTable`, `requireUser`) found. Brief and plan agree.
Progress matches the success criteria word for word in all five phases (53 rows).

Claims checked in the code and confirmed: deletion removes the file first and asks about nothing else (`clips.ts:deleteClip`); the guard covers only `/api/clips/*` (`index.ts`); a link is signed together with its content type
(`storage.ts:sign`); the fake knows only `clips` and `eq`; a deploy starts only from `main` (`deploy.yml`). Nothing was run on a real phone, in Safari or against the real Supabase.

## Findings

### F1 — The phone's Back leaves the app in the middle of an order

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phases 4 and 5; "What We're NOT Doing" (no router)
- **Detail**: The app never touches browser history (no use of `history` or `popstate` in `src/react-app`). Until now there were two flat tabs. This plan adds screens inside screens: picking, preview, notes, sent, a sent reel. Back on Android, or the swipe from the edge in Safari, would leave the site from any of them. The draft survives, but the footballer is thrown out just before sending. The plan does not mention it.
- **Fix A ⭐ Recommended**: Back closes the top screen, through one history entry per opened screen, without a router
  - Strength: Works as people expect on Android; screens and state stay as planned.
  - Tradeoff: A small module and a few more checks; the buttons on the screens must use the same way back.
  - Confidence: MEDIUM — a standard browser mechanism, but the edge swipe in Safari is not tried.
  - Blind spot: Behaviour when the page is reloaded inside a screen; the plan has to say that it opens from the welcome.
- **Fix B**: Leave it, and list it as known
  - Strength: Nothing to build.
  - Tradeoff: The first real footballer on Android will most likely meet it.
  - Confidence: HIGH — no code changes.
  - Blind spot: None significant.
- **Decision**: FIXED (Fix A)

### F2 — The order's place in the shared queue is not decided

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 3 "Rules of saving"; Phase 4 "Rules of the unsent order"
- **Detail**: Saves and the order share one queue, which stops at a network failure and starts again by itself on `online` and every 30 seconds. Read literally, an order behind failed saves is either never tried, or is sent by itself later. The second breaks "nothing is sent again by itself", and sending is final.
- **Fix**: The order goes right after the request in progress, ahead of waiting saves, also when the queue is stopped. It is tried once and then leaves the queue; only saves are repeated by themselves.
  - Strength: Fits the plan's own rules: the order carries its own clips and does not depend on saves.
  - Tradeoff: None significant.
  - Confidence: HIGH — the server does not need the saves to take an order.
  - Blind spot: None significant.
- **Decision**: FIXED

### F3 — Sent clips can show as saved again

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 "Rules of saving"; Critical Implementation Details, "one request at a time"
- **Detail**: The rule about a late list covers taps only. A `GET /api/clips` asked for before the order was stored and answered after it still says `marked: true`, so the clips just sent come back as saved. The plan also does not say that the phone itself stops showing them.
- **Fix**: On success the phone un-saves the order's clips at once, and a list asked for before that does not bring them back; a test for it in 4.1.
- **Decision**: FIXED

### F4 — Refusals while sending, and the unit of 1000 characters

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 "Rules of the unsent order"; "Rules of an order"
- **Detail**: The draft's rules name success, unclear answers, `clips_gone` and `id_taken`. A 401 (session ended while writing), a 403 and a 400 are left to the implementer, though "nothing is lost" depends on them. "1000 characters" has no unit: an emoji is one or two, depending on how the phone and the server count.
- **Fix**: 401 and 403 keep the draft and go to `onRefused`; after login it waits as an attempted one. 400 keeps it and shows "Nie udało się wysłać.". Characters are counted as `string.length` on both sides, as `maxLength` does. A check of a 401 while sending joins the scripted run.
- **Decision**: FIXED

### F5 — Missing pictures are invisible to the administrator

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, Upload queue
- **Detail**: A picture that fails "changes no file's result", and the administrator's list has no pictures. If Safari makes none, which is untested, every file still says "dodany" and only the footballer sees plain tiles.
- **Fix**: The upload's summary adds "bez miniatury: 3" when some are missing. The files' own results stay as planned.
- **Decision**: FIXED

### F6 — A swipe that starts on the top bar does nothing

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4, Entry points
- **Detail**: Research (section 5) measured that a swipe starting on a control beside the scrolled area moves nothing, and Phase 3 moves the button column inside for that reason. Phase 4 then adds a wide bar "at the top of the player" without saying where it lies. Going back to the previous clip is a swipe down, which often starts high on the screen.
- **Fix**: The bar lies inside the scrolled area like the column, and check 4.3 includes a swipe that starts on it.
- **Decision**: FIXED

### F7 — Phase 2 waits for the user with its work only in the container

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, Implementation Note
- **Detail**: "Commit the phase locally, ask once more, and wait". The container is reclaimed when idle, so an unpushed phase can be lost while waiting for the SQL.
- **Fix**: Push it to the thread's own branch, which deploys nothing (`deploy.yml` starts from `main` only), and to `main` after the confirmation.
- **Decision**: FIXED

### F8 — Layers at the top and over the button column

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, Player; Phase 4, Entry points
- **Detail**: The dark gradient is drawn after the scrolled area (`Player.tsx`), so buttons moved inside would lie under it and look dimmed. A bare `z-index` would lift them above the other tabs too. "Zapiszemy, gdy wróci internet" and the later bar both sit at the top. The text is also wrong when the server, not the connection, failed.
- **Fix**: The buttons lie above the gradient, inside a player that is its own layer (`isolate`); the status text goes below the bar; it reads "Jeszcze nie zapisano. Spróbujemy ponownie." for a server failure.
- **Decision**: FIXED

### F9 — Sound in the preview is not decided

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4, Picking and preview
- **Detail**: The preview has no sound button, in the plan or in the prototype, and nothing says whether it plays with sound.
- **Fix**: It follows the player: with sound only if the footballer turned sound on there.
- **Decision**: FIXED
