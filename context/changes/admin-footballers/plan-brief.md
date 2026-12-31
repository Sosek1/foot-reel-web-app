# Who Waits for a Reel: Plan Brief

> Full plan: `context/changes/admin-footballers/plan.md`
> Research: `context/changes/admin-footballers/research.md`

## What & Why

The team should see at once who waits for a reel and start the work from that footballer. The panel gets the layout the user designed, first slice of milestone M-3 (S-16).

## Starting Point

The footballers list shows only names and e-mails. Orders are in a separate "Zamówienia" tab, the only way to them. On a computer the panel is the phone's screens in a 720 px column. All needed data is already stored.

## Desired End State

Footballers who wait stand first, with a yellow dot and the number of orders. A footballer's page holds their waiting orders, ready reels and clips, and an order opens over it. "Zamówienia" is gone and no order is out of reach. On a computer there is a side column, a path, and a table with search.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| "Ustaw nowe hasło" | Quieter button under the footballer's details | The prototype has no place for it, and it must be easy to find | Plan (user) |
| Orders of an account that is no longer a footballer's | Row "Nieznany piłkarz" at the end, only when needed, without sending clips or setting a password | Otherwise those orders would be unreachable | Plan (user) |
| Number of clips | Without those the footballer removed: 20 sent, 3 removed is 17 | The same number the footballer sees | Plan (user) |
| Order among those who wait | Alphabetical | As in the prototype; the list shows no dates | Plan (user) |
| Counting | In the Worker, from narrow reads of three tables | No setup in Supabase | Research |
| One source unreadable | The whole list fails; rows already shown stay | "Nobody waits" would be false | Research |
| Background refresh refused with 401 or 403 | Counts as a failed refresh | It would otherwise wipe a password shown once | Plan |
| Search | Also ignores Polish letters | "zajac" finds "Zając" | Research |
| Side column | Our own, shown from 1024 px, hidden at the start from 768 to 1023 px | shadcn's is far larger than needed; the table would not fit beside it | Research |
| Narrow table | Below 560 px it drops "Gotowe rolki" and "Klipy" | Who waits is what matters | Plan |

## Scope

**In scope:**
- Counts and one footballer's orders in the API
- The list with marks, refreshing itself
- The footballer's page with three sections, and an order over it
- Removal of the "Zamówienia" tab and its request
- The computer layout: column, path, table, search, panels

**Out of scope:**
- Filters and signs on clips (S-18), the order's look (S-17), sending (S-19)
- The new-footballer window, profile, centred preview (S-20), e-mail links (S-21)
- Search on the phone, dates on the list, live updates
- SQL changes, and the footballer's screens

## Architecture / Approach

The list's request gains three counts and a separate field for unknown accounts; a new request gives one footballer's orders. In the app one shared list feeds the list, the choice of a recipient, the menu's dot and the side column. Screens over the tabs become layers, so that a page stays in place under an order.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. The API | Counts, unknown accounts, one footballer's orders | A wrong count that tests do not see; the fake database is made stricter first |
| 2. The Footballers List | Who waits, first and marked, refreshing itself | A refresh that throws away a shown password |
| 3. The Footballer's Page | Orders, reels, clips; "Zamówienia" goes | An order left without a way to it |
| 4. The Computer Layout | Column, path, table, search, panels | 768 px is tight; jumps between footballers in the history |

**Prerequisites:** none. Nothing to set up in Supabase or Cloudflare.
**Estimated effort:** one implementation thread, four pushes to `main`, Phase 4 the largest.

## Open Risks & Assumptions

- Each phase goes straight to production; there is no staging address.
- The list and the choice of a recipient now need the tables as well as the accounts.
- Phones and a tablet are checked by the user, not by the thread.
- A page opened before Phase 4 loses the old orders list until it is reloaded.

## Success Criteria (Summary)

- The team sees who waits without opening anything, and the mark goes when the reel is sent.
- Every order is reached from a footballer, and Back returns to where one was.
- On a computer the panel looks and works as in the prototype, and on a phone nothing gets worse.
