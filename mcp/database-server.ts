/**
 * PostgreSQL MCP Server
 *
 * Gives AI assistants read-only access to a PostgreSQL database.
 * Tools: list_tables, table_info, table_sample, query (SELECT only).
 *
 * Configuration via environment variables:
 *   DATABASE_URL  — full connection string (preferred)
 *   DB_HOST       — hostname (default: localhost)
 *   DB_PORT       — port (default: 5432)
 *   DB_USER       — username (default: postgres)
 *   DB_PASSWORD   — password
 *   DB_NAME       — database name (default: postgres)
 *   DB_PASSWORD_FILE — path to file containing the password (alternative to DB_PASSWORD)
 *
 * Usage:
 *   npx tsx mcp/database-server.ts
 *
 * In mcp.json:
 *   { "command": "npx", "args": ["tsx", "./mcp/database-server.ts"], "env": { "DATABASE_URL": "..." } }
 */

import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio.js';
import pg from 'pg';
import * as z from 'zod/v4';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

function getSecret(envVar: string): string | undefined {
  const direct = process.env[envVar];
  if (direct) return direct;

  const fileVar = `${envVar}_FILE`;
  const filePath = process.env[fileVar];
  if (filePath) {
    try {
      return readFileSync(filePath, 'utf-8').trim();
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function buildConnectionConfig(): pg.PoolConfig {
  const url = process.env['DATABASE_URL'];
  if (url) {
    return { connectionString: url, max: 5 };
  }

  return {
    host: process.env['DB_HOST'] ?? 'localhost',
    port: Number(process.env['DB_PORT'] ?? '5432'),
    user: process.env['DB_USER'] ?? 'postgres',
    password: getSecret('DB_PASSWORD') ?? '',
    database: process.env['DB_NAME'] ?? 'postgres',
    max: 5,
  };
}

const pool = new pg.Pool(buildConnectionConfig());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Run a read-only query. Rejects anything that isn't SELECT / WITH / EXPLAIN. */
async function safeQuery(sql: string, params?: unknown[]): Promise<pg.QueryResult> {
  const trimmed = sql.trim().toUpperCase();
  const allowed = ['SELECT', 'WITH', 'EXPLAIN'];

  if (!allowed.some((prefix) => trimmed.startsWith(prefix))) {
    throw new Error(
      'Only SELECT, WITH, and EXPLAIN queries are allowed. ' +
        'This server is read-only by design.',
    );
  }

  return pool.query(sql, params);
}

function formatRows(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return 'No rows returned.';
  const columns = Object.keys(rows[0]!);
  const header = columns.join(' | ');
  const separator = columns.map((c) => '-'.repeat(c.length)).join('-+-');
  const body = rows.map((row) => columns.map((c) => String(row[c] ?? 'NULL')).join(' | '));
  return [header, separator, ...body].join('\n');
}

// ---------------------------------------------------------------------------
// MCP Server
// ---------------------------------------------------------------------------

const server = new McpServer(
  { name: 'database', version: '1.0.0' },
  { capabilities: { tools: {}, logging: {} } },
);

// --- Tool: list_tables -------------------------------------------------------

server.tool(
  'list_tables',
  'List all tables in the database (public schema by default)',
  { schema: z.string().default('public').describe('Schema name (default: public)') },
  async ({ schema }) => {
    const result = await safeQuery(
      `SELECT table_name, table_type
       FROM information_schema.tables
       WHERE table_schema = $1
       ORDER BY table_name`,
      [schema],
    );
    return {
      content: [{ type: 'text', text: formatRows(result.rows) }],
    };
  },
);

// --- Tool: table_info --------------------------------------------------------

server.tool(
  'table_info',
  'Get column names, types, and constraints for a table',
  {
    table: z.string().describe('Table name'),
    schema: z.string().default('public').describe('Schema name (default: public)'),
  },
  async ({ table, schema }) => {
    const result = await safeQuery(
      `SELECT
         c.column_name,
         c.data_type,
         c.is_nullable,
         c.column_default,
         c.character_maximum_length
       FROM information_schema.columns c
       WHERE c.table_schema = $1 AND c.table_name = $2
       ORDER BY c.ordinal_position`,
      [schema, table],
    );

    if (result.rows.length === 0) {
      return {
        content: [{ type: 'text', text: `Table "${schema}"."${table}" not found.` }],
      };
    }

    return {
      content: [{ type: 'text', text: formatRows(result.rows) }],
    };
  },
);

// --- Tool: table_sample ------------------------------------------------------

server.tool(
  'table_sample',
  'Get sample rows from a table (default 10 rows)',
  {
    table: z.string().describe('Table name'),
    schema: z.string().default('public').describe('Schema name'),
    limit: z.number().min(1).max(100).default(10).describe('Number of rows (max 100)'),
  },
  async ({ table, schema, limit }) => {
    // Validate table name to prevent injection (only allow alphanumeric + underscore)
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
      return {
        content: [{ type: 'text', text: 'Invalid table name.' }],
      };
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
      return {
        content: [{ type: 'text', text: 'Invalid schema name.' }],
      };
    }

    const result = await safeQuery(
      `SELECT * FROM "${schema}"."${table}" LIMIT ${limit}`,
    );

    return {
      content: [{ type: 'text', text: formatRows(result.rows) }],
    };
  },
);

// --- Tool: row_count ---------------------------------------------------------

server.tool(
  'row_count',
  'Get the approximate row count for a table',
  {
    table: z.string().describe('Table name'),
    schema: z.string().default('public').describe('Schema name'),
  },
  async ({ table, schema }) => {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
      return { content: [{ type: 'text', text: 'Invalid table name.' }] };
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
      return { content: [{ type: 'text', text: 'Invalid schema name.' }] };
    }

    const result = await safeQuery(
      `SELECT COUNT(*) as count FROM "${schema}"."${table}"`,
    );

    return {
      content: [{ type: 'text', text: `${result.rows[0]?.count ?? 0} rows` }],
    };
  },
);

// --- Tool: query -------------------------------------------------------------

server.tool(
  'query',
  'Execute a read-only SQL query (SELECT only)',
  {
    sql: z.string().describe('SQL SELECT query'),
    params: z
      .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
      .default([])
      .describe('Query parameters ($1, $2, ...) for parameterized queries'),
  },
  async ({ sql, params }) => {
    try {
      const result = await safeQuery(sql, params.length > 0 ? params : undefined);
      return {
        content: [
          {
            type: 'text',
            text: `${result.rowCount ?? 0} rows returned.\n\n${formatRows(result.rows)}`,
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Query error: ${message}` }],
        isError: true,
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Database MCP server started (stdio)');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
