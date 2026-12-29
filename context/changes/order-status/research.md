---
date: 2026-12-29T18:56:21+00:00
researcher: Claude (Opus 5.6)
git_commit: d024a08
branch: main
repository: foot-reel-web-app
topic: "order-status: the administrator's order list shows which orders wait for a reel and which have one"
tags: [research, orders, reels, admin, list]
status: complete
last_updated: 2026-12-29
last_updated_by: Claude (Opus 5.6)
---

# Research: the state of an order on the administrator's list

## Research question

S-09, narrowed in `change.md`: how can the "Zamówienia" list show which orders still wait for a reel, with "ready" following
from the uploaded reel and not from a separate click? What does the prototype show, and what in today's code gets in the way?

Method: reading the code at `d024a08` and the prototype file of 2026-12-29. Nothing was run or measured, and no web research was
done, because no question here is about a technique.

## Summary

1. **The state is already in the database.** An order with at least one row in `reels` is ready, one without is waiting. The
   footballer's app and the administrator's order screen already read it this way. No new column, SQL or click is needed.
2. **The list does not get it yet.** `listAdminOrders` never reads `reels`. It needs one more read, of all reels, and one more field.
3. **The prototype has the texts:** "4 klipy, do montażu" and "4 klipy, rolka gotowa", in the row's existing grey second line. One
   list, newest first, with no groups, badge, filter or counter.
4. **The main trap is a stale list.** It stays mounted under an opened order and is fetched only when the tab is mounted. After adding
   a reel and going back, the row would still say "do montażu". The list has to be fetched again on return.

## Findings

### 1. Where the state comes from

- A row in `reels` is written only after its file is found in the bucket, and is taken back if the file has gone meanwhile
  (`src/worker/reels/reels.ts:123-150`). A file still being uploaded has no row, so the order correctly stays waiting.
- Removing a reel deletes its older ones too, then the row itself (`reels.ts:177-188`), so the order goes back to waiting. The dialog
  already promises this: "zamówienie wróci do „W montażu”" (`src/react-app/screens/admin/DeleteReelDialog.tsx:56`).
- During a replacement an order can have two rows for a moment, or longer if the cleanup fails (`reels.ts:85-94`). For the state
  only "at least one" matters, so a set of order IDs is enough; which one is newest does not matter.
- The same rule is in use in `listOrders` (`src/worker/orders/orders.ts:40-60`), in `adminOrder`
  (`src/worker/orders/admin-orders.ts:69`) and in the footballer's "Rolki" (`src/react-app/screens/footballer/Reels.tsx`, `waiting`
  and `ready`).

### 2. The API

- `listAdminOrders` reads all orders and all footballers in parallel, then signs one picture per order (`admin-orders.ts:47-67`).
  Reading the reels fits into the same `Promise.all`.
- `src/worker/reels/table.ts` has `listOrder` and `listFootballer`, but no read across footballers. A `listAll` is missing. The orders'
  table has one to follow (`src/worker/orders/table.ts`). It must go through `readAll`, because the server gives at most 1000 rows
  per answer (`src/worker/db.ts:7-8, 32-45`), and paging needs a fixed order of rows.
- Asking per order with `listOrder` would add one database request per order. One shared read avoids that.
- `service_role` already has `select` on `reels` (`sql/003-reels.sql`), so there is nothing to run in Supabase.
- The file's own rule is that a source that cannot be read fails the whole answer (`admin-orders.ts:1-3`). A failed read of reels should
  therefore give 503, not "do montażu" for every order.
- The new field is an addition to the answer, so a page opened before the deploy keeps working. The summary type is written twice:
  `admin-orders.ts:17` and `src/react-app/lib/api.ts:53`. The list needs only a yes or no; the reel's name and size are not needed.

### 3. The screen

- The row's second line is `clipsText(order.clipCount)` (`src/react-app/screens/admin/AdminOrders.tsx:76-78`), exactly where the
  prototype adds its text.
- Prototype (`/mnt/project-files/prototyp/order-review/Main.dc.html`): the row is on line 294, the text on line 641:
  `klipow(n) + (z.gotowa ? ', rolka gotowa' : ', do montażu')`, for the administrator only. The colour is the same for both states.
- `clipsText` and `toSendText` live in `src/react-app/lib/watching.ts:129-131` and have tests in `watching.test.ts`. A text helper for
  the list can sit beside them and be tested the same way. `toSendText` gives "4 klipy do montażu", without the comma: a different text.
- The footballer's words are "W montażu" and "Gotowe". The administrator's are different on purpose: "do montażu" says there is work
  to do.

### 4. The stale list

- The tab's content stays mounted beneath an opened order (`src/react-app/screens/admin/AdminFrame.tsx:25, 54-61`), and `AdminOrders`
  fetches only on mount (`AdminOrders.tsx:22-30`). Today this is harmless, because opening an order changes nothing the list shows.
- Three things will change a row while the list is mounted: a reel added, a reel removed, and an upload that finishes after the
  administrator has gone back to the list. The upload lives above the tabs, so the third is a normal case
  (`src/react-app/lib/use-reel-upload.ts:22`).
- Tapping the already open "Zamówienia" tab only closes what is over it (`AdminScreen.tsx:197-207`); it does not fetch the list again.
- There is a pattern to follow: `FootballerClips` takes a `version` that makes it fetch again, and ignores an older answer that comes
  late (`src/react-app/screens/admin/FootballerClips.tsx:48-60`). `AdminOrders` has neither.
- What the refetch needs: run when an order is closed and when the reel's state becomes "sent"; keep the rows on screen meanwhile, so
  the list neither blinks nor loses its scroll position; ignore late older answers; keep the rows if only the refetch fails, as
  `AdminOrder.tsx` does.
- A side benefit: a new order sent in the meantime also appears on return.

### 5. Tests that will notice

- `src/worker/admin-orders.test.ts:131-146` compares the whole list with `toEqual`, so it needs the new field.
- The 503 table there (`:262-268`) lacks "list, reels". `test/fake-tables.ts` already holds `reels` and can fail reads of that one table.
- Cases worth a test: no reel; one reel; two reels for one order; a reel removed; another order's reel does not count.
- Components have no unit tests here (`CLAUDE.md`, "Commands"). The refetch on return is a browser check.

## Recommendation

- Add `listAll` to the reels' table, one yes/no field to the list's answer, and the prototype's text to the row.
- Refetch the list on return from an order and when an upload finishes.
- Keep it to text in the existing line. The administrator's side is being redesigned by the user, so groups or badges now could be
  thrown away, while the field and the refetch stay useful under any look.
- Size: one phase for the API, test-first, and one for the screen, or both in one.

## Open questions for the plan

| # | Question | Recommended |
|---|---|---|
| 1 | One list as in the prototype, or waiting orders on top? | one list, newest first |
| 2 | What does an order say when its sender is no longer a footballer? It takes no new reel (`OrderReel.tsx:42-43`), so "do montażu" would stay forever. The app has no way to remove an account, so this needs a change made by hand in Supabase | the same text; not worth a special case |

## Historical context

- `context/archive/2026-12-28-order-review/research.md:75, 88` found the same two texts and left them out until reels existed.
- `context/archive/2026-12-29-reel-delivery/plan.md:40` left them to S-09 and fixed "W montażu" as "sent, without a reel".
