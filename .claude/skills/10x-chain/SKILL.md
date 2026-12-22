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

| # | Step | Model | Leaves behind |
|---|---|---|---|
| 1 | `/10x-shape` | Opus | `context/foundation/shape-notes.md` |
| 2 | `/10x-prd` | Sonnet | `context/foundation/prd.md` |
| 3 | `/10x-tech-stack-selector` | Sonnet | `context/foundation/tech-stack.md` |
| 4 | `/10x-bootstrapper` | Sonnet | scaffolded project + verification log |
| 5 | `/10x-roadmap` | Sonnet | `context/foundation/roadmap.md` |
| | — then, per roadmap slice — | | |
| 6 | `/10x-new` | Sonnet | `context/changes/<change-id>/change.md` |
| 7 | `/10x-research` | Fable | `research.md` in the change folder |
| 8 | `/10x-plan` | Fable | `plan.md` in the change folder |
| 9 | `/10x-plan-review` | Fable | `reviews/plan-review.md` |
| 10 | `/10x-tdd` or `/10x-implement` | Sonnet | code + flipped Progress rows |
| 11 | `/10x-impl-review` | Fable | `reviews/impl-review.md` |
| 12 | `/10x-archive` | Sonnet | change folder moved to `context/archive/` |

Steps 1–5 run once. Steps 6–12 repeat per slice, in full.

To find the current step, do not trust a note: look at which artifacts exist in
`context/foundation/`, then run `/10x-status` for the open changes.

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

## Situational skills, outside the chain

`/10x-frame` (doubtful framing), `/10x-infra-research` (deployment platform), `/10x-e2e-setup` and
`/10x-e2e` (browser-level risks), `/10x-ui` (a view that already renders), `/10x-test-plan` (once
a product exists). Suggest them when they fit; the user decides.

## Closing a step

1. Confirm the step's artifact exists and is complete.
2. Commit with a message naming the step and push to `origin main`.
3. Say the step is done, name the next step and its model, and stop. Do not start it.
