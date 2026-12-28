---
change_id: send-selection
title: Mark clips and send a locked order
status: archived
created: 2026-12-28
updated: 2026-12-28
archived_at: 2026-12-28T23:33:27Z
---

## Notes

Roadmap S-04 (FR-006, FR-007, US-01), the north star: a footballer marks clips, states how many
reels they want and sends. The selection is then a locked order, and a new order can be placed from
the same clips. Marks are saved as they are made, so an interrupted session keeps them, and a
selection is never lost.

Topics for research and planning:

- The user's prototype (artifact `1e35a7ee-e32f-4173-a3f9-ee6d26d97d78`, page "Przeglądanie") now
  has a "Nowa rolka" screen with the saved clips (`WyborKlipow.dc.html`) and the footballer
  removing a clip (`UsunKlip.dc.html`). Removal is FR-012, parked in the roadmap, so adding it
  would change scope and is the user's decision. It also has a note for the montage
  (`Notatka.dc.html`), which looks like FR-008, parked too.
- S-04 is the first slice a real footballer uses: reconsider a preview or staging address
  (`CLAUDE.md`, "Rules from the stack choice").
- Review finding F8 of `swipe-browsing`: clips taken in by "Obejrzyj od początku" are announced as
  new once more. Letting a restart count as "Oglądaj" changes a rule the user approved, so it
  belongs to a plan
  (`context/archive/2026-12-28-swipe-browsing/reviews/impl-review.md`).
- The phone checks 3.14-3.19 of `swipe-browsing` have not been done.
