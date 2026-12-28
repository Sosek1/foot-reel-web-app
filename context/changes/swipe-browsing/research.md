---
date: 2026-12-28T20:41:51+00:00
researcher: Claude (Opus 5.6)
git_commit: 1842de8
branch: claude/project-thread-d1l4ij (from main)
repository: foot-reel-web-app
topic: "swipe-browsing: how a footballer swipes through clips on a phone and the next one starts in under a second"
tags: [research, video, preload, ios-safari, chrome-android, r2, faststart, scroll-snap]
status: complete
last_updated: 2026-12-28
last_updated_by: Claude (Opus 5.6)
---

# Research: swiping through and playing clips on a phone

## Research question

S-03 / FR-005: a footballer browses their own clips one at a time by swiping and plays each on a phone. The next clip should
start in under one second on LTE, on current iPhone and Android browsers (`context/foundation/roadmap.md`, S-03). How are clips
loaded ahead, what does the API need, and is the slice good enough while the engine does not set `+faststart`?

Tags such as [cors] refer to `research/knowledge-base.md` and `research/web-findings.md`. "Measured" means the simulation described
below: desktop Chromium on a simulated connection. **Nothing here was tested on a real phone, on real LTE or against real R2.**

## Summary

1. **Load the next clip in a real, muted `<video>` before the swipe.** Measured after at least 1.5 s on the current clip, the
   next one started in about 0.1 s at 10-36 Mbit/s, with or without `+faststart`.
2. **The iPhone may not load ahead that much.** WebKit is reported to fetch only metadata [preload-ios]. The safe assumption is that
   an iPhone sometimes starts a clip from nothing.
3. **From nothing, `+faststart` decides whether the goal is met.** Measured at 10-36 Mbit/s with the link already known: 0.45-0.67 s
   with it, 1.05-1.30 s without it (medians). So this slice can be built without the flag, but the one-second goal should not be
   considered safe on an iPhone until clips have it.
4. **Signed links must be ready before the swipe.** Asking for a link at the swipe added about 0.1-0.5 s, and without `+faststart`
   brought the start to 1.15-1.80 s.
5. **The server needs one new route for footballers.** No new table, secret or CORS change is needed for the recommended way.
6. **Recommended gesture: swipe up for the next clip**, with native scrolling. The user chooses in the plan.

## Findings

### What exists

- The footballer's screen is a fixed "no clips yet" text (`src/react-app/screens/FootballerScreen.tsx:3-12`). It takes no
  `onRefused`, unlike the administrator's (`src/react-app/App.tsx:73-77`), so an expired session has no way out of it yet.
- Every clip route is behind the administrator's guard (`src/worker/index.ts:16`). `requireUser("footballer")` already works
  (`src/worker/auth/guard.ts:16-25`), and its comment requires taking the ID from the session, never from the request.
- `listClips` gives a pool in a settled order: newest batch first, by name within it (`src/worker/clips/clips.ts:111`).
- `signGet` makes a one-hour link (`src/worker/clips/storage.ts:7`, `:56`); `watchLink` makes one per request
  (`clips.ts:130`). The administrator's preview asks for it only on opening (`WatchClipDialog.tsx:30`).
- The bucket's CORS policy allows `PUT` only (archived `clip-upload/plan.md`, Phase 1). A plain `<video src>` without the
  `crossorigin` attribute does not need CORS; the existing preview works this way, and the user confirmed that it plays on a phone
  (archived `clip-upload/reviews/impl-review.md:34`).
- `Layout` has a header and a width limit (`src/react-app/screens/Layout.tsx:10`), so a full-screen clip needs its own layout.
  `index.html:6` has no `viewport-fit=cover`, which the page needs to place buttons around the iPhone's safe areas.

### The clips

- The engine's clips are 1080x1920, 50 fps, H.264 and AAC, about 6.5 Mbit/s. Measured there on real footage: 6.5-9.4 MB for 10 s and
  48.3-50.1 MB for 60 s (`ai-reel-montage`, `context/changes/multi-window-reel/research.md:126-130`).
