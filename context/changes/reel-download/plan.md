# Reel Download Implementation Plan

## Overview

The footballer saves the finished reel to their phone, or passes it on through the phone's share window (S-08, MS-03). The file keeps the quality it was uploaded in. iPhone and Android need different ways, so the buttons under the reel depend on the phone.

## Setup done by the user

One step, free of charge. Ask for it **at the start of the implementation thread**, in Polish, then go on with Phase 1, which does not need it.

- Cloudflare, R2, bucket `foot-reel-clips`, Settings, CORS policy: change only `"AllowedMethods": ["PUT"]` to `"AllowedMethods": ["GET", "PUT"]`. The address in `AllowedOrigins` stays as it is. It has to be done **before Phase 2 is pushed to `main`**.

Without it the page cannot read the file, so the share window, and with it saving to Photos on iPhone, does not work, and the deploy's new check fails.

## Current State Analysis

- `ownReelLink` finds the newest reel by the session's footballer and the order together, and every other case gives the same 404 (`src/worker/reels/reels.ts`). Its link is for playing: it has no file name.
- `signDownload(key, name)` makes a link that saves under a name; its fixed fallback name is `clip.mp4` (`src/worker/clips/storage.ts`, `attachment`). The administrator's clips use it (`src/worker/clips/clips.ts`, `downloadLink`), and `storage-check.ts` compares the header with `attachment(CHECK_NAME)`.
- Saving in the browser exists as `window.location.assign(url)` after asking for the link (`src/react-app/screens/admin/AdminOrder.tsx`, `download`).
- Nothing reads a file into the page. `watched` in `src/react-app/lib/sending.ts` already gives up after a minute without progress and reacts to a stop.
- `Reel.tsx` has a `player` slot and nothing under it. `FootballerScreen.tsx` (`case "reel"`) keys the player by the reel's ID and has `onReelGone`, which hides the reel and fetches the orders again.

## Desired End State

Under the reel in its order:

| Where | What the footballer sees |
|---|---|
| iPhone, iPad | one button "Zapisz lub udostępnij" with a line under it saying how the film gets to Photos |
| Other devices that can share files (Android, some computers) | "Udostępnij" and "Pobierz rolkę", side by side as in the prototype |
| Browsers that cannot share files, on any device | one button "Pobierz rolkę" |

The saved file is the uploaded one, byte for byte, named `rolka-<day of the order>.mp4`. No footballer can get another's reel.

Verified by the tests, the smoke test, the scripted runs in Phase 2, and later by hand on two phones.

### Key Discoveries:

- A plain download on iPhone lands in Files. Photos is reached only through the share window (`research.md`, section 2).
- On Android a plain download is the right way; the gallery is reported to show it in its "Download" album (section 3).
- Chromium refuses to share more than 50 MiB in total and `canShare()` does not say so. It answers with the same `NotAllowedError` as for a tap that no longer counts (section 3), so the size has to be compared before fetching.
- The share window needs a tap from the last 5 seconds or so (section 4).
- `fetch` of the address that a `<video>` already loaded can fail from the cache because of CORS (section 5). The download link is another address.
- The answer with the link can carry the reel's size, so the list of orders does not have to change.

## What We're NOT Doing

- No fetching of the file before a tap (user, 2026-12-29), and no playing of the reel from the fetched file.
- No lower limit for reels: it stays 100 MB (user, 2026-12-29). Larger ones than 50 MB are not shared outside iPhone and iPad, only downloaded.
- No `title`, `text` or address in the share window: Safari turns them into extra items.
- No sending of the file through the Worker, no compression, no other format.
- No "Pobrano" and no "Zapisano w Zdjęciach": the page cannot know either.
- No buttons on the full screen or in the gallery "Gotowe", and no saving of single clips.
- No installed app, no new library, no change to the administrator's side or to the database.
- No recognition of single apps such as Messenger or Instagram, only a line that helps there.

## Implementation Approach

Phase 1 adds the route and the rules of saving, used by no screen, through `/10x-tdd`. Phase 2 adds the buttons, through `/10x-implement`. Each phase is pushed to `main` and is safe to be live. One thread carries both. The only wait is the CORS policy, before the push of Phase 2. Manual rows that need a phone stay unticked and are listed as not checked in the closing message.

