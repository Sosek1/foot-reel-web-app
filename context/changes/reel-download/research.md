---
date: 2026-12-29T18:21:25+00:00
researcher: Claude (Opus 5.6)
git_commit: a15c907
branch: main
repository: foot-reel-web-app
topic: "reel-download: the footballer saves the finished reel to their phone or shares it"
tags: [research, reels, download, web-share, ios, android, r2, cors]
status: complete
last_updated: 2026-12-29
last_updated_by: Claude (Opus 5.6)
---

# Research: the finished reel lands on the footballer's phone

## Research question

S-08 / MS-03 (`context/foundation/roadmap.md`): what does it take for the reel to land in the photo gallery on iPhone and Android, not
only in downloads? How do "Udostępnij" and "Pobierz rolkę" from the prototype work on each, with the file's quality unchanged?

"Measured" means desktop Chromium 159 against a local server in this session. **Nothing here ran on a phone.** Tags such as [webkit]
refer to the sources at the end.

## Summary

1. **iPhone: a plain download does not reach Photos.** It lands in Files. A web page gets a video into Photos through the
   phone's share window, where the footballer picks the save-video action. No way to save there without that window was found.
2. **Android: a plain download is the right way.** Chrome puts the file in the public "Download" folder. Google Photos and Samsung's
   Gallery are reported to show it in their own "Download" album, not among the camera's pictures.
3. **The share window must get the file and nothing else.** Safari turns a lone `title` into a second, text item. The prototype
   passes `title` and `text`; the app should not.
4. **Chrome refuses to share more than 50 MB, and our reels may have 100 MB.** So on Android "Udostępnij" cannot work for the larger ones,
   while "Pobierz rolkę" can. The app needs the reel's size to know this before the tap.
5. **The whole file has to be in the page before sharing, and a tap counts for about 5 seconds.** A longer download needs a second tap.
6. **The user has one thing to do: allow `GET` in the bucket's CORS policy.** Today it allows only `PUT`, so the page cannot read the file.
   Without it the share window, and so saving to Photos on iPhone, will not work.

No new table, secret or paid service is needed.

## Detailed findings

### 1. What exists

| Needed | Today |
|---|---|
| Link to the footballer's own reel | `GET /api/orders/:id/reel/link` → `ownReelLink`, by session and order together (`src/worker/reels/reels.ts`) |
| Link that saves under a name | `signDownload(key, name)`, used for the administrator's clips (`src/worker/clips/storage.ts`, `src/worker/clips/clips.ts`, `downloadLink`) |
| Saving in the browser | the administrator's `window.location.assign(url)` after asking for the link (`AdminOrder.tsx`, `download`) |
| Reading the file into the page | nothing, and R2's CORS policy allows only `PUT` (`README.md`, "Storage") |
| Size of the reel | stored (`size_bytes`), but the footballer gets only `{ id, picture }` (`src/worker/orders/orders.ts`, `toOrder`; `src/react-app/lib/draft.ts:11`) |
| Place for the buttons | `Reel.tsx`, under the `player` slot |

In the prototype (`prototyp/order-review/Main.dc.html:218-219`) the two buttons lie side by side under the reel, 48 px high, 8 px apart: "Udostępnij"
secondary, "Pobierz rolkę" primary. The latter reads "Pobieranie…", then "Pobrano", on a timer (line 652). A browser download gives the page no
signal that it finished, so "Pobrano" would be a guess there; it is true only when the page fetched the file itself.

### 2. iPhone

- A download from Safari goes to Files, Downloads. From there it takes opening the file, the share button and "Save Video" [idb]. A developer
  reports the same from their own iPhone with iOS 16.7, tested in November 2026, and that "Save Video" shows in the share window for a video file [liyana].
- Safari shares files from version 14 [mdn-data].
- **`title` on its own becomes an extra item.** In WebKit's source the title is added to the shared items when there is no text or URL, and
  the files are added after it [webkit-sheet]. `text` is always added. A project's report says that the window then offered to save a text file
  and no "Save Video"; its fix was not tested on a real iPhone [church]. Sharing `{ files: [file] }` alone avoids the question.
- WebKit reads the whole file into memory before the window opens [webkit-reader]. No size limit was found in the parts read (`Navigator.cpp`,
  `ShareDataReader.cpp`, `WKShareSheet.mm`). Whether an older iPhone manages 100 MB is not known.
- The promise tells only that the window closed with an action or was cancelled (`AbortError`), not which action. So the app cannot say "Zapisano w Zdjęciach".

### 3. Android

- Chrome publishes finished downloads to the public download collection (`MediaStore.Downloads`) [chromium-dl].
- Android's documentation assigns `DCIM/`, `Movies/` and `Pictures/` to videos and `Download/` to downloaded files [android]. A page cannot choose the folder.
- Google Photos: Collections, On this device, Download. Samsung Gallery: Albums, Downloads; it can be hidden [raptor, a third party]. Google's own help
  confirms "Collections > On this device" for device folders, without naming Download [gphotos].
