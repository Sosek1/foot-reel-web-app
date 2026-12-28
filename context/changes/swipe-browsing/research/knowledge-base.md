# Documentation: swipe-browsing

Read on 2026-12-28, with the same tool and the same caution as `web-findings.md`.

- `preload` is a hint, not an order. [mdn-preload]
  https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preload
- `scroll-snap-stop: always` keeps one flick from passing over an item. Widely available since July 2022 [mdn-snap]; Safari on iOS
  from version 15 [caniuse-snap]. https://developer.mozilla.org/en-US/docs/Web/CSS/scroll-snap-stop
  https://caniuse.com/mdn-css_properties_scroll-snap-stop_always
- R2 signed links work for GET, last from 1 second to 7 days, and work only on the S3 address, not on a custom domain. Whoever has
  the link can use it. [presign] https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Reading a file from page code (`fetch`) needs `GET` in the bucket's CORS policy. An expired link answers 403 without CORS headers.
  [cors] https://developers.cloudflare.com/r2/buckets/cors/
- Cloudflare Media Transformations can make a smaller MP4 or a still frame from a private R2 file inside a Worker. The binding is in
  open beta and its results are not cached automatically. [media] https://developers.cloudflare.com/stream/transform-videos/bindings/
  Input under 100 MB, output up to 60 seconds. [media-limits] https://developers.cloudflare.com/stream/transform-videos/
  One frame counts as 1 operation, video as 1 per second of output; 5,000 a month are free, then $0.50 per 1,000. The binding is not
  billed during the beta. [media-price] https://developers.cloudflare.com/stream/pricing/
