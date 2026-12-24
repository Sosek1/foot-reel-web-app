---
project: null
context_type: greenfield
created: 2026-12-24
updated: 2026-12-24
checkpoint:
  current_phase: 4
  phases_completed: [1, 2, 3]
  gray_areas_resolved:
    - topic: "context type"
      decision: "greenfield; the repository holds only workflow files"
    - topic: "primary persona"
      decision: "the footballer; the operators' side gets only the necessary minimum in the first version"
    - topic: "insight"
      decision: "manual editing does not pay off in this segment; low cost per reel through automation changes that"
    - topic: "access model"
      decision: "account login; a footballer sees only their own matches, clips and reels"
    - topic: "roles"
      decision: "two roles: footballer and administrator (a member of the team)"
    - topic: "first version scope"
      decision: "scoped down: match upload in the app and direct Instagram export move to later; the administrator panel and support for many footballers stay"
    - topic: "how clips reach the app"
      decision: "the administrator uploads many clips at once in the panel"
  frs_drafted: 0
  quality_check_status: pending
timeline_budget:
  mvp_weeks: 1   # the user said 4 days
---

# Shape Notes — web app for football reels

Project name is not set yet; ask before `/10x-prd`.

## Seed idea

Summarised from the user's description (2026-12-24):

- The offer is a paid service: running footballers' social media, supported by in-house tools so that it takes the operators very little time. If product-market fit appears, the process should be handed over to the players fully automatically.
- The process behind the app has three stages: (1) an AI model, built elsewhere, recognises the player in the match; (2) the montage engine (`Sosek1/ai-reel-montage`) cuts clips and reframes them from 16:9 to 9:16; (3) the operators assemble reels by hand using ready, repeatable effects.
- The web app is the place where the client is connected with the operators. The client can: upload a match recording (from Veo); browse a per-match library of reframed clips and pick those to be made into one or more reels; collect the finished reels, exporting to Instagram or saving to the device.
- Raised by the user as undecided: whether uploading recordings should live in the web app at all.

## Vision & Problem Statement

Footballers in the 3rd and 4th league have plays in their match recordings that they want to show off on social media. Their clubs have no marketing team to run their content or build recognition, and the players usually lack the skills to edit the footage well. Some cut and assemble reels themselves. The moment is after a match; the engine's notes add transfer windows as the peak, and put the cost of commissioning an editor at several dozen euros or dollars per reel.

Insight: manual editing does not pay off in this segment. The lower leagues are too cheap for agencies, and automation changes the cost of a single reel.

## User & Persona

Primary persona: a 3rd or 4th league footballer whose matches are recorded with Veo. The service starts with one specific player.

The operators of the service are present behind the scenes; the first version gives them only the necessary minimum.

## Access Control

Login to an account. Two roles:

| Role | Who | What they do |
|---|---|---|
| Footballer | the client | uploads a match, picks clips, collects reels; sees only their own matches, clips and reels |
| Administrator | a member of the team | puts recordings through the model, reframes them, makes clips available to choose from, assembles the picked clips into the indicated number of reels; sees all clients |

Assumption, not yet confirmed by the user: administrators create the footballers' accounts and there is no open sign-up in the first version.

## Success Criteria

### MVP flow (locked)

1. An administrator creates a footballer's match and uploads many clips to it at once.
2. The footballer logs in, watches the clips, marks those for montage and states the number of reels.
3. An administrator sees the selection, assembles the reels outside the app and uploads the finished ones.
4. The footballer watches the reels and saves them to the device.

Running recordings through the model and the engine, and the montage itself, happen outside the app.

### Primary

- A real footballer completes the whole flow, from choosing clips to saving a finished reel.

### Secondary

- The footballer actually publishes a reel they collected.
- The footballer comes back with another match on their own.

The team's working time per match was considered and left without a target: it will show in practice and be optimised then.

### Guardrails

- A footballer never sees another footballer's material.
- Everything works comfortably on a phone.
- A saved reel has the same quality as the uploaded one.
- A footballer's selection is never lost.

### Deferred from the first version

- Uploading a match recording in the app (see Open Question 2). Until then the recording reaches the team outside the app.
- Exporting straight to Instagram. The footballer saves the reel and publishes it themselves.

## Open Questions

1. **Who or what marks the player's moments in a match?** The engine follows the ball, does not know a specific player, and needs the time windows given to it. The model and the engine are not connected yet. A per-player clip library depends on this. Owner: user. Block: no; in the first version the app receives ready clips, so this belongs to the model and the engine.
2. **How does a match recording get from the footballer to the team in the first version?** Left open for research by the user (2026-12-24): compare what uploading files this large really involves, and whether to build it or start with an existing service. The user considers it an architectural, strongly technical decision. Owner: research, then user. Block: no; uploading was moved out of the first version on 2026-12-24.
   Known so far: a Veo share link does not let its recipient download the recording (https://support.veo.com/hc/en-us/articles/4451490513169); a full match downloads as MP4, by team members only (https://support.veo.com/hc/en-us/articles/4451733961361). The recording used to test the engine is about 2.5 GB (estimate from the engine's notes).

## Forward: tech-stack

- Large-file upload: build or use a ready service. See Open Question 2.

- The user plans to assemble reels in Claude Motion, with skills that apply specific effects at a named second. A tool of the manual montage stage, not of the web app.
