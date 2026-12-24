---
bootstrapped_at: 2026-12-24T14:42:05Z
starter_id: custom
starter_name: React (Vite) + Hono on Cloudflare Workers
project_name: foot-reel
language_family: js
package_manager: npm
cwd_strategy: subdir-then-move
bootstrapper_confidence: best-effort
phase_3_status: ok
audit_command: npm audit --json
---

## Hand-off

```markdown
---
starter_id: custom
custom_starter:
  name: React (Vite) + Hono on Cloudflare Workers
  docs_url: https://github.com/cloudflare/templates/tree/main/vite-react-template
package_manager: npm
project_name: foot-reel
hints:
  language_family: js
  team_size: solo
  deployment_target: cloudflare-workers
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: best-effort
  path_taken: custom
  quality_override: false
  self_check_answers:
    typed: true
    from_official_starter: true
    conventions: true
    docs_current: true
    can_judge_agent: true
  has_auth: true
  has_payments: false
  has_realtime: false
  has_ai: false
  has_background_jobs: false
---

## Why this stack

TypeScript throughout: a React + Vite front end with shadcn/ui (the user works in React and wants an agent-friendly design system) and a separate Hono API, built from Cloudflare's official template and deployed as one Worker. Clips and reels live in Cloudflare R2. Supabase provides Postgres and login only, reached through the API, with business rules in TypeScript and not in SQL. Cloudflare was chosen over Vercel so that files, the app and later the Python engine (Cloudflare Containers) can share one provider; that engine's speed there is unmeasured. Next.js was dropped because it needs an adapter on Workers and the app needs no server rendering. Later needs, not in v1: the model (likely its own GPU machine) and the engine are separate services, long work runs as queued jobs with a status, and large recordings and metadata go straight to R2 and are passed as links, never through the API.
```

## Pre-scaffold verification

| Signal | Value | Severity | Notes |
| --- | --- | --- | --- |
| npm package | create-cloudflare v3.0.0, modified 2026-12-22 | fresh | retired: it now only prints a pointer to `cf init` |
| GitHub repo | not run | - | cloudflare/templates is outside this session's GitHub scope |
| Template README | "no longer maintained", points to `react-starter-template` | warning | that template has no Hono and itself points back to `vite-react-template` for React + Hono |

## Scaffold log

**Resolved invocation**: `npm exec degit@latest cloudflare/templates/vite-react-template .bootstrap-scaffold` (approved by the user)
**Strategy**: subdir-then-move
**Exit code**: 0
**Conflicts (.scaffold siblings)**: README.md.scaffold
**.gitignore handling**: append-merged
**.bootstrap-scaffold cleanup**: deleted

### Changes after the scaffold

