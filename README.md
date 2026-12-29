# Emergent Investment

The website of a small investment research company in Kathmandu, Nepal. It publishes research to the public, and exclusive research to investors.

- What we build and why: [docs/SPEC.md](docs/SPEC.md)
- Stages and status: [docs/ROADMAP.md](docs/ROADMAP.md)

## Setup

You need Node 26 and npm. The build downloads two fonts from Google, so it needs the internet.

```
npm install
npx playwright install chromium
npm run dev
```

Open http://localhost:3000. Every component is at http://localhost:3000/dev/components, in development only.

Local Supabase needs Docker, and the seed script and access tests need `psql`. Neither is needed to run the site yet.

No environment variables are needed yet. `.env.example` lists the names that later stages use.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run check` | typecheck, lint, unit tests and build, stopping at the first failure |
| `npm run test:e2e` | browser tests against the last build. Run `check` first and stop the development server |
| `npm run db:start`, `npm run db:stop` | local Supabase, with only the services we use |
| `npm run db:reset` | empties the local database and applies every migration |
| `npm run db:seed` | adds obviously fake people and research, and prints their passwords once |
| `npm run db:types` | regenerates the TypeScript types from the local database |
| `npm run test:access` | proves who can read what, against local Supabase |
| `npm run build`, `npm run start` | production build, then serve it |

This repository is public. Never commit secrets, real investor details or exclusive research.
