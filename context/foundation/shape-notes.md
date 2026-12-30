---
project: "Foot Reel"
context_type: greenfield
created: 2026-12-24
updated: 2026-12-24
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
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
    - topic: "end of the app's scope"
      decision: "the first version ends at choosing clips; finished reels are sent to the footballer by link, outside the app"
    - topic: "clip library"
      decision: "one pool per footballer across matches, so one reel can mix matches; filtering by match later"
    - topic: "browsing"
      decision: "engaging, one clip at a time with swiping and marking (TikTok / Tinder style), not a flat list"
    - topic: "what the footballer indicates"
      decision: "moments and the number of reels; splitting into reels and montage stay with the team"
    - topic: "domain rule"
      decision: "a sent selection becomes an order that moves through fixed stages"
    - topic: "changing a sent selection"
      decision: "locked after sending; the footballer can place a new order, also from the same clips"
    - topic: "removed clips"
      decision: "cannot enter a new order, and an order already sent keeps it (changed by the user 2026-12-30); removal can be undone"
    - topic: "scale and deadline"
      decision: "a handful of users; hard deadline of 4 days from 2026-12-24"
    - topic: "must-have set for the deadline"
      decision: "notes, clip removal and both order-stage functions (FR-008, FR-010, FR-011, FR-012) demoted to nice-to-have; 7 must-haves remain"
  frs_drafted: 12
  quality_check_status: accepted
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: medium   # ballpark: dozens of short video clips per match
timeline_budget:
  mvp_weeks: 1   # the user said 4 days
  hard_deadline: 2026-12-28
  after_hours_only: true   # assumption, asked but not answered
---

# Shape Notes — Foot Reel

## Seed idea

Summarised from the user's description (2026-12-24):

- The offer is a paid service: running footballers' social media, supported by in-house tools so that it takes the operators very little time. If product-market fit appears, the process should be handed over to the players fully automatically.
- The process behind the app has three stages: (1) an AI model, built elsewhere, recognises the player in the match; (2) the montage engine (`Sosek1/ai-reel-montage`) cuts clips and reframes them from 16:9 to 9:16; (3) the operators assemble reels by hand using ready, repeatable effects.
- The web app is the place where the client is connected with the operators. The client can: upload a match recording (from Veo); browse a per-match library of reframed clips and pick those to be made into one or more reels; collect the finished reels, exporting to Instagram or saving to the device.
- Raised by the user as undecided: whether uploading recordings should live in the web app at all.

## Vision & Problem Statement

Footballers in the 3rd and 4th league have plays in their match recordings that they want to show off on social media. Their clubs have no marketing team to run their content or build recognition, and the players usually lack the skills to edit the footage well. Some cut and assemble reels themselves. The moment is after a match; the engine's notes add transfer windows as the peak, and put the cost of commissioning an editor at several dozen euros or dollars per reel.

Insight: manual editing does not pay off in this segment. The lower leagues are too cheap for agencies, and automation changes the cost of a single reel.

At 100x the scale, the user expects manual montage to be replaced by montage from a prompt.

## User & Persona

Primary persona: a 3rd or 4th league footballer whose matches are recorded with Veo. The service starts with one specific player.

The operators of the service are present behind the scenes; the first version gives them only the necessary minimum.

## Access Control

Login to an account. Two roles:

| Role | Who | What they do |
|---|---|---|
| Footballer | the client | browses their clips, marks moments, states the number of reels; sees only their own material |
| Administrator | a member of the team | puts recordings through the model, reframes them, makes clips available to choose from, assembles the picked clips into the indicated number of reels; creates footballers' accounts; sees all clients |

Administrators create the footballers' accounts; there is no open sign-up in the first version. The user does not mind who creates them, as long as it is done from the interface.

## Success Criteria

### MVP flow (locked)

1. An administrator uploads many clips at once to a footballer's pool.
2. The footballer logs in and goes through the clips one at a time, marking the moments they want to show off.
3. The footballer states the number of reels and sends the selection, which becomes a locked order.
4. An administrator sees the order and starts the montage.

Outside the app: running recordings through the model and the engine, the montage, and sending the finished reel to the footballer by link.

Revised in phase 4: the flow originally also covered uploading, watching and saving finished reels in the app. The user cut these because the team writes to the footballer anyway.