- Renamed to `foot-reel`; removed the template's marketplace metadata.
- Added Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`) and the `@/` path alias.
- Replaced the demo page with a Foot Reel placeholder that calls `GET /api/health`; removed demo CSS and logos.
- shadcn/ui is **not installed yet**: the session's network refused `ui.shadcn.com`.

### Checks

- `npm run check` (tsc, vite build, wrangler deploy --dry-run): passed.
- `npm run lint`: 0 errors, 2 warnings in the generated `worker-configuration.d.ts`.
- `npm run dev`: `/api/health` returned `{"status":"ok"}`; the page showed "API: ok" with no page errors.
- Not deployed: no Cloudflare account is connected.

## Post-scaffold audit

**Tool**: npm audit --json
**Summary**: 2 CRITICAL, 10 HIGH, 8 MODERATE, 0 LOW
**Direct vs transitive**: 1/3/1/0 direct of total 2/10/8/0

Nothing was auto-fixed. The findings come from the versions the template pins.

#### CRITICAL findings

- `cross-spawn` 7.0.0 - 7.1.0 (transitive), fix: yes. cross-spawn: Command injection on Windows when spawning batch files (https://github.com/advisories/GHSA-ghv9-86vm-4v8m); cross-spawn: Argument injection on Windows via backslashes before a double quote (https://github.com/advisories/GHSA-m6qr-m48x-3xhh); cross-spawn: Command injection on Windows when the command is not a plain program name or path (https://github.com/advisories/GHSA-w3gc-668g-rf8f)
- `vite` 7.0.0 - 7.3.7 (direct), fix: yes. launch-editor: escapeCmdArgs() omits % escaping on Windows (https://github.com/advisories/GHSA-698v-4r3x-3vcv); launch-editor: Editor CLI flag misinterpretation causing arbitrary command execution for some editors (https://github.com/advisories/GHSA-r825-w8mm-5pxw); launch-editor: `fs.existsSync()` existence check can be bypassed on Windows (https://github.com/advisories/GHSA-587h-7wmj-h5pm); and 3 more

#### HIGH findings

- `@cloudflare/vite-plugin` <=0.0.0-fff677e35 || 0.1.5 - 1.72.0 || 2.0.0-beta.sha-238e489d5 - 2.0.0-rc.10 (direct), fix: @cloudflare/vite-plugin@1.72.4. miniflare; wrangler; ws
- `brace-expansion` <=1.1.20 || 2.0.0 - 2.1.6 (transitive), fix: yes. brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service (https://github.com/advisories/GHSA-q2hr-2g5m-vwhr); brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service (https://github.com/advisories/GHSA-q2hr-2g5m-vwhr); brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion (https://github.com/advisories/GHSA-qhr7-859c-m2p7); and 3 more
- `hono` <=4.13.24 (direct), fix: hono@4.13.28. Hono JWK Auth Middleware has JWT algorithm confusion when JWK lacks "alg" (untrusted header.alg fallback) (https://github.com/advisories/GHSA-3vhc-576x-3qv4); Hono JWT Middleware's JWT Algorithm Confusion via Unsafe Default (HS256) Allows Token Forgery and Auth Bypass (https://github.com/advisories/GHSA-f67f-6cw9-8mq4); Hono vulnerable to XSS through ErrorBoundary component  (https://github.com/advisories/GHSA-9r54-q6cx-xmh5); and 43 more
- `miniflare` <=0.0.0-fff677e35 || 3.20250204.0 - 5.20261129.0-beta (transitive), fix: @cloudflare/vite-plugin@1.72.4. sharp; sharp; undici; and 1 more
- `sharp` <=0.35.5-rc.1 (transitive), fix: @cloudflare/vite-plugin@1.72.4. sharp: Vulnerabilities in libheif: GHSA-g89c-p67h-r497 and GHSA-2jg2-4ch7-h545 (https://github.com/advisories/GHSA-rgj7-g3m4-5g8c); sharp : Vulnerability in librsvg dependency CVE-2026-96889 (https://github.com/advisories/GHSA-wq5f-xc86-pv6w)
- `source-map-js` 1.0.0 - 1.2.1 (transitive), fix: yes. source-map-js allows event-loop denial of service through indexed source-map section offsets (https://github.com/advisories/GHSA-68fv-2mgg-jv7q)
- `undici` 7.0.0 - 7.30.0 (transitive), fix: @cloudflare/vite-plugin@1.72.4. undici vulnerable to Denial of Service via unhandled error in WebSocket permessage-deflate decompression (https://github.com/advisories/GHSA-3wwx-pv8p-q78v); undici vulnerable to Denial of Service via orphaned RetryHandler response body (https://github.com/advisories/GHSA-pmjh-fq2x-6v4x); undici vulnerable to downstream response splitting via retry interceptor (https://github.com/advisories/GHSA-r53p-7pc4-xj5r); and 15 more
- `wrangler` <=0.0.0-7ae5dd357 || 4.16.0 - 4.148.0 (direct), fix: @cloudflare/vite-plugin@1.72.4. miniflare; miniflare
- `ws` 8.0.0 - 8.22.2 (transitive), fix: @cloudflare/vite-plugin@1.72.4. ws: Memory exhaustion DoS via unbounded automatic pong responses (https://github.com/advisories/GHSA-37g9-w4hg-h9qr)
- `zod` <4.6.6 (transitive), fix: yes. Zod can exhaust memory while validating oversized constrained collections (https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

#### MODERATE findings

- `@typescript-eslint/eslint-plugin` 6.16.0 - 8.72.2 (transitive), fix: yes. @typescript-eslint/type-utils; @typescript-eslint/utils
- `@typescript-eslint/parser` 6.16.0 - 8.72.2 (transitive), fix: typescript-eslint@8.77.0. @typescript-eslint/typescript-estree
- `@typescript-eslint/type-utils` 6.16.0 - 8.72.2 (transitive), fix: yes. @typescript-eslint/typescript-estree; @typescript-eslint/utils
- `@typescript-eslint/typescript-estree` 6.16.0 - 8.72.2 (transitive), fix: typescript-eslint@8.77.0. minimatch
- `@typescript-eslint/utils` 6.16.0 - 8.72.2 (transitive), fix: typescript-eslint@8.77.0. @typescript-eslint/typescript-estree
- `minimatch` 7.0.0 - 11.0.7 (transitive), fix: typescript-eslint@8.77.0. minimatch has potential denial of service via globparts amplification (https://github.com/advisories/GHSA-g3hv-75wg-m249); minimatch: minimatch.escape() output matches more or less than the literal input (https://github.com/advisories/GHSA-c859-jr93-m5j4)
- `semver` 6.0.0 - 6.3.1 || 7.0.0 - 7.8.5 (transitive), fix: yes. node-semver has Regular Expression Denial of Service (ReDoS) in range parsing (https://github.com/advisories/GHSA-rfgr-cjwv-66j6); node-semver has Regular Expression Denial of Service (ReDoS) in range parsing (https://github.com/advisories/GHSA-rfgr-cjwv-66j6)
- `typescript-eslint` <=8.72.2 (direct), fix: typescript-eslint@8.77.0. @typescript-eslint/eslint-plugin; @typescript-eslint/parser; @typescript-eslint/typescript-estree; and 1 more

#### LOW / INFO findings

none

## Hints recorded but not acted on

| Hint | Value |
| --- | --- |
| bootstrapper_confidence | best-effort |
| quality_override | false |
| path_taken | custom |
| self_check_answers | typed, from_official_starter, conventions, docs_current, can_judge_agent: all true |
| team_size | solo |
| deployment_target | cloudflare-workers |
| ci_provider | github-actions |
| ci_default_flow | auto-deploy-on-merge |
| has_auth | true |
| has_payments / has_realtime / has_ai / has_background_jobs | false |

## Next steps

- Install shadcn/ui once `ui.shadcn.com` is reachable.
- Decide whether to update the vulnerable versions (`hono`, `vite`, `@cloudflare/vite-plugin`, `wrangler`).
- No CI workflow and no test runner yet.
- Next chain step after shadcn/ui: `/10x-roadmap`.
