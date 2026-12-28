# Web findings: send-selection

Read 2026-12-28 through the web fetch tool, which summarises pages. Some copies were a few days old.

## Marks on a phone

- Safari deletes localStorage, IndexedDB and other script-writable storage after 7 days without a tap, click or key on the site.
  Scrolling does not count. Home Screen web apps are exempt. [itp] https://webkit.org/tracking-prevention/
- WebKit may also evict a site's data under storage pressure; by default an origin's data is best-effort. [storage] https://webkit.org/?p=14403
- On a phone the last dependable moment is `visibilitychange` to `hidden`; `pagehide` and `unload` may not fire.
  `sendBeacon` only sends POST; `fetch` with `keepalive` allows other methods. Queued data is limited to 64 KiB.
  [beacon] https://developer.mozilla.org/docs/Web/API/Navigator/sendBeacon

## Still pictures of clips

- WebKit bug 197608, still open in the copy read: an iPhone does not fetch the first frame of a video that does not play by itself.
  A commenter reports that `#t=…` on the address makes it show a frame. Not verified here. [frame] https://bugs.webkit.org/show_bug.cgi?id=197608

## Staging

- Worker Previews are a copy of a Worker with its own variables, secrets and bindings, at `<name>-<worker>.<subdomain>.workers.dev`.
  They are public unless Cloudflare Access is put in front. [previews] https://developers.cloudflare.com/workers/previews/
- The older version URLs run against production resources and are not a staging. [compare] https://developers.cloudflare.com/workers/previews/compare-workflows/