### Primary

- A real footballer goes through their clips and sends a selection from which the team can assemble reels, without talking to the team.

### Secondary

- The footballer actually publishes a reel they received.
- The footballer comes back with another match on their own.

The team's working time per match was considered and left without a target: it will show in practice and be optimised then.

### Guardrails

- A footballer never sees another footballer's material.
- Everything works comfortably on a phone.
- A footballer's selection is never lost.

"A saved reel has the same quality as the uploaded one" was also chosen, but reels no longer pass through the app in the first version. It returns together with reel delivery.

### Deferred from the first version

- Uploading a match recording in the app (see Open Question 2). Until then the recording reaches the team outside the app.
- Uploading, watching and saving finished reels in the app.
- Exporting straight to Instagram.
- Filtering clips by match (FR-009).
- Notes to a selection (FR-008), order stages (FR-010, FR-011) and removing clips (FR-012): added only if time allows.

## Functional Requirements

### Administrator

- FR-001: Administrator can create a footballer's account from the interface. Priority: must-have
  > Socrates: Counter-argument considered: "with one footballer the account can be created by hand, without a screen". Resolution: kept; the user sees it as low cost and wants it in the interface. Who creates the account does not matter to them.
- FR-002: Administrator can upload many clips at once to a footballer's pool. Priority: must-have
  > Socrates: Counter-argument considered: "dozens of similar clips will tire the footballer and they will choose nothing". Resolution: kept; answered by making browsing comfortable and engaging (FR-005).
- FR-003: Administrator can see which clips a footballer marked and how many reels they want (and their notes, if FR-008 is included). Priority: must-have
  > Socrates: Counter-argument considered: "the footballer could simply write what they chose". Resolution: kept; the footballer should mark what interests them without talking to the team.
- FR-010: Administrator can move an order to the next stage. Priority: nice-to-have
  > Socrates: Counter-argument considered: "with one footballer you write to each other anyway, and a stage nobody updates misleads". Resolution: kept by the user. Demoted to nice-to-have in phase 7 because of the deadline.

### Footballer

- FR-004: Footballer can log in. Priority: must-have
  > Socrates: Counter-argument considered: "passwords get forgotten, a private link works at once". Resolution: kept; any method is acceptable to the user and adding login is cheap.
- FR-005: Footballer can browse and play their clips one at a time, by swiping. Priority: must-have
  > Socrates: Counter-argument considered: "a clip without the player in it costs trust, and there is no way to report it". Resolution: out of the app's scope; it depends on how well the model labelled the match.
- FR-006: Footballer can mark the clips with moments they want to show off. Priority: must-have
  > Socrates: Counter-argument considered: "a footballer does not know montage and will arrange a weak reel". Resolution: revised; they point at moments and do not arrange reels.
- FR-007: Footballer can state how many reels they want. Priority: must-have
  > Socrates: Same challenge as FR-006. Resolution: the footballer gives the number, the team splits the moments between reels.
- FR-008: Footballer can add notes to their selection. Priority: nice-to-have
  > Socrates: Counter-argument considered: "notes invite wishes that the ready effects cannot meet". The user first did not understand the objection; it was explained. Resolution: kept as requested, treated as a hint and not an order, unless the user cuts it. Demoted to nice-to-have in phase 7 because of the deadline.
- FR-009: Footballer can filter clips by match. Priority: nice-to-have
  > Socrates: Counter-argument considered: "one list without matches is enough at first". Resolution: accepted for the first version; a single reel may mix moments from several matches, so matches must not separate the clips. Filtering comes later.
- FR-011: Footballer can see the stage of their order. Priority: nice-to-have
  > Socrates: Same challenge as FR-010. Resolution: kept by the user. Demoted to nice-to-have in phase 7 because of the deadline.
- FR-012: Footballer can remove a clip themselves and undo the removal; a removed clip cannot be picked for a new reel (changed by the user 2026-12-30: an order already sent keeps it). Priority: nice-to-have
  > Socrates: Added by the user in phase 5. Counter-argument considered: "while swiping quickly it is easy to remove a clip by accident". Resolution: accepted; the removal can be undone. Demoted to nice-to-have in phase 7 because of the deadline.

Withdrawn in the challenge round: administrator uploads finished reels; footballer watches finished reels; footballer saves a reel to the device.

