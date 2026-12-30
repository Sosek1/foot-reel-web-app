---
change_id: footballer-look
title: Every footballer screen as the prototype shows it
status: impl_reviewed
created: 2026-12-30
updated: 2026-12-30
archived_at: null
---

## Notes

Roadmap S-15, the last slice of milestone M-2. PRD ref: MS-06.

Outcome: the footballer can go through the whole app and find every screen as the prototype shows
it. Earlier screens followed an older version of the prototype; this closes what the other slices
leave. Prerequisites S-08, S-09, S-11, S-12, S-13 and S-14 are done.

For research and planning:

- The prototype is in the project files (not in this repository), under `/mnt/project-files/prototyp/`:
  `order-review/`, `oglądanie/` and `send-selection/`, each a `Main.dc.html` (the first two with
  `motyw.css`). `context/archive/2026-12-30-clip-library/research.md` and `clip-notes/research.md` name
  the live version they used (`1798571074-bcd8`) and say which of the copies are older.
- Left to this change by earlier ones:
  - The welcome's "Masz 3 nowe klipy" counts clips added since the last "Oglądaj", while the
    "Nowe" filter in "Klipy" counts unwatched clips, so the two numbers can differ
    (`2026-12-30-clip-library/plan.md`, `research.md`).
  - The prototype marks used clips with an icon, the app with the text "W rolce"
    (`2026-12-30-clip-notes/research.md`, `2026-12-30-clip-library/research.md`).
- Earlier changes departed from the prototype on purpose in places (for example the card and the eye
  button on the login screen, and notes not being cleared after sending). Read their plans in
  `context/archive/` before treating a difference as a gap.
