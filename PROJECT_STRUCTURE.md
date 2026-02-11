# Project Structure — Mono-Repo

## Layout

```
my-project/
├── apps/                    # Deployable applications
│   ├── web/                 # React + Vite frontend
│   │   ├── src/
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── api/                 # Node.js backend
│       ├── src/
│       ├── Dockerfile
│       ├── package.json
│       └── tsconfig.json
├── packages/                # Shared libraries
│   ├── ui/                  # Shared UI components
│   │   ├── src/
│   │   └── package.json
│   ├── shared/              # Types, utils, constants
│   │   ├── src/
│   │   └── package.json
│   └── config/              # Shared ESLint, TS, Prettier configs
│       └── package.json
├── docs/                    # Project documentation
│   └── adr/                 # Architectural Decision Records
├── docker-compose.yml       # Local development
├── pnpm-workspace.yaml
├── package.json             # Root workspace
├── .gitignore
├── .env.example
├── AGENTS.md                # AI assistant context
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
