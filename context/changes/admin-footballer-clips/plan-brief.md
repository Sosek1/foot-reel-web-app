# A Footballer's Clips At A Glance — Plan Brief

> Full plan: `context/changes/admin-footballer-clips/plan.md`
> Research: `context/changes/admin-footballer-clips/research.md`

## What & Why

The administrator gets four filters over a footballer's clips, signs on the tiles and the note in the preview. The team then sees at a glance what is new, saved or already in a reel (roadmap S-18, MS-04, MS-08).

## Starting Point

The administrator's grid shows every clip without saying what happened to it. The footballer's own list already has the data, the filter rules and the signs.

## Desired End State

"Klipy" of a footballer has "Wszystkie", "Nowe", "Zapisane" and "W rolkach". The last three hold the same clips as the footballer's own filters. A bookmark, a clapperboard and a pencil mark saved, used and noted clips, and the preview shows the whole note.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| What the team sees | Watched, saved, and notes also on clips never sent | The roadmap and prototype call for it | Plan (user) |
| Telling the footballer | Decided before the first real footballer's account, not here | No real footballer uses the app yet | Plan (user) |
| Removed clips | Only under "Wszystkie", marked as today | The other filters match the footballer's, and deleting for good stays possible | Plan (user) |
| A saved clip without a view | Not "Nowe" | One rule for both sides | Research, approved with the phases |
| Counts on the filters | None | As in the prototype | Research, approved with the phases |
| Long note | Readable in full, scrolling in its box | It may be the only place to read it | Research, approved with the phases |
| Whenever the orders are fetched again | The clips are too | "W rolkach" then agrees with "Zamówienia" | Research, approved with the phases |
| A table that cannot be read | The whole list fails | A clip wrongly shown as not saved would mislead | Research, approved with the phases |

## Scope

**In scope:**
- Four fields in the administrator's list of clips
- Filters, signs, empty texts and spoken names in the grid
- The note in the preview opened from the grid

**Out of scope:**
- The footballer's screens, SQL, live updates
- Counts, a "watched" sign, a filter for removed clips
- Sending clips (S-19) and the rest of the preview's look (S-20)

## Architecture / Approach

One helper in the Worker reads the five tables and derives the states for both lists. The existing administrator's answer carries them, and the browser filters what it already has, using the footballer's `library()`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. The States In The Administrator's List | The four fields in the answer, test-first | Changing the footballer's list while sharing its code |
| 2. Filters, Signs And The Note | The visible change | Signs and the "removed" band share the tile's lower edge |

**Prerequisites:** S-16, done. Nothing to set up in Supabase or Cloudflare.
**Estimated effort:** one implementation thread for both phases.

## Open Risks & Assumptions

- The team sees more than the footballer is told until the user decides on telling them. The roadmap ties that to the first real footballer.
- The list, and deleting from it, now depends on five tables instead of one.
- Whether the filters fit at 360 px has not been measured; the row can scroll.
- Scrolling a long note on a real phone stays unverified until somebody tries it.

## Success Criteria (Summary)

- "Nowe", "Zapisane" and "W rolkach" show the same clips to the team as to the footballer.
- A removed clip is only under "Wszystkie" and can still be deleted for good.
- The whole note can be read on a small phone, with the film in sight.
