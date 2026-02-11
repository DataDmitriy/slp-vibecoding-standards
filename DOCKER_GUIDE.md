# Docker Guide

## Dockerfile Template

```dockerfile
# --- Build stage ---
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# --- Production stage ---
FROM node:20-alpine AS runner
WORKDIR /app

# Security: run as non-root
RUN addgroup -g 1001 appgroup && adduser -u 1001 -G appgroup -s /bin/sh -D appuser

COPY --from=builder --chown=appuser:appgroup /app/dist ./dist
COPY --from=builder --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --from=builder --chown=appuser:appgroup /app/package.json ./

USER appuser
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["node", "dist/main.js"]
```

**Why this matters:**
- **Multi-stage** — final image has no dev dependencies or source code
- **Non-root** — limits damage if container is compromised
- **HEALTHCHECK** — orchestrators know when your app is actually ready
- **`--frozen-lockfile`** — ensures reproducible builds

---

## .dockerignore

```
node_modules
.git
.env
.env.*
*.md
.vscode
.idea
dist
coverage
```

Always include this — without it, Docker copies everything (including `node_modules`) into the build context.

---

## docker-compose for Local Dev

```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - pg_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  api:
    build:
      context: ./apps/api
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://dev:dev@postgres:5432/myapp
      REDIS_URL: redis://redis:6379
    depends_on:
      - postgres
      - redis

  web:
    build:
      context: ./apps/web
      dockerfile: Dockerfile
    ports:
      - "5173:3000"
    depends_on:
      - api

volumes:
  pg_data:
```

**Usage:**
```bash
docker compose up -d          # Start everything
docker compose logs -f api    # Watch API logs
docker compose down           # Stop everything
docker compose down -v        # Stop + delete data
```

---

## Health Check Endpoint

Every service should expose:

```typescript
// GET /health
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
```

This is used by Docker, load balancers, and monitoring tools to know your app is alive.

---

## Mono-Repo Build Tips

When building services from a mono-repo, set the build context to the **project root** so shared packages are available:

```yaml
# docker-compose.yml
services:
  api:
    build:
      context: .              # Root of the mono-repo
      dockerfile: apps/api/Dockerfile
```

Inside the Dockerfile, copy only what you need:

```dockerfile
# Copy root workspace files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy shared packages
COPY packages/shared ./packages/shared

# Copy the app
COPY apps/api ./apps/api

RUN pnpm install --frozen-lockfile --filter @my-project/api...
RUN pnpm --filter @my-project/api build
```

> **Note:** If you use **npm** instead of pnpm, swap `pnpm-lock.yaml` → `package-lock.json` and `pnpm install` → `npm ci` in the Dockerfile template.
