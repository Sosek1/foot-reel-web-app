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