- **Data use is a real cost for the footballer.** Forty clips of 10 s are about 320 MB; forty of 60 s, watched to the end, about 2 GB.
- At 5 Mbit/s such a clip cannot play without pauses, whatever the app does: it needs more than the connection gives.
- `_join_command` in the engine sets no `-movflags` (`ai-reel-montage`, `src/ai_reel_montage/shell/video.py`, commit `b763eba`), so the
  index sits at the end of the file and the browser has to look for it first.

### What was measured

**Setup.** Generated clips with the engine's picture size, frame rate and codecs: 8.3 MB for 10 s and 50 MB for 60 s, each with the index at the
end and with `+faststart`. Chromium 159 on a computer, playing from a local server that limited the total speed, took 160 ms to answer
(60 ms of travel plus an **assumed** 100 ms for R2) and 120 ms more on a new connection. Time runs from the swipe to a frame past 0.04 s
of the clip. Three or four swipes per case; the numbers are ranges of medians over both lengths and 10, 20 and 36 Mbit/s.

| How the next clip is prepared | With `+faststart` | Index at the end |
|---|---|---|
| Nothing; link already known | 0.45-0.67 s | 1.05-1.30 s |
| Nothing; link requested at the swipe (150 ms of work assumed) | 0.65-0.88 s | 1.15-1.80 s |
| `<video preload="metadata">`, after 1.5 s | 0.10-0.12 s | 0.10-0.12 s |
| `<video preload="auto">`, after 1.5 s or 4 s | 0.10-0.12 s | 0.10-0.12 s |
| Whole file fetched by page code, after 4 s | 0.12-0.67 s | 0.10-1.38 s |

- In Chromium `metadata` did as well as `auto`. This does not show what `metadata` does on an iPhone.
- Fetching whole files is worse: the file is often not finished in time and then the start is from nothing. It also needs a CORS
  change, and at 10 Mbit/s it made the current clip pause (5-6 pauses in 3 clips against 1-2 with `<video>`).
- A clip with the index at the end took about 4 requests instead of 1.

**Quick swiping**, 60 s clips, one clip loaded ahead, eight swipes, medians:

| Time on each clip | Speed | With `+faststart` | Index at the end |
|---|---|---|---|
| 0.3 s | 5 / 10 / 20 Mbit/s | 0.67 / 0.38 / 0.25 s | 1.31 / 1.00 / 0.98 s |
| 0.7 s | 5 / 10 / 20 Mbit/s | 0.49 / 0.19 / 0.10 s | 0.98 / 0.67 / 0.48 s |

With `+faststart`, one clip ahead stayed under a second even here. Two ahead were not measured.

### Is it good enough without `+faststart`?

- **Android: probably yes** at a normal pace, because the browser finds the index while the previous clip plays. Very fast
  swiping reached 1.0-1.3 s. This is an inference from desktop Chromium.
- **iPhone: unknown, and at risk.** If it loads nothing ahead, the start is 1.05-1.30 s in the simulation and longer on a weaker connection.
- The fix is one flag in the engine, `-movflags +faststart` in `_join_command`. Tried on a generated clip: file size unchanged, and two runs
  gave identical bytes. It is a separate change in `ai-reel-montage`, to be fitted around the open `multi-window-reel`.
- Clips already uploaded keep the old form. They can be converted without loss (`ffmpeg -c copy -movflags +faststart`) and uploaded
  again, after deleting the old ones: the new file has another SHA-256, so the app would not see it as a repeat.

### Recommended way of playing

- **Three `<video>` elements, reused:** previous, current, next. Reuse avoids the reported limit on created elements [elements], and few
  elements spare the decoders [decoders]. A clip leaving the window gets its `src` removed and `load()` called.
- Every element: `muted`, `playsinline`, `loop`, `preload="auto"`, no `crossorigin`. Only the visible one plays.
- **Start from code with `play()` and check its promise.** Low Power Mode, and possibly the "Auto-Play Video Previews" setting, can refuse it
  [lowpower] [previews]. A refusal shows a large Play button; it is not an error.
- Because an iPhone may show nothing before the first frame [preload-ios], show a loading sign and never a bare black screen.
- To try on the iPhone if clips start late: briefly `play()` and `pause()` the hidden next element, which may make Safari load it.
  This is an idea, not something found in the sources.
- Pause when the page is hidden, and start again with `play()` on return.

### Gestures

