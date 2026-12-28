# Documentation: clip-upload

Read on 2026-12-28 through a page-reading tool that returns stored copies and paraphrases. The cloud
container itself cannot reach Cloudflare's or Supabase's sites or services.

## R2: presigned links

- They work for GET, HEAD, PUT and DELETE, not for HTML form POST. Lifetime: 1 second to 7 days. [presign]
- Only on the S3 address, not on a custom domain. Whoever holds the link can use it until it expires. [presign]
- With `aws4fetch`, `allHeaders: true` signs `Content-Type`; a different type then gets 403. [presign] [aws4]
- A browser upload needs a CORS policy on the bucket: the exact origin (`scheme://host[:port]`, no path),
  method `PUT`, header `Content-Type`. A change can take up to 30 seconds. [cors]
- An expired link answers 403 without CORS headers, so page code cannot read the reason. [cors]
- PutObject supports `If-None-Match: *`; a second write then gets 412. [s3api]
- The pages read say nothing about signing `Content-Length`.

## R2: size and shape of uploads

- One PUT: up to 5 GiB, suggested below about 100 MB; a failure restarts the file. [upload] [limits]
- Multipart: parts of at least 5 MiB, resumable, for larger files. [upload]

## R2: access, place, local work

- S3 keys come from the R2 page, API Tokens. "Object Read & Write" can be limited to one bucket. The secret
  is shown once. An account token outlives its creator's membership; a user token does not. [tokens]
- Jurisdiction `eu` keeps objects in the EU, needs the address `<account>.eu.r2.cloudflarestorage.com` and
  `"jurisdiction": "eu"` in the binding, and cannot be changed after creation. [location] [tokens]
- Local buckets are simulated. `local_dev.experimental_s3_credentials` on the binding opens a local S3 address
  at `/cdn-cgi/local/r2/s3` (experimental; Wrangler 4.115 or newer; localhost origins only). [local]

## Costs and limits

- R2 Standard: 10 GB-month, 1 million writes and 10 million reads free each month. Above that $0.0185 per
  GB-month from 2027-01-01 (now $0.015; existing pay-as-you-go accounts keep it until 2027-03-15), $4.50 per
  million writes, $0.36 per million reads. Downloads are free. [pricing]
- Request body to a Worker: 100 MB on Cloudflare's Free and Pro plans. [workers]
- Workers Paid: 30 s CPU and 10,000 subrequests per request by default. [workers]
- Supabase Free: 500 MB database; paused after a week of inactivity. Pro from $25 a month. [supaprice]

## Supabase: a new table

- Tables in `public` need explicit `GRANT`s, for `service_role` too. Without them the API answers code
  `42501`. Default for new projects since 2026-05-30, for all since 2026-10-30. [grants]
- RLS on with no policies closes the table to the publishable key; the secret key bypasses RLS only when the
  request carries no user token (archived `footballer-login/research/knowledge-base.md:44-45`).

## Sources

- [presign] https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- [aws4] https://developers.cloudflare.com/r2/examples/aws/aws4fetch/
- [cors] https://developers.cloudflare.com/r2/buckets/cors/
- [s3api] https://developers.cloudflare.com/r2/api/s3/api/
- [upload] https://developers.cloudflare.com/r2/objects/upload-objects/
- [limits] https://developers.cloudflare.com/r2/platform/limits/
- [tokens] https://developers.cloudflare.com/r2/api/tokens/
- [location] https://developers.cloudflare.com/r2/reference/data-location/
- [local] https://developers.cloudflare.com/r2/local-development/
- [pricing] https://developers.cloudflare.com/r2/pricing/
- [workers] https://developers.cloudflare.com/workers/platform/limits/
- [supaprice] https://supabase.com/pricing.md
- [grants] https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
