---
change_id: order-status
title: Show on the administrator's order list which orders wait for a reel
status: archived
created: 2026-12-29
updated: 2026-12-29
archived_at: 2026-12-29T19:48:59Z
---

## Notes

Roadmap S-09 (MS-04, MS-05, FR-010, FR-011), milestone M-2. Builds on S-07
(`context/archive/2026-12-29-reel-delivery/`).

**Scope is narrower than the roadmap row.** One thing is left: on the administrator's "Zamówienia"
list there is no way to tell which orders still wait for a reel and which already have one (e.g.
"do montażu" and "rolka gotowa"). Today each order has to be opened in turn.

Already covered, out of scope:

- The footballer sees "W montażu" from the moment of sending and "Gotowe" once the reel is added.
- Marking an order as "w montażu" by hand is dropped, because the user chose two states.

Topics for research and planning:

- "Ready" should follow from the uploaded reel, not from a separate click (roadmap S-09, risk).
- The user is designing the administrator side of the product, so the look of this list may change.
  The current prototype is in the project files, `prototyp/order-review/` (not in this repository).
