<!-- PLAN-REVIEW-REPORT -->
# Plan Review: An Order And Its Finished Reel

- **Plan**: context/changes/admin-order-view/plan.md
- **Mode**: Deep (claims checked in the code by the reviewer, without a sub-agent; one browser measurement)
- **Date**: 2026-12-31
- **Verdict**: SOUND after the fixes (REVISE before them)
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING, fixed |
| Plan Completeness | WARNING, fixed |

## Grounding

Paths ✓, symbols ✓, brief↔plan ✓, Progress↔phases ✓ (equal word for word, also after the fixes). Confirmed in the code: `reel.start` is called only from
`ReelReview`; the API needs no change; `useReelVideo` has two callers, both the footballer's; the panel's window listener adds files only
on "Wyślij klipy"; the bar and the order are both `inert` under the check and the previews.

## Findings

### F1 — "Podmień rolkę" in the bar can be there and do nothing

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 3
- **Detail**: The bar decides from what `onLoaded` last reported. `AdminScreen.tsx` keeps that in `loaded` and never clears it, so opening
  the same finished order a second time shows the button at once, while the order is still loading and the ref to the file window is
  empty. When that load fails, the dead button stays.
- **Fix**: Clear `loaded` when the order closes, so the button waits for this opening's answer. Check it in the browser run.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F2 — One column on a wide window has no size for the reel

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, changes 3 and 5
- **Detail**: The number of columns follows the content's width, but the dashed 9:16 field and the upload's frame come "from `md` up". At
  768 px with the side column shown there is one column of 464 px, and the plan limits the reel's size only "with two". A 9:16 field as wide as
  that column would be 825 px tall and push the notes and clips off the screen.
- **Fix**: In one column every 9:16 frame has the phone's height, `min(54dvh, 480px)`, whatever the window's width.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F3 — A link inside a sentence leaves a hole in the notes

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — worth pausing; real tradeoff
- **Dimension**: Blind Spots
- **Location**: Phase 1, change 1
- **Detail**: The plan, like the prototype, takes every address out of the text and lists the links beneath. "Muzyka z https://a, ujęcia jak w
  https://b" becomes "Muzyka z , ujęcia jak w" and two links, and nothing says which one is the music. Today the text is whole, so this
  loses something the team needs to make the reel (MS-08 keeps what works).
- **Fix**: An address alone on its line leaves the text, as in the prototype. One within a line stays there in its short form. All links are
  still listed beneath.
  - Strength: Nothing the footballer wrote loses its meaning; notes that are only a link still look as in the prototype.
  - Tradeoff: Differs from the prototype; a link within a sentence is seen twice, as today.
  - Confidence: HIGH — `linkParts` already gives the parts in order.
  - Blind spot: How footballers really write their notes is not known yet.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F4 — Opening the preview downloads the same reel a second time

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — worth pausing; real tradeoff
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 2; Performance Considerations
- **Detail**: The plan counts one download of up to 100 MB for each opening. The preview asks for its own link, which is signed anew, so for the
  browser it is another file. Measured in Chromium with a 25 MB video: under the same address the second player downloaded nothing,
  under another one the whole file again.
- **Fix**: The click passes the player's link on, and `AdminClipPreview` starts with it. If it does not play, "Spróbuj ponownie" asks for a new
  one, as today.
  - Strength: The preview starts at once and a phone does not download up to 200 MB; the footballer's full screen does the same.
  - Tradeoff: One more optional property in the preview, which clips do not use.
  - Confidence: MEDIUM — measured only in Chromium; Safari may still download again, which is no worse than the plan.
  - Blind spot: A link older than an hour needs one automatic new request, or the preview would open with an error.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)

### F5 — The highlight cannot know whether the file would be taken

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 2
- **Detail**: The column is to be highlighted "only when it would be taken", but while a file is dragged the browser does not give its name
  or size, which `problemOf` needs.
- **Fix**: The highlight depends only on whether the column takes files now, and on files being dragged rather than text. The file itself is
  judged after the drop.
- **Decision**: FIXED — fix written into the plan (user, 2026-12-31)
