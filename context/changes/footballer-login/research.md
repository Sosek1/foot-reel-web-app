---
date: 2026-12-28T18:27:36+00:00
researcher: Claude (Opus 5.6)
git_commit: de39943
branch: claude/project-thread-ps40xx (from main)
repository: foot-reel-web-app
topic: "footballer-login: which login method, and how login works in this stack"
tags: [research, auth, supabase, hono, cloudflare-workers]
status: complete
last_updated: 2026-12-28
last_updated_by: Claude (Opus 5.6)
---

# Research: footballer and administrator login

## Research question

S-01 needs a user to log in, land on a screen for their role, and reach only their own data
(`context/foundation/roadmap.md`, S-01). The roadmap leaves one question to research: password or
private link? The user accepts either. This document also settles how login fits the stack: where the
session lives, where the role lives, and what has to exist before the first deploy.

Sources are in `research/web-findings.md` and `research/knowledge-base.md`; tags such as [smtp]
refer to their lists. "Tried" marks results of the experiment described below.

## Summary

1. **Recommended method: e-mail and password.** The team creates the account and passes the password
   on privately. It needs no mail service, works wherever the page is opened, and can be used again
   on another device. The prototype prompt already assumes it.
2. **The Worker handles login, and the browser holds only an HttpOnly cookie.** The browser never
   talks to Supabase and never sees a token. `@supabase/ssr` supports this on Hono. Tried: it works
   in the local Workers runtime.
3. **The role lives in `app_metadata`**, which users cannot change. S-01 then needs no table.
4. **Access rule:** the Worker takes the user's id and role from the verified token, never from the
   request. No per-footballer data exists yet, so S-01 delivers the guard and S-02 onward use it.
5. **From the user:** a Supabase project, its URL and a secret key, with open sign-up turned off.

## Findings

### Login method

| | E-mail and password | Magic link by e-mail | Private link sent by the team |
|---|---|---|---|
| Needs a mail service | no | yes: built-in mail reaches only Supabase team members, 2 an hour [smtp] | no, `generateLink()` returns the link [pkg] |
| Opened inside Instagram or Messenger | typed on the page itself | can log in a different browser [mojo] | logs in the in-app browser, not Safari or Chrome (inference from [mojo]) |
| Second device, or after logging out | same password | new e-mail | the team sends a new link |
| Can be used up by a scanner | no | yes, unless a button spends the token [otp-fail] | yes, same condition |
| Lifetime | until changed | 1 hour by default, single use [magic] | the same |
| Forgotten or lost | the team sets a new one | not applicable | the team sends a new one |

The PRD's objection to passwords is that people forget them (FR-004). Sessions do not expire by
default [sessions] and the cookie lasts 400 days [pkg], so a footballer should rarely retype it.
A permanent private link would avoid the password, but Supabase links are single-use, so it would be
our own mechanism, and anyone who received the forwarded link would see the footballer's clips.

Self-service password reset needs custom SMTP [passwords]. A sender on our own domain needs a domain,
which the account did not have during `first-deploy` (archived `research.md:51`). For one footballer,
a reset by the team is enough. A mail service can be added later without changing the login.

### Session

- `@supabase/ssr` cookies default to `httpOnly: false` [pkg]. Set `httpOnly: true` and `secure: true`.
  Supabase calls HttpOnly unnecessary because its browser client needs the token [advanced]. Here the
  browser reaches Supabase only through the API (`CLAUDE.md:95`), so that reason does not apply.
- A cookie set by the server also avoids Safari's 7-day cap on cookies written by JavaScript [itp].
  That matters for a footballer who returns after the next match.
- Check each request with `getClaims()`, not `getSession()` [client]. With asymmetric signing keys the
  check is local. The trade-off: a revoked session keeps working until its token expires, up to 1 hour
  by default [advanced] [sessions].
- Create the Supabase client per request, and copy the cache headers from `setAll` to the response.
- Log out with `scope: 'local'`; the default ends the user's sessions on all devices [advanced].
- Add Hono's `csrf()` to `/api/*`. It ships with the installed Hono 4.13.28.

### What was tried

A throwaway Hono Worker ran under `wrangler dev` 4.177.0 with `@supabase/ssr` 0.12.7 and
`supabase-js` 2.121.0, against a **fake** Supabase Auth server issuing ES256 tokens.

| Case | Result |
|---|---|
| Right password | 200, one `HttpOnly; Secure; SameSite=Lax` cookie, 1,223 bytes, `Cache-Control: private, no-store` among others |
| Wrong password | 401, code `invalid_credentials`, no cookie |
| `/api/me` without a cookie | 401 |
| `/api/me` three times with a valid cookie | role returned; the public keys were fetched once, no other Auth calls |
| Cross-site POST with the cookie | 403 from `csrf()` |
| Five parallel requests with a token about to expire | all 200, but **five separate refreshes** and five different cookies |
| Logout | cookie cleared |

