# Project Structure — Mono-Repo

## Layout

```
my-project/
├── apps/                    # Deployable applications
│   ├── api/                 # Node.js backend
│   │   ├── src/
│   │   │   └── main.ts
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── web/                 # React + Vite frontend
│       ├── src/
│       │   └── main.ts
│       ├── Dockerfile
│       ├── package.json
│       └── tsconfig.json
├── packages/                # Shared libraries
│   └── shared/              # Types, utils, schemas
│       ├── src/
│       │   └── index.ts
│       ├── package.json
│       └── tsconfig.json
├── docs/                    # Project documentation
│   ├── adr/                 # Architectural Decision Records
│   ├── ADR_GUIDE.md
│   ├── AI_CODING.md
│   ├── CODING_STANDARDS.md
│   ├── DOCKER_GUIDE.md
│   ├── GIT_WORKFLOW.md
│   ├── PROJECT_STRUCTURE.md
│   └── SECURITY_BASICS.md
├── .dockerignore
├── .env.example
├── .gitignore
├── .prettierrc
├── AGENTS.md                # AI assistant context
├── docker-compose.yml       # Local development
├── eslint.config.js
├── LICENSE
├── package.json             # Root workspace
├── pnpm-workspace.yaml
├── tsconfig.base.json       # Shared TypeScript config
└── README.md
```

---

## pnpm Workspace Setup

**`pnpm-workspace.yaml`**:
```yaml
packages:
  - "apps/*"
  - "packages/*"
```

**Root `package.json`**:
```json
{
  "name": "my-project",
  "private": true,
  "scripts": {
    "dev": "pnpm -r --parallel run dev",
    "build": "pnpm -r run build",
    "lint": "pnpm -r run lint",
    "test": "pnpm -r run test"
  },
  "devDependencies": {
    "typescript": "^5.8.0"
  }
}
```

---

## Shared Packages

Reference shared packages in your apps:

```json
// apps/web/package.json
{
  "dependencies": {
    "@my-project/shared": "workspace:*",
    "@my-project/ui": "workspace:*"
  }
}
```

Each shared package needs a `package.json`:
```json
// packages/shared/package.json
{
  "name": "@my-project/shared",
  "version": "0.0.1",
  "main": "src/index.ts",
  "types": "src/index.ts"
}
```

---

## Key Rules

1. **Apps** are deployable — they have Dockerfiles and can run independently
2. **Packages** are libraries — they are never deployed alone
3. **No circular deps** — packages never import from apps
4. **One `tsconfig.json` per app/package** — extend from a shared base if needed
5. **Validate env vars at startup** — see [SECURITY_BASICS.md](./SECURITY_BASICS.md) § 3
6. **Docs live in `docs/`** — keep the root clean (`README.md`, `LICENSE`, `CHANGELOG.md` only)
