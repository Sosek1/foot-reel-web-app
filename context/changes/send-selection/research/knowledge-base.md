# Knowledge base: send-selection

Documentation read 2026-12-28 through the web fetch tool. Context7 was not available.

## Database API (PostgREST, behind supabase-js)

- Each request to an API resource runs in one transaction. [tx] https://docs.postgrest.org/en/stable/references/transactions.html
- A bulk insert is one INSERT statement. `resolution=ignore-duplicates` skips rows that exist; `merge-duplicates` updates them.
  [tables] https://docs.postgrest.org/en/latest/references/api/tables_views.html
- So two inserts into two tables are two requests and two transactions, unless a database function does both.

## Supabase plans

- Free: 2 active projects, 500 MB of database, no automatic backups. Pro: from $25 a month with one Micro instance included, daily
  backups kept 7 days; a second Micro project adds $10 a month. [supaprice] https://supabase.com/pricing.md
- Free projects with low database activity over 7 days are paused. A few user requests a day are typically enough activity. A warning
  e-mail comes about a week before. A paused project can be resumed for up to a year. Paid projects are not paused.
  [pausing] https://supabase.com/docs/guides/platform/free-project-pausing

## Cloudflare

- Previews need Wrangler 4.135.0; the repository has 4.177.0, whose help calls `wrangler preview` open beta. Settings come from a `previews`
  block; nothing is inherited from production. Shared secrets: `wrangler preview base-config secret put`. Paid plan: 500 Previews per Worker,
  the least recently deployed removed at the limit. No price is given. [previews] https://developers.cloudflare.com/workers/previews/,
  [prevconf] https://developers.cloudflare.com/workers/previews/configuration/
- A Wrangler environment is a separate, permanent Worker. With the Vite plugin it is chosen at build time by `CLOUDFLARE_ENV`.
  [viteenv] https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/
- Workers Paid: $5 a month for the account, 10 million requests included; the page names no fee per Worker. [workers] https://developers.cloudflare.com/workers/platform/pricing/
- R2: 10 GB-month free, then $0.015-0.0185 per GB-month. [r2] https://developers.cloudflare.com/r2/pricing/
- Media Transformations can cut a still from a video in R2 through a Worker binding: input under 100 MB, H.264, one still is one operation,
  5,000 a month free, then $0.50 per 1,000. The binding is in open beta, not billed for now, and cannot run locally.
  [media] https://developers.cloudflare.com/stream/transform-videos/, [mediabind] https://developers.cloudflare.com/stream/transform-videos/bindings/
