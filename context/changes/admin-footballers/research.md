---
date: 2026-12-31T08:44:17+00:00
researcher: Claude (Opus 5.6)
git_commit: 260c16d
branch: claude/project-thread-6mpr8k
repository: foot-reel-web-app
topic: "admin-footballers: see who waits for a reel and open orders from the footballer's page"
tags: [research, admin, footballers, orders, reels, layout]
status: complete
last_updated: 2026-12-31
last_updated_by: Claude (Opus 5.6)
---

# Research: who waits for a reel, and orders on the footballer's page

## Research question

S-16 (`change.md`, roadmap MS-01, MS-02, MS-06): what does the prototype show for the footballers list, the footballer's page and
the computer layout; what does today's code give and lack; and how can the "Zamówienia" tab go without leaving an order unreachable?

Method: reading the code at `260c16d` and the prototype, plus one look at Supabase's documentation. Nothing was run, rendered or
measured. The saved prototype `/mnt/project-files/prototyp/wersja-1798571074-bcd8/` is current: the SHA-256 of `Main.dc.html`,
`canvas.json` and `motyw.css` equals that of the live artifact named in the roadmap (artifact version `1798657192-6044`).
Prototype lines below are lines of `Main.dc.html`.

## Summary

1. **All data exists; no SQL is needed.** Waiting is an order without a reel, ready is an order with one. The footballers list lacks
   three counts, and the administrator has no request for one footballer's orders.
2. **An order can be orphaned only by a role changed by hand in Supabase.** The account itself cannot be deleted while it has orders.
   Today the "Zamówienia" tab is the only way to such an order. Recommended: give these accounts a row of their own at the end of the
   footballers list, "Nieznany piłkarz", which opens the same page without sending clips or setting a password.
3. **The screen stack must change.** `AdminScreen` shows a footballer's page *or* an order, never an order over the page.
4. **The list must refresh itself.** The new marks go stale the way the orders list did, and on a computer the side column is always
   visible, so the list has to live above the tabs.
5. **The computer layout is new for every tab**, although only the list and the footballer's page get new content here.
6. **One test trap:** the fake database ignores filters other than "equals" and "contains", so a wrong count of removed clips could
   pass the tests.

## Findings

### 1. What the prototype shows

**Footballers list, phone** (lines 453-458):
- A row has initials, the name, "20 klipów" or "Brak klipów", and for a waiting footballer a yellow dot with "1 zamówienie",
  "2 zamówienia", "5 zamówień". The e-mail, shown today, is not there. The number of ready reels is not on the phone.
- Waiting footballers come first (line 897). The sort looks only at waiting or not, so within each group the given order stays, which
  in the app is alphabetical (`src/worker/accounts/footballers.ts:56`).
- The menu has three items. "Piłkarze" has a yellow dot when any order waits (line 549, `cosCzeka` in line 897).

**Footballers list, computer** (lines 38-50): a search field and a table with "Piłkarz" (initials, name, e-mail), "Czeka na montaż"
("1 zamówienie" with the dot, or "Nic"), "Gotowe rolki", "Klipy". Search matches name and e-mail, ignoring letter case (line 922), and
says "Nie ma takiego piłkarza." There is no search on the phone.

**Footballer's page, phone** (lines 460-489): name at the top, initials, e-mail and "Wyślij klipy", then three tabs:
- "Zamówienia": only waiting orders. Row: first clip's picture, "4 klipy", "28 grudnia, 20:14". Empty: "Nic nie czeka na montaż."
- "Rolki": only orders with a reel, as 9:16 tiles with the day the order was sent. Empty: "Nie ma jeszcze gotowych rolek."
- "Klipy": the grid with four filters. The filters and the signs on tiles are S-18.
- The page opens on "Zamówienia" if something waits, else "Rolki" if there is any order, else "Klipy" (`zakladkaP`, line 845). After
  sending clips it opens on "Klipy" (`zobaczPilkarza`, line 913).

