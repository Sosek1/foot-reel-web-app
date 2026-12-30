---
project: "Foot Reel"
version: 1
status: draft
created: 2026-12-24
context_type: greenfield
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: medium   # ballpark: dozens of short video clips per match
timeline_budget:
  mvp_weeks: 1   # the user said 4 days
  hard_deadline: 2026-12-28
  after_hours_only: true   # assumption, see Open Question 4
---

# Foot Reel — PRD

## Vision & Problem Statement

Footballers in the 3rd and 4th league have plays in their match recordings that they want to show off on social media. Their clubs have no marketing team to run their content or build recognition, and the players usually lack the skills to edit the footage well. Some cut and assemble reels themselves. The moment is after a match, with transfer windows as the peak, and commissioning an editor costs several dozen euros or dollars per reel. The offer is a paid service that runs footballers' social media, supported by in-house tools so that it takes the operators very little time.

Manual editing does not pay off in this segment. The lower leagues are too cheap for agencies, and automation changes the cost of a single reel. At 100x the scale, manual montage is expected to be replaced by montage from a prompt.

## User & Persona

Primary persona: a 3rd or 4th league footballer whose matches are recorded with Veo. The service starts with one specific player.

The operators of the service are present behind the scenes; the first version gives them only the necessary minimum.

## Success Criteria

MVP flow (locked):

1. An administrator uploads many clips at once to a footballer's pool.
2. The footballer logs in and goes through the clips one at a time, marking the moments they want to show off.
3. The footballer sends the selection, with optional notes, as an order for one reel, which is then locked.
4. An administrator sees the order and starts the montage.

Outside the app: running recordings through the model and the engine, the montage, and sending the finished reel to the footballer by link.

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

## User Stories

### US-01: Footballer chooses moments for reels

- **Given** a footballer with an account and clips uploaded by an administrator
- **When** they log in, go through the clips, mark the moments they want to show off and send the ones they pick
- **Then** the selection is sent as an order, and an administrator sees the chosen clips and the notes, and can start the montage

#### Acceptance Criteria

- After sending, the selection is locked; the footballer can place a new order, also from the same clips
- Marks survive an interrupted session

## Functional Requirements

### Administrator

- FR-001: Administrator can create a footballer's account from the interface. Priority: must-have
  > Socrates: Counter-argument considered: "with one footballer the account can be created by hand, without a screen". Resolution: kept; the user sees it as low cost and wants it in the interface. Who creates the account does not matter to them.
- FR-002: Administrator can upload many clips at once to a footballer's pool. Priority: must-have
  > Socrates: Counter-argument considered: "dozens of similar clips will tire the footballer and they will choose nothing". Resolution: kept; answered by making browsing comfortable and engaging (FR-005).
- FR-003: Administrator can see which clips a footballer sent for a reel, and their notes. Priority: must-have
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
- FR-007: Footballer can send the clips they pick as an order for one reel; another reel is another order. Priority: must-have
  > Socrates: Same challenge as FR-006. Resolution: the footballer gives the number, the team splits the moments between reels. Changed by the user on 2026-12-28 (planning of S-04): one order is one reel, as a simplification to start with.
- FR-008: Footballer can add notes to their selection. Priority: nice-to-have
  > Socrates: Counter-argument considered: "notes invite wishes that the ready effects cannot meet". The user first did not understand the objection; it was explained. Resolution: kept as requested, treated as a hint and not an order, unless the user cuts it. Demoted to nice-to-have in phase 7 because of the deadline. On 2026-12-28 notes on the whole reel were taken into S-04; notes on a single clip stay parked.
- FR-009: Footballer can filter clips by match. Priority: nice-to-have
  > Socrates: Counter-argument considered: "one list without matches is enough at first". Resolution: accepted for the first version; a single reel may mix moments from several matches, so matches must not separate the clips. Filtering comes later.
- FR-011: Footballer can see the stage of their order. Priority: nice-to-have
  > Socrates: Same challenge as FR-010. Resolution: kept by the user. Demoted to nice-to-have in phase 7 because of the deadline.
