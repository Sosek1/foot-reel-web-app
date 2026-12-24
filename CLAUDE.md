# Foot Reel Web App

Web application for presenting cut football clips and assembled reels, together with the API that
exposes the montage engine. The engine is developed in a separate repository,
`Sosek1/ai-reel-montage`; do not copy its code here.

The product is not shaped yet: `/10x-shape` writes `context/foundation/shape-notes.md`. Once that
file exists, read it before proposing anything. Until `/10x-bootstrapper` has run there is no
stack, and stack conventions are added to this file by that step.

# Workflow protocol — READ BEFORE ACTING

This project runs the 10x chain with **one chain step per session**. This is not a style
preference; it is how context is kept small and how the user stays in control.

## Hard rules

1. **One step per session.** Run exactly the chain step this session was opened for. When it is
   done, STOP.
2. **Never start the next step.** Do not chain into the following skill, even when the finished
   step's own output suggests it and even when it would obviously work. Instead: say the step is
   done, name the next step and its model, and let the user open a session for it. The user
   approves every new session by hand, on purpose.
3. **Commit and push before ending the step.** Artifacts in this repository are the only handoff
   between sessions. An uncommitted artifact does not exist for the next session. Commit to
   `main` with a message naming the step, then push.
4. **Read the artifacts, do not re-derive them.** Earlier decisions live in `context/foundation/`
   and `context/changes/`. Read them instead of re-asking the user or re-reasoning from scratch.
5. **If you are unsure which step this session is for, ask.** Do not guess and do not do two.
6. **Research method depends on the question.** Where a slice asks "how long does this take" or
   "does this produce identical output", measure it against the real materials — do not read about
   it. Where a slice asks "which technique", run the three-stage research first: web search, then
   a documentation knowledge base, then synthesis. The `10x-chain` skill says which slices are
   which and what each stage writes.

## In a Claude project

When the step runs in a project thread rather than a terminal, one thread is one session and the
rules above hold unchanged. Invoke `10x-threads` first: it says how to ask, hand over and close
there.

## Model per step

| Step | Model |
|---|---|
| `/10x-idea-check` | Opus |
| `/10x-shape` | Opus |
| `/10x-prd` | Sonnet |
| `/10x-tech-stack-selector` | Sonnet |
| `/10x-bootstrapper` | Sonnet |
| `/10x-agents-md` | Sonnet |
| `/10x-roadmap` | Sonnet |
| `/10x-new` | Sonnet |
| `/10x-research` | Opus |
| `/10x-plan` | Opus |
| `/10x-plan-review` | Opus |
| `/10x-tdd` / `/10x-implement` | Sonnet |
| `/10x-impl-review` | Opus |
| `/10x-archive` | Sonnet |

Opus is the default for judgment work and Sonnet for the rest. Fable is an exception for an
unusually hard research, plan or review step: a new algorithm, an architecture that is hard to
reverse, or a step Opus failed at. Propose it with a reason; the user approves each use.

For the full chain, what each step leaves behind, and the TDD split, invoke the `10x-chain` skill.
