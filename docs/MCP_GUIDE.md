# MCP Integration Guide

How to connect your AI coding assistant to external services using [Model Context Protocol](https://modelcontextprotocol.io/).

---

## What is MCP?

MCP (Model Context Protocol) is an open standard that lets AI assistants call external tools — databases, APIs, file systems — through a unified interface. Instead of the AI *guessing* how your API works, it gets a typed tool catalog and calls functions directly.

```
AI Assistant ←→ MCP Server ←→ External Service
                (tools)        (DB, API, SaaS)
```

**Without MCP:** You copy-paste data between the AI and your tools.
**With MCP:** The AI reads your database, creates tasks, sends emails — directly.

---

## Project Structure

Add an `mcp/` directory to the mono-repo:

```
my-project/
├── apps/
├── packages/
├── docs/
├── mcp/                        # MCP servers
│   ├── database-server.ts      # PostgreSQL tools
│   ├── email-server.ts         # Email tools
│   ├── tasks-server.ts         # Task tracker tools
│   └── mcp.json.example        # Config template
├── rules/                      # Per-server rules for AI
│   ├── rules-database.md
│   ├── rules-email.md
│   └── rules-tasks.md
└── AGENTS.md                   # Updated with MCP context
```

---

## MCP Server Template

A minimal MCP server in TypeScript:

```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new Server(
  { name: 'my-database', version: '1.0.0' },
  { capabilities: { tools: {} } },
);

// Define a tool
server.setRequestHandler('tools/list', async () => ({
  tools: [
    {
      name: 'query',
      description: 'Execute a read-only SQL query',
      inputSchema: {
        type: 'object',
        properties: {
          sql: { type: 'string', description: 'SQL SELECT query' },
        },
        required: ['sql'],
      },
    },
  ],
}));

// Handle tool calls
server.setRequestHandler('tools/call', async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'query') {
    const result = await executeQuery(args.sql);
    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
  }

  throw new Error(`Unknown tool: ${name}`);
});

// Start
const transport = new StdioServerTransport();
await server.connect(transport);
```

---

## Configuration

### `mcp.json.example`

This is a **template** — real secrets go in your local config, never committed.

```json
{
  "mcpServers": {
    "database": {
      "command": "npx",
      "args": ["tsx", "./mcp/database-server.ts"],
      "env": {
        "DATABASE_URL": "your_database_connection_string"
      }
    },
    "email": {
      "command": "npx",
      "args": ["tsx", "./mcp/email-server.ts"],
      "env": {
        "EMAIL_API_KEY": "your_email_api_key"
      }
    },
    "tasks": {
      "command": "npx",
      "args": ["@your-org/tasks-mcp@latest"],
      "env": {
        "TASKS_API_KEY": "your_tasks_api_key"
      }
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp@latest"],
      "env": {
        "CONTEXT7_API_KEY": "your_context7_api_key"
      }
    }
  }
}
```

### Local Config Location

| IDE | Config Path |
|-----|------------|
| Cursor | `~/.cursor/mcp.json` |
| VS Code (Copilot) | `.vscode/mcp.json` (project) or `~/.vscode/mcp.json` (global) |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |

**Critical:** The local config contains real API keys — it must **never** be committed. Add it to `.gitignore`.

---

## Rules System

For each MCP server, create a rules file in `rules/`. AI assistants must read these **before** using the server.

### Why Rules?

Without rules, AI will:
- Query your database with wrong table names
- Ignore rate limits and get throttled
- Miss required fields in API calls
- Violate data access policies

### Rules Template

```markdown
# Rules: [Server Name]

## Read Before Using

This document is **mandatory reading** before calling any tools from this server.

## Available Tools

| Tool | Description | Rate Limit |
|------|-------------|------------|
| `tool_name` | What it does | X req/min |

## Data Structure

[Describe tables, schemas, or API structure the AI needs to know]

## Constraints

- [What the AI must always do]
- [What the AI must never do]
- [Required fields, validation rules]

## Common Patterns

[Example queries, typical workflows]
```

### Example: Database Rules

```markdown
# Rules: Database Server

## Tables

| Table | Description | Key Columns |
|-------|-------------|-------------|
| users | User accounts | id, email, tenant_id |
| tasks | Work items | id, title, assignee_id, tenant_id |
| events | Calendar events | id, title, start_at, tenant_id |

## Constraints

- **ALWAYS** include `tenant_id` in WHERE clauses
- **NEVER** run UPDATE or DELETE queries
- **ALWAYS** use parameterized queries
- Limit results to 100 rows max

## Common Patterns

-- Get user's tasks
SELECT t.*, u.name as assignee
FROM tasks t
JOIN users u ON u.id = t.assignee_id
WHERE t.tenant_id = $1
ORDER BY t.created_at DESC
LIMIT 50;
```

---

## Adding a New MCP Server — Checklist

When you add a new MCP server, **always** complete all steps:

- [ ] Create server script in `mcp/`
- [ ] Store secrets outside the repo (env vars or secrets directory)
- [ ] Add entry to `mcp.json.example` with placeholder values
- [ ] Create rules file in `rules/rules-<server-name>.md`
- [ ] Update `AGENTS.md` with new tools
- [ ] Restart your IDE after config changes
- [ ] Test that AI can call the new tools

---

## Secrets Management for MCP

MCP servers often need API keys. Keep them safe:

```
secrets/                          # Local directory, NEVER committed
├── database_password.txt         # One secret per file
├── email_api_key.txt
└── tasks_api_key.txt
```

```gitignore
# .gitignore
secrets/
.env
.env.*
!.env.example
**/mcp.json
!**/mcp.json.example
```

In your MCP server, read secrets from environment or files:

```typescript
function getSecret(envVar: string, fileFallback?: string): string {
  // 1. Try environment variable
  const envValue = process.env[envVar];
  if (envValue) return envValue;

  // 2. Try file (for file-based secret storage)
  const filePath = process.env[`${envVar}_FILE`] ?? fileFallback;
  if (filePath) {
    try {
      return readFileSync(filePath, 'utf-8').trim();
    } catch {
      // File not found — fall through
    }
  }

  throw new Error(`Secret ${envVar} not configured`);
}
```

---

## Context7 — Documentation on Demand

[Context7](https://context7.com/) is an MCP server that gives your AI assistant access to up-to-date library documentation. Use it **before** writing code with external libraries.

**Setup:**
```json
{
  "context7": {
    "command": "npx",
    "args": ["-y", "@upstash/context7-mcp@latest"]
  }
}
```

**Workflow:**
1. Before coding with a library → ask Context7 for current docs
2. Get accurate API signatures, not hallucinated ones
3. Avoid deprecated methods and breaking changes

---

## Tips

- **Start small** — add one MCP server (database), validate the workflow, then expand
- **Rules are critical** — without rules, AI makes expensive mistakes
- **Restart your IDE** after changing `mcp.json` — configs are read at startup
- **Log MCP calls** — track what your AI assistant is doing and how much it costs
- **Read-only first** — start with read-only tools, add write tools after you trust the setup