**Footballer's page, computer** (lines 56-65): two panels side by side, "Zamówienia" and "Gotowe rolki", and "Klipy" below. A waiting
order has up to four small pictures, the date, and the start of the notes without links, or "4 klipy" when there are no notes
(`skrot`, line 900). The orders panel scrolls inside itself above 216 px.

**Computer layout** (lines 22-36, 921-923), from 768 px:
- Side column: logo, "Piłkarze" with every footballer beneath it in the given order (not waiting first) and a dot on those who wait,
  "Wyślij klipy", and the administrator's name and e-mail, which open the profile. A button hides the column.
- Top bar, 64 px: the path "Piłkarze > Kuba Nowak > Zamówienie z 28 grudnia" (or "Rolka z ..."), and one action on the right:
  "Dodaj piłkarza" on the list, "Wyślij klipy" on the page.
- The content uses the whole width. From 768 to 1023 px the two panels stand one under the other (`motyw.css`).

**Not in the prototype, but must stay (MS-08):** "Ustaw nowe hasło" and the mark "Usunięty przez piłkarza". The prototype
also has no loading, failed or stale states and no unknown footballer.

### 2. The API

- `GET /api/admin/footballers` gives ID, name and e-mail (`src/worker/accounts/footballers.ts:10, 45-59`). Two screens fetch it on
  their own: `Footballers.tsx:31` and the choice of a recipient in `SendClips.tsx:92`.
- **Waiting and ready:** `orders.listAll` and `reels.listAll` exist (`src/worker/orders/table.ts:49`, `src/worker/reels/table.ts:41`).
  Count orders, not rows of `reels`, because an order can have two reels for a while (tested in `admin-orders.test.ts`, "lists an
  order with two reels once"). `orders.listAll` reads whole rows, notes included; the counts need only `id` and `footballer_id`.
- **Clips:** no read across footballers exists. The prototype counts only clips the footballer has not removed (`zywe`, line 626).
- **How to count.** Recommended: one more read of `clips` through `readAll` with two columns, counted in the Worker.

  | Way | Verdict |
  |---|---|
  | Read narrow rows of all orders, reels and clips, count in the Worker | recommended: follows `listAdminOrders`, no setup, one request per started 1000 rows plus the empty page that ends the read |
  | Let the database count per footballer | needs aggregate functions, which are off by default and need SQL and a review of risks [supabase-aggregates] |
  | Ask per footballer | several requests for each footballer on every opening of the list |

- **One footballer's orders:** `listOrders` (`src/worker/orders/orders.ts:40`) already reads the orders newest first with notes, clip
  IDs and the counting reel with its picture. A new administrator's route, for example `GET /api/admin/footballers/:id/orders`, can use
  it and add links to at most four clip pictures per waiting order. It must not require an existing footballer's account (see 3).
- **A partial answer.** The file's rule is that one unreadable source fails the whole (`src/worker/orders/admin-orders.ts:1-3`).
  Keeping it means that when the tables cannot be read, the footballers list and the choice of a recipient fail too, which today need only the
  accounts. Recommended: keep the rule, since "nobody waits" would be false, and keep the rows on the screen when only a refresh fails.
- `GET /api/admin/orders` (the list) loses its only user, `AdminOrders.tsx:41`. The routes for one order and its reel stay. The list,
  its type and its tests can go in the last phase; a page opened before that deploy would then show "Nie udało się pobrać zamówień."

### 3. Orders without a footballer

- `orders.footballer_id` references `auth.users` without a cascade (`sql/002-marks-orders.sql`), so an account with orders cannot be
  deleted. `listFootballers` keeps only accounts with the role `footballer` (`footballers.ts:43-56`), so a role changed by hand hides
  the account while its orders stay. The administrator's name for it is null, shown as "Nieznany piłkarz" (`AdminOrders.tsx:122`).
- What still works for such an account: reading its order, reel and clips (`listClips`, `clips.ts:154`, does not check the account).
  What does not: a new reel (`OrderReel.tsx:45`), new clips (`clips.ts:85`) and a new password (`footballers.ts:101-115`).
- Finding them costs nothing extra: footballer IDs in `orders` that are not among the accounts.

  | Way | Verdict |
  |---|---|
  | Its own row at the end of the list, only when one exists, opening the same page without the two buttons | recommended |
  | Nothing, because it needs a change by hand | the order becomes unreachable, which the roadmap names as the risk |
  | Keep a hidden list of all orders | a second place to maintain for a rare case |

- The answer should keep these apart from `footballers`, for example in a second field, so that they can never be offered as a recipient
  of clips. Their waiting order can never get a reel, so it should not light the dot in the menu or come first.

### 4. The screens on top of each other

- `over` is `page ? <FootballerClips/> : order && <AdminOrderScreen/>` (`AdminScreen.tsx:212-263`). With both open, the footballer's
  page would hide the order. `AdminFrame` has one `over` layer (`AdminFrame.tsx:57-61`).
- Needed: the order as a layer over the page, with the page left mounted beneath and `inert`, so that Back returns to the same tab and
  scroll position. The stack itself (`lib/back.ts`) already holds any number of screens.
- `FootballerClips` stops the phone's Back while a password is shown, except when something covers the page (`covered`,
  `FootballerClips.tsx:62-67`). `covered` now means a preview only and must also mean an order.
