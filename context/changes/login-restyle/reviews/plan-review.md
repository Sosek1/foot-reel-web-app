<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Login screen refresh

- **Plan**: `context/changes/login-restyle/plan.md`
- **Mode**: Deep (verified in the thread itself, without a sub-agent)
- **Date**: 2026-12-30
- **Verdict**: REVISE, SOUND after the fixes
- **Findings**: 0 critical, 2 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths ✓, symbols (`useDarkPage` and its two callers, `result.error`, `.dark`) ✓, brief↔plan ✓, Progress↔phase ✓ (11 of 11 rows).

The plan was built in a throwaway copy outside the repository and opened in Chromium with a fake API. Confirmed there:

- `npx shadcn add field input-group` creates three files and changes no existing one.
- Lint has no errors; types and the Vite build pass. `npm test` and the deploy dry run were not run.
- No sideways scroll at the plan's four sizes. The eye button is 44x44 px.
- `invalid_credentials` marks both fields; `too_many_attempts`, `no_access`, `network`, `invalid_input` and an unknown code mark none. Each shows its text.
- `text-foreground` keeps the typed text light in marked fields, which the research had not tried.
- With the CSS and script files blocked the page is dark, so `color-scheme` in the HTML works as the research assumed.

Not checked: Safari, a real phone, logging out from either role.

## Findings

### F1 — A saved password breaks the look of the password field

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1, "Login screen", Password
- **Detail**: In shadcn's `InputGroup` the border belongs to the group, and the input inside is square and ends before the eye button. The browser colours only the input when it fills in a saved password. In Chromium, with the `:autofill` state forced, a blue rectangle covers part of the field and its corners stick out past the rounded border. Logging in with a saved password is the usual case on a phone, and the plan leaves its look to the phone check that the implementation thread cannot do. The same split gives the two fields different red borders on wrong details: the group's is at full strength, the e-mail input's at half.
- **Fix**: Use the same `Input` as for the e-mail, with room on the right, and place a ghost `Button` with the eye over its right end. The eye keeps the muted colour, also when the field is marked. `input-group.tsx` is then not needed. Tried in the copy: the fill covers the whole rounded field and both red borders are equal. Picture: `login-restyle/zapisane-haslo-390.png` in the project files (plan on the left, fix on the right). Add the forced `:autofill` state to the browser checks.
- **Decision**: FIXED (user, 2026-12-30)

### F2 — "At most 384 px wide" does not give the approved picture

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 1, "Login screen", Layout
- **Detail**: Read as today's `max-w-sm`, the 384 px include the 24 px side padding. On a 390 px phone that leaves 336 px, and the line about a forgotten password breaks with "nowe." alone on a second line. In the picture the user chose from it fits on one line.
- **Fix**: Say that 384 px is the width of the card, without the side padding (432 px with it). Tried in the copy: the line fits at 390 px, as in the picture. At 360 px it takes two lines either way; `text-balance` splits them evenly.
- **Decision**: FIXED (user, 2026-12-30)

### F3 — One error message is missing from the checks

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Success Criteria and Progress 1.7
- **Detail**: The screen has six messages. The check lists five codes and an unknown one, and leaves out `invalid_input`.
- **Fix**: Add `invalid_input` to the codes that mark no field, in both places.
- **Decision**: FIXED (user, 2026-12-30)