The parallel refresh is the main technical risk. The fake server did not enforce token reuse rules.
Real Supabase allows reuse for 10 seconds [sessions], which should cover parallel requests from one
page. If the app starts with one `/api/me` call and loads the rest afterwards, the burst disappears.
Confirm this against the real project.

### Role and data access

- Put `role: "footballer" | "admin"` in `app_metadata`. Only a server with elevated rights can write
  it [pkg] [rls]. Never use `user_metadata`: users can change it [rls].
- The token's own `role` claim is `authenticated` for everyone, so read `app_metadata.role`. Treat a
  missing or unknown role as no access.
- A changed role takes effect when the token refreshes [rls].
- The screen shown per role is convenience. The API guard is the protection, and answers 401 (not
  logged in) or 403 (wrong role).
- When tables arrive in S-02: enable RLS with no policies, so the publishable key reads nothing, and
  grant access to `service_role` explicitly, which new projects require [rls] [grants]. The ownership
  filter then lives in TypeScript, as `CLAUDE.md` asks.
- A client that uses the secret key **and** carries a user's session is subject to RLS as that user
  [rls]. Keep the login client and the later data client separate.

### Sign-in limits

Supabase limits password sign-ins and refreshes together, per IP: 150 per 5 minutes, burst 30
[limits]. Calls from our Worker come from Cloudflare addresses, so without forwarding all users share
limits, and someone guessing passwords could block everyone's login and refresh. Turn on IP
forwarding, use the secret key for the login client, and send Cloudflare's `CF-Connecting-IP` as
`sb-forwarded-for` [ipfwd].

A failed refresh caused by a limit or an outage is not a logout. The API should answer 503 for it and
the app should offer a retry, otherwise a footballer is sent to the login screen for no reason.

### Fit with the existing code

- `src/worker/index.ts:5` has one route, `/api/health`, and the app has one page and no router.
- The deploy smoke test needs `/api/health` to stay public and unknown API addresses to answer 404
  (`.github/workflows/deploy.yml:68`, `:95`). A login guard placed over all of `/api/*` would answer
  401 and **fail every deploy**. Guard specific routes or groups instead.
- List the secret in `secrets.required` in `wrangler.json`. The deploy then stops if it is missing
  [cfreq], so the user must set it on the Worker **before** that commit reaches `main`.
- A push to `main` goes live. Login is safe to be live once sign-up is off and the skeleton has no data.
- There is no test runner. `@cloudflare/vitest-pool-workers` 0.23.0 requires Vitest `^4.1.0`, while
  the newest Vitest is 5.1.2, so pin version 4 if that package is used.
- `.dev.vars*` is already ignored by git (`.gitignore:202`). The repository is public.

## Decisions for the plan

| Topic | Recommendation | Alternative |
|---|---|---|
| Method | e-mail and password | private link sent by the team |
| Session | HttpOnly cookie managed by the Worker with `@supabase/ssr` | tokens in the browser; contradicts `CLAUDE.md:95` |
| Role | `app_metadata` | a `profiles` table, once S-02 or S-06 needs names |
| First accounts | one-off script using `admin.createUser` with `email_confirm: true` and the role | dashboard, plus setting the role separately |
| Forgotten password | the team sets a new one | self-service reset, once there is a mail service |
| Tests | guard, role routing, error mapping and cookie flags against a fake Auth server | only by hand |

## Needed from the user before implementation

1. A Supabase project, preferably in an EU region.
2. In its settings: sign-up off, minimum password length of at least 8, IP forwarding on, and
   asymmetric JWT signing keys confirmed.
3. The project URL, and a secret key (`sb_secret_...`) stored on the Worker and in local `.dev.vars`.
   Neither the key nor passwords belong in the repository or the chat.

## Open questions

- **Free or Pro plan?** A free project may pause after 7 days of low activity [pause], which is likely
  between matches with one footballer. Pro starts at $25 a month [price]. Free is enough to build on;
  decide before the real footballer gets access (S-04). Owner: user. Block: no.
- **Behaviour of the real project** under parallel refresh and IP forwarding is untested, because no
  project exists. Owner: implementation. Block: no.
- **Live checks from the cloud container** may not be possible: its network refuses `supabase.com`.
  The project's own `supabase.co` address was not tried. Owner: implementation. Block: no.

## Historical context

- `context/archive/2026-12-24-first-deploy/research.md:51`: no domain, so the app lives on `workers.dev`.
- `context/foundation/prd.md`, FR-004 and Access Control: any method is acceptable, no open sign-up,
  administrators create accounts.
- `context/foundation/roadmap.md`, S-01: the first accounts are made by hand; the screen is S-06.
