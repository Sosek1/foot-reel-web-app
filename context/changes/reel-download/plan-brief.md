# Reel Download — Plan Brief

> Full plan: `context/changes/reel-download/plan.md`
> Research: `context/changes/reel-download/research.md`

## What & Why

The footballer saves the finished reel to their phone or shares it from there (S-08). They want to post it on social media, and today they can only watch it in the app.

## Starting Point

The reel plays at the top of its order, by a signed link to R2. The administrator can already download clips. Nothing in the app reads a file into the page, and the bucket does not allow it.

## Desired End State

Under the reel an iPhone shows "Zapisz lub udostępnij" with a hint about Photos. Other devices show "Udostępnij" and "Pobierz rolkę", or only the latter where files cannot be shared. The file is the uploaded one, named after the order's day.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Buttons on iPhone | one, "Zapisz lub udostępnij" | both would open the same window; the user chose this over the recommended two | Plan (user) |
| When the file is fetched | after the tap, with a percentage; sometimes a second tap | no mobile data spent on those who only watch | Plan (user) |
| Reels of 50-100 MB outside iPhone and iPad | downloading works, sharing explains why not | the quality stays | Plan (user) |
| Saving to Photos on iPhone | through the share window | a plain download lands in Files | Research |
| What is shared | only the file | Safari turns a title or text into extra items | Research |
| File's name | `rolka-<day of the order>.mp4` | the uploaded name may hold another person's name | Research |
| Large files | straight from R2 by a signed link | the repository's rule; needs `GET` in CORS | Research |
| Reel's size | comes with the download link | the list of orders does not change | Plan |

## Scope

**In scope:** the download route, the rules for each device, the buttons with all their states, the deploy's check of the policy, README.

**Out of scope:** fetching ahead, a lower limit for reels, compression, buttons on the full screen or in the gallery, saving clips, an installed app, the administrator's side.

## Architecture / Approach

The Worker gives the owner a signed link with a name and the size. "Pobierz rolkę" hands the link to the browser. Sharing reads the file from R2 into the page and passes it to the phone's window. The rules live in one file without React or the network, tested in Node; a thin hook connects them to the browser.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. API and rules of saving | the route and the tested logic, nothing on the screen | telling an expired tap from a real refusal |
| 2. Buttons under the reel | the three layouts, the policy's check, README | behaviour of real phones |

**Prerequisites:** before Phase 2 goes to `main`, the user adds `GET` to the CORS policy of `foot-reel-clips` in Cloudflare. Free of charge.
**Estimated effort:** one thread, two phases, one wait for the user.

## Open Risks & Assumptions

- Nothing was tried on a real phone. That the film reaches Photos on iPhone and the gallery on Android has to be checked by hand after the deploy.
- An older iPhone may not manage a 100 MB file in memory; it can still download to Files.
- On iOS 15 and 16 the share window was reported not to tell the page that it closed after saving an image; the buttons therefore stay active.
- Inside Messenger or Instagram a download may not work, and the app cannot detect it.
- The hint does not quote the name of iPhone's save action until it is seen on a Polish phone.

## Success Criteria (Summary)

- On an iPhone the reel ends up in Photos, on Android in the gallery, in the uploaded quality.
- Nobody can get another footballer's reel.
- Only a tap starts a download, and a failure always leaves another way to try.
