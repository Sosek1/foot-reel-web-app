# "Klipy" Screen — Plan Brief

> Full plan: `context/changes/clip-library/plan.md`
> Research: `context/changes/clip-library/research.md`

## What & Why

The footballer gets a "Klipy" tab with all their clips, split into new, saved and in reels (S-11, MS-07). Today clips can only be swiped one by one, and nothing shows at a glance what was not watched yet or what was already used.

## Starting Point

The app already knows which clips are saved and which are in a reel. It does not know which were watched: one tap on "Oglądaj" counts the whole pool as seen, and only on that phone.

## Desired End State

The menu has four icons. "Klipy" opens on "Nowe" and shows a grid of three columns with four filters. A tap on a clip starts watching at it, and once it plays it is no longer new, also on another phone and after weeks away.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Where watched clips are kept | On the server, in a new table | Safari clears the phone's record after 7 days without use | User, on research's advice |
| When a clip is watched | When it plays on screen with no welcome over it | A clip opened from the grid leaves "Nowe" at once; one that failed to load stays new | User |
| What "Zapisane" shows | Every saved clip, also one already in a reel | Everything with a bookmark is in one place; the count may differ from the bar "Zapisane: 2" | User |
| "Zrób rolkę" with nothing saved | Visible whenever there are clips | Picking already explains what to do | User |
| Saved or used clips that were never recorded as watched | Not new | They were chosen, so they were seen | Research |
| Tap on a tile | Watching from that clip, in the whole pool | As in the prototype | Research |
| Welcome after a tap in the grid | Does not come back for the clips that were new then | They stay in "Nowe", which the footballer has just seen | User, in plan review |
| Sign of a used clip | The app's badge "W rolce" | Looks the same as in picking and watching | Research |
| Fetching on opening the tab | Only when links are over 50 minutes old | Each new list makes all pictures load again | Plan |

## Scope

**In scope:**
- table, route and `watched` in the list of clips
- background sending of views, also after a lost connection
- the tab with filters, grid, empty states and "Zrób rolkę"
- watching from a chosen clip

**Out of scope:**
- removing clips (S-13), notes (S-12), filter by match
- changing the welcome or where "Oglądaj" starts
- the reel's date on a tile, watched status for the administrator

## Architecture / Approach

The player reports the clip that plays. A small queue on the phone marks it watched at once and sends it to `PUT /api/clips/:id/view`, apart from the queue of saves. `GET /api/clips` returns `watched`. One plain function splits the pool into filters, and the watching screen gets one new command: show this clip.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. The server remembers watched clips | Table, route, list, check after deploy | Code live before the SQL would leave the footballer without clips |
| 2. The phone reports what was watched | Views sent in the background, rule of the filters | Counting a clip that plays behind the welcome |
| 3. The "Klipy" tab | Menu item, grid, filters, watching from a clip | Sound and place when watching starts from the grid |

**Prerequisites:** the user runs `sql/004-clip-views.sql` in Supabase before Phase 1 is pushed.
**Estimated effort:** one implementation thread, three deploys.

## Open Risks & Assumptions

- Smooth scrolling and how fast a clip starts after a tap were not checked on a real iPhone.
- The welcome's "3 nowe klipy" and the filter's "Nowe 12" can differ, because they count different things. S-15 may bring them together.
- Clips watched before the release start as new. No real footballer has an account yet.

## Success Criteria (Summary)

- The footballer finds unwatched, saved and used clips at a glance, and sees that a clip was already used.
- A clip that was watched stays watched after a break and on another phone.
- Watching, saving and making a reel are as quick as before.