The prototype is `/mnt/project-files/prototyp/order-review/Main.dc.html`, lines 218-219. It is a source of layout and texts; where it differs from this plan, the plan wins.

## Critical Implementation Details

- **Timing & lifecycle**: when the file is already in the page, `navigator.share` has to be called directly in the tap's handler, with nothing awaited before it. After a fetch it is called by itself only if the tap still counts and no other screen covers the order; otherwise the footballer is asked for one more tap.
- **State sequencing**: `NotAllowedError` right after a fetch means "one more tap". The same error from a fresh tap with the file at hand means a failure, or the footballer would tap for ever.
- **A share that never ends**: on iOS 15 and 16 the promise of `navigator.share` was reported never to settle after "Save Image", and later shares threw until a refresh (WebKit bug 231995). So `sharing` must not lock the buttons, and nothing may wait for that promise alone.
- **Logs**: the link and the file's name never reach a log.

## Phase 1: API and rules of saving

### Overview

The route with the download link, and the logic that decides what each phone gets and carries a file from the link to the share window. Through `/10x-tdd`.

### Changes Required:

#### 1. File name in the link

**File**: `src/worker/clips/storage.ts`

**Intent**: A reel must not be offered as `clip.mp4` by software that reads only the plain name.

**Contract**: `attachment` and `signDownload` take an optional plain fallback name, by default `clip.mp4`. Clips and the storage check behave as before.

#### 2. Download link of one's own reel

**File**: `src/worker/reels/reels.ts`, `src/worker/routes/orders.ts`, `src/worker/reels.test.ts`

**Intent**: Give the owner, and nobody else, a link that saves the reel under a neutral name. `original_name` is the administrator's and may hold another person's name, so it is not used.

**Contract**: `GET /api/orders/:id/reel/download` gives 200 `{ id, url, name, size }` of the newest reel.

- `name` is `rolka-YYYY-MM-DD.mp4`, the day the order was sent in Poland's time (`Europe/Warsaw`). It is also the fallback name in the link.
- `size` is the stored `size_bytes`.
- The search for the owner's reel is shared with `ownReelLink`, not copied. Another footballer's order, an unknown one, a malformed ID, an order without a reel and a file that is not in the bucket (`head`, as in `downloadLink`) all give the same 404. Sources that cannot be asked give 503. 401 and 403 come from the present guard.

#### 3. Which way for which device

**File**: `src/react-app/lib/reel-save.ts` (new), `src/react-app/lib/reel-save.test.ts` (new)

**Intent**: One tested place that decides what the screen offers.

**Contract**: A pure function of the user agent, the number of touch points and whether files can be shared. It always gives two things, the way and the device.

The device, which the texts follow: `apple` (iPhone, iPod, iPad), `phone` (any other phone or tablet) or `computer` (a Mac included).

The way:

- `apple`: iPhone, iPod, iPad, also an iPad that presents itself as a Mac (`Macintosh` with more than one touch point), and files can be shared.
- `both`: any other device that can share files.
- `download`: no sharing of files, on any device.

Whether files can be shared is asked with `navigator.canShare({ files: [an empty .mp4 File of type video/mp4] })`; a missing function or an exception means no.

#### 4. Carrying the file

**File**: `src/react-app/lib/reel-save.ts`, `src/react-app/lib/reel-save.test.ts`

**Intent**: The states of saving one reel, without React or the network inside, in the style of `reel-upload.ts`.

**Contract**: `createReelSave(steps, onChange)` for one reel of one order. The steps are passed in: ask for the link, read the file, share, save by a link, and tell whether the tap still counts.

