# Swipe Browsing — Plan Brief

> Full plan: `context/changes/swipe-browsing/plan.md`
> Research: `context/changes/swipe-browsing/research.md`

## What & Why

A footballer goes through their own clips on a phone, one at a time, by swiping (S-03, FR-005). Without it there is nothing to mark and send
in S-04, the first slice the real footballer uses.

## Starting Point

Administrators upload clips to a footballer's pool. The footballer logs in and sees only a fixed "no clips yet" text.

## Desired End State

The footballer sees how many clips wait, taps "Oglądaj" and swipes up through them to an end screen. Clips start by themselves, muted. After a break
they start with new clips, or where they stopped. The screen looks like the user's prototype.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Gesture | up for the next clip, down for the previous | fits this slice, and an accidental move marks nothing | Plan (user) |
| Sound | a button, off at first | phones start only muted video by themselves | Plan (user) |
| Return after a break | at new clips if any, otherwise where they stopped; remembered on that phone | new clips cannot be missed | Plan (user) |
| Look | as in the prototype, with a menu of "Oglądaj" and "Profil"; no parts of later items | its colours are already in the app | Plan (user) |
| Return to an open page | after 5 minutes away, the welcome with new clips, if any | a phone keeps a page open for days | Plan review (user) |
| List fetched while watching | gives only new links, never another order | otherwise the current clip would load again | Plan review |
| End of the pool | a screen with "Obejrzyj od początku" | as in the user's prototype | Prototype |
| Loading ahead | three reused video elements: previous, current, next | measured at about 0.1 s to start | Research |
| Links | all in one answer, fetched again after 50 minutes or a failure | asking at the swipe costs 0.1-0.5 s | Research |
| Picture | the whole clip, never cropped | cropping could cut off the play | Plan (user informed) |
| Sound refused after a swipe | the clip goes on muted and the button shows it | iPhones pause video un-muted without a tap | Plan (user informed) |

## Scope

**In scope:**
- the footballer's list of clips in the API, the player, welcome, end, empty and failed states, "Profil" with logging out

**Out of scope:**
- marking, notes, "Rolki" (S-04), the "Klipy" grid, restyling login and the administrator's screens
- `+faststart` (a separate change in the engine), lighter copies of clips, a place shared between devices

## Architecture / Approach

`GET /api/clips` gives the logged-in footballer's clips with signed links; the ID comes only from the session. Plain tested functions decide which clip each element
holds, where to start and when to fetch links again. The screen uses the browser's own scrolling with snapping and carries those decisions out.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Footballer's Clips API | one route, test-first | showing someone else's clips; excluded by taking no ID |
| 2. Rules of Watching | tested functions, nothing visible | a wrong start after new or deleted clips |
| 3. Watching Screen | the player and all states as in the prototype | how a real iPhone loads ahead and treats sound |

**Prerequisites:** none for the user. Clips in a test footballer's pool for the phone check.
**Estimated effort:** one implementation thread across three phases, without waiting for the user.

## Open Risks & Assumptions

- An iPhone may not load the next clip ahead. Then clips without `+faststart` start in 1.05-1.30 s in the simulation, above the goal.
- Everything about real phones, LTE and real R2 speed stays unchecked until the user tries it. The roadmap asks for this before S-04 is built on top.
- Data use is high: about 320 MB for forty 10-second clips.

## Success Criteria (Summary)

- A footballer swipes through the whole pool on a phone, one clip at a time, and the next one starts in under a second.
- They come back to the right place and never miss new clips.
- They cannot see another footballer's clips.
