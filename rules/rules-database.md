# Rules: Database Server

> **Read this before using any database tools.** These rules help AI assistants work safely and efficiently with your database.

---

## Available Tools

| Tool | Description | Rate Limit |
|------|-------------|------------|
| `list_tables` | List all tables in a schema | No limit |
| `table_info` | Get columns, types, constraints for a table | No limit |
| `table_sample` | Get sample rows (max 100) | No limit |
| `row_count` | Get row count for a table | No limit |
| `query` | Execute a read-only SQL query (SELECT only) | No limit |

---

## Constraints

### ALWAYS

- **ALWAYS** use parameterized queries (`$1`, `$2`, ...) — never interpolate user values into SQL
- **ALWAYS** limit results with `LIMIT` (default 50, max 100 for exploration)
- **ALWAYS** specify the schema (default `public`) when querying tables
- **ALWAYS** start by listing tables and checking table info before writing complex queries

### NEVER

- **NEVER** attempt INSERT, UPDATE, DELETE, DROP, TRUNCATE, or ALTER — the server blocks them
- **NEVER** assume table or column names — verify with `list_tables` and `table_info` first
- **NEVER** return raw PII (emails, phone numbers, addresses) without the user explicitly asking
- **NEVER** run queries that could return unbounded result sets — always use LIMIT

---

## Recommended Workflow

1. **Explore first** — call `list_tables` to see what's available
2. **Understand structure** — call `table_info` on relevant tables
3. **Sample data** — call `table_sample` to see real data shapes
4. **Write queries** — use `query` with parameterized SQL

```
list_tables → table_info → table_sample → query
```

---

## Common Patterns

### List all tables

```sql
-- Uses list_tables tool (no SQL needed)
```

### Get table structure

```sql
-- Uses table_info tool with table="users"
```

### Count rows

```sql
-- Uses row_count tool with table="users"
```

### Basic query with parameters

```sql
SELECT id, name, created_at
FROM users
WHERE status = $1
ORDER BY created_at DESC
LIMIT 20
-- params: ["active"]
```

### Join tables

```sql
SELECT
  t.id,
  t.title,
  t.status,
  u.name AS assignee
FROM tasks t
LEFT JOIN users u ON u.id = t.assignee_id
WHERE t.status = $1
ORDER BY t.created_at DESC
LIMIT 50
-- params: ["open"]
```

### Aggregate data

```sql
SELECT
  status,
  COUNT(*) AS count
FROM tasks
GROUP BY status
ORDER BY count DESC
```

---

## Error Handling

| Error | Cause | Fix |
|-------|-------|-----|
| "Only SELECT queries allowed" | Attempted INSERT/UPDATE/DELETE | Use SELECT only — this server is read-only |
| "Invalid table name" | Special characters in table name | Use only alphanumeric + underscore names |
| "relation does not exist" | Wrong table or schema name | Check with `list_tables` first |
| "permission denied" | DB user lacks access | Ask the project owner to grant SELECT access |

---

## Tips for AI Assistants

- **Be conservative with queries** — fetch less data, then refine
- **Explain what you found** — don't just dump raw query results
- **Suggest indexes** — if a query is slow, note which columns could use indexes
- **Respect privacy** — summarize sensitive data rather than displaying it raw
