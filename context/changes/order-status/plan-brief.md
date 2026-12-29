# Order Status on the Administrator's List — Plan Brief

> Full plan: `context/changes/order-status/plan.md`
> Research: `context/changes/order-status/research.md`

## What & Why

The administrator's "Zamówienia" list shows which orders still wait for a reel and which have one (S-09). Today each order has to be opened to find out.

## Starting Point

Whether an order has a reel already follows from the `reels` table, and the footballer's app uses it. The administrator's list does not read it, and it is fetched only when the tab opens.

## Desired End State

A row says "4 klipy, do montażu" or "4 klipy, rolka gotowa". After a reel is added or removed, the row changes without a reload of the page.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Layout | one list, newest first | as in the prototype; the user is redesigning this side | Plan (user) |
| Sender without a footballer's account | the same two texts | very rare | Plan (user approved with the phases) |
| Where the state comes from | at least one uploaded reel | nobody has to update it by hand | Research |
| Reels cannot be read | the whole list fails | "do montażu" everywhere would mislead | Research |
| When the list refreshes | an order closed, a reel's upload changed state, a removal answered | otherwise the row keeps the old state | Research / Plan |
| A refresh fails | rows stay, with a notice in sight and "Spróbuj ponownie" | an old state must not look current | Plan (user approved with the phases) |

## Scope

**In scope:** one field in the list's answer, the text in the row, refreshing the list, README.

**Out of scope:** groups, filters, counters, badges, colours, states set by hand, SQL, polling, any change for the footballer.

## Architecture / Approach

The Worker reads all reels once, beside the orders and accounts, and adds a yes/no field to each order. The screen turns it into text and fetches the list again after the three events, keeping the rows meanwhile.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Whether an order has a reel | the field in the API, test-first | more than 1000 reels need paging |
| 2. The texts and a fresh list | the row's text and the refetch | a way of closing an order that does not refresh the list |

**Prerequisites:** none; nothing to run in Supabase.
**Estimated effort:** one thread, two phases.

## Open Risks & Assumptions

- The list's look may soon be replaced by the user's design; the field and the refetch stay useful.
- A reel added on another device shows only at the next fetch of the list.

## Success Criteria (Summary)

- The administrator can tell from the list which orders wait.
- After coming back from an order the list refreshes itself, and says so when it could not. Until the answer comes, the old state may still show.
