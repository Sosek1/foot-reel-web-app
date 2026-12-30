<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Note on a Clip Implementation Plan

- **Plan**: context/changes/clip-notes/plan.md
- **Mode**: Deep (claims checked in this context, without a sub-agent)
- **Date**: 2026-12-30
- **Verdict**: REVISE → SOUND after the fixes
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths ✓, symbols ✓ (`failed`, `bodyOf`, `Marks.ticket`, `useVisibleArea`, `sentAt`, `Over`, `covered`, `back.block`), brief↔plan ✓, Progress↔phases 30/30 ✓. The phone's `WatchableClip` is in `src/react-app/lib/watching.ts`; its fixture in `watching.test.ts` needs the new field too.

## Findings

### F1 — An order left open does not show a newer note

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 2
- **Detail**: The plan promises that the team always sees the newest note. `AdminOrder.tsx` loads the order on opening and after a change of its reel, and never again. The team edits outside the app, so the order may stay open for hours while the footballer changes a note. No phase covers this. The footballer's own screen already fetches again on return (`FootballerScreen.tsx`, `showsOrders`).
- **Fix**: Fetch the order again when the page becomes visible. `load` is safe to repeat: it keeps the screen when it fails, and `forget` drops only a reel already sent.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F2 — A save without an answer leaves the phone with the wrong note

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, changes 1, 3 and 5
- **Detail**: On `offline` or `failed` the server may have stored the text all the same. The phone then keeps the old note. If the footballer puts the old text back, "Unchanged text closes the drawer without a request" applies, and the team reads the text that was withdrawn. If they close the drawer, the phone shows the old note and the team the new one, until some later list.
- **Fix**: After such an outcome the drawer always sends, also when the text equals the known note; and closing it then fetches the list again. A clip that is gone also fetches the list.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F3 — The drawer opens beneath the preview

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, change 5; Phase 4, change 2
- **Detail**: The stack's layers have no `z-index` and make no stacking context, while `ClipPreview` has `z-10` inside its layer. So a later layer without its own `z-index` is drawn under the preview. Confirmed in Chromium with the same nesting: the point on the screen belongs to the preview; with `isolation: isolate` on the layers it belongs to the drawer.
- **Fix**: Give each layer of the stack `isolate`, in Phase 3.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F4 — "Changed after sending" compares two clocks

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, changes 2 to 4
- **Detail**: `updated_at` comes from the Worker's clock, `orders.created_at` from the database's. A difference between them can mark a note as changed after sending when it was saved just before, or miss one saved just after. Unlikely, but no test can show it.
- **Fix**: The Worker sends the word `now` as `updated_at`, which PostgreSQL reads as its own time. Run on a local PostgreSQL 16 as `service_role`, with the kind of upsert from JSON that PostgREST makes: the second write moved the date by the database's clock. PostgREST itself was not run, so the storage of a real date is seen first on Supabase. The SQL file does not change.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F5 — The drawer may not fit above the keyboard

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 3 and criterion 3.6
- **Detail**: Title, text, the line about a clip in a reel, four rows, an error and the button add up to roughly 330 px. A small iPhone leaves about 290 px above the keyboard (both are estimates). The plan has no rule for that, and the scripted run names no height.
- **Fix**: The sheet is never taller than the visible area; the part above the button scrolls and the button stays. The run uses 360x280 with every line and the error shown.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)

### F6 — A save that ends late can close the "sent" screen

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 5
- **Detail**: While a note is being saved over picking, `check` in `FootballerScreen` may replace the whole stack with the "sent" screen; `back.replace` ignores the block. The save then ends with `back.close()`, which closes whatever is on top: the "sent" screen. The plan names the replacement but not this.
- **Fix**: After a save, close only when this drawer is still the top screen.
- **Decision**: FIXED in plan (user, 2026-12-30: all six)
