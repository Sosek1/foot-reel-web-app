# Web findings: swipe-browsing

Read on 2026-12-28 through built-in search and a page-reading tool that returns stored copies and paraphrases.
Exa and Context7 were not available. Bug reports show that a problem was reported, not how common it is.

## Playing on an iPhone

- Muted `<video>` with `playsinline` may start without a tap; an `autoplay` video starts only when visible. The article is
  from 2016 (iOS 10). [policies] https://webkit.org/blog/6784/new-video-policies-for-ios/
- **`preload="auto"` is reported to act as `metadata`**: a paused video fetches no first frame and looks blank. Open since
  2019, last confirmed by a commenter in May 2023. Not tested by us on current iOS. [preload-ios]
  https://bugs.webkit.org/show_bug.cgi?id=197608
- In Low Power Mode, automatic start is refused with `NotAllowedError`. Open since 2020. [lowpower]
  https://bugs.webkit.org/show_bug.cgi?id=216887
- Since May 2026 WebKit also respects the system setting "Auto-Play Video Previews" when deciding on automatic start. The page
  does not say how it treats muted video. [previews] https://bugs.webkit.org/show_bug.cgi?id=315426
  With the setting off, a report on iOS 27.2.1 says that an HLS video did not even load metadata until tapped. [previews-hls]
  https://bugs.webkit.org/show_bug.cgi?id=334079
- Paused videos keep hardware decoders. They are released by clearing `src` and calling `load()`. The limit depends on the
  phone. [decoders] https://bugs.webkit.org/show_bug.cgi?id=162366
- A 2017 report, still open, says iOS limits how many video elements a page can create, even after old ones are removed. No number
  is given. [elements] https://bugs.webkit.org/show_bug.cgi?id=170969
- Video from a `blob:` address failed or stuttered on iOS 15; fixed in 2022. [blob]
  https://bugs.webkit.org/show_bug.cgi?id=232076
- One unanswered forum post says that looped videos are fetched again and again on iOS 26. [loop]
  https://developer.apple.com/forums/thread/792048
- iOS 26: a page added to the Home Screen could get stuck on the first frame after reopening; reported fixed in 26.2. [homescreen]
  https://bugs.webkit.org/show_bug.cgi?id=300990

## Playing on Android (Chrome)

- Muted automatic start is allowed. The promise from `play()` must be checked and a Play button shown if it is refused.
  [autoplay-chrome] https://developer.chrome.com/blog/autoplay
- On cellular, Chrome is said to treat `preload` as `metadata`, and with Data Saver as `none`. The article dates from 2017.
  [preload-chrome] https://web.dev/articles/fast-playback-with-preload

## Feeds of short videos

- An article about a React Native feed keeps a handful of players, plays one, and gives sources only to clips near the
  current one, more of them ahead than behind. It is not about browsers. [feed] https://mux.com/blog/slop-social

## Mobile internet in Poland

- Average download by operator, January-March 2026: T-Mobile 90.0, Orange 81.3, Play 53.6, Plus 36.7 Mbit/s. All technologies
  together; LTE alone is not reported there. [opensignal] https://insights.opensignal.com/reports/2026/05/poland/mobile-network-experience
