---
change_id: login-restyle
title: Give the login screen a light visual refresh in the shadcn style
status: archived
created: 2026-12-29
updated: 2026-12-30
archived_at: 2026-12-30T10:55:38Z
---

## Notes

Roadmap S-10 (MS-11), milestone M-2.

The user asked, on 2026-12-29: "Warto dać do road mpay też upiększenie lekkie takie jak w shad cn
jest logowania bo straszy" (the login screen looks off-putting; give it a light shadcn-style
refresh).

Scope:

- One screen, shared by the footballer and the administrator.
- Out of scope: sign-up and password reset by e-mail (roadmap S-10, risk). There is no open sign-up
  and the app sends no e-mail, so the prototype's links for them are not copied.

For research and planning:

- The prototype has a login screen in the project files (not in this repository):
  `prototyp/order-review/Main.dc.html`, around lines 23-32, with styles in `motyw.css` beside it.
