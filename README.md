# Zero Frontier — API

Backend of **Zero Frontier**, an open-source collective of volunteer vibecoders.
*The map ends here. Keep walking.*

Express 5 · Prisma · MySQL. Full spec: `../docs/SPEC.md`.

## Run

```bash
pnpm install
cp .env.example .env   # FRONTEND_URL: the only origin CORS names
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
| `curator` | `/curator` | the curator's desk: projects to publish, orphaned reviews, trusted heirs |

## Stages

- [x] **f1** Repo and Express — five routers, placeholder answers
- [x] **f2** Prisma setup — Prisma 7.10.1, MySQL adapter, database `zerofrontier`
- [x] **f3** Models and migration — Category, Volunteer, Project, Mission (Season at LAUNCH)
- [x] **f4** Client and seeder — Season 1: 4 categories, curator + 3 founders, 3 projects, 18 missions (`pnpm prisma db seed`, founder keys printed once)
- [x] **f5** Error middleware — every error answers JSON `{ code, message }`; `ApiError(status, code)` for expected errors, 500 without details for the rest
- [x] **f6** Index and Show — `GET /categories`, `/projects` (`?category`, `?language`, `?page`, `?limit`), `/projects/:id`, `/:id/missions`, `/:id/credits`; drafts hidden, overdue missions shown as open
- [x] **f7** Store, open, take
- [x] **f8** Deliver, review, moderate — deliveries inside the project's home, reviews with fallbacks (captain → trusted after 7 days → curator), trust levels raised on approval, partial project edits with the licence locked after the first DONE, curator moderation and hand-over, `GET /me` with the review queue, key rotation; handlers moved to `controllers/`
- [x] **f9** React and layout — in [`zerofrontier-react`](https://github.com/rblvince/zerofrontier-react)
- [x] **f10** CORS for the frontend and the public `GET /missions` board
