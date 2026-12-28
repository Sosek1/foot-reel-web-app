# Web findings: login method

Stage 1 for `footballer-login`, 2026-12-28. Pages were read through a fetch tool that summarises
them; dates are those of its stored copies (November-December 2026).

- A magic link requested inside an in-app browser opens from the mail app in Safari or Chrome, which
  keeps separate cookies, so the first window stays logged out. The author recommends a typed code
  instead. The article does not discuss passwords. [mojo]
- Mail clients and link scanners can open a one-time link before the person does and use it up. The
  fix is a page that spends the token only on a deliberate action, or a typed code. [otp-fail]
- Safari caps cookies written by JavaScript at 7 days. Cookies set by an HTTP response are not
  affected. WebKit recommends `Secure` and `HttpOnly` for login cookies. [itp]

Sources:

- [mojo] https://mojoauth.com/blog/in-app-browser-login-passkeys-oauth-magic-links.md (vendor blog)
- [otp-fail] https://supabase.com/docs/guides/troubleshooting/otp-verification-failures-token-has-expired-or-otp_expired-errors-5ee4d0.md
- [itp] https://webkit.org/blog/8613/intelligent-tracking- (Intelligent Tracking Prevention 2.1, WebKit blog)
