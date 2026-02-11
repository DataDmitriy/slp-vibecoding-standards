# 🚀 Vibecoding Starter Kit

A ready-to-use TypeScript mono-repo scaffold. Clone it, rename it, start building.

> Distilled from production platform standards. No fluff — just the stuff that actually matters.

---

## Quick Start

```bash
# 1. Clone this repo
git clone git@github.com:PvUtrix/slp-vibecoding-standards.git my-project
cd my-project

# 2. Install dependencies
corepack enable
pnpm install

# 3. Start local services
docker compose up -d postgres redis

# 4. Copy environment variables
cp .env.example .env

# 5. Start development
pnpm dev
```

---

## What's Inside

### Project Scaffold

```
apps/
  api/         → Express backend (port 3000)
  web/         → React + Vite frontend (port 5173)
packages/
  shared/      → Shared types, schemas, utils
docs/          → Guides & ADRs
```

### Documentation

| Guide | TL;DR |
|-------|-------|
| [PROJECT_STRUCTURE.md](./docs/PROJECT_STRUCTURE.md) | Mono-repo layout with pnpm workspaces |
| [CODING_STANDARDS.md](./docs/CODING_STANDARDS.md) | TypeScript rules, naming, patterns |
| [GIT_WORKFLOW.md](./docs/GIT_WORKFLOW.md) | Branches, commits, PRs, versioning |
| [SECURITY_BASICS.md](./docs/SECURITY_BASICS.md) | 12 things you must do |
| [DOCKER_GUIDE.md](./docs/DOCKER_GUIDE.md) | Dockerfile + docker-compose templates |
| [AI_CODING.md](./docs/AI_CODING.md) | Working with AI assistants effectively |
| [ADR_GUIDE.md](./docs/ADR_GUIDE.md) | Recording architectural decisions |

---

## Tech Stack

- **Language**: TypeScript 5+ (strict mode)
- **Frontend**: React 19 + Vite 6
- **Backend**: Node.js + Express
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **Package Manager**: pnpm (workspaces)
- **Linting**: ESLint 9 (flat config) + Prettier
- **Containerization**: Docker

## Key Commands

```bash
pnpm dev            # Start all dev servers in parallel
pnpm build          # Build all workspaces
pnpm lint           # ESLint check
pnpm lint:fix       # ESLint auto-fix
pnpm format         # Prettier format all files
pnpm format:check   # Check formatting without writing
pnpm test           # Run all tests
pnpm clean          # Remove all dist/ directories
```

---

## Who Is This For?

- Solo devs and small teams building with **TypeScript + React + Node.js**
- People who want structure but not bureaucracy
- Anyone doing "vibecoding" who wants their project to survive past the weekend

---

**License**: [MIT](./LICENSE)