- The share window is for sending on, not for saving: on the Xiaomi phone in [liyana] it had no save option. Hence downloading and sharing really are
  two different actions on Android.
- **Limits in Chromium's current source: 10 files and 50 MiB in total.** Above that `share()` rejects with `NotAllowedError`, and `canShare()` does not
  warn [chromium-share]. The same error means an expired tap, so the size has to be checked first.
- Firefox for Android does not share files. Samsung Internet does, from version 11 [mdn-data].

### 4. The tap and the waiting

`share()` needs a recent tap. The window is 5 s in WebKit's source [webkit-window] and was 5.02 s measured in Chromium. Calculated time to fetch a file, connection speed alone:

| Reel | 10 Mbit/s | 25 Mbit/s | 100 Mbit/s |
|---|---|---|---|
| 25 MB | 20 s | 8 s | 2 s |
| 50 MB | 40 s | 16 s | 4 s |
| 100 MB | 80 s | 32 s | 8 s |

| Way | For | Against |
|---|---|---|
| **A. Fetch after the tap, with progress. Share at once if the tap still counts, otherwise ask for one more tap** | no data spent on footballers who only watch | a second tap on slower connections |
| B. Fetch as soon as the order opens | one tap in most cases | downloads the reel twice, as the player fetches it too: up to 200 MB of mobile data |
| C. Play the reel from the fetched file | one download, one tap | the reel starts only when all of it has arrived; changes the player just finished in S-07 |

**Recommended: A.** Whether the tap still counts can be read from `navigator.userActivation.isActive` where it exists; where it does not, try and treat
`NotAllowedError` as "one more tap". The fetched file stays in memory for the open order, so the other button and a repeated try need no new download.

### 5. Getting the file into the page

- **CORS.** Cloudflare's documentation says that reading through a signed link from another origin needs a policy with `GET` [r2-cors]. The change is
  `"AllowedMethods": ["GET", "PUT"]`. It opens nothing by itself: a signed link is still required, and only the app's address may read the answer.
- **Do not reuse the player's link.** Measured: after a `<video>` loaded an address from a server that sends its CORS header only when asked by origin and no `Vary`,
  `fetch` of the same address failed with "Failed to fetch", from the cache. With another query in the address it worked. The same class of fault is
  reported for WebKit's disk cache with S3 [webkit-cache]. A separate link from `signDownload` has another address; `cache: "no-store"` on top is cheap. Whether R2 sends
  `Vary` was not checked.
- **Alternative without the user's step:** send the file through the Worker, which reads R2 directly. It breaks a rule of this repository ("Large files go straight
  to R2 and travel as links, never through the API"), so it is not recommended.
- Progress: read the body in parts and compare with the size known from the API. A stalled download needs a limit and a way to cancel; the general `api()`
  helper has a 60 s limit and expects JSON, so it does not fit.
- Fetching 100 MB into a `File` worked in desktop Chromium.

### 6. Quality and name

- Both ways hand over the stored bytes; nothing in the app re-encodes. What Instagram or a messenger does with the file afterwards is outside the app.
- `File` needs the type `video/mp4` and a name ending in `.mp4`.
- **Do not use the uploaded name.** `original_name` is the administrator's and may hold anything, another footballer's name included. Recommended:
  `rolka-2026-12-29.mp4`, from the day the order was sent, as on the screen. `attachment()` has a fixed fallback name `clip.mp4`, which would need to follow.

### 7. Recommended behaviour

| Phone | "Pobierz rolkę" | "Udostępnij" |
|---|---|---|
| iPhone | fetches the file, then the share window, with a hint beforehand which action saves the video to Photos | the same window, without the hint |
| Android, up to 50 MB | saves with a download link; a line says it is in the "Pobrane" / "Download" folder of the gallery | fetches the file, then the share window |
| Android, above 50 MB | as above | not possible; says to download first and share from the gallery |
| No file sharing (Firefox on Android, most computers) | saves with a download link | hidden |

- Deciding by `canShare({ files })` is right for "Udostępnij". It is **not** enough for "Pobierz rolkę": Android can share files too, yet downloading is
  better there. This one choice needs iPhone/iPad recognition. An iPad presents itself as a Mac, so touch support has to be looked at as well.
- Plain download on iPhone stays as the way out when fetching or sharing fails; the file is then in Files.
- Measured in Chromium: following a download link leaves the page open and the reel playing. The download link must be asked for after a check that the file exists, as
  `downloadLink` does, or the page would leave for the bucket's error.
- Cancelling the share window is not an error and shows nothing. A second `share()` while one is open rejects with `InvalidStateError`, so both buttons lock meanwhile.

### 8. Pages opened inside other apps

The footballer gets the message that the reel is ready, and may open the app inside Messenger or Instagram. Android's built-in web view does not have
`navigator.share` [mdn-data], and downloads there depend on the host app. On iPhone it varies between apps [driftstack]. The app cannot fix this;
at most it can say "Otwórz stronę w przeglądarce" when saving fails.

