---
change_id: admin-footballer-clips
title: Filter a footballer's clips by what happened to them
status: archived
created: 2026-12-31
updated: 2026-12-31
archived_at: 2026-12-31T21:27:34Z
---

## Notes

Roadmap S-18 (`context/foundation/roadmap.md`), milestone M-3 (admin panel as the prototype shows
it). PRD refs: MS-04, MS-08. Prerequisite S-16 is done
(`context/archive/2026-12-31-admin-footballers/`).

- The administrator filters a footballer's clips into all, new, saved and in reels, and sees which
  have a note.
- Kept although the prototype does not show it (MS-08): removing a clip from a pool.
- Risk from the roadmap: the team starts to see what the footballer watched and saved, which only
  the footballer saw so far.
- The roadmap baseline says the pool does not yet carry what the footballer watched or saved; the
  data is stored (`sql/`), so no database change is expected.
- Prototype: page "Administrator", https://claude.ai/artifact/4jN6eJ5g7YRtSR6vnir7oV.
