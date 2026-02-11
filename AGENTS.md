# Project: My Project

## Overview

TypeScript mono-repo with a React frontend and Node.js backend, enhanced with AI agent capabilities through MCP (Model Context Protocol).

## Tech Stack

- **Frontend**: React + Vite + TypeScript
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL
- **Cache**: Redis
- **Package Manager**: pnpm (workspaces)
- **Containerization**: Docker
- **AI Integration**: MCP servers for database, email, tasks, calendar

## Project Structure

```
apps/
  api/          → Express backend (port 3000)
  web/          → React + Vite frontend (port 5173)
packages/
  shared/       → Shared types, schemas, utils
mcp/            → MCP server scripts for AI assistants
rules/          → Per-integration rules (AI must read before using)
docs/           → Project documentation & ADRs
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
- ❌ Commit `.env` files or secrets
- ❌ Skip input validation
- ❌ Use `console.log` for production logging
- ❌ Write business logic in React components
- ❌ Swallow errors silently (`catch {}`)
- ❌ Hardcode AI model names (use model router)
- ❌ Query database without context/tenant scoping
- ❌ Send confidential data to cloud AI models

## Key Files

- `apps/api/src/main.ts` — API entry point
- `apps/web/src/main.ts` — Frontend entry point
- `packages/shared/src/index.ts` — Shared types & schemas
- `tsconfig.base.json` — Shared TypeScript config
- `eslint.config.js` — Linting rules
- `docker-compose.yml` — Local dev environment

## AI Principles

> Read [AI_CONSTITUTION.md](./docs/AI_CONSTITUTION.md) before every session.

- **Human Authority** — AI proposes, Human decides
- **Privacy First** — respect context isolation boundaries
- **No Hallucination** — verify facts with tools, say "I don't know" if unsure
- **Accuracy over Speed** — deep analysis preferred over quick guesses

## MCP Servers

> Read [MCP_GUIDE.md](./docs/MCP_GUIDE.md) for setup instructions.

| Server | Tools | Rules |
|--------|-------|-------|
| database | `query`, `list_tables`, `table_info` | `rules/rules-database.md` |
| email | `list_messages`, `send_message`, `search` | `rules/rules-email.md` |
| tasks | `list_tasks`, `create_task`, `update_task` | `rules/rules-tasks.md` |
| calendar | `list_events`, `create_event` | `rules/rules-calendar.md` |
| context7 | `resolve-library-id`, `query-docs` | Always use before coding |

**Critical:** Read the rules file for each server **before** using its tools.

## AI Rules

1. **Always scope by context** — include `context_id` in every data query
2. **Read rules first** — check `rules/` before calling any MCP tool
3. **Log actions** — every AI operation must be logged with cost
4. **Ask before acting** — destructive or financial actions require confirmation
5. **Use model router** — never hardcode model names
6. **Check guardrails** — validate output for PII and sensitive content
