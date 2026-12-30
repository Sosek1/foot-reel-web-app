# Footballer's Look — Plan Brief

> Full plan: `context/changes/footballer-look/plan.md`
> Research: `context/changes/footballer-look/research.md`

## What & Why

Make every footballer screen look as in the prototype (S-15, MS-06), the last slice of milestone M-2. Earlier slices followed older copies of the prototype and left about twenty-five differences. The login screen gets the prototype's newer look too.

## Starting Point

Colours, font, tabs and most texts already match. The differences that matter: the welcome and "Nowe" count new clips differently, a used clip has a text pill, the menu disappears over some screens, tall screens show black bars, and picking darkens the chosen clips instead of the others.

## Desired End State

The footballer sees one number of unwatched clips everywhere, clips that fill the screen, a small icon on used clips and "W rolce z 27 grudnia" while watching. The menu stays on an opened reel, "Zmień hasło" and after sending. Login greets with a logo and "Miło Cię widzieć".

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Number in the welcome | All unwatched clips | "New" then means the same everywhere. | Plan (user) |
| Used clip | Icon in grids, icon and day over a clip | The prototype's version, and the day says which reel. | Plan (user) |
| Menu | Also on a reel, password and "sent" | As in the prototype, one tap to another tab. | Plan (user) |
| Tall screen | A 9:16 clip fills it, cutting at most 20% of its width or 8% of its height | As in the prototype; other proportions stay whole. | Plan (user) |
| End of the clips | Separate screen with the prototype's content | A drawer would mean rebuilding swiping for looks only. | Plan (user) |
| Login | Newer look, no Apple, Google or registration | The user wants the look now; the app has no such functions. | Plan (user, against the recommendation to leave it out) |
| Login on a computer | Card in the middle, no picture beside it | The simpler of the prototype's two variants. | Plan |
| Day of a reel | New field `reels` in `GET /api/clips` | The Worker already reads the orders for that list. | Research |
| Back arrow, then a tab | Fixed in the shared code first | Tried: today it would leave the app. | Plan |

## Scope

**In scope:**

- Welcome, player, end of the clips, preview, note's drawer
- "Klipy", picking, notes, "sent", "Rolki", opened reel, menu
- Look of the login screen, for both roles

**Out of scope:**

- Differences chosen on purpose earlier (research, section A)
- A drawer at the end of the clips, and any change to where watching starts
- New ways to log in, registration, password reset by e-mail
- SQL, new dependencies, the administrator's screens after login

## Architecture / Approach

Rules for texts, the reels of a clip and the fit of a video are pure functions in `src/react-app/lib/`, built test-first. The server adds one field to an existing answer. The rest is the look of existing components; the footballer's frame gets a new rule for when the menu shows.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. One number and the day of a reel | Welcome's words, new field | An order counted twice |
| 2. Watching | Full-screen clips, signs, end, preview, drawer | Breaking swiping or sound |
| 3. Grids and a new reel | "Klipy", picking, notes, "sent" | Last row hidden under the button |
| 4. The menu and "Rolki" | Menu on three screens, icons, headers | The phone's Back |
| 5. Login | Logo, greeting, background | Seen by administrators too |

**Prerequisites:** none; nothing to set up in Supabase or Cloudflare
**Estimated effort:** one implementation thread, five phases, each pushed by itself. Phase 1 with `/10x-tdd`, the rest with `/10x-implement`

## Open Risks & Assumptions

- No real phone or Safari in the implementation thread: the keyboard, the blur on an older phone and autofill stay to be checked by hand.
- On a tall screen the ball can be cut off at a clip's edge. The user accepted this.
- Pushes go straight to production.

## Success Criteria (Summary)

- Pictures of every screen at 390x844 and 360x640 match the prototype, apart from the listed departures.
- The welcome and "Nowe" always show the same number.
- Watching, choosing, sending and logging in work as before.