- The side column jumps from one footballer to another: `back.replace` (`back.ts:106`) does this and leaves one history entry. The path
  at the top can use `back.close` for the footballer and `back.clear` for the list.
- The open footballer needs a starting tab, because "Zobacz klipy" after sending (`AdminScreen.tsx:317`) must land on "Klipy". An order
  opened from an unknown footballer needs the page to accept a null name and e-mail (`Footballer` in `api.ts` has both as text).
- "Wróć do zamówień" (`AdminOrder.tsx:95`) no longer describes where Back leads.

### 5. Keeping the list fresh

- `Footballers` fetches only on mount (`Footballers.tsx:30-37`) and stays mounted under a page. Harmless today, wrong once it shows
  counts. `AdminOrders.tsx:32-59` has the full pattern to carry over: refetch when uncovered and when the reel's state changes, ignore a late
  older answer, keep the rows and say so when a refresh fails.
- What changes the counts: a reel sent or removed, an upload of a reel that ends after its order was closed, clips sent, a clip
  deleted, a footballer added, and what footballers do themselves (a new order, a removed clip), which nothing announces.
- `AdminOrder.tsx:75-84` also refetches when the browser tab becomes visible again. That fits the list too, since the team edits outside
  the app and comes back to look for the next job.
- On a computer the side column shows waiting footballers on every tab. So the list belongs in `AdminScreen` (a hook such as
  `useFootballers`), shared by the list, the column, the menu's dot and, if wanted, the choice of a recipient.
- The footballer's page needs the same refresh for its orders after an order over it is closed.

### 6. The layout

- Today, from 768 px, the menu is a 220 px column and all content is at most 720 px wide (`AdminFrame.tsx:36, 66`). The table and the
  two panels need the full width; sending, the order and the profile can keep 720 px until their own slices.
- The frame's top bar and path appear on every tab, so S-16 has to give them for "Wyślij klipy", "Profil" and an order as well, and hide
  those screens' own phone headers from 768 px. The path's last part is the `h1` in the prototype; a second `h1` should not remain.
- **Side column:** shadcn's `sidebar` is one file of 726 lines that brings `sheet`, `tooltip`, `skeleton` and a hook (looked up in the
  registry's `new-york-v4` style; the project's Nova variant was not checked). The panel already has its own column, and the theme
  already has the `--sidebar-*` colours (`src/react-app/index.css:103-146`). Recommended: extend `AdminFrame`; the prototype needs from
  the component only the look and one button that hides the column.
