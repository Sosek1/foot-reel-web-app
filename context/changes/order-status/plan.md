# Order Status on the Administrator's List Implementation Plan

## Overview

Every row of the administrator's "Zamówienia" says whether the order still waits for a reel ("4 klipy, do montażu") or has one ("4 klipy, rolka gotowa"). The state follows from the uploaded reel, and the list is fetched again whenever it may have changed (S-09, as narrowed in `change.md`).

## Current State Analysis

- The state is already in the database: an order with at least one row in `reels` is ready. The footballer's list and the administrator's order screen read it this way (`src/worker/orders/orders.ts:40-60`, `src/worker/orders/admin-orders.ts:69`).
- `listAdminOrders` does not read `reels`, and `src/worker/reels/table.ts` has no read across footballers.
- The row's second line is `clipsText(order.clipCount)` (`src/react-app/screens/admin/AdminOrders.tsx:77`).
- `AdminOrders` stays mounted under an opened order (`src/react-app/screens/admin/AdminFrame.tsx:54-61`) and fetches only on mount, so after a reel is added its row would keep the old state.

## Desired End State

The administrator sees in the list which orders wait, without opening them. After a reel is added, removed, or arrives while the list is open, the row changes without a reload of the page. A list that could not be refreshed says so; while a refetch is under way the old rows stay without a notice, on a dead connection for up to 60 seconds.

### Key Discoveries:

- `readAll` pages past the server's 1000 rows and needs a fixed order of rows (`src/worker/db.ts:32-45`).
- An order can hold two reels during a replacement or after a failed cleanup, so only "at least one" counts (`src/worker/reels/reels.ts:85-94`).
- The fetch-again pattern with a `version` and a guard against late older answers is in `src/react-app/screens/admin/FootballerClips.tsx:48-60`; the "stale" notice is in `src/react-app/screens/admin/AdminOrder.tsx`.
- The upload lives above the tabs, so a reel can arrive while only the list is open (`src/react-app/lib/use-reel-upload.ts:22`).

## What We're NOT Doing