States: `idle`, `fetching` with a percentage, `ready` (one more tap needed), `sharing`, `asking` (the download's link), `started` (the browser took the download over), `too_big`, `failed` with the action that failed.

- `share()` without the file: asks for the link. Outside Apple devices a size above 50 MiB (52,428,800 bytes; exactly that much is allowed) gives `too_big` and nothing is fetched. Otherwise the file is read through `watched`, with the percentage counted from `size`. A file whose length differs from `size` is a failure. Then it shares, or becomes `ready`.
- `share()` with the file: shares at once, without the network.
- The end of sharing: done or `AbortError` gives `idle`; `NotAllowedError` as in "State sequencing"; anything else gives `failed`. The file is kept for the next try in all of these.
- `download()`: asks for the link and hands it to the browser, then `started`. It never fetches the file, and works also from `too_big`, `ready` and `failed`.
- `cancel()`: stops a fetch, back to `idle`, with nothing kept.
- `stop()`: for leaving the order. Stops everything, drops the file, and nothing is shared or said afterwards.
- While `fetching` or `asking`, `share()` and `download()` do nothing.
- While `sharing`, both work, because a tap on the page means that the window is closed. `share()` shares the file at hand again, `download()` goes its usual way, and whatever the earlier share still answers is ignored. `InvalidStateError` from the new try gives `failed`.
- A link that answers 404, or that is for a reel with another ID, reports the reel as gone. 401 and 403 are reported as elsewhere. An unclear answer or a 5xx gives `failed`; nothing is repeated by itself.

### Success Criteria:

#### Automated Verification:

- Tests confirm that the owner gets the newest reel's link, size and neutral name, and that the uploaded name appears nowhere in the answer or the link: `npm test`
- Tests confirm the name for an order sent shortly after midnight in Poland, in summer and in winter time
- Tests confirm 404 for another footballer's order, an unknown order, a malformed ID, an order without a reel and a missing file, 401 and 403 for the wrong role, and 503 for each source that cannot be asked
- Tests confirm that clips are still saved under their own names with the same header
- Tests confirm the offered way and the device for iPhone, iPad, an iPad presenting itself as a Mac, a Mac, Android with and without sharing, and an in-app browser without sharing
- Tests confirm that a file is fetched only after a tap, that a fetched file is shared without the network, and that a tap that no longer counts leads to `ready` and then to sharing
- Tests confirm 50 MiB shared and one byte more refused before any fetch outside Apple devices, and shared on them
- Tests confirm that a cancelled share is silent, that a refusal of a fresh tap is a failure, that a stalled or shortened file is a failure, that a share that never settles blocks neither another share nor a download, and that `cancel()` and `stop()` share nothing afterwards
- Tests confirm that a removed and a replaced reel are reported as gone, and that no log line holds a name or a link
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds

---

## Phase 2: Buttons under the reel

### Overview

The footballer gets the buttons. Through `/10x-implement`.

### Changes Required:

#### 1. Browser side of the steps

**File**: `src/react-app/lib/use-reel-save.ts` (new)

**Intent**: Connect the logic to the browser and to React.

**Contract**: The link comes from the route of Phase 1 through `api`. The file is read with `fetch(url, { cache: "no-store", signal })` in parts, reporting progress, into a `File` of type `video/mp4` under the name from the answer. Sharing is `navigator.share({ files: [file] })` and nothing else. Saving is `window.location.assign(url)`. The tap still counts when no other screen covers the order and `navigator.userActivation?.isActive` is not `false`. Leaving the order calls `stop()`.

#### 2. The buttons

**File**: `src/react-app/screens/footballer/ReelSaving.tsx` (new), `src/react-app/screens/footballer/Reel.tsx`, `src/react-app/screens/FootballerScreen.tsx`

**Intent**: The prototype's row under the reel, with one button on iPhone (user, 2026-12-29).

**Contract**: Shown only when the order has a reel, 16 px under the player, also when the player failed. Keyed by the reel's ID, so a replaced reel starts anew and its old file is dropped. Buttons are 48 px high; two lie side by side, 8 px apart, "Udostępnij" secondary and "Pobierz rolkę" primary; one takes the whole width and is primary. A reel that is gone goes through the present `onReelGone`.

| State | Text |
|---|---|
| `apple`, always under the button | "Aby film trafił do Zdjęć, wybierz w oknie zapisanie wideo." |
| `fetching` | the pressed button reads "Pobieranie… 42%"; both buttons disabled; "Przerwij" under them, active |
| `ready` | "Rolka jest gotowa. Stuknij jeszcze raz." and the button's own name again |
| `sharing` | as in `idle`, buttons active |
| `asking` | buttons disabled |
| `too_big` | "Ta rolka jest za duża, żeby ją stąd udostępnić. Pobierz ją i wyślij z galerii." On a `computer`: "… Pobierz ją i wyślij z pobranych plików." |
| `started`, device `phone` | "Pobieranie rozpoczęte. Film znajdziesz w galerii, w albumie „Pobrane” lub „Download”." |
| `started`, device `apple` | "Pobieranie rozpoczęte. Film znajdziesz w aplikacji Pliki." |
| `started`, device `computer` | "Pobieranie rozpoczęte. Film znajdziesz w pobranych plikach." |
| `started`, way `download` on `apple` or `phone` | additionally "Nie widzisz filmu? Otwórz tę stronę w przeglądarce telefonu." |
| `failed` while sharing, `apple` | "Nie udało się przygotować rolki. Spróbuj ponownie." and a button "Pobierz do Plików", which calls `download()` |
| `failed` while sharing, `both` | "Nie udało się udostępnić rolki. Spróbuj ponownie albo ją pobierz." |
| `failed` while downloading | "Nie udało się pobrać rolki. Spróbuj ponownie."; in the way `apple` the button "Pobierz do Plików" stays |

Failures use `role="alert"`, the rest `role="status"`; the percentage is not read out at each step. The Polish name of iPhone's save action is not quoted, because it was not seen on a Polish phone.

#### 3. The bucket's policy in the deploy's check and the documentation

**File**: `.github/workflows/deploy.yml`, `README.md`

**Intent**: Find out right after a deploy when the page may not read files.

**Contract**: A check beside `upload_is_allowed_from_app` asks the same way about `GET`; it needs the app's address in `access-control-allow-origin` and `GET` in `access-control-allow-methods`. README: the policy with `["GET", "PUT"]` and what each is for; in the footballer's list, the three layouts, the 50 MB limit of sharing, and where the film lands.

### Success Criteria:

#### Automated Verification:

- In a scripted Chromium run with a stand-in for `navigator.share`, each of the three layouts appears for its device, and an order without a reel has no buttons
- In the same run, sharing passes exactly one file of type `video/mp4` with the neutral name and the same SHA-256 as the uploaded file, and no other field
- In the same run, a slow fetch shows a percentage, asks for one more tap and then shares without a new request; "Przerwij" and leaving the order stop the fetch, and nothing opens afterwards
- In the same run, opening the full screen during a fetch does not open the share window over it
- In the same run, "Pobierz rolkę" saves a file with the neutral name and the same SHA-256, and the page stays open with the reel playing
- In the same run, a reel above 50 MB, a cancelled share, a refused one, one that never settles, a failed download on an iPhone, an outage, a removed and a replaced reel show the states above
- In the same run, watching the reel in place and on the full screen, and the administrator's download of clips, work as before
- Screenshots at 390x844 and 360x640 of every state show no covered control, cut text or horizontal scrolling, and the two-button layout matches the prototype
- Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint`
- The deploy run for the push succeeds, and its new check proves the policy on the real bucket

#### Manual Verification:

- The user changed the CORS policy of `foot-reel-clips` to `["GET", "PUT"]`
- On an iPhone, "Zapisz lub udostępnij" opens the window, saving the video there puts the reel in Photos, and the hint matches what the window says
- On an Android phone, "Pobierz rolkę" puts the reel in the gallery where the text says, and "Udostępnij" sends it to another app

**Implementation Note**: The first manual row comes before the push to `main`. If the user has not answered yet, finish and commit the phase, push it to the thread's own branch, which deploys nothing, ask once more, and wait. The two rows with phones do not hold the step up.

---

## Testing Strategy

### Unit Tests:

- The route against the fakes: owner, name, size, missing file, each outage.
- The choice of the way and the states of saving, with steps passed in and fake timers, as in `reel-upload.test.ts`.

### Integration Tests:

- Scripted Chromium runs against `npm run dev`, the fake server and local R2, as in earlier changes. They are not committed as a suite. Desktop Chromium on Linux has no `navigator.share`, so it is replaced. Screenshots go to `/mnt/project-files/reel-download/`.
- Local R2 answers every origin, so only the smoke test can prove the policy.

### Manual Testing Steps:

1. On an iPhone, open a finished order in Safari, tap "Zapisz lub udostępnij", save the video, and look into Photos.
2. On an Android phone, open it in Chrome, tap "Pobierz rolkę", and look into the gallery; then "Udostępnij" to a messenger.
3. If there is a reel above 50 MB, repeat both with it.

## Performance Considerations

A shared reel is downloaded a second time, up to 100 MB, and held in memory while its order is open. That is why it starts only after a tap. Whether an older iPhone manages 100 MB is not known; "Pobierz do Plików" is the way out.

## Migration Notes

No data changes. To undo, roll back the deploy; the wider CORS policy may stay, because a signed link is still required.

## References

- Related research: `context/changes/reel-download/research.md`
- Similar implementation: `src/worker/clips/clips.ts` (`downloadLink`), `src/react-app/lib/reel-upload.ts`, `src/react-app/lib/use-reel-upload.ts`
- Previous slice: `context/archive/2026-12-29-reel-delivery/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: API and rules of saving

#### Automated

- [x] 1.1 Tests confirm that the owner gets the newest reel's link, size and neutral name, and that the uploaded name appears nowhere in the answer or the link: `npm test` — 185a7eb
- [x] 1.2 Tests confirm the name for an order sent shortly after midnight in Poland, in summer and in winter time — 185a7eb
- [x] 1.3 Tests confirm 404 for another footballer's order, an unknown order, a malformed ID, an order without a reel and a missing file, 401 and 403 for the wrong role, and 503 for each source that cannot be asked — 185a7eb
- [x] 1.4 Tests confirm that clips are still saved under their own names with the same header — 185a7eb
- [x] 1.5 Tests confirm the offered way and the device for iPhone, iPad, an iPad presenting itself as a Mac, a Mac, Android with and without sharing, and an in-app browser without sharing — 185a7eb
- [x] 1.6 Tests confirm that a file is fetched only after a tap, that a fetched file is shared without the network, and that a tap that no longer counts leads to `ready` and then to sharing — 185a7eb
- [x] 1.7 Tests confirm 50 MiB shared and one byte more refused before any fetch outside Apple devices, and shared on them — 185a7eb
- [x] 1.8 Tests confirm that a cancelled share is silent, that a refusal of a fresh tap is a failure, that a stalled or shortened file is a failure, that a share that never settles blocks neither another share nor a download, and that `cancel()` and `stop()` share nothing afterwards — 185a7eb
- [x] 1.9 Tests confirm that a removed and a replaced reel are reported as gone, and that no log line holds a name or a link — 185a7eb
- [x] 1.10 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 185a7eb
- [x] 1.11 The deploy run for the push succeeds — 185a7eb

### Phase 2: Buttons under the reel

#### Automated

- [x] 2.1 In a scripted Chromium run with a stand-in for `navigator.share`, each of the three layouts appears for its device, and an order without a reel has no buttons — 38eb38d
- [x] 2.2 In the same run, sharing passes exactly one file of type `video/mp4` with the neutral name and the same SHA-256 as the uploaded file, and no other field — 38eb38d
- [x] 2.3 In the same run, a slow fetch shows a percentage, asks for one more tap and then shares without a new request; "Przerwij" and leaving the order stop the fetch, and nothing opens afterwards — 38eb38d
- [x] 2.4 In the same run, opening the full screen during a fetch does not open the share window over it — 38eb38d
- [x] 2.5 In the same run, "Pobierz rolkę" saves a file with the neutral name and the same SHA-256, and the page stays open with the reel playing — 38eb38d
- [x] 2.6 In the same run, a reel above 50 MB, a cancelled share, a refused one, one that never settles, a failed download on an iPhone, an outage, a removed and a replaced reel show the states above — 38eb38d
- [x] 2.7 In the same run, watching the reel in place and on the full screen, and the administrator's download of clips, work as before — 38eb38d
- [x] 2.8 Screenshots at 390x844 and 360x640 of every state show no covered control, cut text or horizontal scrolling, and the two-button layout matches the prototype — 38eb38d
- [x] 2.9 Tests, types, build, dry run and lint pass: `npm test && npm run check && npm run lint` — 38eb38d
- [x] 2.10 The deploy run for the push succeeds, and its new check proves the policy on the real bucket — 38eb38d

#### Manual

- [x] 2.11 The user changed the CORS policy of `foot-reel-clips` to `["GET", "PUT"]` — 38eb38d
- [ ] 2.12 On an iPhone, "Zapisz lub udostępnij" opens the window, saving the video there puts the reel in Photos, and the hint matches what the window says
- [ ] 2.13 On an Android phone, "Pobierz rolkę" puts the reel in the gallery where the text says, and "Udostępnij" sends it to another app