| | A: up for next | B: right marks, left skips | C: another idea |
|---|---|---|---|
| Fits S-03 alone | yes | no: the gesture is the marking, which is S-04 | unknown |
| How it is built | native scrolling with `scroll-snap-type: y mandatory` and `scroll-snap-stop: always` [mdn-snap] | own touch handling and animation | unknown |
| Main risk | pull-to-refresh at the first clip | Safari's own swipe from the screen edge goes back a page; accidental marks | not designed yet |

- With A, every clip has a light, empty place in the list and only the three near the current one hold a video. S-04 then adds a mark
  button without changing the gesture.
- Any variant also needs buttons for previous and next, as the prototype brief asks ("Każdy gest ma mieć też przycisk").
- The way clips are loaded does not depend on the gesture, so a later change of variant would replace only the gesture layer.

### API

Recommended: `GET /api/clips` behind `requireUser("footballer")`, answering `{clips: [{id, url}]}` in the order of `listClips`, with all links signed
in the same answer.

- No footballer ID appears in the address, so asking for another footballer's clips is impossible by construction.
- Signing 100 links took 56-72 ms of processor time in Node (archived `clip-upload/research.md`, "What was tried"); Workers Paid allows 30 s.
- The original file name should not be sent: the footballer's screen does not use it, and the prototype brief asks for unlabelled clips.
- Links live one hour. On a playback error, and when the page returns after a long break, fetch the list again and retry once before showing
  "Nie udało się odtworzyć klipu". A `<video>` error does not say whether the link expired.
- After a refresh keep the place by clip ID, not by position: clips may have been added or deleted meanwhile.
- Do not log links (`storage.ts:2`).

### Testing

- Worth `/10x-tdd`: the route (role, own clips only, order, no name in the answer, faults), and a plain function that says which clip each of the
  three elements holds, when links are refreshed and where to resume. Vitest already covers `src/react-app/lib`.
- In a scripted Chromium with the fake server and local R2: swiping, buttons, a refused `play()`, an expired link, an empty pool, 360 and 390 px.
- **Only a real phone can show** whether an iPhone loads ahead, the real start on LTE, Low Power Mode, pull-to-refresh and browser bars.
  The roadmap asks for this check before S-04 is built on top.

## Decisions for the plan

These belong to the user. None blocks planning.

| Topic | Recommendation | Alternative |
|---|---|---|
| Gesture | A, up for the next clip | B, which pulls marking from S-04 into this slice; or wait for the prototype |
| `+faststart` in the engine | add it now as a separate small change, before the phone check of this slice | first see how the iPhone behaves without it |
| Sound | none in this version; clips play muted | a sound button, off at first |
| Coming back later | start at the clip where they stopped, remembered on that phone | always start at the first clip |
| End of the pool | a last screen: "to już wszystkie klipy" and a way back to the start | loop around |
| Lighter copies of clips (for example 720p) | not now; only if the phone check shows slow starts or data use bothers the footballer | Media Transformations: 40 clips of 10 s are 400 operations of the 5,000 free each month, beta, output up to 60 s [media-limits] [media-price] |

## Open questions

- **Does a current iPhone load the next clip ahead, and how much?** The sources are from 2019-2023. Owner: user, on a phone, after implementation. Block: no.
- **How fast does R2 answer from Poland?** 100 ms was assumed. Every extra 100 ms adds about that much to a start from nothing, and
  more without `+faststart`, which makes several requests. Owner: phone check. Block: no.
- **LTE speed.** The operators' averages of 36.7-90.0 Mbit/s mix LTE and 5G [opensignal]; the measurements therefore go down to 5 Mbit/s. Block: no.
- **How long will real clips be?** 10 s or 60 s changes data use sixfold. Owner: user. Block: no.
- **Is a looped clip downloaded again on iOS?** One unanswered report [loop]. Block: no.

## Historical context

- `context/archive/2026-12-28-clip-upload/research.md`: signed links, sizes, and the first note about `+faststart`. Its remark that the phone must fetch the
  end of the file first is confirmed here for Chromium.
- `context/archive/2026-12-28-clip-upload/plan.md`: no router, because `react-router` needs a newer React. One full-screen view does not need one either.
- `context/foundation/tech-stack.md`: files travel as links, never through the API.
