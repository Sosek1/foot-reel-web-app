# Documentation findings: Supabase Auth and Workers

Stage 2 for `footballer-login`, 2026-12-28. Context7 is not connected, so official documentation and
the published npm packages were used. `[pkg]` means read in the package source.

## E-mail

- The built-in mail service sends only to members of the Supabase organisation, 2 messages an hour,
  with no delivery guarantee. Custom SMTP lifts the address restriction and starts at 30 an hour. [smtp]
- Magic links and e-mail codes expire after 1 hour by default; the docs say to keep expiry under 24
  hours. A link works once. [magic]
- `admin.generateLink()` returns a link for delivery by another channel, so a link does not
  strictly need Supabase to send mail. It creates the user for `magiclink`. [pkg]

## Accounts and passwords

- `admin.createUser({ email, password, email_confirm: true })` creates a confirmed user. Server
  only. [create]
- "Allow new users to sign up" can be turned off; existing users can still sign in. [general]
- Fewer than 8 characters is not recommended. Leaked-password checks need the Pro plan. [pwsec]
- Password reset by the user needs e-mail, hence SMTP. [passwords]

## Sessions

- Access token: 1 hour by default. Session: no end by default. Time limits need Pro. [sessions]
- A refresh token may be reused for 10 seconds. Reuse later, outside the parent-token exception,
  ends the whole session. [sessions]
- `getClaims()` verifies the signature, locally when the project uses asymmetric keys, and refreshes a
  token near expiry. `getSession()` must not be trusted on the server. [client]
- `getClaims()` accepts an unexpired token after its session was revoked; `getUser()` detects
  that. [advanced]
- `signOut()` ends all of the user's sessions unless called with `scope: 'local'`. [advanced]
- `@supabase/ssr` has an official Hono example. [client] Its cookies default to `httpOnly: false`,
  400 days, `SameSite=Lax`. [pkg] The docs call HttpOnly unnecessary because the browser client
  normally needs the refresh token [advanced]; this app has no browser client.
- `@supabase/server` is for stateless header tokens, not cookie sessions. [server]

## Keys, roles, tables

- Use `sb_publishable_...` and `sb_secret_...`; the old `anon` and `service_role` keys are to be
  deprecated in early 2027. [keys]
- `app_metadata` cannot be changed by the user and is right for authorisation. `user_metadata` can be
  changed by the user and is not. A change reaches the token only on refresh. [rls]
- A secret key bypasses RLS only when the request carries no user token. [rls]
- RLS enabled with no policies blocks access with the publishable key. [rls]
- New tables in `public` need explicit grants, including for `service_role`. [grants]

## Limits and plan

- Password sign-in and token refresh share one limit per IP: 150 per 5 minutes, burst 30. Calls made
  by a server count against the server's IP unless forwarding is switched on, which needs a secret
  key and the `sb-forwarded-for` header. [limits] [ipfwd]
- Free: $0, 50,000 monthly users, 2 active projects, may pause after 7 days of low activity,
  resumable for 1 year. Pro: from $25 a month, not paused. [price] [pause]

## Cloudflare

- `secrets.required` in the Wrangler config makes `wrangler deploy` fail when a listed secret is not
  set on the Worker, and types it from the config. [cfreq]
- Deploys keep existing secrets. A plain variable with the same name replaces a secret. [cfsec]

Sources:

- [smtp] https://supabase.com/docs/guides/auth/auth-smtp
- [magic] https://supabase.com/docs/guides/auth/passwordless-login/auth-magic-link
- [create] https://supabase.com/docs/reference/javascript/auth-admin-createuser
- [general] https://supabase.com/docs/guides/auth/general-configuration.md
- [pwsec] https://supabase.com/docs/guides/auth/password-security
- [passwords] https://supabase.com/docs/guides/auth/passwords.md
- [sessions] https://supabase.com/docs/guides/auth/sessions.md
- [client] https://supabase.com/docs/guides/auth/server-side/creating-a-client.md
- [advanced] https://supabase.com/docs/guides/auth/server-side/advanced-guide.md
- [server] https://raw.githubusercontent.com/supabase/server/HEAD/docs/ssr-frameworks.md
- [keys] https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys.md
- [rls] https://supabase.com/docs/guides/database/postgres/row-level-security.md
- [grants] https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically.md
- [limits] https://supabase.com/docs/guides/auth/rate-limits.md
- [ipfwd] https://supabase.com/docs/guides/auth/rate-limits/ip-forwarding
- [price] https://supabase.com/pricing.md
- [pause] https://supabase.com/docs/guides/platform/free-project-pausing.md
- [cfreq] https://developers.cloudflare.com/changelog/post/2026-03-24-secrets-config-property/index.md
- [cfsec] https://developers.cloudflare.com/workers/configuration/secrets/index.md
- [pkg] npm `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.121.0`