- **768 px is tight.** With a 256 px column (shadcn's default) the table's inner width is about 768 - 256 - 48 - 32 = 432 px, and after gaps and the arrow
  "Czeka na montaż" gets about 84 px, too little for "1 zamówienie" with its dot. This is arithmetic from `motyw.css`, not a
  rendering. The plan should name what gives way there (the column starts hidden, or the table drops a column) and check 768 px.
- The page has tabs on a phone and all three sections on a computer. One tree is enough: each section hidden below 768 px unless its
  tab is open. Pictures load lazily (`ClipTile.tsx`, `loading="lazy"`), so hidden sections should cost little; not measured.
- The yellow exists as `--zapisane` / `saved` (`index.css:42, 115`). In the prototype it means both "saved" and "waits".

### 7. Tests

- `test/fake-tables.ts:79-90` understands `eq.` and `cs.` and lets every row through for any other filter. A count that filters with
  `removed_at is null` in the query would therefore count removed clips in tests. Teach the fake that filter first, or filter in the Worker.
- Cases for the API: no orders; waiting and ready together; two reels for one order; a reel removed; a removed clip not counted; more
  than 1000 rows; an unknown account's orders apart from the footballers; each unreadable source gives 503; 401 and 403 on the new route.
- Testable without a browser if kept in `src/react-app/lib/`: waiting first, search, the starting tab, the words for a number of orders
  (`form` in `watching.ts` is ready but not exported), notes without links (`linkParts` in `notes.ts` separates them).
- `accounts.test.ts` checks today's answer of the footballers list, and the deploy's smoke test checks only 401 and 403 there
  (`.github/workflows/deploy.yml:138, 141`).
- The rest needs scripted browser runs at 360, 390, 768 and 1280 px: refresh after a reel is added or removed, Back from an order to
  the same tab, an unknown footballer's order, and unsent files surviving a jump in the side column.

## Recommendation

A safe order for pushing to `main`: (1) the API: counts, unknown accounts, one footballer's orders; (2) the shared list with marks,
sorting and refresh; (3) the footballer's page with orders and reels, and an order over it; (4) the computer layout with column, path,
table and search; (5) the "Zamówienia" tab and its list request go. The tab goes only when every order can be reached another way.

## Out of scope here

Filters and signs on clips (S-18), the order's own look (S-17), sending (S-19), the new-footballer window, profile and remaining empty
states (S-20). The footballer's screens do not change.

## Open questions for the plan

| # | Question | Recommended |
|---|---|---|
| 1 | Where do orders of an account that is no longer a footballer's go? | own row "Nieznany piłkarz" at the end of the list, only when one exists |
| 2 | Where does "Ustaw nowe hasło" go? The prototype has no place for it | a quieter button under the footballer's details, on both layouts |
| 3 | Does "Klipy" count clips the footballer removed? The grid shows them, marked | not counted, as in the prototype |
| 4 | Does search find "Zając" when "zajac" is typed? The prototype does not | yes, a small addition |
| 5 | The side column: extend our own or add shadcn's component? | our own |
| 6 | What gives way between 768 and 1023 px? | the column starts hidden there |
| 7 | In which order do waiting footballers stand? | alphabetical, as in the prototype |

## Historical context

- `context/archive/2026-12-28-order-review/research.md:46` established that an order always has an account and its role can be changed by
  hand. Still supported by the code.
- `context/archive/2026-12-29-order-status/plan.md:27` set "one list, newest first, no waiting on top, no badges" by the user's decision.
  Superseded by MS-01 and MS-02. Its rule for "ready" (at least one reel) and its refresh pattern still hold.
- `context/archive/2026-12-30-clip-removal/plan-brief.md:25`: removed clips stay in the administrator's pool, marked (user's decision).

## Sources

- [supabase-aggregates] https://supabase.com/blog/postgrest-aggregate-functions.md (copy of 2026-12-23)
- [shadcn-sidebar] https://ui.shadcn.com/r/styles/new-york-v4/sidebar.json (2026-12-31)
