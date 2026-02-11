# Multi-Context MCP Routing

How to run multiple MCP server instances for data isolation between contexts (tenants, clients, environments).

---

## The Problem

You have one database MCP server. You have three contexts:
- **Development** database (safe to experiment)
- **Staging** database (production-like data, PII)
- **Client A** database (client data, strict isolation)

If you use a single MCP server, the AI assistant can accidentally:
- Query client data while working on development tasks
- Leak staging PII into development logs
- Mix up schemas between different databases

---

## The Solution: One MCP Instance per Context

Instead of one database server, run a **separate instance** for each context — same code, different config:

```json
{
  "mcpServers": {
    "db-dev": {
      "command": "npx",
      "args": ["tsx", "./mcp/database-server.ts"],
      "env": {
        "DATABASE_URL": "postgresql://dev:dev@localhost:5432/myapp_dev"
      }
    },
    "db-staging": {
      "command": "npx",
      "args": ["tsx", "./mcp/database-server.ts"],
      "env": {
        "DATABASE_URL": "postgresql://readonly:pass@staging.example.com:5432/myapp"
      }
    },
    "db-client-a": {
      "command": "npx",
      "args": ["tsx", "./mcp/database-server.ts"],
      "env": {
        "DATABASE_URL": "postgresql://readonly:pass@client-a.example.com:5432/client_db"
      }
    }
  }
}
```

Now the AI sees three separate tool sets:
- `db-dev.query`, `db-dev.list_tables`, ...
- `db-staging.query`, `db-staging.list_tables`, ...
- `db-client-a.query`, `db-client-a.list_tables`, ...

The names make it clear which context you're working in.

---

## Rules per Context

Create a separate rules file for each context:

```
rules/
├── rules-db-dev.md          # "You can run any SELECT here, it's safe"
├── rules-db-staging.md      # "Contains PII. Never return raw email/phone"
└── rules-db-client-a.md     # "Client data. Always scope by tenant_id"
```

### Example: `rules/rules-db-staging.md`

```markdown
# Rules: Staging Database

## ⚠️ Contains Real User Data (Anonymized)

- **NEVER** return raw email addresses — summarize instead
- **NEVER** return phone numbers or addresses
- **ALWAYS** limit results to 20 rows
- **ALWAYS** aggregate when possible (COUNT, AVG) instead of raw data
- This database uses the same schema as production
```

### Example: `rules/rules-db-client-a.md`

```markdown
# Rules: Client A Database

## ⚠️ Client Data — Strict Isolation

- **ALWAYS** include `WHERE tenant_id = 'client-a'` in queries
- **NEVER** access data from other tenants
- **NEVER** share query results outside this context
- Contact list is in `contacts` table, not `users`
- All dates are in UTC
```

---

## When to Use This Pattern

| Scenario | Approach |
|----------|----------|
| Single dev database | One MCP instance is fine |
| Dev + staging | Two instances, different rules |
| Multiple clients | One instance per client, strict rules |
| Personal + work data | Separate instances, access boundaries |
| Read + write access | Two instances: one read-only, one read-write |

---

## Access Control Matrix

Define which contexts each agent/role can access:

```typescript
const ACCESS_MATRIX: Record<string, string[]> = {
  'development': ['db-dev'],                          // Devs: dev only
  'qa':          ['db-dev', 'db-staging'],            // QA: dev + staging
  'admin':       ['db-dev', 'db-staging', 'db-client-a'], // Admin: all
  'client-a':    ['db-client-a'],                     // Client: own data only
};

function canAccess(role: string, mcpServer: string): boolean {
  return ACCESS_MATRIX[role]?.includes(mcpServer) ?? false;
}
```

---

## Network Isolation (Optional)

For production setups, add network-level isolation:

```yaml
# docker-compose.yml — each database in its own network
services:
  db-dev:
    image: postgres:16-alpine
    networks: [dev-net]

  db-staging:
    image: postgres:16-alpine
    networks: [staging-net]

  mcp-dev:
    build: ./mcp
    environment:
      DATABASE_URL: postgresql://dev:dev@db-dev:5432/myapp
    networks: [dev-net]

  mcp-staging:
    build: ./mcp
    environment:
      DATABASE_URL: postgresql://readonly:pass@db-staging:5432/myapp
    networks: [staging-net]

networks:
  dev-net:
  staging-net:
```

The `mcp-dev` container **cannot** reach `db-staging` — isolation is enforced at the network level.

---

## Tips

- **Name servers clearly** — `db-dev`, `db-staging`, `db-client-x` make intent obvious
- **Use read-only credentials** for non-dev contexts
- **Log which server was used** — include the MCP server name in action logs
- **Start with two** — `dev` and `production-readonly` — then expand as needed
- **Same code, different config** — you don't need to copy the server script

---

## Related

- [MCP_GUIDE.md](./MCP_GUIDE.md) — setting up MCP servers
- [SECURITY_ADVANCED.md](./SECURITY_ADVANCED.md) — context isolation
- [AI_CONSTITUTION.md](./AI_CONSTITUTION.md) — access boundaries
