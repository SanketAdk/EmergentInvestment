# Emergent Investment

The website of a small investment research company in Kathmandu, Nepal. It publishes research to the public, and exclusive research to investors.

- What we build and why: [docs/SPEC.md](docs/SPEC.md)
- Stages and status: [docs/ROADMAP.md](docs/ROADMAP.md)
- How to launch, back up and go back: [docs/DEPLOY.md](docs/DEPLOY.md)

## Setup

You need Node 26 and npm. The build downloads two fonts from Google, so it needs the internet.

```
npm install
npx playwright install chromium
npm run dev
```

Open http://localhost:3100. Every component is at http://localhost:3100/dev/components, in development only. `npm run start` and the browser tests use port 3000.

Local Supabase needs Docker, and the seed script, access tests and browser tests need `psql`.

The site needs the first four settings in `.env.example`, in a file named `.env.local`, and a database with every migration applied. The last three are for the email about a new message, and may stay empty. `npm run build` needs no database, but it reads `SUPABASE_URL` to allow images from that address: without it, images on public pages are blocked. The browser tests use local Supabase whatever `.env.local` says.

The browser tests delete only what they made themselves. The list is in `playwright/.cache/e2e-made.json`, so a run that was stopped is cleaned up by the next one.

Use `localhost` and not 127.0.0.1, in Chrome or Firefox. The login cookies are marked secure, and Safari does not keep those without https.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | development server, on port 3100 |
| `npm run check` | typecheck, lint, unit tests and build, stopping at the first failure |
| `npm run test:e2e` | browser tests against the last build and local Supabase. Run `check` first and stop the development server |
| `npm run db:start`, `npm run db:stop` | local Supabase, with only the services we use |
| `npm run db:reset` | empties the local database and applies every migration |
| `npx supabase migration up` | applies only the new migrations, and keeps what is in the local database |
| `npm run db:seed` | adds obviously fake people and research, and prints their passwords once |
| `npm run db:types` | regenerates the TypeScript types from the local database |
| `npm run test:access` | proves who can read what, against local Supabase |
| `npm run superadmin:create` | creates the superadmin in the project named in `.env.local` |
| `npm run staff:reset` | for a superadmin or owner who has lost their password or every authenticator |
| `npm run build`, `npm run start` | production build, then serve it |

This repository is public. Never commit secrets, real investor details or exclusive research.
