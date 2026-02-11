# Project: My Project

## Overview

TypeScript mono-repo with a React frontend and Node.js backend.

## Tech Stack

- **Frontend**: React + Vite + TypeScript
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL
- **Cache**: Redis
- **Package Manager**: pnpm (workspaces)
- **Containerization**: Docker

## Project Structure

```
apps/
  api/       → Express backend (port 3000)
  web/       → React + Vite frontend (port 5173)
packages/
  shared/    → Shared types, schemas, utils
docs/        → Project documentation & ADRs
```

## Key Commands

```bash
pnpm dev          # Start all dev servers
pnpm build        # Production build (all workspaces)
pnpm test         # Run tests
pnpm lint         # ESLint check
pnpm format       # Prettier format
```

## Conventions

- TypeScript strict mode, no `any`
- Guard clauses for early returns
- Zod for runtime validation
- Conventional Commits (`feat`/`fix`/`docs`/`chore`)
- Import order: builtins → packages → project → relative

## Anti-Patterns (Never Do)

- ❌ Use `any` type
- ❌ Commit `.env` files
- ❌ Skip input validation
- ❌ Use `console.log` for production logging
- ❌ Write business logic in React components
- ❌ Swallow errors silently (`catch {}`)

## Key Files

- `apps/api/src/main.ts` — API entry point
- `apps/web/src/main.ts` — Frontend entry point
- `packages/shared/src/index.ts` — Shared types & schemas
- `tsconfig.base.json` — Shared TypeScript config
- `eslint.config.js` — Linting rules
- `docker-compose.yml` — Local dev environment
