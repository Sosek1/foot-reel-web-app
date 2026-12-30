---
change_id: clip-notes
title: Let the footballer note a clip and the administrator read it with the order
status: archived
created: 2026-12-30
updated: 2026-12-30
archived_at: 2026-12-30T12:52:35Z
---

## Notes

Roadmap S-12 (MS-08, FR-008), milestone M-2.

Outcome: the footballer can add and change a note on a single clip, and the administrator reads it
with the order.

Scope:

- A note belongs to one clip. The note on the whole order already exists (S-04,
  `sql/002-marks-orders.sql`, `orders.notes`) and stays.
- A note is a hint for the team and not an order (FR-008).
- A note that the team never sees is worse than none (roadmap S-12, risk).
- The administrator's screens keep their look; the addition there is made in the current style.
- Out of scope: removing a clip (S-13, `clip-removal`).

For research and planning:

- A database change is likely; the user runs the SQL by hand in Supabase (roadmap S-12, blockers).
- Open unknown from the roadmap, for the user at planning (does not block): does a note changed
  after sending reach an order already sent?
- The user's prototype is in the project files (not in this repository):
  `prototyp/oglądanie/Main.dc.html` shows a note button on a clip and a drawer titled around
  "Uwagi do montażu" with a text field and a save button.