- No waiting orders on top, groups, filters, counters, badges or colours: one list, newest first, as in the prototype (user's decision).
- No special text for an order whose sender is no longer a footballer: it gets the same two texts (approved with the phases).
- No state set by hand and no third state. No change for the footballer or on the order's own screen.
- No SQL and no new column.
- No polling: a reel added on another device shows at the next fetch of the list.

## Implementation Approach

One shared read of `reels` beside the existing reads gives one yes/no field per order. The screen turns it into the prototype's text (`/mnt/project-files/prototyp/order-review/Main.dc.html`, line 641). Phase 1 changes nothing visible and is safe to be live alone. Phase 1 goes through `/10x-tdd`; Phase 2 through `/10x-implement`, with its text helper written test-first.

## Critical Implementation Details

- **Timing & lifecycle** — An order can be closed by its own button, the phone's Back and the menu, so the refetch must follow from the order no longer being open, not from one button's handler. Back can also close an order while a removal is still under way; the fetch on closing may then be too early, so the answer to the removal must cause another one.

## Phase 1: Whether an Order Has a Reel

### Overview

The list's answer says for each order whether it has a reel.

### Changes Required:

#### 1. The reels' table

**File**: `src/worker/reels/table.ts`

**Intent**: Add one read of every footballer's reels, so that the list needs no request per order.

**Contract**: `listAll()` returns the order ID of every reel, or `TableError`. It goes through `readAll`, sorted by `created_at` and then `id`, both descending. Only `order_id` is selected: no file name is needed.

#### 2. The administrator's list

**File**: `src/worker/orders/admin-orders.ts`

**Intent**: Read the reels in the present `Promise.all` and mark the orders that have one. A failed read fails the whole answer, as the file's rule says, instead of showing every order as waiting.

**Contract**: `AdminOrderSummary` gains `hasReel: boolean`, true when at least one reel has the order's ID. A failed read of `reels` gives 503 `storage_unavailable`. Everything else in the answer and its sorting stay.

#### 3. The tests

**File**: `src/worker/admin-orders.test.ts`

**Intent**: Cover the field and the new source before the code.

**Contract**: The exact comparison of the list (`:131-146`) gains the field, and the 503 table (`:252`) gains `["list", "reels", "storage_unavailable"]`.

### Success Criteria:

#### Automated Verification:

- Tests confirm that an order without a reel has `hasReel` false and one with a reel true, that another order's reel does not count, also of the same footballer, and that the list stays newest first: `npm test`
- Tests confirm that an order with two reels is listed once with `hasReel` true, and that it is false again after its reel is removed through the API
- Tests confirm that a reel beyond the first 1000 rows still counts
- Tests confirm that the list answers 503 `storage_unavailable` when `reels` cannot be read, and logs no content
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

---

## Phase 2: The Texts and a Fresh List

### Overview

The row shows the state, and the list is fetched again when the state may have changed.

### Changes Required:

#### 1. The text of a row

**File**: `src/react-app/lib/watching.ts`, `src/react-app/lib/watching.test.ts`

**Intent**: Put the prototype's two texts beside `clipsText`, tested the same way. `toSendText` is a different text, without a comma, and stays.

**Contract**: `orderText(count, hasReel)` gives "4 klipy, do montażu" or "4 klipy, rolka gotowa".

#### 2. The list

**File**: `src/react-app/screens/admin/AdminOrders.tsx`, `src/react-app/lib/api.ts`

**Intent**: Show the state in the present grey second line, the same colour for both. Fetch the list again when asked from outside, keeping the rows on the screen meanwhile.

**Contract**: The type in `api.ts` gains `hasReel: boolean`. `AdminOrders` gets what it needs to fetch again: when an order over it closes, and when a version grows. An extra fetch is harmless, a missing one is not. "Ładowanie…" shows only when there is nothing to show yet. An older answer never replaces a newer one. When only a later fetch fails, the rows stay with the notice "Nie udało się odświeżyć zamówień. To, co widać, może być nieaktualne." and "Spróbuj ponownie", until a fetch succeeds. The notice sticks to the top of the visible part of the list, because the scroll position is kept and the administrator may come back to a row far down. 401 and 403 leave the screen, as now.

#### 3. When to fetch again

**File**: `src/react-app/screens/AdminScreen.tsx`, `src/react-app/screens/admin/AdminOrder.tsx`, `src/react-app/screens/admin/OrderReel.tsx`, `src/react-app/screens/admin/DeleteReelDialog.tsx`

**Intent**: Tell the list about the three changes: an order closed in any way, an upload of a reel that moved on, and an answered removal.

**Contract**: The list is fetched again after an order closes by its button, by Back or by the menu; after every change of the reel's upload state, `unclear` and a dropped upload included, because a reel may have arrived without a clear answer (progress in percent is not a change of state); and after every answer to a removal, an unclear one too, also when the order was closed before it came. The order's own screen behaves as before.

#### 4. README

**File**: `README.md`

**Intent**: The "Orders" section says "The list of orders does not say which are done." Replace it with what the list now shows.

**Contract**: Section "Orders": the two states, that they follow from the reel, and when the list refreshes.

### Success Criteria:

#### Automated Verification:

- Tests confirm both texts for 1, 2, 5, 12 and 22 clips: `npm test`
- In a scripted Chromium run, the list shows "do montażu" for an order without a reel and "rolka gotowa" for one with a reel, newest first
- In the same run, after a reel is added and the order is closed by its button, by Back and by the menu, the row says "rolka gotowa" without a reload; after the reel is removed it says "do montażu"
- In the same run, a reel that arrives while the list is open changes its row, and so does a removal answered after Back closed the order; a reel stored without a clear answer after the order was closed shows "rolka gotowa" once the upload turns unclear
- In the same run, during a refetch the rows stay and the scroll position does not change, and a late older answer does not replace a newer one
- In the same run, a failed refetch keeps the rows with the notice, visible also on a scrolled list, "Spróbuj ponownie" brings the fresh list and removes the notice, and a failed first fetch shows the present error
- In the same run, an order from an account that is no longer a footballer's shows "Nieznany piłkarz" with the same two texts
- Screenshots at 390x844, 360x640 and 1280x800 of the list with both states and with the notice show no cut state text, covered control or horizontal scrolling
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

#### Manual Verification:

- In the live app, an order with a reel says "rolka gotowa" and one without says "do montażu"

---

## Testing Strategy

### Unit Tests:

- The list's route against the fakes: no reel, one, two, a removed one, another order's, more than 1000, and a failed read.
- The two texts with Polish plural forms.

### Integration Tests:

- A scripted Chromium run against `npm run dev`, the fake server and local R2, as in earlier changes. It is not committed as a suite. Screenshots go to `/mnt/project-files/order-status/`.

### Manual Testing Steps:

1. In the live app, open "Zamówienia" and compare two orders, one with a reel and one without.
2. Add a reel to the waiting one, go back, and look at its row.

## Performance Considerations

Two more database requests per fetch of the list once there is any reel, because `readAll` stops at an empty page, plus one for each further 1000 reels. They run in parallel with the present reads. The list is also fetched after each closed order. Signing its pictures is local, but the links are new each time, so the browser downloads the visible pictures again; the old ones stay until the new ones arrive.

## Migration Notes

Nothing to run in Supabase: `service_role` can already read `reels` (`sql/003-reels.sql`). The answer only gains a field, so a page left open during a deploy keeps working. Phase 1 goes live before Phase 2 needs the field.

## References

- Related research: `context/changes/order-status/research.md`
- Similar implementation: `src/worker/orders/table.ts` (`listAll`), `src/react-app/screens/admin/FootballerClips.tsx:48-60`, `src/react-app/screens/admin/AdminOrder.tsx`
- Earlier decisions: `context/archive/2026-12-29-reel-delivery/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Whether an Order Has a Reel

#### Automated

- [x] 1.1 Tests confirm that an order without a reel has `hasReel` false and one with a reel true, that another order's reel does not count, also of the same footballer, and that the list stays newest first: `npm test` — 98c67c0
- [x] 1.2 Tests confirm that an order with two reels is listed once with `hasReel` true, and that it is false again after its reel is removed through the API — 98c67c0
- [x] 1.3 Tests confirm that a reel beyond the first 1000 rows still counts — 98c67c0
- [x] 1.4 Tests confirm that the list answers 503 `storage_unavailable` when `reels` cannot be read, and logs no content — 98c67c0
- [x] 1.5 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 98c67c0
- [x] 1.6 The deploy run for the push succeeds — 98c67c0

### Phase 2: The Texts and a Fresh List

#### Automated

- [x] 2.1 Tests confirm both texts for 1, 2, 5, 12 and 22 clips: `npm test` — ce3afaa
- [x] 2.2 In a scripted Chromium run, the list shows "do montażu" for an order without a reel and "rolka gotowa" for one with a reel, newest first — ce3afaa
- [x] 2.3 In the same run, after a reel is added and the order is closed by its button, by Back and by the menu, the row says "rolka gotowa" without a reload; after the reel is removed it says "do montażu" — ce3afaa
- [x] 2.4 In the same run, a reel that arrives while the list is open changes its row, and so does a removal answered after Back closed the order; a reel stored without a clear answer after the order was closed shows "rolka gotowa" once the upload turns unclear — ce3afaa
- [x] 2.5 In the same run, during a refetch the rows stay and the scroll position does not change, and a late older answer does not replace a newer one — ce3afaa
- [x] 2.6 In the same run, a failed refetch keeps the rows with the notice, visible also on a scrolled list, "Spróbuj ponownie" brings the fresh list and removes the notice, and a failed first fetch shows the present error — ce3afaa
- [x] 2.7 In the same run, an order from an account that is no longer a footballer's shows "Nieznany piłkarz" with the same two texts — ce3afaa
- [x] 2.8 Screenshots at 390x844, 360x640 and 1280x800 of the list with both states and with the notice show no cut state text, covered control or horizontal scrolling — ce3afaa
- [x] 2.9 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — ce3afaa
- [x] 2.10 The deploy run for the push succeeds — ce3afaa

#### Manual

- [ ] 2.11 In the live app, an order with a reel says "rolka gotowa" and one without says "do montażu"
