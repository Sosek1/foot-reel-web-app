<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Reel Download

- **Plan**: `context/changes/reel-download/plan.md`
- **Mode**: Deep (verified in the thread itself, without a sub-agent)
- **Date**: 2026-12-29
- **Verdict**: REVISE, SOUND after the fixes
- **Findings**: 0 critical, 3 warnings, 0 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Existing paths ✓, symbols (`ownReelLink`, `signDownload`, `attachment`, `downloadLink`, `watched`, `onReelGone`, `upload_is_allowed_from_app`) ✓, brief↔plan ✓, Progress↔phases ✓ (11 and 13 rows). `signDownload` and `attachment` have no callers beyond the clips and the storage check, both named in the plan.

## Findings

### F1 — On an older iPhone, saving to Photos can lock the button

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1, "Carrying the file"; Phase 2, "The buttons"
- **Detail**: In `sharing` the buttons are disabled until `navigator.share` settles. WebKit bug 231995 (reported for iOS 15 to 16.0) says that after "Save Image" the promise never settled, and that later shares threw until the page was refreshed. It was fixed in WebKit's trunk on 2022-09-09; the page does not name the iOS version that carries the fix. "Save Video" is not mentioned, but it is the same kind of action and it is the plan's main way on an iPhone. The button would stay dead until the footballer leaves the order. The research did not find this. Read through a tool that paraphrases stored copies: https://bugs.webkit.org/show_bug.cgi?id=231995 and its duplicate https://bugs.webkit.org/show_bug.cgi?id=245958.
- **Fix**: Keep the buttons active in `sharing`. The window covers the page, so a tap means that it is closed: `share()` tries again with the file at hand and the old promise is ignored, `download()` works. `InvalidStateError` gives `failed`, whose text offers the download.
  - Strength: no timer and no guess about versions; a phone that behaves gives the same result as before.
  - Tradeoff: on a computer whose window does not cover the page, a second tap shows a failure while the first window is open.
  - Confidence: MEDIUM — the fault is documented for images, not for videos.
  - Blind spot: not tried on a real iPhone.
- **Decision**: FIXED (user, 2026-12-29)

### F2 — The kind of device is missing where the texts need it, and a Mac gets the iPhone's text

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, "Which way for which device"; Phase 2, table of texts
- **Detail**: Only `download` says whether the device is an Apple one, another phone or a computer. The `both` layout needs it too: `too_big` and `started` have separate texts for a phone and a computer. "Apple" is also not defined for a Mac, which would be told to look in "aplikacja Pliki", an app a Mac does not have.
- **Fix**: The function always gives the way and, separately, the device: `apple` (iPhone, iPod, iPad), `phone` (other phones and tablets) or `computer` (a Mac included). The texts follow the device.
- **Decision**: FIXED (user, 2026-12-29)

### F3 — Two states leave a button that does nothing or no button to retry

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, table of states
- **Detail**: (a) While the file is fetched for sharing, `download()` does nothing, but the table disables buttons only in `sharing` and `asking`, so "Pobierz rolkę" looks active and is dead. (b) On an iPhone "Pobierz do Plików" is shown only after a failed share. When that download fails, the text says "Spróbuj ponownie", but the button is gone.
- **Fix**: Both buttons are disabled in `fetching`, with "Przerwij" active; on an iPhone "Pobierz do Plików" stays in both kinds of `failed`.
- **Decision**: FIXED (user, 2026-12-29)
