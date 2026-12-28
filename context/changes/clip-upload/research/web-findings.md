# Web findings: clip-upload

Read on 2026-12-28 through a page-reading tool that returns stored copies and paraphrases, so wording
is not quoted. Vendor documentation is in `knowledge-base.md`.

| Topic | Finding | Source |
|---|---|---|
| Upload progress | `fetch` has no upload progress; counting bytes of a request stream measures reading, not sending. `XMLHttpRequest` with `upload.onprogress` is the recommended way today. | [xhr] |
| Safari and MP4 | Safari and iOS rely on HTTP range requests for video. A weak `ETag` from Cloudflare's cache can make Safari reject the response. Matters for S-03. | [safari] |

## Sources

- [xhr] https://jakearchibald.com/2025/fetch-streams-not-for-progress/
- [safari] https://developers.cloudflare.com/cache/troubleshooting/mp4-videos-on-ios-and-safari/