## User Stories

### US-01: Footballer chooses moments for reels

- **Given** a footballer with an account and clips uploaded by an administrator
- **When** they log in, go through the clips, mark the moments they want to show off and state the number of reels
- **Then** the selection is sent as an order, and an administrator sees the marked clips and the number of reels, and can start the montage

#### Acceptance Criteria

- After sending, the selection is locked; the footballer can place a new order, also from the same clips
- Marks survive an interrupted session

## Business Logic

**A footballer's sent selection becomes an order for the stated number of reels, which moves through fixed stages until the finished reels reach the footballer.**

The inputs are the marked clips, the number of reels and optional notes. The stages are: choosing, sent, in montage, ready. The footballer's sending moves the order to "sent"; an administrator marks the two later stages. A sent order is locked. The footballer meets the rule by seeing where their order stands; the administrator by seeing what waits for montage.

In the first version the must-have part of the rule is that a sent selection becomes a locked order visible to the administrator. Moving and showing the later stages is nice-to-have (FR-010, FR-011).

## Non-Functional Requirements

- After a swipe, the next clip starts in under one second on an ordinary LTE connection.
- The app works on current versions of the browsers on iPhone and Android.
- An interrupted browsing session can be finished later without losing marks.
- If clip removal (FR-012) is included: a removed clip disappears from the footballer's library and cannot enter a new order. An order already sent does not change (user, 2026-12-30).

## Non-Goals

All confirmed by the user on 2026-12-24 for the first version. With four days, each would take time away from browsing and choosing clips.

- **No receiving of full match recordings.** The method is left for research (Open Question 2).
- **No delivery of finished reels and no publishing to Instagram.** The team sends the reel by link; the service ends at the reel.
- **No running of the model or the engine from the app.** Clips arrive ready; exposing the engine, possibly as an API, comes later.
- **No automatic montage.** The team assembles reels outside the app.
- **No payments.** Settled outside the app.
- **No open sign-up and no accounts for clubs or agents.** Administrators create footballers' accounts.
- **No notifications.** The team writes to the footballer.
- **No app-store application.** A website that works well on a phone.

## Open Questions

1. **Who or what marks the player's moments in a match?** The engine follows the ball, does not know a specific player, and needs the time windows given to it. The model and the engine are not connected yet. A per-player clip library depends on this. Owner: user. Block: no; in the first version the app receives ready clips, so this belongs to the model and the engine.
2. **How does a match recording get from the footballer to the team in the first version?** Left open for research by the user (2026-12-24): compare what uploading files this large really involves, and whether to build it or start with an existing service. The user considers it an architectural, strongly technical decision. Owner: research, then user. Block: no; uploading was moved out of the first version on 2026-12-24.
   Known so far: a Veo share link does not let its recipient download the recording (https://support.veo.com/hc/en-us/articles/4451490513169); a full match downloads as MP4, by team members only (https://support.veo.com/hc/en-us/articles/4451733961361). The recording used to test the engine is about 2.5 GB (estimate from the engine's notes).
3. **Is a removed clip moved to a "removed" folder or deleted completely?** The user calls it a technical decision. Owner: research / plan. Block: no.
4. ~~**What happens when a footballer removes a clip that is already in a sent order?**~~ Resolved 2026-12-24: the clip will not be in the reel, at any stage. Changed by the user 2026-12-30 (planning of S-13): the order keeps the clip and its reel is made with it.
5. **Is this after-hours work or part of the day job?** Asked, not answered; `after_hours_only: true` is an assumption. Owner: user. Block: no.

## Quality cross-check

Run in phase 7 on 2026-12-24. Access control, one-sentence rule, artifact, timeline cost (one week or less) and non-goals are present; preserved behavior does not apply to greenfield. Status: accepted.

Risk raised and handled: 11 must-have functions against a hard four-day deadline. The user moved four of them to nice-to-have.

## Forward: tech-stack

- Whether a removed clip is hidden or deleted completely. See Open Question 3.
- Any login method is acceptable to the user, private links included.
- Large-file upload: build or use a ready service. See Open Question 2.
- The user plans to assemble reels in Claude Motion, with skills that apply specific effects at a named second. A tool of the manual montage stage, not of the web app.
