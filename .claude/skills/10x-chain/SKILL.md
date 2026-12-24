---
name: 10x-chain
description: The 10x workflow chain for this project — which step comes next, which model runs it, what artifact it must leave behind, and which plan phases go through TDD. Use when starting a session and unsure which step it is for, when a step has just finished and the next one needs naming, or when the user asks "co dalej", "what's next", "which model for this step".
---

# 10x chain for Foot Reel Web App

Every chain step runs in its own session. The session protocol and the model table are in
`CLAUDE.md`, which loads automatically; this skill carries the detail. In a Claude project, a
session is a thread: see `10x-threads`.

## Why one step per session

Each step produces an artifact and consumes the previous one. Running two steps in one session
fills the context with the first step's reasoning, and the user loses the checkpoint where they
would have caught a wrong turn. The artifacts, not the conversation, are the handoff.

## The chain

This is a greenfield product. The order follows from what each skill reads: a step whose input is
missing refuses or asks to run the earlier one first.

| # | Step | Model | Reads | Leaves behind |
|---|---|---|---|---|
| 1 | `/10x-idea-check` | Opus | the user's idea | a recommendation in the conversation, no file |
| 2 | `/10x-shape` | Opus | the idea description from step 1 | `context/foundation/shape-notes.md` |
| 3 | `/10x-prd` | Sonnet | `shape-notes.md` | `context/foundation/prd.md` |
| 4 | `/10x-tech-stack-selector` | Sonnet | `prd.md` | `context/foundation/tech-stack.md` |
| 5 | `/10x-bootstrapper` | Sonnet | `tech-stack.md` | scaffolded project + verification log |
| 6 | `/10x-roadmap` | Sonnet | `prd.md`, `tech-stack.md`, the scaffold | `context/foundation/roadmap.md` |
| | — then, per roadmap slice — | | | |
| 7 | `/10x-new` | Sonnet | change-id from the roadmap | `context/changes/<change-id>/change.md` |
| 8 | `/10x-research` | Fable | `change.md` | `research.md` in the change folder |
| 9 | `/10x-plan` | Fable | `research.md` | `plan.md`, `plan-brief.md` |
| 10 | `/10x-plan-review` | Fable | `plan.md` | `reviews/plan-review.md` |
| 11 | `/10x-tdd` or `/10x-implement` | Sonnet | the reviewed plan | code + flipped Progress rows |
| 12 | `/10x-impl-review` | Fable | the finished implementation | `reviews/impl-review.md` |
| 13 | `/10x-archive` | Sonnet | the reviewed change | folder in `context/archive/`, slice `done` |

Steps 1–6 run once. Steps 7–13 repeat per slice, in full, one change at a time. When every slice
is `done`, `/10x-roadmap` closes the milestone and opens the next one.

`/10x-shape` scores any repository with git history as brownfield. This one has history only
because the workflow was committed first: choose greenfield. The brownfield skills
`/10x-stack-assess` and `/10x-health-check` are not part of this chain.

To find the current step, do not trust a note: look at which artifacts exist in
`context/foundation/`, then run `/10x-status` for the open changes.

## Going back

- An input is missing: return to the step that leaves it.
- PRD gaps block the stack or the roadmap: `/10x-shape`, then `/10x-prd`.
- Plan review says REVISE: fix during triage, in the same session. RETHINK: `/10x-plan` again,
  then a new review.
- The plan does not match reality: `/10x-plan`, then a new review.
- Implementation review: small fixes during triage. REJECTED or large fixes: step 11 again, then
  a new review.

## How to research a slice

- **Empirical questions** ("how long does it take", "is the output identical"): measure on real
  materials and cite the measurement.
- **Technique questions** ("which approach"): web search first
  (`research/web-findings.md`), then library documentation (`research/knowledge-base.md`), then
  `/10x-research` as the synthesis. Commit after each stage.

## Which plan phases go through TDD

- **`/10x-tdd`**: logic with assertable inputs and outputs, such as API contracts, validation,
  state transitions and calculations.
- **`/10x-implement`**: scaffolding, wiring, configuration, styling and anything judged by eye.

When a phase sits on the boundary, split it in the plan.

## Situational skills, outside the order

| When | Skill | Model |
|---|---|---|
| A bug, or doubt that this is the right problem | `/10x-new`, then `/10x-frame`, then step 9 | Fable |
| Choosing hosting, after step 4 | `/10x-infra-research` | Fable |
| First browser tests | `/10x-e2e-setup`, then `/10x-e2e` inside step 11 | Sonnet |
| A view that already renders should look better | `/10x-ui`, then step 7 | Sonnet |
| Test strategy, once the product works | `/10x-test-plan` | Fable |
| A recurring mistake or rule | `/10x-lesson` | Sonnet |

Suggest them when they fit; the user decides.

## Closing a step

1. Confirm the step's artifact exists and is complete.
2. Commit with a message naming the step and push to `origin main`.
3. Say the step is done, name the next step and its model, and stop. Do not start it.