- FR-012: Footballer can remove a clip themselves and undo the removal; a removed clip cannot be picked for a new reel. Priority: nice-to-have
  > Socrates: Added by the user in phase 5. Counter-argument considered: "while swiping quickly it is easy to remove a clip by accident". Resolution: accepted; the removal can be undone. Demoted to nice-to-have in phase 7 because of the deadline. Changed by the user on 2026-12-30 (planning of S-13): an order already sent keeps a clip removed later, and its reel is made with it.

Withdrawn in the challenge round: administrator uploads finished reels; footballer watches finished reels; footballer saves a reel to the device.

## Non-Functional Requirements

- After a swipe, the next clip starts in under one second on an ordinary LTE connection.
- The app works on current versions of the browsers on iPhone and Android.
- An interrupted browsing session can be finished later without losing marks.
- If clip removal (FR-012) is included: a removed clip disappears from the footballer's library and cannot enter a new order. An order already sent does not change (user, 2026-12-30).

## Business Logic

A footballer's sent selection becomes an order for one reel, which moves through fixed stages until the finished reel reaches the footballer.

The inputs are the chosen clips and optional notes. The stages are: choosing, sent, in montage, ready. The footballer's sending moves the order to "sent"; an administrator marks the two later stages. A sent order is locked. The footballer meets the rule by seeing where their order stands; the administrator by seeing what waits for montage.

In the first version the must-have part of the rule is that a sent selection becomes a locked order visible to the administrator. Moving and showing the later stages is nice-to-have (FR-010, FR-011).

## Access Control

Login to an account. Two roles:

| Role | Who | What they do |
|---|---|---|
| Footballer | the client | browses their clips, marks moments, sends orders; sees only their own material |
| Administrator | a member of the team | puts recordings through the model, reframes them, makes clips available to choose from, assembles the clips of an order into a reel; creates footballers' accounts; sees all clients |

Administrators create the footballers' accounts; there is no open sign-up in the first version. The user does not mind who creates them, as long as it is done from the interface.

## Non-Goals

All for the first version. With four days, each would take time away from browsing and choosing clips.

- **No receiving of full match recordings.** The method is left for research (Open Question 2). Until then the recording reaches the team outside the app.
- **No delivery of finished reels and no publishing to Instagram.** The team sends the reel by link; the service ends at the reel.
- **No running of the model or the engine from the app.** Clips arrive ready; exposing the engine comes later.
- **No automatic montage.** The team assembles reels outside the app.
- **No payments.** Settled outside the app.
- **No open sign-up and no accounts for clubs or agents.** Administrators create footballers' accounts.
- **No notifications.** The team writes to the footballer.
- **No app-store application.** A website that works well on a phone.

## Open Questions

1. **Who or what marks the player's moments in a match?** The engine follows the ball, does not know a specific player, and needs the time windows given to it. The model and the engine are not connected yet. A per-player clip library depends on this. Owner: user. Block: no; in the first version the app receives ready clips, so this belongs to the model and the engine.
2. **How does a match recording get from the footballer to the team in the first version?** Left open for research by the user (2026-12-24): compare what uploading files this large really involves, and whether to build it or start with an existing service. The user considers it an architectural, strongly technical decision. Owner: research, then user. Block: no; uploading was moved out of the first version on 2026-12-24.
   Known so far: a Veo share link does not let its recipient download the recording (https://support.veo.com/hc/en-us/articles/4451490513169); a full match downloads as MP4, by team members only (https://support.veo.com/hc/en-us/articles/4451733961361). The recording used to test the engine is about 2.5 GB (estimate from the engine's notes).
3. ~~**Is a removed clip moved to a "removed" folder or deleted completely?**~~ Resolved 2026-12-30: hidden, with its file kept, so that the removal can be undone.
4. **Is this after-hours work or part of the day job?** Asked, not answered; `after_hours_only: true` is an assumption. Owner: user. Block: no.
