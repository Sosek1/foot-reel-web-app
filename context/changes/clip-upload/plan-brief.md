# Clip Upload — Plan Brief

> Full plan: `context/changes/clip-upload/plan.md`
> Research: `context/changes/clip-upload/research.md`

## What & Why

An administrator uploads many ready clips at once into a chosen footballer's pool (S-02, FR-002). Without clips in
the pool there is nothing for the footballer to browse (S-03) or choose from (S-04).

## Starting Point

Login, roles and the list of footballers are live. There is no table, no file storage and no clip anywhere in the app.

## Desired End State

The administrator opens a footballer, selects up to 100 MP4 files, watches the progress and finds them in the pool. Files
already there are skipped, failed ones are repeated with one button, and any clip can be watched or permanently deleted.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Route of a file | browser straight to R2, one signed link per file | clips are far below the size that needs more | Research |
| When a clip counts | after the Worker has seen the file in R2 | a broken upload never shows in the pool | Research |
| Managing the pool | watch and delete, one clip at a time | a mistake must be reversible quickly, and names repeat between matches | Plan (user) |
| Place of files | EU only | footage shows identifiable people; cannot be changed later | Plan (user) |
| Accepted files | `.mp4`, up to 100 MB, up to 100 at once | that is what the engine makes | Plan (user) |
| Same file again | skipped, recognised by content (SHA-256) within one pool | exact, and known before sending | Plan (user: skip; method: plan) |
| Order in the pool | newest selection first, by name within it | names carry the order of the match | Plan review (user) |
| Real services | the deploy tests R2, reading and writing the table, and CORS by itself | the container cannot reach them | Plan |
| Navigation | a view in state, no router | a router needs a newer React | Plan |

## Scope

**In scope:**
- bucket, table, upload, list, preview, deletion, live check after each deploy

**Out of scope:**
- the footballer's view, deleting many at once, undo, match names, other formats
- resuming half a file, background upload, changes in the engine

## Architecture / Approach

For each file the browser computes its SHA-256, asks the API for a link, sends the file to R2 and confirms it. The Worker
checks the file in R2 and writes a row to the Supabase table `clips`. Deletion removes the file first, then the row.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Setup, Bindings and Live Check | the user's setup, configuration, a check on real R2 and Supabase | a wrong setting; the check names which |
| 2. Clips API | five administrator routes, test-first | a repeated confirmation deleting a good file |
| 3. Pool Screen | upload with progress, preview, deletion | real clips on real R2 tried only by a person |

**Prerequisites:** the user's setup, all at the start of phase 1: EU bucket with CORS, one R2 token, three Worker secrets, one SQL file.
**Estimated effort:** one implementation thread across three phases; it waits for the user only in phase 1.

## Open Risks & Assumptions

- Sizes of real clips are extrapolated from two short renders. Clips above 100 MB would reopen the route choice.
- The first upload of a real clip on the live address is a manual check and will be reported as not checked.
- A closed tab stops the upload; selecting the same files again finishes it.
- A file sent but never confirmed stays in R2, invisible, until removed by hand (accepted by the user in plan review).

## Success Criteria (Summary)

- Many clips selected at once all land in the right footballer's pool.
- Interrupting and repeating an upload neither loses nor doubles a clip.
- A clip in the wrong pool can be recognised and removed in the app.
