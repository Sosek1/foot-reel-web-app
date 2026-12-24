# foot-reel-web-app

Web application for presenting cut football clips and assembled reels, together with the API that
exposes the montage engine. The engine itself is developed in
[ai-reel-montage](https://github.com/Sosek1/ai-reel-montage).

## Development

```bash
npm ci
npm run dev
```

The app and the API run on http://localhost:5173.

Work runs through the 10x chain: see `CLAUDE.md` and the skills in `.claude/skills/`.
