# Zero Frontier — API

Backend of **Zero Frontier**, an open-source collective of volunteer vibecoders.
*The map ends here. Keep walking.*

Express 5 · Prisma · MySQL. Full spec: `../docs/SPEC.md`.

## Run

```bash
pnpm install
cp .env.example .env
pnpm dev     # http://localhost:3000
pnpm test
```

## Routers

| Router | Mounted on | Purpose |
|---|---|---|
| `categories` | `/categories` | categories with project count |
| `projects` | `/projects` | browse, propose, edit, moderate, hand over |
| `missions` | `/missions` | open, take, deliver, release, review |
| `volunteers` | `/volunteers` | pick a nickname, get a key |
| `me` | `/me` | my missions and review queue, rotate key |

## Stages

- [x] **f1** Repo and Express — five routers, placeholder answers
- [x] **f2** Prisma setup — Prisma 7.10.1, MySQL adapter, database `zerofrontier`
- [x] **f3** Models and migration — Category, Volunteer, Project, Mission (Season at LAUNCH)
- [ ] **f4** Client and seeder
