# MCP Servers

Model Context Protocol servers that give AI assistants direct access to your project's tools and data.

## Quick Start

```bash
# Install dependencies
cd mcp
pnpm install

# Start the database server (for testing)
DATABASE_URL="postgresql://dev:dev@localhost:5432/myapp" npx tsx database-server.ts
```

## Available Servers

| Server | File | Description |
|--------|------|-------------|
| **database** | `database-server.ts` | Read-only PostgreSQL access (list tables, query, sample data) |
| **vcloud** | `vcloud-server.ts` | VMware Cloud Director — manage VMs, vApps, networks, snapshots |
| **template** | `template-server.ts` | Minimal starter — copy and customize |

## Configuration

### For Cursor IDE

Copy `mcp.json.example` to `~/.cursor/mcp.json` and fill in your real values:

```bash
cp mcp/mcp.json.example ~/.cursor/mcp.json
# Edit ~/.cursor/mcp.json with your actual DATABASE_URL
```

**Restart Cursor** after changing `mcp.json`.

### For VS Code (Copilot)

Copy `mcp.json.example` to `.vscode/mcp.json` in your project root.

### For Windsurf

Copy to `~/.codeium/windsurf/mcp_config.json`.

## Environment Variables

### Database Server

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | Full PostgreSQL connection string | — |
| `DB_HOST` | Database hostname | `localhost` |
| `DB_PORT` | Database port | `5432` |
| `DB_USER` | Database username | `postgres` |
| `DB_PASSWORD` | Database password | — |
| `DB_PASSWORD_FILE` | Path to file containing password | — |
| `DB_NAME` | Database name | `postgres` |

Either `DATABASE_URL` or individual `DB_*` variables can be used. `DATABASE_URL` takes priority.

### VMware Cloud Director Server

| Variable | Description | Default |
|----------|-------------|---------|
| `VCD_URL` | VCD API base URL (e.g., `https://vcd.example.com`) | — |
| `VCD_ORG` | Organization name | — |
| `VCD_USERNAME` | Username | — |
| `VCD_PASSWORD` | Password | — |
| `VCD_PASSWORD_FILE` | Path to file containing password | — |
| `VCD_API_VERSION` | VCD API version | `38.1` |

All `VCD_*` variables are required. Use `VCD_PASSWORD_FILE` to store the password outside the repo.

## Security

- **Read-only by design** — the database server only allows SELECT, WITH, and EXPLAIN queries
- **Confirmation for destructive ops** — the vcloud server requires `confirm=true` for powerOff, reset, snapshot restore/delete
- **Parameterized queries** — user input is never interpolated into SQL
- **Secrets outside repo** — use env vars or the `_FILE` pattern to point to secret files
- **Never commit** your real `mcp.json` — only `mcp.json.example` with placeholder values

## Creating a New Server

1. Copy `template-server.ts` → `my-server.ts`
2. Change the server name and version
3. Add your tools using `server.tool()`
4. Add the server to `mcp.json.example`
5. Create a rules file in `rules/rules-my-server.md`
6. Restart your IDE

See [MCP_GUIDE.md](../docs/MCP_GUIDE.md) for the full guide.