### 9. Tests and the deploy

- Testable in Node: choosing the way (phone, size, support, tap), the file's name, the route's answers. Browser sharing can be replaced by a stand-in in desktop
  Chromium, where it does not exist on Linux (measured: `navigator.share` is undefined).
- The smoke test asks R2 about `PUT` only (`.github/workflows/deploy.yml`, `upload_is_allowed_from_app`). It should ask about `GET` as well. **Order of work: the user changes CORS first,
  then the push**, otherwise that check fails the deploy.
- Local R2 answers every origin, so it cannot show a wrong policy.
- Cases that matter most: another footballer's order gives 404; a reel removed or replaced while its file is held in the page is dropped; no links in logs.

## Decisions for the plan

These belong to the user.

| # | Question | Recommendation | Alternative |
|---|---|---|---|
| 1 | iPhone: both buttons lead to the same window. Keep two? | keep both, as drawn; "Pobierz rolkę" adds the hint | one button "Zapisz lub udostępnij" on iPhone |
| 2 | Waiting before the share window | A: fetch after the tap, sometimes a second tap | B: fetch when the order opens, more mobile data |
| 3 | Reels of 50-100 MB on Android | download works, "Udostępnij" explains why not | lower the limit for reels to 50 MB |

Settled without asking, open to change in the plan: only the file is shared, without title or text; a neutral file name; signed links with CORS rather than
the Worker; no installed app and no new library.

## Needed from the user

- Before the push: in Cloudflare, bucket `foot-reel-clips`, Settings, CORS policy, change `"AllowedMethods": ["PUT"]` to `["GET", "PUT"]`. Free of charge.
- After it: one try on a real iPhone and one on a real Android phone.

## Not verified

- Everything on real phones: that "Save Video" appears for our file, that the reel then is in Photos, the Android albums, and a 100 MB reel on an older iPhone.
- The exact Polish name of the save action on iPhone. The hint should be worded after a look at a Polish phone.
- Where Samsung Internet saves files; only Chrome's source was read.
- CORS and `Vary` on the real R2.
- Two GitHub reports of saving to Photos (`wade-ETINS/chs-publisher` #5, `HaydenHaddad99/team-media-hub` #18, whose title says the share window failed on iOS 26) could not be
  opened because of a limit in the page-reading tool. The second is a reason to test on iOS 26 in particular.

## Code references

- `src/worker/reels/reels.ts` - `ownReelLink`, the check of ownership to reuse
- `src/worker/clips/storage.ts` - `attachment`, `signDownload`
- `src/worker/routes/orders.ts` - where the footballer's download route goes
- `src/worker/orders/orders.ts` - `toOrder` and `listOrders`, where the size is added
- `src/react-app/screens/footballer/Reel.tsx`, `src/react-app/screens/FootballerScreen.tsx` (`case "reel"`) - where the buttons go
- `src/react-app/lib/use-reel-video.ts` - the player's own link

## Historical context

- S-07 left "Udostępnij" and "Pobierz rolkę" out and kept no dead buttons (archived `reel-delivery/plan-brief.md`).
- The user chose 100 MB for reels over the recommended 500 MB (same file). Chromium's 50 MiB was not known then.
- S-05 built downloading for the administrator and noted that a tab opened after waiting is blocked by Safari (`AdminOrder.tsx`, `download`).

## Sources

Read on 2026-12-29. Source code was read directly from the projects' main branches unless noted; web pages through a tool that paraphrases and can return stored copies.

- [webkit-sheet] https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/Cocoa/WKShareSheet.mm (`presentWithParameters`)
- [webkit-reader] https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/ShareDataReader.cpp and `Navigator.cpp` beside it
- [webkit-window] https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/LocalDOMWindow.cpp (`defaultTransientActivationDuration`)
- [chromium-share] https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/webshare/navigator_share.cc (constants read directly; `canShare` from a paraphrase of an older revision)
- [chromium-dl] https://github.com/chromium/chromium/blob/main/components/download/internal/common/android/java/src/org/chromium/components/download/DownloadCollectionBridge.java
- [mdn-data] https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json (`share`)
- [android] https://developer.android.com/training/data-storage/shared/media
- [r2-cors] https://developers.cloudflare.com/r2/buckets/cors/
- [webkit-cache] https://dev.to/aws-builders/solutions-for-cors-errors-caused-by-webkits-disk-cache-16gn
- [liyana] https://dev.to/woshiliyana/on-iphone-a-web-download-lands-in-files-not-photos-53a0
- [idb] https://www.idownloadblog.com/?p=926225
- [church] https://github.com/DejiA123/churchworkspace/pull/55
- [driftstack] https://dev.to/driftstack/web-share-on-ios-safari-what-works-what-fails-silently-and-how-to-test-it-24h7
- [gphotos] https://support.google.com/photos/answer/9343965
- [raptor] https://raptordownloader.com/articles/download-videos-on-android-without-an-app/
