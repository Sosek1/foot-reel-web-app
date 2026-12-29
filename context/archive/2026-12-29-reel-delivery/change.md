---
change_id: reel-delivery
title: Deliver the finished reel to the footballer
status: archived
created: 2026-12-29
updated: 2026-12-29
archived_at: 2026-12-29T18:16:07Z
---

## Notes

Roadmap S-07 (MS-01, MS-02), north star of M-2 "Reel handover": the administrator uploads the
assembled reel to a sent order, and the footballer watches it next to that order. Today the reel
cannot be handed to the footballer through the app, even when the match is processed and the clips
are uploaded.

Topics for research and planning:

- How large are real reels, and do they fit the limit that clips have?
- Can a wrong reel be replaced or removed after the footballer has seen it? (the user's decision, at
  planning)
- A database change is likely, and the user runs it by hand in Supabase.
- A reel is bound to an order and never picked separately from it: showing it to the wrong
  footballer is the worst failure here.
- Saving the reel to the phone (S-08, `reel-download`) and the order's state (S-09, `order-status`)
  are separate changes.
