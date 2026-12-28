---
change_id: first-deploy
title: Deploy the skeleton and redeploy on merge
status: archived
created: 2026-12-24
updated: 2026-12-28
archived_at: 2026-12-28T18:19:06Z
---

## Notes

Roadmap F-01 (`context/foundation/roadmap.md`, commit b3eb2a6): the existing skeleton runs on a
public HTTPS address and a merge to `main` deploys it. Keep it to deploying what exists.

- Update the vulnerable dependencies pinned by the template (`npm audit`: 2 critical, 9 high,
  among them `hono` and `vite`) as part of this change, before the first deploy. The user's "yes"
  answered one message asking both this and whether to start the change.
- Deploy to the Cloudflare account that already holds an old, unused project. Do not delete
  that project.
- Still needed from the user before deploying: a Cloudflare API token (stored as a GitHub
  secret). Whether the plan is Workers Paid is being checked separately.
