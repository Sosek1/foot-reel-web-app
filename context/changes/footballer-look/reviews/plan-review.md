<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Footballer's Look Implementation Plan

- **Plan**: context/changes/footballer-look/plan.md
- **Mode**: Deep
- **Date**: 2026-12-30
- **Verdict**: SOUND after fixes (REVISE before them)
- **Findings**: 0 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

The files the plan changes exist ✓, the functions it names ✓, brief↔plan ✓, Progress↔phases 5/5, 46/46 rows ✓. No `lessons.md` and no `contract-surfaces.md`.

Checked against the code in this context, without a sub-agent:

- **Back arrow, then a tab (Phase 4).** Tried in Chromium with the real history: with one screen open, `back()` followed at once by `go(-1)` leaves the app, as the plan says. The planned fix (one move fewer) ended at the app's base with two and three screens open, 0 to 20 ms apart, and every move gave its own `popstate`, so the counting in `back.ts` holds. Safari was not tried.
- **The day of a reel (Phase 1).** `watchableClips` already reads the orders with `created_at`, newest first, and the phone's `Order` has `id` and `createdAt`, so no query and no other field is needed. The test that lists the exact fields of a clip (`clips.test.ts:670`) is in a file the plan names.
- **Other users of the changed code.** `clear()` is also used by the administrator's side, which the plan covers. `InReelBadge` is used only by files the plan names.

## Findings

### F1 — Clips keep thin side strips on common iPhones

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2, change 1 (`videoFit`)
- **Detail**: The plan fills the screen when at most 5% of the height is cut. In Safari with its bars the screen is lower than 9:16, so there the height counts, not the width. By Playwright's device list the cut is 5.7% on an iPhone 15, 15 Pro and 16 (393x659), 5.5% on a 14 Pro, 5.6% on a 12 and 13 mini, and 6.1% on a 16e. All of these would get "contain", with strips of about 11 px at both sides, while an iPhone 14 (4.2%) and 16 Pro (4.7%) are filled. The plan's table has only 390x664, which passes.
- **Fix**: Raise the height limit from 5% to 8%, and add 393x659 to the table.
  - Strength: Fills every current iPhone on that list; the user chose that a clip fills the screen.
  - Tradeoff: At most 4% of the height is lost at the top and at the bottom, about 20 px each on an iPhone 15.
  - Confidence: HIGH — calculated for every phone on the list.
  - Blind spot: The sizes come from the list, not from real phones.
- **Decision**: FIXED (user, 2026-12-30)

### F2 — The note's field does not grow by itself

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, change 5
- **Detail**: The field is to start at 64 px and grow with its text. The app's `Textarea` has no such behaviour, and the plan names no way. The CSS for it (`field-sizing: content`) works in Safari only from 26.2 (December 2025, caniuse.com). On an older iPhone the field would stay 64 px high, about two lines, for a note of up to 300 characters: worse than today's 104 px.
- **Fix**: Use `field-sizing: content` with 64 to 104 px where the browser has it, and keep today's 104 px elsewhere.
- **Decision**: FIXED (user, 2026-12-30)

### F3 — Where the preview's buttons stand

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2, change 3
- **Detail**: The buttons' foot is at `--above-menu`, and the preview gets "the same column and buttons". The preview has no menu, so they would hang 84 px above the edge. The prototype puts them at `max(16px, safe area)` there (P:148).
- **Fix**: Say that in the preview the foot is `max(16px, env(safe-area-inset-bottom))`.
- **Decision**: FIXED (user, 2026-12-30)

### F4 — The fix for the back arrow is checked only on a made-up history

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, Success Criteria
- **Detail**: The unit tests use a fake history, and the browser run opens tabs only from a screen at rest. Leaving the app is the worst outcome in this phase.
- **Fix**: Add to the browser run (4.2) a tab tapped right after the back arrow.
- **Decision**: FIXED (user, 2026-12-30)
